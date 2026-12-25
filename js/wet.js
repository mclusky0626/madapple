/* =====================================================================
   비에 젖은 이어버드. 겉에 맺힌 물방울입니다.

   흰 면에 붙은 물은 거울이 아니라 렌즈입니다. 물이 볼록하게 기운 만큼 밑의 면은 반대로 기운 면처럼 빛을 받아서,
   빛이 오는 쪽은 어두워지고 맞은편이 밝아집니다. 밑의 면은 이미 그려져 있으므로 달라진 만큼만 덧그립니다.
   방울은 하나하나 진짜 도형이라 이어버드의 윤곽 밖으로도 볼록하게 나옵니다. 길이는 cm입니다.
   ===================================================================== */
import { T, clamp, smooth, span } from './stage.js';
import { LIGHT } from './pods.js';
import { PREMUL, WATER, pace } from './splash.js';

const BEADS = [95, 360];            // 이어버드 한 쪽에 맺힌 굵은 방울과 잔 방울

const wide = new WeakMap();         // 도형마다 세모의 넓이. 같은 이어버드를 여러 번 재므로 적어 둡니다
/** 이어버드의 겉면에서 고르게 뽑은 점들. pose로 놓았을 때 ok(세상에서의 방향)인 면만. 세모가 많아 중간중간 쉽니다 (js/stage.js의 sip) */
export function* dots(mesh, pose, many, ok, rnd) {
  const g = mesh.geometry;
  const [P, N, I] = [g.getAttribute('position'), g.getAttribute('normal'), g.getIndex()];
  const [a, b, c, n] = [0, 1, 2, 3].map(() => new T.Vector3());
  const F = I.count / 3;
  let size = wide.get(g);
  if (!size) {
    wide.set(g, (size = new Float64Array(F)));
    for (let i = 0; i < F; i++) {
      if (!(i & 2047)) yield;
      a.fromBufferAttribute(P, I.getX(3 * i)); b.fromBufferAttribute(P, I.getX(3 * i + 1)).sub(a); c.fromBufferAttribute(P, I.getX(3 * i + 2)).sub(a);
      size[i] = b.cross(c).length();
    }
  }
  const [sum, face] = [new Float64Array(F), new Uint32Array(F)];              // 고른 세모와, 거기까지 넓이를 더한 값
  let [all, last] = [0, -1];
  for (let i = 0; i < F; i++) {
    if (!(i & 2047)) yield;
    if (!ok(n.fromBufferAttribute(N, I.getX(3 * i)).applyQuaternion(pose))) continue;
    sum[++last] = all += size[i];
    face[last] = 3 * i;
  }
  const mixed = (A, x, y, z, u, v) => { a.fromBufferAttribute(A, x); b.fromBufferAttribute(A, y).sub(a); c.fromBufferAttribute(A, z).sub(a); return a.clone().addScaledVector(b, u).addScaledVector(c, v); };
  const list = [];
  for (let i = 0; i < many; i++) {
    if (!(i & 255)) yield;
    const at = rnd() * all;
    let [lo, hi] = [0, last];
    while (lo < hi) { const m = (lo + hi) >> 1; if (sum[m] < at) lo = m + 1; else hi = m; }
    const [x, y, z] = [I.getX(face[lo]), I.getX(face[lo] + 1), I.getX(face[lo] + 2)];
    let [u, v] = [rnd(), rnd()];
    if (u + v > 1) [u, v] = [1 - u, 1 - v];
    list.push([mixed(P, x, y, z, u, v), mixed(N, x, y, z, u, v).normalize()]);
  }
  return list;
}
/** 둘레의 점들(skin)이 얼마나 내려앉았는지로 면이 굽은 정도를 잽니다 (1/cm) */
export function bend(p, n, skin) {
  let [sum, many] = [0, 0];
  for (let i = 0; i < skin.length; i++) {
    const q = skin[i][0], x = q.x - p.x, y = q.y - p.y, z = q.z - p.z, d2 = x * x + y * y + z * z;
    if (d2 > 0.03 && d2 < 0.2) { sum += (-2 * (x * n.x + y * n.y + z * n.z)) / d2; many++; }
  }
  return clamp(many ? sum / many : 1, 0, 1.8);
}

/* 흰 면이 받는 빛과 그 빛깔. 면은 매끈하므로 꼭짓점에서만 잽니다 */
export const LIT = /* glsl */`
  ${LIGHT}
  out vec3 vPlain, vBase; flat out vec3 vAround;
  void lit(vec3 B) { vAround = haze(); vPlain = .92 * mix(bath(B), vAround, .1); vBase = film(vPlain); }`;
/* 흰 면에 붙은 물의 빛깔. 밑에 이미 그려진 색에서 달라진 만큼만 돌려줍니다: 더할 빛과 가릴 정도 */
const DEW = /* glsl */`
  in vec3 vPlain, vBase; flat in vec3 vAround;
  uniform vec3 uFlash;
  ${WATER}
  vec4 differ(vec3 all) {
    vec3 k = all / max(vBase, vec3(.02));
    float hide = clamp(1. - min(k.r, min(k.g, k.b)), 0., 1.);
    return vec4(max(all - vBase * (1. - hide), 0.), hide);
  }
  /* 면 B 위의 물이 Q만큼 기울었을 때 밑의 면이 받는 빛 */
  vec3 under(vec3 B, vec3 Q) { return .92 * mix(bath(normalize(B - Q * 1.3)), vAround, .1); }`;

const BEAD_V = (hits) => /* glsl */`
  in vec3 aAt, aUp; in vec4 aIs, aAs;        // 자리, 면의 방향, (어느 쪽, 크기, 언제 맺히는지, 면이 굽은 정도), 저마다 다른 모양
  uniform mat4 uPod[2]; uniform float uWet, uFade, uFocus; uniform vec4 uHitA[${hits}], uHitB[${hits}];
  out vec3 vP, vN, vB; flat out float vShow;
  ${LIT}
  void main() {
    mat4 m = uPod[int(aIs.x + .5)];
    vec3 at = (m * vec4(aAt, 1.)).xyz, B = normalize(mat3(m) * aUp);
    float r = aIs.y * smoothstep(aIs.z, aIs.z + .12, uWet * 1.12), shake = 0.;
    // 빗방울이 부딪힌 자리의 방울은 물막에 쓸려 갔다가 다시 맺히고, 그 곁의 방울은 물결이 닿을 때 떱니다
    for (int i = 0; i < ${hits}; i++) {
      float x = uHitA[i].w, D = uHitB[i].w, d = distance(uHitA[i].xyz, at) / D;
      if (x <= 0. || d > 9.) continue;
      float front = 2.9 * (1. - exp(-.6 * pow(x, .75))), late = x - d * .7;
      r *= 1. - smoothstep(front + .25, front - .25, d) * (1. - smoothstep(.7, 1.5, x * D * ${pace(1).toFixed(4)}));
      if (late > 0.) shake += exp(-d * .3 - late * .16) * sin(late * 1.9) * .6;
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
    lit(B);
    gl_Position = r > .002 ? projectionMatrix * v : vec4(2., 2., 2., 1.);
  }`;
/* 맺힌 방울과 물줄기. 이어버드의 윤곽 밖으로 나온 것에는 뒤의 도시가 뒤집혀 비칩니다 */
export const WET_F = /* glsl */`
  precision highp float;
  in vec3 vP, vN, vB; flat in float vShow;
  out vec4 color;
  ${DEW}
  void main() {
    vec3 B = normalize(vB), N = normalize(vN), V = normalize(cameraPosition - vP), Q = N - B * dot(N, B), M = reflect(-V, N), m = mat3(viewMatrix) * M;
    float F = .02 + .98 * pow(1. - clamp(dot(N, V), 0., 1.), 5.), over = smoothstep(.42, .08, dot(B, V));
    vec3 low = max(under(B, Q) * (1. - .5 * smoothstep(.55, .95, length(Q))), vPlain * .16);
    if (over > 0.) low = mix(low, bead(N, V, 3.), over * .85);
    // 가까운 등불 두 개가 또렷이 맺힙니다
    vec3 seen = shine(M, 3., .03) + uFlash * 3. + vec3(1., .97, .92) * 90. * pow(max(dot(m, vec3(-.46, .64, .615)), 0.), 260.) + vec3(.8, .88, 1.) * 26. * pow(max(dot(m, vec3(.52, .36, .775)), 0.), 160.);
    vec3 all = film(low * (1. - F) + seen * F);
    color = mix(differ(all), vec4(all, 1.) * .94, over) * vShow;
  }`;

/* 빗방울이 부딪힌 자리에 번지는 얇은 물막. 이어버드의 도형을 그 자리에 한 번 더 그리되, 물이 있는 곳만 남깁니다 */
const FILM_V = (hits) => /* glsl */`
  uniform vec4 uHitA[${hits}], uHitB[${hits}], uRingA[${hits}]; uniform ivec2 uMine;        // 이쪽 이어버드에 부딪힌 것은 몇째부터 몇째까지인지
  out vec3 vP, vN; out float vNear;                                       // 물막이 닿을 수 있는 거리 안이면 0보다 큽니다
  ${LIT}
  void main() {
    vec4 w = modelMatrix * vec4(position, 1.);
    vP = w.xyz; vN = mat3(modelMatrix) * normal; vNear = -1.;
    for (int i = uMine.x; i < uMine.y; i++) vNear = max(vNear, sqrt(uRingA[i].y) * uHitB[i].w - distance(w.xyz, uHitA[i].xyz));
    lit(normalize(vN));
    gl_Position = projectionMatrix * viewMatrix * w;
  }`;
const FILM_F = (hits) => /* glsl */`
  precision highp float;
  in vec3 vP, vN; in float vNear;
  out vec4 color;
  uniform float uFade; uniform vec4 uHitA[${hits}], uHitB[${hits}], uRingA[${hits}], uRingB[${hits}], uRingC[${hits}]; uniform ivec2 uMine;
  ${DEW}
  void main() {
    color = vec4(0.);
    if (vNear < 0.) return;                                                 // 버리기(discard)보다 일찍 끝내는 편이 어느 기기에서나 가볍습니다
    vec3 B = normalize(vN), S = vec3(0.), G = vec3(0., -1., 0.) + B * B.y;
    float fill = 0.;
    for (int i = uMine.x; i < uMine.y; i++) {
      vec4 a = uRingA[i], b = uRingB[i], t = uRingC[i];
      vec3 o = (vP - uHitA[i].xyz) / uHitB[i].w, U = uHitB[i].xyz, E = vec3(U.y, -U.x, 0.);
      float far = dot(o, o) / a.y, above = dot(o, U);
      if (!(far < 1.) || above > .6) continue;                              // 부딪힌 면보다 솟아 있는 다른 면으로는 번지지 않습니다
      o -= G * b.z;                                                        // 비탈에서는 낮은 쪽으로 흘러내리며 길어집니다
      o -= G * max(dot(o, G), 0.) * b.w;
      float r = max(length(o), 1e-3);
      o -= B * dot(o, B); o /= max(length(o), 1e-3);                       // 거리는 곧장 재고, 방향은 면을 따라 잽니다
      vec2 e = normalize(vec2(dot(o, E), dot(o, cross(U, E))) + 1e-4), e2 = vec2(e.x * e.x - e.y * e.y, 2. * e.x * e.y), e3 = vec2(e2.x * e.x - e2.y * e.y, e2.x * e.y + e2.y * e.x), e5 = vec2(e2.x * e3.x - e2.y * e3.y, e2.x * e3.y + e2.y * e3.x);
      float q = r - a.x * (1. + .08 * dot(e2, t.xy) + .06 * dot(e3, t.zw) + .05 * dot(e5, t.yx)), z = q / a.w;
      if (q > .4) continue;
      // 앞머리에는 물이 몰려 도드라지고, 그 뒤로 표면장력의 물결이 따라갑니다. 잔 물결일수록 빨라서, 앞쪽은 촘촘하고 뒤쪽은 성깁니다
      float s = -2.6 * b.x * z * exp(-z * z) + (q < 0. ? sin(r * r * r * b.y) * exp(q * .75) * b.x : 0.), live = a.z * smoothstep(.4, -.1, q) * smoothstep(-.15, .3, dot(B, U)) * smoothstep(1., .7, far) * smoothstep(.6, .1, above);
      S += o * s * live;
      fill = max(fill, live);
    }
    fill *= smoothstep(.012, .07, length(S));                               // 물결 없이 고르게 덮인 곳은 젖기 전과 다르지 않습니다
    if (fill < .004) return;
    vec3 V = normalize(cameraPosition - vP), N = normalize(B - S);
    float f = 1. - clamp(dot(N, V), .45, 1.), F = .02 + .98 * f * f * f * f * f;
    color = differ(film(max(under(B, N - B * dot(N, B)), vPlain * .55) * (1. - F) + (studio(reflect(-V, N), .03) + uFlash * 3.) * F)) * fill * uFade;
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
  /** u: 비와 조명의 값들과 부딪힌 자리(uHitA, uHitB), hits: 그 수, sides: [이어버드의 도형, 비를 맞는 자세] 두 쪽, busy(자리, 거리): 물줄기가 지나는 자리인지 */
  static *make(u, hits, sides, rnd, busy) {
    const wet = new Wet(u, hits, sides);
    yield* wet.bead(sides, rnd, busy);
    return wet;
  }
  constructor(u, hits, sides) {
    this.meshes = [];
    this.sides = sides.map(([m]) => m);
    const mesh = this.mesh = (g, vertexShader, fragmentShader, more, order) => { const m = new T.Mesh(g, new T.ShaderMaterial({ glslVersion: '300 es', vertexShader, fragmentShader, ...PREMUL, ...more, uniforms: { ...u, ...more.uniforms } })); m.frustumCulled = false; m.renderOrder = order; this.meshes.push(m); return m; };
    // 번지는 물막. 앞머리의 자리처럼 화소마다 같은 값은 미리 셈해서 넘깁니다
    const four = () => ({ value: Array.from({ length: hits }, () => new T.Vector4()) });
    this.hits = [u.uHitA.value, u.uHitC.value, u.uHitB.value];
    this.rings = { uRingA: four(), uRingB: four(), uRingC: four() };
    this.films = this.sides.map((bud) => { const m = mesh(bud.geometry, FILM_V(hits), FILM_F(hits), { uniforms: { ...this.rings, uMine: { value: new T.Vector2() } }, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }, 3); m.matrixAutoUpdate = false; return m; });
  }
  /** 맺힌 방울. 굵은 것부터 놓고, 서로 겹치는 자리는 버립니다 */
  *bead(sides, rnd, busy) {
    const hits = this.hits[0].length;
    const kinds = [[[0.3, 0.58, 0.8, 0.93, 1], 20, () => 0.032 + 0.05 * rnd() ** 2.4], [[0.45, 0.82, 1], 8, () => 0.009 + 0.022 * rnd() ** 1.6]];
    const lists = kinds.map(() => [[], [], [], []]);
    for (const [side, [m, pose]] of sides.entries()) {
      const skin = yield* dots(m, pose, 700, () => true, rnd);
      const put = [];
      for (const [k, [, , size]] of kinds.entries()) {
        let left = BEADS[k];
        for (const [p, n] of yield* dots(m, pose, BEADS[k] * 4, (v) => v.y > (k ? -0.45 : -0.12), rnd)) {
          yield;
          const r = size();
          if (!left || busy(p, r + 0.03) || put.some(([q, s]) => q.distanceTo(p) < (r + s) * 1.12)) continue;
          put.push([p, r]); left--;
          lists[k][0].push(...p.toArray()); lists[k][1].push(...n.toArray());
          lists[k][2].push(side, r, rnd(), bend(p, n, skin)); lists[k][3].push(rnd() * 6.3, rnd() * 6.3, rnd() * 6.3, rnd());
        }
      }
    }
    kinds.forEach(([rows, around], k) => {
      const g = dome(rows, around);
      ['aAt', 'aUp', 'aIs', 'aAs'].forEach((name, i) => g.setAttribute(name, new T.InstancedBufferAttribute(new Float32Array(lists[k][i]), i < 2 ? 3 : 4)));
      g.instanceCount = lists[k][2].length / 4;
      this.mesh(g, BEAD_V(hits), WET_F, {}, 4);
    });
  }
  /** 이어버드가 있는 곳으로 옮깁니다. 부딪히고 있는 빗방울 가운데 앞의 cut개가 왼쪽 것이고, 모두 many개입니다 */
  step(cut, many) {
    const { uRingA: A, uRingB: B, uRingC: C } = this.rings;
    for (let i = 0; i < many; i++) {
      const [x, k] = [Math.max(0, this.hits[0][i].w), this.hits[1][i].x * 6.283];
      const age = x * pace(this.hits[2][i].w);
      // 길이는 빗방울의 지름을 1로 봅니다. 왕관의 밑동을 따라 번지다가, 왕관이 흩어진 뒤에는 물결만 이어집니다
      const [front, slide, live] = [2.9 * (1 - Math.exp(-0.6 * x ** 0.75)) + 0.1 * Math.max(0, x - 6), 0.6 * age * age, smooth(span(x, 0, 0.4)) * (1 - smooth(span(age, 0.2, 0.8)))];
      A.value[i].set(front, live > 0 ? ((front * 1.18 + 0.4) * (1 + 0.4 * age) + slide) ** 2 : 0, live, 0.2 + 0.03 * x);      // 앞머리까지의 거리, 물막이 닿는 가장 먼 거리의 제곱, 남은 정도, 앞머리의 너비
      B.value[i].set(0.34 * Math.exp(-x / 7), 10 / Math.max(x, 1.6) ** 2, slide, 1 - 1 / (1 + 0.4 * age));                       // 물결의 세기와 촘촘함, 흘러내린 거리, 길어진 정도
      C.value[i].set(Math.sin(k), Math.cos(k), Math.sin(3 * k), Math.cos(3 * k));
    }
    this.films.forEach((m, i) => {
      const [from, to] = i ? [cut, many] : [0, cut];
      m.visible = to > from;
      m.material.uniforms.uMine.value.set(from, to);
      m.matrix.copy(this.sides[i].matrixWorld);
      m.matrixWorldNeedsUpdate = true;
    });
  }
}
