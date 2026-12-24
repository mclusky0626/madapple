/* =====================================================================
   비에 젖은 이어버드. 겉에 맺힌 물방울입니다.

   흰 면에 붙은 물은 거울이 아니라 렌즈입니다. 물이 볼록하게 기운 만큼 밑의 면은 반대로 기운 면처럼 빛을 받아서,
   빛이 오는 쪽은 어두워지고 맞은편이 밝아집니다. 밑의 면은 이미 그려져 있으므로 달라진 만큼만 덧그립니다.
   방울은 하나하나 진짜 도형이라 이어버드의 윤곽 밖으로도 볼록하게 나옵니다. 길이는 cm입니다.
   ===================================================================== */
import { T, clamp } from './stage.js';
import { LIGHT } from './pods.js';
import { SEOUL } from './seoul.js';
import { LENS, PREMUL } from './splash.js';

const BEADS = [80, 300];            // 이어버드 한 쪽에 맺힌 굵은 방울과 잔 방울

/** 이어버드의 겉면에서 고르게 뽑은 점들. pose로 놓았을 때 ok(세상에서의 방향)인 면만 */
export function dots(mesh, pose, many, ok, rnd) {
  const g = mesh.geometry;
  const [P, N, I] = [g.getAttribute('position'), g.getAttribute('normal'), g.getIndex()];
  const [a, b, c, n] = [0, 1, 2, 3].map(() => new T.Vector3());
  const list = [];
  let all = 0;
  for (let i = 0; i < I.count; i += 3) {
    const [x, y, z] = [I.getX(i), I.getX(i + 1), I.getX(i + 2)];
    n.fromBufferAttribute(N, x).applyQuaternion(pose);
    if (!ok(n)) continue;
    a.fromBufferAttribute(P, x); b.fromBufferAttribute(P, y).sub(a); c.fromBufferAttribute(P, z).sub(a);
    all += b.cross(c).length();
    list.push([all, x, y, z]);
  }
  return Array.from({ length: many }, () => {
    const at = rnd() * all;
    let [lo, hi] = [0, list.length - 1];
    while (lo < hi) { const m = (lo + hi) >> 1; if (list[m][0] < at) lo = m + 1; else hi = m; }
    const [, x, y, z] = list[lo];
    let [u, v] = [rnd(), rnd()];
    if (u + v > 1) [u, v] = [1 - u, 1 - v];
    const mixed = (A) => { a.fromBufferAttribute(A, x); const [w1, w2] = [new T.Vector3().fromBufferAttribute(A, y).sub(a), new T.Vector3().fromBufferAttribute(A, z).sub(a)]; return a.clone().addScaledVector(w1, u).addScaledVector(w2, v); };
    return [mixed(P), mixed(N).normalize()];
  });
}
const V = new T.Vector3();
/** 둘레의 점들(skin)이 얼마나 내려앉았는지로 면이 굽은 정도를 잽니다 (1/cm) */
export function bend(p, n, skin) {
  let [sum, many] = [0, 0];
  for (const [q] of skin) { const d2 = V.copy(q).sub(p).lengthSq(); if (d2 > 0.03 && d2 < 0.2) { sum += (-2 * V.dot(n)) / d2; many++; } }
  return clamp(many ? sum / many : 1, 0, 1.8);
}

/* 면 B 위에 N으로 볼록한 물. 밑에 이미 그려진 색에서 달라진 만큼을 돌려줍니다: 더할 빛과 가릴 정도.
   over는 이어버드의 윤곽 밖으로 나와 뒤의 도시가 비치는 정도, lamp는 등불이 또렷이 맺히는 정도입니다 */
const DEW = /* glsl */`
  uniform vec3 uFlash;
  ${SEOUL}${LENS}${LIGHT}
  vec4 dew(vec3 P, vec3 N, vec3 B, float over, float lamp) {
    vec3 V = normalize(cameraPosition - P), Q = N - B * dot(N, B), M = reflect(-V, N);
    float nv = max(dot(N, V), mix(.45, 0., lamp)), F = .02 + .98 * pow(1. - min(nv, 1.), 5.), tilt = length(Q);
    vec3 plain = .92 * mix(bath(B), haze(), .1), under = .92 * mix(bath(normalize(B - Q * 1.3)), haze(), .1);
    under = max(under * (1. - .5 * smoothstep(.55, .95, tilt)), plain * mix(.55, .16, lamp));
    vec3 m = mat3(viewMatrix) * M;
    if (over > 0.) {                                                        // 윤곽에 걸린 방울에는 뒤의 도시가 뒤집혀 비칩니다
      vec3 across = normalize(cross(V, vec3(0., 1., 0.)));
      vec2 n = vec2(-dot(N, across), dot(N, cross(across, V)));
      float e = dot(n, n);
      under = mix(under, lens(vec2(where(-V).x * ZOOM, 0.) - n * (13. + 19. * e) * .8 + vec2(0., 1.), 3.) * 2.2 * smoothstep(1.04, .5, e), over * .85);
    }
    vec3 seen = lens(where(M) * ZOOM, 3.) * mix(.5, 1.6, smoothstep(.2, -.5, M.z)) + studio(M, .03) + uFlash * 3.;
    seen += lamp * vec3(1., .97, .92) * 90. * pow(max(dot(m, vec3(-.46, .64, .615)), 0.), 260.) + lamp * vec3(.8, .88, 1.) * 26. * pow(max(dot(m, vec3(.52, .36, .775)), 0.), 160.);
    vec3 base = film(plain), all = film(under * (1. - F) + seen * F);
    vec3 k = all / max(base, vec3(.02));
    float hide = clamp(1. - min(k.r, min(k.g, k.b)), 0., 1.);
    return mix(vec4(max(all - base * (1. - hide), 0.), hide), vec4(all, 1.) * .94, over);
  }`;

const BEAD_V = (hits) => /* glsl */`
  in vec3 aAt, aUp; in vec4 aIs, aAs;        // 자리, 면의 방향, (어느 쪽, 크기, 언제 맺히는지, 면이 굽은 정도), 저마다 다른 모양
  uniform mat4 uPod[2]; uniform float uWet, uFade, uFocus; uniform vec4 uHitA[${hits}], uHitB[${hits}];
  out vec3 vP, vN, vB; flat out float vShow;
  void main() {
    mat4 m = uPod[int(aIs.x + .5)];
    vec3 at = (m * vec4(aAt, 1.)).xyz, B = normalize(mat3(m) * aUp);
    float r = aIs.y * smoothstep(aIs.z, aIs.z + .12, uWet * 1.12), shake = 0.;
    // 빗방울이 부딪힌 자리의 방울은 물막에 쓸려 갔다가 다시 맺히고, 그 곁의 방울은 물결이 닿을 때 떱니다
    for (int i = 0; i < ${hits}; i++) {
      float x = uHitA[i].w, R = uHitB[i].w, d = distance(uHitA[i].xyz, at) / R;
      if (x <= 0. || d > 3.) continue;
      float front = .25 + 1.05 * (1. - exp(-2.6 * x)), late = x - d * .12;
      r *= 1. - smoothstep(front + .06, front - .06, d) * (1. - smoothstep(1.6, 2.4, x));
      if (late > 0.) shake += exp(-d * .9 - late * 3.2) * sin(late * 36.) * .8;
    }
    float big = smoothstep(.03, .1, r), wide = mix(1.3, .98, big), a = position.x * wide, th = position.y;
    vec3 G = vec3(0., -1., 0.); G -= B * dot(G, B);                          // 면을 따라 내려가는 쪽
    vec3 X = normalize(cross(abs(B.y) > .9 ? vec3(1., 0., 0.) : vec3(0., 1., 0.), B)), Y = cross(B, X), dir = cos(th) * X + sin(th) * Y;
    float edge = 1. + (.05 + .1 * big) * (sin(th + aAs.x) + .8 * sin(2. * th + aAs.y) + .45 * sin(3. * th + aAs.z));
    float flat1 = sin(a) / sin(wide), tall = (cos(a) - cos(wide)) / sin(wide), sag = .35 * big;
    vec3 out1 = dir * flat1 * edge * (1. - shake * .25) + G * dot(dir, G) * flat1 * .3 * big;
    vec3 p = out1 * r + B * tall * r * (1. + shake) + G * tall * r * sag - B * (dot(out1, out1) * r * r * aIs.w * .5 + .003);
    vec3 n = dir * sin(a) * (1. + shake) + B * cos(a);
    vN = normalize(n - B * dot(n, G) * sag); vB = B; vP = at + p;
    vec4 v = viewMatrix * vec4(vP, 1.);
    vShow = uFade * smoothstep(.2, .42, -v.z / uFocus);
    gl_Position = r > .002 ? projectionMatrix * v : vec4(2., 2., 2., 1.);
  }`;
const WET_F = /* glsl */`
  precision highp float;
  in vec3 vP, vN, vB; flat in float vShow;
  out vec4 color;
  ${DEW}
  void main() { vec3 B = normalize(vB); color = dew(vP, normalize(vN), B, smoothstep(.42, .08, dot(B, normalize(cameraPosition - vP))), 1.) * vShow; }`;

/* 빗방울이 부딪힌 자리에 번지는 얇은 물막. 이어버드의 도형을 그 자리에 한 번 더 그리되, 물이 있는 곳만 남깁니다 */
const FILM_V = /* glsl */`
  uniform float uFade;
  out vec3 vP, vN;
  void main() { vec4 w = modelMatrix * vec4(position, 1.); vP = w.xyz; vN = mat3(modelMatrix) * normal; gl_Position = projectionMatrix * viewMatrix * w; }`;
const FILM_F = (hits) => /* glsl */`
  precision highp float;
  in vec3 vP, vN;
  out vec4 color;
  uniform float uFade; uniform vec4 uHitA[${hits}], uHitB[${hits}], uHitC[${hits}]; uniform ivec2 uMine;        // 이쪽 이어버드에 부딪힌 것은 몇째부터 몇째까지인지
  ${DEW}
  void main() {
    vec3 B = normalize(vN), S = vec3(0.), G = vec3(0., -1., 0.); G -= B * dot(G, B);
    float fill = 0.;
    for (int i = uMine.x; i < uMine.y; i++) {
      float x = uHitA[i].w, R = uHitB[i].w, k = uHitC[i].x * 6.283;
      vec3 o = (vP - uHitA[i].xyz) / R;
      if (x <= 0. || dot(o, o) > 6.) continue;
      vec3 U = uHitB[i].xyz, E = normalize(cross(U, abs(U.x) > .8 ? vec3(0., 0., 1.) : vec3(1., 0., 0.)));
      o -= G * .3 * x * x;                                                 // 비탈에서는 낮은 쪽으로 흘러내리며 길어집니다
      float down = max(dot(o, G), 0.);
      o -= G * down * (1. - 1. / (1. + .8 * x));
      o -= B * dot(o, B);
      float r = max(length(o), 1e-3), a = atan(dot(o, cross(U, E)), dot(o, E));
      float front = (.2 + 1.02 * (1. - exp(-2.8 * x))) * (1. + .08 * sin(2. * a + k) + .06 * sin(3. * a + k * 3.) + .03 * sin(5. * a + k * 7.)), q = r - front;
      if (q > .12) continue;
      float live = smoothstep(0., .05, x) * (1. - smoothstep(1.1, 2.3, x)), w = .07 + .05 * x;
      // 앞머리에는 물이 몰려 도드라지고, 그 뒤로 잔물결이 따라갑니다
      float s = -2. * q / w * exp(-q * q / (w * w)) * .62 + (q < 0. ? sin(q * (34. - 9. * x)) * exp(q * 2.2) * .26 * exp(-x) : 0.);
      live *= smoothstep(.12, -.04, q);
      S += o / r * s * live;
      fill = max(fill, live);
    }
    if (fill < .004) discard;
    color = dew(vP, normalize(B - S), B, 0., .3) * fill * uFade;
  }`;

/** 둥근 지붕 하나. x는 가운데에서 가장자리까지(0..1), y는 둘레의 각도 */
function dome(rows, around) {
  const [p, index] = [[0, 0, 0], []];
  rows.forEach((r, j) => {
    for (let i = 0; i < around; i++) {
      p.push(r, (i / around) * 2 * Math.PI, 0);
      const [a, b] = [1 + j * around + i, 1 + j * around + ((i + 1) % around)];
      if (j) index.push(a, b, a - around, b, b - around, a - around); else index.push(0, a, b);
    }
  });
  const g = new T.InstancedBufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3));
  g.setIndex(index);
  return g;
}

export class Wet {
  /** u: 비와 조명의 값들과 부딪힌 자리(uHitA, uHitB), hits: 그 수, sides: [이어버드의 도형, 비를 맞는 자세] 두 쪽 */
  constructor(u, hits, sides, rnd) {
    this.meshes = [];
    this.sides = sides.map(([m]) => m);
    const mesh = (g, vertexShader, fragmentShader, more, order) => { const m = new T.Mesh(g, new T.ShaderMaterial({ glslVersion: '300 es', vertexShader, fragmentShader, ...PREMUL, ...more, uniforms: { ...u, ...more.uniforms } })); m.frustumCulled = false; m.renderOrder = order; this.meshes.push(m); return m; };
    // 번지는 물막
    this.films = this.sides.map((bud) => { const m = mesh(bud.geometry, FILM_V, FILM_F(hits), { uniforms: { uMine: { value: new T.Vector2() } }, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }, 3); m.matrixAutoUpdate = false; return m; });
    // 맺힌 방울. 굵은 것부터 놓고, 서로 겹치는 자리는 버립니다
    const kinds = [[[0.3, 0.58, 0.8, 0.93, 1], 14, () => 0.045 + 0.075 * rnd() ** 2.2], [[0.45, 0.82, 1], 8, () => 0.012 + 0.03 * rnd() ** 1.6]];
    const lists = kinds.map(() => [[], [], [], []]);
    sides.forEach(([m, pose], side) => {
      const skin = dots(m, pose, 700, () => true, rnd);
      const put = [];
      kinds.forEach(([, , size], k) => {
        let left = BEADS[k];
        for (const [p, n] of dots(m, pose, BEADS[k] * 4, (v) => v.y > (k ? -0.45 : -0.12), rnd)) {
          const r = size();
          if (!left || put.some(([q, s]) => q.distanceTo(p) < (r + s) * 1.12)) continue;
          put.push([p, r]); left--;
          lists[k][0].push(...p.toArray()); lists[k][1].push(...n.toArray());
          lists[k][2].push(side, r, rnd(), bend(p, n, skin)); lists[k][3].push(rnd() * 6.3, rnd() * 6.3, rnd() * 6.3, rnd());
        }
      });
    });
    kinds.forEach(([rows, around], k) => {
      const g = dome(rows, around);
      ['aAt', 'aUp', 'aIs', 'aAs'].forEach((name, i) => g.setAttribute(name, new T.InstancedBufferAttribute(new Float32Array(lists[k][i]), i < 2 ? 3 : 4)));
      g.instanceCount = lists[k][2].length / 4;
      mesh(g, BEAD_V(hits), WET_F, {}, 4);
    });
  }
  /** 이어버드가 있는 곳으로 옮깁니다. 부딪히고 있는 빗방울 가운데 앞의 cut개가 왼쪽 것이고, 모두 many개입니다 */
  step(cut, many) {
    this.films.forEach((m, i) => {
      const [from, to] = i ? [cut, many] : [0, cut];
      m.visible = to > from;
      m.material.uniforms.uMine.value.set(from, to);
      m.matrix.copy(this.sides[i].matrixWorld);
      m.matrixWorldNeedsUpdate = true;
    });
  }
}
