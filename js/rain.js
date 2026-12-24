/* =====================================================================
   공중에 멈춘 비. 소리는 쏟아지는 비가 되고, 고요는 멈춘 시간이 됩니다.

   비에는 저마다의 시계가 하나 있습니다. 고요가 시작되면 그 시계가 느려지다 멎고, 줄기로 보이던 비가 물방울로 돌아옵니다.
   떨어지는 동안 줄기의 길이는 빠르기에 셔터가 열려 있던 시간을 곱한 만큼이라, 느려지면 저절로 짧아져 둥글어집니다.
   물방울은 네모 한 장에 식으로 그린 구슬입니다. 뒤의 도시가 뒤집혀 비치고, 초점에서 멀수록 조리개만큼 흐려집니다.
   이어버드에 부딪혀 튄 물도 같은 시계를 보므로, 왕관 모양 그대로 허공에 걸립니다.
   ===================================================================== */
import { T, RAD, clamp, lerp, smooth, span } from './stage.js';
import { HOVER, mirror } from './pods.js';
import { SEOUL, Traffic, town } from './seoul.js';

const MANY = 1800;                  // 비
const BOX = [42, 27, 42];           // 비가 내리는 네모난 공간 (cm). 아래로 빠져나간 방울은 위에서 다시 들어옵니다
const APERTURE = 0.21;              // 조리개의 반지름 (cm)

const LENS = /* glsl */`
  uniform sampler2D uLens;
  /* 초점이 나간 도시. 방울 속의 도시도 여기서 읽습니다 */
  vec3 lens(vec2 a, float lod) { vec3 c = textureLod(uLens, vec2(side(a.x), clamp((18. - a.y) / 36., .001, .999)), lod).rgb; return c * c * 2.; }
  const float ZOOM = .62;           // 도시를 조금 당겨 봅니다`;

const BACK = /* glsl */`
  precision highp float;
  in vec3 vRay;
  out vec4 color;
  uniform float uFade, uGone; uniform vec2 uOpen; uniform vec3 uFlash;
  ${SEOUL}${LENS}
  void main() {
    vec3 d = normalize(vRay);
    vec2 a = where(d) * ZOOM;
    vec3 c = lens(a, 0.) * .82 + uFlash * exp(-abs(a.y) * .12);
    float keep = 1. - uGone;
    if (d.y < 0. && uOpen.x > 0.) { float w = .5 + uOpen.x * .03, far = length(cameraPosition.xz + d.xz * cameraPosition.y / max(-d.y, 1e-4)); keep = smoothstep(uOpen.x - w, uOpen.x + w, far); keep = uOpen.y > .5 ? max(1. - keep, 1. - uGone) : keep * (1. - uGone); }
    color = vec4(max(develop(c * uFade) + grain(gl_FragCoord.xy) / 255., 0.), 1.) * keep;
  }`;
const VIEW = 'out vec3 vRay; void main() { vec4 v = inverse(projectionMatrix) * vec4(position.xy, 1., 1.); vRay = transpose(mat3(viewMatrix)) * (v.xyz / v.w); gl_Position = vec4(position.xy, .9999, 1.); }';

/* 방울 하나를 화면을 보는 네모로 세웁니다. at은 가운데, r은 반지름, long은 줄기의 길이 */
const STAND = /* glsl */`
  uniform float uPixel, uFocus, uWobble, uFade, uGone;
  out vec2 vQ; flat out vec4 vIs; flat out vec2 vAim; flat out float vShow;
  void stand(vec3 at, float r, float long1, float show, float lift) {
    vec4 v = viewMatrix * vec4(at, 1.);
    float z = -v.z, blur = ${APERTURE.toFixed(2)} * abs(z - uFocus) / uFocus, edge = max(blur, z * uPixel * .75), R = r + edge, h = long1 * .5;
    vec2 size = vec2(R * (1. + uWobble), R * (1. - uWobble) + h);
    vQ = position.xy * vec2(R, R + h) / r;                       // 반지름을 1로 본 자리
    vIs = vec4(h / r, edge / r, z * uPixel / r, long1 / (long1 + 2. * r));
    vec3 d = at - cameraPosition;
    vAim = vec2(atan(d.x, -d.z), asin(clamp(d.y / length(d), -1., 1.))) * 57.29578;
    vShow = show * uFade * smoothstep(3.5, 7., z);
    v.xy += position.xy * size;
    v.z += lift;
    gl_Position = vShow > .003 ? projectionMatrix * v : vec4(2., 2., 2., 1.);
  }`;
const DROP = /* glsl */`
  precision highp float;
  in vec2 vQ; flat in vec4 vIs; flat in vec2 vAim; flat in float vShow;
  out vec4 color;
  uniform vec3 uFlash;
  ${SEOUL}${LENS}
  void main() {
    float h = vIs.x, soft = vIs.y, line = vIs.w;
    vec2 q = vec2(vQ.x, sign(vQ.y) * max(abs(vQ.y) - h, 0.));
    float d = length(q);
    // 흐려진 만큼 넓게 번지고, 번진 만큼 옅어집니다
    float R = 1. + soft, thin = min(1., 1.35 / (R * R) + .02), cover = soft < .35 ? 1. - smoothstep(1. - soft, R, d) : (1. - smoothstep(max(R - 1.6, 0.) , R, d)) * thin;
    // 움직이는 동안에는 그 원이 줄기를 따라 쓸고 간 자국이라, 가운데가 짙고 양옆으로 갈수록 옅습니다
    float w = sqrt(max(R * R - vQ.x * vQ.x, 0.)), to = max(h, .01), sweep = clamp((min(vQ.y + w, to) - max(vQ.y - w, -to)) / (2. * min(to, R)), 0., 1.);
    cover = mix(cover, sweep * (soft < .35 ? 1. : thin), smoothstep(.3, .8, line));
    if (cover < .004) discard;
    float e = min(d / (1. + soft * .6), .995), up = sqrt(1. - e * e);
    vec3 c;
    if (line > .8) {                                                      // 줄기로 보일 만큼 빠를 때는 색만 읽습니다. 화면에 가장 많이 깔리는 것이라 가볍게 둡니다
      float x = q.x / R;
      c = lens(vec2(vAim.x * ZOOM - x * 14., 1.), 6.) * 1.7 + vec3(.9, .92, 1.) * exp(-x * x * 9.) * .16 + uFlash * .5;
      c += (x < 0. ? vec3(1., .56, .24) : vec3(.34, .56, 1.)) * x * x * .3;
    } else {
      float dull = smoothstep(.3, 1.3, soft);                              // 초점에서 멀면 속은 사라지고 고른 원만 남습니다
      vec2 n = d > 1e-3 ? q / d * e * (1. - dull) : vec2(0.);
      // 구슬을 지난 빛: 뒤의 도시가 상하좌우로 뒤집힙니다
      float bend = 13. + 19. * e * e, lod = clamp(log2(bend * 21. * vIs.z * ZOOM) + line * 2.5 + dull * 3., 0., 7.);
      c = lens(vec2(vAim.x, 0.) * ZOOM - n * bend * .8 + vec2(0., 1.), lod) * mix(2.6, 1.6, line) * mix(smoothstep(1.04, .62, e), .8, dull);
      // 등 뒤의 조명이 양옆 테두리에 맺힙니다. 왼쪽은 도시의 주황, 오른쪽은 다리의 파랑
      float rim = pow(e, 5.) * (1. - dull), f = .03 + .97 * pow(1. - up, 4.) * (1. - dull);
      c += (vec3(1., .56, .24) * smoothstep(.1, .95, -n.x + n.y * .25) + vec3(.34, .56, 1.) * smoothstep(.1, .95, n.x + n.y * .25)) * rim * mix(.85, .5, line);
      c += lens(vec2(vAim.x * ZOOM + n.x * 40., 2.), 5.) * f * 2.;
      // 위쪽 왼편의 반짝임과, 모인 빛이 맺히는 아래쪽 오른편
      vec2 s = n - vec2(-.4, .5), g = n - vec2(.34, -.52);
      c += vec3(1., .97, .92) * (exp(-dot(s, s) * 80.) * 2.4 + exp(-dot(g, g) * 12.) * .3) * (1. - line * .8) * (1. - dull) + vec3(1., .9, .82) * dull * .16;
      c += vec3(.9, .92, 1.) * line * exp(-n.x * n.x * 9.) * .16;            // 줄기의 심
      c += uFlash * (f + .15) * 3.;
    }
    float bead = 1. + line * .2 * sin(vQ.y / max(h, 1.) * (4. + 3. * sin(vAim.x * 71.)) + vAim.x * 9.);   // 떨리며 떨어지는 방울은 줄기가 굵어졌다 가늘어집니다
    float a = cover * mix(.95, .5 * bead * (1. - smoothstep(.4, 1., abs(vQ.y) / (h + R))), smoothstep(.0, .75, line)) * vShow;
    color = vec4(develop(c) * a, a * mix(1., .6, line));
  }`;
const PREMUL = { depthWrite: false, transparent: true, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor };
const spin = (yaw, pitch = 0, roll = 0) => new T.Quaternion().setFromEuler(new T.Euler(pitch * RAD, yaw * RAD, roll * RAD, 'YXZ'));

/** 이어버드의 겉면에서 고르게 뽑은 점들. pose로 놓았을 때 ok(세상에서의 방향)인 면만 */
function dots(mesh, pose, many, ok, rnd) {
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

export class Rain {
  constructor(stage, pods) {
    Object.assign(this, { stage, pods });
    this.group = new T.Group();
    this.clock = 0;                 // 비의 시계
    this.rate = 1;                  // 그 빠르기
    this.wet = 0;
    this.drop = 0;                  // 노래가 시작되어 멈춘 비가 떨어지기 시작한 뒤 흐른 시간
    const u = this.u = {
      uLens: { value: null }, uTown: { value: null }, uSmear: { value: null }, uFade: { value: 1 }, uGone: { value: 0 }, uOpen: { value: new T.Vector2() }, uFlash: { value: new T.Vector3() },
      uPixel: { value: 0.001 }, uFocus: { value: 16 }, uWobble: { value: 0 }, uClock: { value: 0 }, uLong: { value: 0 }, uFall: { value: 0 }, uMid: { value: new T.Vector3(0, 5, 0) }, uPod: { value: [new T.Matrix4(), new T.Matrix4()] }, uWet: { value: 0 },
    };
    const mesh = (g, vertexShader, fragmentShader, more, order) => { const m = new T.Mesh(g, new T.ShaderMaterial({ glslVersion: '300 es', uniforms: u, vertexShader, fragmentShader, ...more })); m.frustumCulled = false; m.renderOrder = order; this.group.add(m); return m; };
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    mesh(g, VIEW, BACK, { depthTest: false, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor }, -3);
    this.cars = new Traffic(34, 0.62);
    this.cars.mesh.renderOrder = -2;
    this.group.add(this.cars.mesh);

    let seed = 77;
    const rnd = () => { seed = (seed * 48271) % 2147483647; return seed / 2147483647; };
    const quads = (many, attributes) => {
      const q = new T.InstancedBufferGeometry();
      q.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
      q.setIndex([0, 1, 2, 0, 2, 3]);
      for (const k in attributes) q.setAttribute(k, new T.InstancedBufferAttribute(new Float32Array(attributes[k]), attributes[k].length / many));
      q.instanceCount = many;
      return q;
    };
    mesh(quads(MANY, { aDrop: Array.from({ length: MANY * 4 }, rnd) }), /* glsl */`
      in vec4 aDrop;
      uniform float uClock, uLong, uFall; uniform vec3 uMid;
      ${STAND}
      void main() {
        float s = aDrop.w, r = .045 + .10 * s * s * s + .13 * smoothstep(.93, 1., s), v = .8 + .4 * s;
        vec3 p = aDrop.xyz;
        p.y = fract(p.y - uClock * v);
        float ends = smoothstep(0., .06, p.y) * smoothstep(1., .94, p.y);
        p = (p - .5) * vec3(${BOX.map((b) => b.toFixed(1)).join()}) + uMid;
        p.y -= uFall * v;
        stand(p, r, uLong * v, ends * step(0., p.y), 0.);
      }`, DROP, PREMUL, 6);

    // 이어버드에 맺힌 물방울과, 부딪혀 튀는 물
    const [L, Rr] = [pods.left.children[0].children[0], pods.right.children[0].children[0]];
    const sides = [[L, HOVER], [Rr, new T.Quaternion(HOVER.x, HOVER.y, HOVER.z, HOVER.w)]];
    const bead = [[], [], []];
    const jet = [[], [], [], []];
    sides.forEach(([m, pose], side) => {
      for (const [p, n] of dots(m, pose, 150, (v) => v.y > -0.35, rnd)) { bead[0].push(...p.toArray()); bead[1].push(...n.toArray()); bead[2].push(side, rnd(), rnd()); }
      for (const [p, n] of dots(m, pose, 13, (v) => v.y > 0.62, rnd)) {
        const phase = rnd();
        const [e1, e2] = [new T.Vector3(1, 0, 0), new T.Vector3()];
        e2.crossVectors(n, e1).normalize(); e1.crossVectors(e2, n);
        for (let i = 0; i < 9; i++) { const a = ((i + rnd() * 0.5) / 9) * 2 * Math.PI; const out = 0.55 + 0.35 * rnd(); const d = n.clone().addScaledVector(e1, Math.cos(a) * out).addScaledVector(e2, Math.sin(a) * out); jet[0].push(...p.toArray()); jet[1].push(...d.toArray()); jet[2].push(side, phase, rnd()); }
      }
    });
    const pod = 'uniform mat4 uPod[2]; uniform float uClock, uWet;';
    mesh(quads(300, { aAt: bead[0], aUp: bead[1], aIs: bead[2] }), /* glsl */`
      in vec3 aAt, aUp, aIs;
      ${pod}${STAND}
      void main() {
        mat4 m = uPod[int(aIs.x + .5)];
        vec3 p = (m * vec4(aAt, 1.)).xyz, n = normalize(mat3(m) * aUp);
        float r = (.018 + .05 * aIs.y * aIs.y * aIs.y) * smoothstep(aIs.z, aIs.z + .12, uWet * 1.12), face = dot(n, normalize(cameraPosition - p));
        stand(p + n * r * .3, max(r, .0005), 0., step(.002, r) * smoothstep(.0, .22, face), r * .9);
      }`, DROP, PREMUL, 4);
    mesh(quads(234, { aAt: jet[0], aTo: jet[1], aIs: jet[2] }), /* glsl */`
      in vec3 aAt, aTo, aIs;
      ${pod}${STAND}
      void main() {
        mat4 m = uPod[int(aIs.x + .5)];
        float t = fract(uClock * 1.9 + aIs.y) * 1.7, k = aIs.z;                     // 한 번 튀고 잠깐 쉬기를 되풀이합니다
        vec3 p = (m * vec4(aAt, 1.)).xyz, v = normalize(mat3(m) * aTo) * (2.1 + 1.5 * k);
        p += v * t - vec3(0., 3.4 * t * t, 0.);
        stand(p, .026 + .046 * k * k, 0., step(t, 1.) * smoothstep(0., .06, t) * smoothstep(1., .7, t) * step(.4, uWet), .02);
      }`, DROP, PREMUL, 5);
    this.group.visible = false;
  }
  get textures() { return [this.u.uLens.value]; }
  async load() {
    const t = await town('seoul-lens', true);
    this.u.uLens.value = this.u.uTown.value = this.u.uSmear.value = t;
    return this;
  }
  size(w, h) { this.cars.u.uSize.value.set(w, h); this.tall = h; }

  /** 도시 구간의 길. 비 속으로 다가가면 이어버드가 내려앉고, 고요에서는 멈춘 물방울 사이를 돌아 나옵니다 */
  keys(at) {
    this.at = at;
    const { cutTo, T0, K, S0, H, n } = at;
    const ear = n ? 1.95 : 3.4;
    const Y = 6;
    const lens = { fov: 32, cx: 0.5, cy: 0.5, x: 0, z: 0, y: Y, w: n ? 7.6 : 14.6, h: 9.8 };
    const fall = [[cutTo + 0.5, { x: -ear, y: Y + 13, z: n ? 0.6 : 1.5 }], [T0 + 0.8 * H, {}], [T0 + 1.95 * H, { y: Y - 0.1 }], [K + 0.1 * H, {}], [S0 - 0.2 * H, { y: Y }]];
    const turn = (side) => { const pose = side < 0 ? HOVER : mirror(HOVER); const from = spin(side * 120, 24, side * -20).multiply(pose); return [[cutTo + 0.5, from], [T0 + 0.8 * H, from.clone()], [T0 + 2.05 * H, pose.clone()], [K + 0.1 * H, pose.clone()], [S0 + 0.04 * H, spin(20 + side * -9, 3).multiply(pose)]]; };
    return {
      eye: [
        [cutTo + 0.5, { ...lens, az: -46, el: -9, w: n ? 5 : 9, h: 6.4 }], [T0 + 0.6 * H, { az: -36, el: -5, w: n ? 5.6 : 10.4, h: 7.2 }], [T0 + 1.6 * H, { ...lens, az: -14, el: 2 }],
        [K - 0.05 * H, { az: -8, el: 3 }], [K + 0.12 * H, {}], [K + 1.05 * H, { az: 22, el: 9, w: n ? 7.2 : 13.4, h: 9 }], [S0 + 0.02 * H, { az: 34, el: 6 }],
      ],
      left: fall, right: fall.map(([s, k]) => [s, 'x' in k ? { ...k, x: ear, z: -k.z } : k]), leftTurn: turn(-1), rightTurn: turn(1),
      lamp: [[S0 + 0.1 * H, 0], [S0 + 0.45 * H, 1]],
      lights: [[T0 + 0.6 * H, 'off'], [T0 + 1.2 * H, 'rain'], [S0 + 0.04 * H, 'rain'], [S0 + 0.3 * H, 'still']],
      rooms: { rain: {
        follow: 1, air: 0.5, sky: [0.006, 0.007, 0.012], even: [0.012, 0.009, 0.01], earth: [0.008, 0.007, 0.01],
        panels: [{ az: 172, el: 40, w: 0.9, h: 0.3, soft: 0.12, light: 3.6, color: [0.72, 0.84, 1], wash: 0.6 }, { az: -116, el: 8, w: 0.26, h: 1.4, soft: 0.06, light: 8, color: [1, 0.6, 0.28], wash: 0.7 }, { az: 118, el: 6, w: 0.2, h: 1.4, soft: 0.06, light: 8, color: [0.42, 0.62, 1], wash: 0.7 }, { az: -34, el: 38, w: 0.5, h: 0.5, soft: 0.14, light: 1.7, color: [1, 0.93, 0.84] }],
      } },
    };
  }

  /** still: 고요가 시작된 뒤 흐른 시간 (초). 나머지는 강물과 같습니다 */
  step(dt, { s = 1e7, loud = 0.5, still = 0, fade = 1, open = 0, back = false, gone = 0, siren = [0, 0, 0] } = {}) {
    const { u } = this;
    const { left, right } = this.pods;
    const falling = open > 0 && !back;
    // 시계는 1.1초에 걸쳐 멎습니다. 멎기 직전에는 거꾸로 아주 조금 되감깁니다
    this.rate = falling ? 1 : lerp(1, 0.0016, smooth(span(still, 0, 1.1))) - 0.045 * Math.sin(Math.PI * span(still, 0.92, 1.5));
    this.clock += dt * this.rate * (0.92 + 0.3 * loud) * 9.4;                 // 네모난 공간을 1초에 아홉 번 남짓 지나갑니다
    u.uClock.value = this.clock % 1000;
    u.uLong.value = Math.max(0, this.rate) * 3.6;
    u.uWobble.value = still > 0.8 ? 0.17 * Math.exp(-(still - 0.8) * 2.4) * Math.sin((still - 0.8) * 17) : 0;
    u.uFade.value = fade;
    u.uOpen.value.set(open, back ? 1 : 0);
    u.uGone.value = gone;
    this.drop = falling ? this.drop + dt : 0;
    u.uFall.value = 30 * this.drop * this.drop;                                // 첫 박자에 멈춰 있던 비가 한꺼번에 떨어집니다
    const [x, hue, power] = siren;
    this.cars.u.uClock.value += dt;
    this.cars.u.uOn.value = fade * (1 - gone);
    this.cars.u.uSiren.value.set(0.573 + x * 0.0075, hue, power, 0);
    u.uFlash.value.set(...(hue > 0.5 ? [1, 0.06, 0.05] : [0.08, 0.22, 1])).multiplyScalar(power * 0.035);
    const { at } = this;
    this.wet = at ? smooth(span(s, at.T0 + 1.35 * at.H, at.T0 + 2.4 * at.H)) : 1;
    u.uWet.value = this.wet;
    [left, right].forEach((b, i) => u.uPod.value[i].copy(b.children[0].children[0].matrixWorld));
  }
  render(gl, cam) {
    const { u, stage: { view: v } } = this;
    u.uPixel.value = (2 * Math.tan((cam.fov * RAD) / 2)) / this.tall;
    u.uFocus.value = Math.max(3, Math.hypot(v.x - v.tx, v.y - v.ty, v.z - v.tz) - 0.9);
    u.uMid.value.set(0, 6 + 1.5, 0);
  }
}
