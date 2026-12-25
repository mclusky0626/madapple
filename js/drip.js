/* =====================================================================
   이어버드를 타고 흘러내리는 물줄기와, 가장 낮은 곳에 매달렸다가 떨어지는 방울.

   물줄기의 길은 미리 한 번 찾아 둡니다. 겉면의 한 점에서 면을 따라 조금씩 내려가면 머리나 이어팁의 밑, 줄기의 끝에 이릅니다.
   길은 자리와 면의 방향을 적은 작은 그림 한 장이 되고, 물줄기는 그 길 위를 멈칫거리며 내려가는 둥근 머리와 가는 꼬리입니다.
   머리가 길 끝에 닿으면 매달린 방울이 부풀고, 목이 가늘어지다 끊어져 떨어집니다. 모두 비의 시계를 봅니다. 길이는 cm입니다.
   ===================================================================== */
import { T, clamp } from './stage.js';
import { PREMUL, WATER } from './splash.js';
import { LIT, WET_F, dots } from './wet.js';

const STEP = 0.05;                  // 길을 적은 간격
const MOST = 80;                    // 길 하나를 적은 점의 수
/* 물줄기가 시작하는 자리 (비를 맞는 자세에서, 이어버드의 가운데로부터)와 굵기, 그리고 그 끝에 방울이 매달리는지 */
const STARTS = [
  [0.1, 1.05, 0.5, 0.046, 1], [-0.55, 0.62, 0.3, 0.039, 0], [-0.45, 0.35, -1.05, 0.042, 0],
  [1.0, 0.72, 0.85, 0.042, 1], [-0.25, -0.2, -0.8, 0.044, 1], [0.45, 0.95, -0.5, 0.037, 0],
];
const PERIOD = 7.5;                 // 한 줄기가 맺혀서 다 흐를 때까지 (비의 시계)
const SPEED = 0.55;                 // 흘러내리는 빠르기
const WAIT = 0.9;                   // 맺혀서 움직이기까지

/** 겉면에서 중력을 따라 내려가는 길 */
function* roads(mesh, pose, rnd) {
  const S = 0.12;
  const grid = new Map();
  const key = (x, y, z) => ((x + 64) << 14) | ((y + 64) << 7) | (z + 64);
  const cell = (v) => [v.x, v.y, v.z].map((k) => Math.floor(k / S));
  for (const dot of yield* dots(mesh, pose, 7000, () => true, rnd)) { const k = key(...cell(dot[0])); if (grid.has(k)) grid.get(k).push(dot); else grid.set(k, [dot]); }
  const [sum, off] = [new T.Vector3(), new T.Vector3()];
  /* 둘레의 점들을 가까운 만큼 섞어 p를 면에 붙이고, 면의 방향을 n에 적습니다 */
  const snap = (p, n, reach = 1) => {
    const [cx, cy, cz] = cell(p);
    let [all, high] = [0, 0];
    sum.set(0, 0, 0);
    for (let x = cx - reach; x <= cx + reach; x++) for (let y = cy - reach; y <= cy + reach; y++) for (let z = cz - reach; z <= cz + reach; z++) for (const [q, m] of grid.get(key(x, y, z)) || []) {
      if (reach === 1 && m.dot(n) < 0.2) continue;
      const w = Math.exp(-off.copy(q).sub(p).lengthSq() / (0.003 * reach * reach)) + 1e-9;
      all += w; sum.addScaledVector(m, w); high += w * off.dot(m);
    }
    if (all < 1e-6) return false;
    n.copy(sum).normalize();
    p.addScaledVector(n, high / all);
    return true;
  };
  const back = pose.clone().invert();
  const down = new T.Vector3(0, -1, 0).applyQuaternion(back);
  const list = [];
  for (const [x, y, z] of STARTS) {
    const [p, n, go, to] = [new T.Vector3(x, y, z).applyQuaternion(back), new T.Vector3(), new T.Vector3(), new T.Vector3()];
    n.copy(p).normalize();
    for (let i = 0; i < 6; i++) { yield; snap(p, n, 3); }
    snap(p, n);
    const road = [[p.clone(), n.clone()]];
    while (road.length < MOST) {
      yield;
      to.copy(down).addScaledVector(n, -down.dot(n));
      if (n.dot(down) > 0.985) break;                                        // 가장 낮은 곳
      if (road.length > 1) go.lerp(to.normalize(), 0.5).normalize(); else go.copy(to).normalize();
      p.addScaledVector(go, STEP);
      if (!snap(p, n)) break;
      road.push([p.clone(), n.clone()]);
    }
    list.push(road);
  }
  return list;
}

const ROAD = (rows) => /* glsl */`
  uniform sampler2D uRoad; uniform mat4 uPod[2]; uniform float uClock, uWet, uFade, uFocus;
  const float LEN[${rows.length}] = float[](${rows.map((r) => ((r.length - 1) * STEP).toFixed(3)).join()});
  void road(int k, float s, out vec3 p, out vec3 n) {
    float f = clamp(s / ${STEP}, 0., ${(MOST - 1.001).toFixed(3)}); int i = int(f); f -= float(i);
    p = mix(texelFetch(uRoad, ivec2(i, k * 2), 0).xyz, texelFetch(uRoad, ivec2(i + 1, k * 2), 0).xyz, f);
    n = mix(texelFetch(uRoad, ivec2(i, k * 2 + 1), 0).xyz, texelFetch(uRoad, ivec2(i + 1, k * 2 + 1), 0).xyz, f);
  }
  /* 지금이 이 물줄기의 언제인지, 머리가 길의 어디쯤인지, 길 끝에 닿은 뒤 얼마나 지났는지 */
  float when(int k, float side) { return fract(uClock / ${PERIOD} + float(k) * .382 + side * .27) * ${PERIOD}; }
  float head(int k, float t) { float g = max(t - ${WAIT}, 0.); return .15 + ${SPEED} * (g + .15 * (sin(g * 5. + float(k)) - sin(float(k)))); }
  const float ARRIVE = ${WAIT};`;

/* 물줄기. x는 머리에서 뒤로 얼마나 떨어졌는지 (머리의 굵기를 1로), y는 가로 (-1..1) */
const RUN_V = (rows) => /* glsl */`
  in vec4 aRun;                              // 어느 쪽, 몇째 길, 굵기
  out vec3 vP, vN, vB; flat out float vShow;
  ${LIT}${ROAD(rows)}
  float body(float u, float s) {
    float q = 1. - min(u, 1.), tail = .32 + .1 * sin(s * 27. + aRun.y) + .07 * sin(s * 61. + aRun.y * 3.);
    return sqrt(max(1. - q * q, 0.)) * mix(1., tail, smoothstep(1., 4., u)) * (1. - smoothstep(8., 26., u)) * smoothstep(-.01, .07, s);
  }
  void main() {
    int k = int(aRun.y + .5);
    mat4 m = uPod[int(aRun.x + .5)];
    float t = when(k, aRun.x), len = LEN[k], at = head(k, t), W = aRun.z * smoothstep(0., ${WAIT}, t) * uWet * (1. - smoothstep(len, len + .5, at));
    at = min(at, len);
    float u = position.x, s = at - u * aRun.z, w = body(u, s) * W, high = mix(.8, .5, smoothstep(1., 4., u));
    float rise = (body(u + .06, s - .06 * aRun.z) - body(max(u - .06, 0.), s + .06 * aRun.z)) / .12 * high;
    vec3 p, n, p1, p2, n1; road(k, max(s, 0.), p, n); road(k, max(s, 0.) + .06, p1, n1); road(k, max(s - .06, 0.), p2, n1);
    p = (m * vec4(p, 1.)).xyz; n = normalize(mat3(m) * n);
    vec3 go = mat3(m) * (p1 - p2); go = normalize(go - n * dot(go, n));
    vec3 side = cross(n, go);
    float a = position.y, h = w * high;
    vP = p + side * a * w + n * (h * (1. - a * a) - a * a * w * w * .6 - .003);
    vN = normalize(n + side * 2. * a * high + go * clamp(rise, -2.5, 2.5) * (1. - a * a)); vB = n;
    vec4 v = viewMatrix * vec4(vP, 1.);
    vShow = uFade * smoothstep(.2, .42, -v.z / uFocus);
    lit(n);
    gl_Position = W > .002 ? projectionMatrix * v : vec4(2., 2., 2., 1.);
  }`;

/* 매달린 방울. x는 붙은 곳에서 끝까지(0..1), y는 둘레의 각도. aRun.w가 1이면 끊어져 떨어지는 방울입니다 */
const HANG_V = (rows) => /* glsl */`
  in vec4 aRun;
  out vec3 vP, vN; flat out float vShow;
  const float PI = 3.14159265, OFF = 1.6;     // 끊어지는 때
  ${ROAD(rows)}
  void main() {
    int k = int(aRun.y + .5);
    mat4 m = uPod[int(aRun.x + .5)];
    float len = LEN[k], g = mod(when(k, aRun.x) - (${WAIT} + (len - .15) / ${SPEED}), ${PERIOD.toFixed(1)}), b = aRun.z * 1.45 * uWet;
    vec3 p, n; road(k, len, p, n); p = (m * vec4(p, 1.)).xyz;
    vec3 D = vec3(0., -1., 0.), out1 = vec3(cos(position.y), 0., sin(position.y));
    float swell = smoothstep(0., 1., g), fall = g - OFF, from = mix(.74, .5, swell), neck = smoothstep(.85, OFF, g); neck *= neck;
    from = mix(from, .1, neck);
    float R = b * (1. + .14 * neck) / (from > .5 ? sin(from * PI) : 1.), long1 = b * 1.5 * neck, x = position.x, r, y;
    if (aRun.w > .5) {                                                       // 떨어지는 방울. 끊어진 반동으로 길쭉했다 납작했다 합니다
      float o = x * PI, wob = .2 * exp(-fall * 3.) * cos(fall * 21.);
      R = b * 1.14; r = R * sin(o) * (1. - wob * .5); y = b * 1.5 + R * .95 - R * cos(o) * (1. + wob) + 8. * fall * fall;
      vN = out1 * sin(o) - D * cos(o);
      if (fall < 0. || p.y - y < 0.) R = 0.;
    } else {
      if (fall > 0.) { from = .74 + .05 * exp(-fall * 5.) * sin(fall * 24.); R = b / sin(from * PI); long1 = 0.; neck = 0.; }
      float o0 = from * PI, thin = min(R * sin(o0), b);
      if (x < .4) {
        float q = x / .4, z = 1. - q;
        r = thin + (b - thin) * z * z; y = long1 * q;
        vN = normalize(out1 * max(long1, 1e-4) + D * 2. * (b - thin) * z);
      } else {
        float o = mix(o0, PI, (x - .4) / .6);
        r = R * sin(o); y = long1 + R * (cos(o0) - cos(o));
        vN = out1 * sin(o) - D * cos(o);
      }
    }
    vP = p + out1 * r + D * (y - .008);
    vec4 v = viewMatrix * vec4(vP, 1.);
    vShow = uFade * smoothstep(.2, .42, -v.z / uFocus);
    gl_Position = R > .002 ? projectionMatrix * v : vec4(2., 2., 2., 1.);
  }`;

const HANG_F = /* glsl */`
  precision highp float;
  in vec3 vP, vN; flat in float vShow;
  out vec4 color;
  uniform vec3 uFlash;
  ${WATER}
  void main() {
    vec3 N = normalize(vN), V = normalize(cameraPosition - vP);
    float F = .05 + .4 * pow(1. - clamp(dot(N, V), 0., 1.), 5.);
    color = vec4(develop(bead(N, V, 2.5) + shine(reflect(-V, N), 2.5, .05) * F + uFlash * F * 2.), .94) * vShow;
  }`;

/** rows줄 cols칸의 그물. at(i, j)가 꼭짓점의 자리입니다 */
function net(rows, cols, runs) {
  const [p, index] = [[], []];
  rows.forEach((x, j) => cols.forEach((y, i) => {
    p.push(x, y, 0);
    const a = j * cols.length + i;
    if (j && i) index.push(a - cols.length - 1, a - cols.length, a - 1, a - 1, a - cols.length, a);
  }));
  const g = new T.InstancedBufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3));
  g.setIndex(index);
  g.setAttribute('aRun', new T.InstancedBufferAttribute(new Float32Array(runs.flat()), 4));
  g.instanceCount = runs.length;
  return g;
}

export class Drip {
  /** u: 비와 조명의 값들, bud: 이어버드의 도형, pose: 비를 맞는 자세 */
  static *make(u, bud, pose, rnd) { return new Drip(u, yield* roads(bud, pose, rnd)); }
  constructor(u, list) {
    this.roads = list;
    const data = new Float32Array(MOST * this.roads.length * 2 * 4);
    this.roads.forEach((road, k) => { for (let i = 0; i < MOST; i++) road[Math.min(i, road.length - 1)].forEach((v, j) => data.set([v.x, v.y, v.z, 0], ((k * 2 + j) * MOST + i) * 4)); });
    const map = new T.DataTexture(data, MOST, this.roads.length * 2, T.RGBAFormat, T.FloatType);
    map.needsUpdate = true;
    const uniforms = { ...u, uRoad: { value: map } };
    const mesh = (g, vertexShader, fragmentShader) => { const m = new T.Mesh(g, new T.ShaderMaterial({ glslVersion: '300 es', uniforms, vertexShader, fragmentShader, ...PREMUL, side: T.DoubleSide })); m.frustumCulled = false; m.renderOrder = 4; return m; };
    const both = (f) => [0, 1].flatMap((side) => STARTS.flatMap(([, , , wide, hang], k) => f(side, k, wide, hang)));
    const round = Array.from({ length: 13 }, (_, i) => (i / 12) * 2 * Math.PI);
    this.meshes = [
      mesh(net([0, 0.06, 0.2, 0.42, 0.7, 1, 1.4, 1.9, 2.5, 3.2, 4, 5, 6.2, 7.5, 9, 11, 13, 15, 17.5, 20, 23, 26], [-1, -0.62, 0, 0.62, 1], both((side, k, wide) => [[side, k, wide, 0]])), RUN_V(this.roads), WET_F),
      mesh(net([0, 0.1, 0.2, 0.3, 0.4, 0.46, 0.53, 0.61, 0.7, 0.79, 0.87, 0.94, 1], round, both((side, k, wide, hang) => (hang ? [[side, k, wide, 0], [side, k, wide, 1]] : []))), HANG_V(this.roads), HANG_F),
    ];
  }
  /** 이 자리가 물줄기의 길에서 room보다 가까운지. 길 위의 방울은 이미 쓸려 갔습니다 */
  near(p, room) { return this.roads.some((road) => road.some(([q]) => q.distanceToSquared(p) < room * room)); }
}
