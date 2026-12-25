/* =====================================================================
   공중에 멈춘 비. 소리는 쏟아지는 비가 되고, 고요는 멈춘 시간이 됩니다.

   비에는 저마다의 시계가 하나 있습니다. 고요가 시작되면 그 시계가 느려지다 멎고, 줄기로 보이던 비가 물방울로 돌아옵니다.
   떨어지는 동안 줄기의 길이는 빠르기에 셔터가 열려 있던 시간을 곱한 만큼이라, 느려지면 저절로 짧아져 둥글어집니다.
   물방울은 네모 한 장에 식으로 그린 구슬입니다. 뒤의 도시가 뒤집혀 비치고, 초점에서 멀수록 조리개만큼 흐려집니다.
   이어버드에 닿은 방울은 왕관처럼 터집니다(js/splash.js). 그것도 같은 시계를 보므로, 멈추면 터지던 모양 그대로 허공에 걸립니다.
   ===================================================================== */
import { T, RAD, clamp, lerp, sip, smooth, span, track } from './stage.js';
import { HOVER, mirror } from './pods.js';
import { SEOUL, Traffic, town } from './seoul.js';
import { FALL as SPEED, LEAD, LENS, STAND, DROP, PREMUL, Splash, bloom, pick, quads } from './splash.js';
import { FILM, Puddle } from './puddle.js';
import { Wet, dots } from './wet.js';
import { Drip } from './drip.js';

const MANY = 2100;                  // 비
const BOX = [34, 17, 34];           // 비가 내리는 네모난 공간 (cm). 카메라 앞을 따라다니고, 한쪽으로 빠져나간 방울은 맞은편에서 다시 들어옵니다
/* 이어버드 한 쪽에 빗방울이 떨어지는 차례. 차례마다 무작위로 늦어지고, 닿는 자리와 굵기도 무작위입니다 */
const TURNS = 8;
const ROUND = 2.7;                  // 한 차례의 길이 (비의 시계)
const LATE = 0.45;                  // 그 가운데 늦어질 수 있는 동안
const STEPS = 60;                   // 방울의 빠르기를 나눈 단계. 지나온 길을 되풀이되는 길이로 접어 두려고 씁니다
const DOTS = 6.5e5;                   // 뒤의 도시와 바닥을 그리는 화소의 수. 거의 다 초점에서 벗어나 있어, 큰 화면에서는 성기게 그려 늘려도 달라 보이지 않습니다

const BACK = /* glsl */`
  precision highp float;
  in vec3 vRay;
  out vec4 color;
  uniform float uFade, uGone; uniform vec2 uOpen; uniform vec3 uFlash;
  ${SEOUL}${LENS}${FILM}
  void main() {
    vec3 d = normalize(vRay);
    float keep = 1. - uGone;
    vec3 c;
    if (d.y >= 0.) { vec2 a = where(d) * ZOOM; c = lens(a, 0.) * .82 + uFlash * exp(-a.y * .12); }
    else {
      float t = cameraPosition.y / max(-d.y, 1e-4);
      vec2 p = cameraPosition.xz + d.xz * t;
      c = puddle(d, p, t) + uFlash * exp(d.y * 9.) * .7;
      if (d.y > -.06) c = mix(c, lens(where(d) * ZOOM, 0.) * .82, smoothstep(-.06, -.008, d.y));          // 수평선도 초점에서 벗어나 있어 부드럽게 번집니다
      if (uOpen.x > 0.) { float w = .5 + uOpen.x * .03; keep = smoothstep(uOpen.x - w, uOpen.x + w, length(p)); keep = uOpen.y > .5 ? max(1. - keep, 1. - uGone) : keep * (1. - uGone); }
    }
    color = vec4(max(develop(c * uFade) + grain(gl_FragCoord.xy) / 255., 0.), 1.) * keep;
  }`;
const COPY = /* glsl */`
  precision highp float;
  uniform sampler2D uSky; uniform vec2 uSize;
  out vec4 color;
  float grain(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))) - .5; }
  void main() { color = texture(uSky, gl_FragCoord.xy / uSize); color.rgb = max(color.rgb + grain(gl_FragCoord.xy) / 255. * color.a, 0.); }`;
const VIEW = 'out vec3 vRay; void main() { vec4 v = inverse(projectionMatrix) * vec4(position.xy, 1., 1.); vRay = transpose(mat3(viewMatrix)) * (v.xyz / v.w); gl_Position = vec4(position.xy, .9999, 1.); }';

const spin = (yaw, pitch = 0, roll = 0) => new T.Quaternion().setFromEuler(new T.Euler(pitch * RAD, yaw * RAD, roll * RAD, 'YXZ'));

/** 점 p 둘레의 면이 굽은 정도. 방향마다 다르게 굽으므로 대칭 행렬 하나로 적습니다: 면을 따라 v만큼 간 자리는 v·Kv의 절반만큼 내려앉아 있습니다 */
function curve(p, n, skin) {
  const x = new T.Vector3().crossVectors(n, Math.abs(n.x) > 0.8 ? new T.Vector3(0, 0, 1) : new T.Vector3(1, 0, 0)).normalize();
  const y = new T.Vector3().crossVectors(n, x);
  const v = new T.Vector3();
  const [A, B] = [new Array(9).fill(0), [0, 0, 0]];
  for (const [q] of skin) {
    const d = v.copy(q).sub(p).lengthSq();
    if (d < 0.004 || d > 0.14) continue;
    const [a, b, h] = [v.dot(x), v.dot(y), -v.dot(n)];
    const row = [(a * a) / 2 / d, (a * b) / d, (b * b) / 2 / d];                // 가까운 점일수록 무겁게 재는 최소제곱
    for (let i = 0; i < 3; i++) { B[i] += (row[i] * h) / d; for (let j = 0; j < 3; j++) A[i * 3 + j] += row[i] * row[j]; }
  }
  const [a, b, c] = new T.Vector3(...B).applyMatrix3(new T.Matrix3().set(...A).invert()).toArray().map((k) => clamp(k, -1, 3));
  const mix = (i, j) => a * x.getComponent(i) * x.getComponent(j) + b * (x.getComponent(i) * y.getComponent(j) + y.getComponent(i) * x.getComponent(j)) + c * y.getComponent(i) * y.getComponent(j);
  return new T.Matrix3().set(mix(0, 0), mix(0, 1), mix(0, 2), mix(1, 0), mix(1, 1), mix(1, 2), mix(2, 0), mix(2, 1), mix(2, 2));
}
/** 비를 맞는 자리. 위에서 내려다보아 가리지 않은 면에서 고르게 뽑고, 옆으로 나누어 한꺼번에 떨어지는 방울들이 서로 떨어진 곳에 닿게 합니다 */
function* targets(mesh, pose, rnd) {
  const P = mesh.geometry.getAttribute('position');
  const v = new T.Vector3();
  const cell = (q) => Math.floor(q.x * 14) * 4096 + Math.floor(q.z * 14);
  const roof = new Map();
  for (let i = 0; i < P.count; i++) { if (!(i & 1023)) yield; v.fromBufferAttribute(P, i).applyQuaternion(pose); const k = cell(v); roof.set(k, Math.max(roof.get(k) ?? -9, v.y)); }
  const skin = yield* dots(mesh, pose, 1500, () => true, rnd);
  const list = (yield* dots(mesh, pose, 320, (n) => n.y > 0.6, rnd)).filter(([p]) => { v.copy(p).applyQuaternion(pose); return v.y > 0.1 && v.y > roof.get(cell(v)) - 0.12; });
  const across = ([p]) => v.copy(p).applyQuaternion(pose).x;
  list.sort((a, b) => across(a) - across(b));
  const spots = [];
  for (const [p, n] of list) { yield; spots.push({ p, n, curve: curve(p, n, skin) }); }
  return Array.from({ length: TURNS }, (_, i) => spots.slice(Math.floor((i * spots.length) / TURNS), Math.floor(((i + 1) * spots.length) / TURNS)));
}
const [AT, UP, E1, E2, BACK3, TMP] = [new T.Vector3(), new T.Vector3(), new T.Vector3(), new T.Vector3(), new T.Matrix3(), new T.Vector3()];

export class Rain {
  constructor(stage, pods) {
    Object.assign(this, { stage, pods });
    this.group = new T.Group();
    this.clock = 0;                 // 비의 시계
    this.air = 0;                   // 바람의 시계
    this.rate = 1;                  // 그 빠르기
    this.wet = 0;
    this.near = 0.2;                // 초점을 얼마나 앞으로 당기는지 (cm)
    this.both = this.words = this.since = 0;
    this.drop = 0;                  // 노래가 시작되어 멈춘 비가 떨어지기 시작한 뒤 흐른 시간
    this.slip = [0, 0];             // 이어버드마다 비의 시계보다 얼마나 앞서 가는지
    const u = this.u = {
      uLens: { value: null }, uTown: { value: null }, uSmear: { value: null }, uFade: { value: 1 }, uGone: { value: 0 }, uOpen: { value: new T.Vector2() }, uFlash: { value: new T.Vector3() },
      uPixel: { value: 0.001 }, uFocus: { value: 16 }, uWobble: { value: 0 }, uIris: { value: 0.2 }, uShut: { value: 0 }, uRun: { value: new T.Vector3(0, -SPEED, 0) }, uWay: { value: new T.Vector3() }, uFilm: { value: null }, uAhead: { value: new T.Vector3(0, 0, -1) }, uBall: { value: pods.balls }, uClock: { value: 0 }, uFall: { value: 0 }, uMid: { value: new T.Vector3(0, 5, 0) }, uPod: { value: [new T.Matrix4(), new T.Matrix4()] }, uWet: { value: 0 },
    };
    const mesh = (g, vertexShader, fragmentShader, more, order) => { const m = new T.Mesh(g, new T.ShaderMaterial({ glslVersion: '300 es', uniforms: u, vertexShader, fragmentShader, ...more })); m.frustumCulled = false; m.renderOrder = order; this.group.add(m); return m; };
    // 뒤의 도시와 젖은 바닥은 따로 한 장에 그린 다음 화면에 폅니다
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    this.sky = new T.Scene();
    this.seen = new T.WebGLRenderTarget(4, 4, { depthBuffer: false });
    this.back = { ...u, uPixel: { value: 0.001 }, uFade: { value: 1 } };
    this.sky.add(mesh(g, VIEW, BACK, { uniforms: this.back, depthTest: false, depthWrite: false, blending: T.NoBlending }, -3));
    this.cars = new Traffic(34, 0.62);
    this.cars.mesh.renderOrder = -2;
    this.sky.add(this.cars.mesh);
    this.copy = { uSky: { value: this.seen.texture }, uSize: { value: new T.Vector2(1, 1) } };
    mesh(g, 'void main() { gl_Position = vec4(position.xy, .9999, 1.); }', COPY, { uniforms: this.copy, depthTest: false, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor }, -3);

    let seed = 77;
    const rnd = () => { seed = (seed * 48271) % 2147483647; return seed / 2147483647; };
    // 비. 잔 방울이 훨씬 많고, 잔 것일수록 천천히 떨어집니다. 이어버드 밑으로는 떨어지지 않습니다
    mesh(quads(MANY, { aDrop: Array.from({ length: MANY * 4 }, rnd) }), /* glsl */`
      in vec4 aDrop;
      uniform float uFall, uShut, uClock; uniform vec3 uMid, uRun, uWay; uniform vec4 uBall[8];
      const vec3 BOX = vec3(${BOX.map((b) => b.toFixed(1)).join()});
      ${STAND}
      void main() {
        float s = aDrop.w, r = .018 - .0135 * log(1. - s * .98), v = floor(mix(${STEPS * 0.55}., ${STEPS * 1.05}., smoothstep(0., .8, s))) / ${STEPS}.;
        vec3 p = mod(aDrop.xyz * BOX + uWay * v - uMid + BOX * .5, BOX) - BOX * .5 + uMid, far = abs(p - uMid) / BOX * 2.;
        float show = smoothstep(1., .9, max(far.x, far.z)) * smoothstep(BOX.y, BOX.y - 1., p.y);
        for (int i = 0; i < 6; i++) { vec3 d = p - uBall[i].xyz; d.xz -= uRun.xz / uRun.y * d.y; if (d.y < uBall[i].w * .4 && dot(d.xz, d.xz) < uBall[i].w * uBall[i].w) show = 0.; }
        p.y -= uFall * v;
        stand(p, r, uRun * v * uShut, r * (.8 + 1.6 * sin(uClock * (11. - 80. * r) + aDrop.x * 40.)), show * step(0., p.y), 0.);
      }`, DROP, PREMUL, 6);

    this.rnd = rnd;
    this.group.visible = false;
  }
  /** 부딪혀 터지는 물. 이어버드의 겉면을 재어 물이 닿고 맺히고 흐를 자리를 정합니다. 오래 걸려서 조금씩 나누어 합니다 */
  *water() {
    const { pods, u, rnd } = this;
    const [left, right] = [pods.left, pods.right].map((b) => b.children[0].children[0]);
    this.spots = yield* targets(left, HOVER, rnd);
    yield;
    this.burst = new Splash({ ...pods.rig.uniforms, ...u }, TURNS * 2 + 2);
    this.drip = yield* Drip.make(this.burst.u, left, HOVER, rnd);
    this.skin = yield* Wet.make(this.burst.u, TURNS * 2 + 2, [[left, HOVER], [right, HOVER]], rnd, (p, room) => this.drip.near(p, room));
    yield;
    [...this.burst.meshes, ...this.skin.meshes, ...this.drip.meshes].forEach((m) => this.group.add(m));
    this.floor = new Puddle(u, pods.rig.uniforms);
    this.floor.crowns.meshes.forEach((m) => { m.renderOrder -= 4; this.group.add(m); });
  }
  get textures() { return [this.u.uLens.value]; }
  async load(hurry) {
    const t = await town('seoul-lens', true);
    this.u.uLens.value = this.u.uTown.value = this.u.uSmear.value = t;
    await sip(this.water(), hurry ? 40 : 3);
    return this;
  }
  size(w, h) {
    this.cars.u.uSize.value.set(w, h);
    this.copy.uSize.value.set(w, h);
    this.tall = h;
    this.sparse = Math.max(1, Math.sqrt((w * h) / DOTS));                      // 화면의 화소 몇 개가 한 칸인지
    this.seen.setSize(Math.ceil(w / this.sparse), Math.ceil(h / this.sparse));
  }
  /** 그리는 것 모두: 무엇을, 어느 카메라로, 어디에 (null이면 화면) */
  get shots() { const { floor, stage: { cam } } = this; return [[floor.scene, floor.cam, floor.map], [this.sky, cam, this.seen], [this.group, cam, null]]; }

  /** 도시 구간의 길. 비 속으로 다가가면 이어버드가 내려앉고, 고요에서는 멈춘 물방울 사이를 돌아 나옵니다 */
  keys(at) {
    this.at = at;
    const { cutTo, T0, K, S0, H, n } = at;
    const ear = n ? 1.95 : 3.4;
    const Y = 6;
    const lens = { fov: 32, cx: 0.5, cy: 0.5, x: 0, z: 0, y: Y, w: n ? 7.6 : 14.6, h: 9.8 };
    const close = { ...lens, x: -ear + 0.35, y: Y + 0.75, z: n ? 0.6 : 1.5, w: n ? 4.1 : 6.4, h: 4.3 };        // 왼쪽 이어버드 곁
    const fall = [[cutTo + 0.5, { x: -ear, y: Y + 13, z: n ? 0.6 : 1.5 }], [T0 + 0.5 * H, {}], [T0 + 1.3 * H, { y: Y - 0.1 }], [K + 0.1 * H, {}], [S0 - 0.2 * H, { y: Y }]];
    const turn = (side) => { const pose = side < 0 ? HOVER : mirror(HOVER); const from = spin(side * 120, 24, side * -20).multiply(pose); return [[cutTo + 0.5, from], [T0 + 0.5 * H, from.clone()], [T0 + 1.3 * H, pose.clone()], [K + 0.1 * H, pose.clone()], [S0 + 0.04 * H, spin(20 + side * -9, 3).multiply(pose)]]; };
    // 시간의 빠르기. 거리에서도 방울 하나하나를 눈으로 좇을 수 있을 만큼이고, 이어버드 곁에서는 터지는 모양이 보일 만큼 더 느려졌다가, 고요 직전에 다시 쏟아집니다
    this.tempo = [[T0 + 0.7 * H, 2.1], [T0 + 1.25 * H, 0.6], [T0 + 1.95 * H, 0.6], [K - 0.35 * H, 2.4], [1e7, 2.4]];
    return {
      eye: [
        [cutTo + 0.5, { ...lens, az: -34, el: 6, y: 1.15, w: n ? 5.4 : 10.4, h: 6.6 }], [T0 + 0.7 * H, { az: -40, el: 5, y: 1.3, w: n ? 5 : 9.4, h: 6 }],
        [T0 + 1.3 * H, { ...close, az: -46, el: 9 }], [T0 + 1.95 * H, { ...close, az: -14, el: 13 }], [K - 0.3 * H, { ...lens, az: -10, el: 3 }],
        [K - 0.05 * H, { az: -8, el: 3 }], [K + 0.12 * H, {}], [K + 1.05 * H, { az: 22, el: 9, w: n ? 7.2 : 13.4, h: 9 }], [S0 + 0.02 * H, { az: 34, el: 6 }],
      ],
      left: fall, right: fall.map(([s, k]) => [s, 'x' in k ? { ...k, x: ear, z: -k.z } : k]), leftTurn: turn(-1), rightTurn: turn(1),
      lamp: [[S0 + 0.1 * H, 0], [S0 + 0.45 * H, 1]],
      lights: [[T0 + 0.05 * H, 'rain'], [S0 + 0.04 * H, 'rain'], [S0 + 0.3 * H, 'still']],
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
    const { at } = this;
    const before = this.clock;
    this.drop = falling ? this.drop + dt : 0;
    if (!falling) this.since = this.clock;
    this.run(dt, still, falling ? 2.4 : at ? track(this.tempo, s) : 1, falling);
    u.uClock.value = this.clock % 1000;
    // 바람은 천천히 바뀌고, 지나온 길만큼 비를 옮깁니다
    const [t, w] = [(this.air += dt * Math.min(1, Math.max(0, this.rate))), u.uRun.value];
    w.set(SPEED * (0.075 + 0.045 * Math.sin(t * 0.31) + 0.03 * Math.sin(t * 0.83 + 1)), -SPEED, SPEED * 0.05 * Math.sin(t * 0.23 + 2));
    ['x', 'y', 'z'].forEach((k, i) => { u.uWay.value[k] = (u.uWay.value[k] + w[k] * (this.clock - before)) % (STEPS * BOX[i]); });
    u.uShut.value = Math.max(0, this.rate) * 0.015;
    u.uIris.value = lerp(0.12, 0.06, smooth(span(this.rate, 0.4, 3)));
    u.uWobble.value = still > 0.8 ? 0.17 * Math.exp(-(still - 0.8) * 2.4) * Math.sin((still - 0.8) * 17) : 0;
    this.back.uFade.value = fade;
    u.uFade.value = fade * (back ? 1 - gone : 1 - smooth(span(this.drop, 0.55, 1.2)));      // 물은 도시보다 먼저 사라지고, 돌아올 때는 도시와 함께 돌아옵니다
    u.uOpen.value.set(open, back ? 1 : 0);
    u.uGone.value = gone;
    u.uFall.value = 30 * this.drop * this.drop;                                // 첫 박자에 시간이 풀려, 멈춰 있던 비가 한꺼번에 떨어지고 터지던 왕관은 마저 터집니다
    const [x, hue, power] = siren;
    this.cars.u.uClock.value += dt;
    this.cars.u.uOn.value = fade * (1 - gone);
    this.cars.u.uSiren.value.set(0.573 + x * 0.0075, hue, power, 0);
    u.uFlash.value.set(...(hue > 0.5 ? [1, 0.06, 0.05] : [0.08, 0.22, 1])).multiplyScalar(power * 0.035);
    this.wet = at ? smooth(span(s, at.T0 + 0.9 * at.H, at.T0 + 1.9 * at.H)) : 1;
    u.uWet.value = this.wet;
    this.both = at ? smooth(span(s, at.T0 + 2 * at.H, at.K - 0.3 * at.H)) : 0.2;             // 두 쪽을 함께 보는 정도. 물러나서 볼 때는 앞쪽 것에 초점을 맞추고, 왕관도 그만큼 크게 튑니다
    this.near = 0.9 * this.both;
    this.words = at ? 1 - smooth(span(s, at.T0 + 0.3 * at.H, at.T0 + 0.5 * at.H)) : 0;       // 거리의 글이 바닥 위에 떠 있는 동안
    [left, right].forEach((b, i) => u.uPod.value[i].copy(b.children[0].children[0].matrixWorld));
    this.hit();
  }
  /** 이어버드 side에 k째 차례로 떨어지는 방울. 몇 번째 방울인지와, clock일 때 닿은 지 얼마나 되었는지 (비의 시계) */
  turn(clock, side, k) {
    const q = (clock + k * (ROUND / TURNS) + side * 0.17) / ROUND;
    const n = Math.floor(q);
    return [n, (q - n) * ROUND - LEAD - LATE * pick(n + side * 31, k + 17)];
  }
  /** 그 방울의 지름 (cm). 빗방울의 굵기는 로그 정규 분포를 따릅니다: 잔 것이 많고 굵은 것은 드뭅니다 */
  wide(n, side, k) {
    const bell = Math.sqrt(-2 * Math.log(1 - pick(n + 5, k + side * 9))) * Math.cos(2 * Math.PI * pick(k + side * 13, n + 2));
    return clamp(0.095 * Math.exp(0.28 * bell), 0.06, 0.15);
  }
  /** 그 방울이 닿는 자리 */
  spot(n, side, k) {
    const zone = this.spots[(k * 3 + n * 5) % TURNS];
    return zone[Math.floor(pick(k + 11, n + side * 31) * zone.length)];
  }
  /** from부터 0.8 동안에 시계를 멈추기 좋은 때. 두 쪽 모두 막 솟은 왕관이 잘 보이는 자리에 걸리도록, 저마다 조금씩 앞서거나 뒤처지게 합니다 */
  best(from) {
    const [STEP, OFF] = [0.02, 15];
    const good = [this.pods.left, this.pods.right].map((b, side) => {
      const m = b.children[0].children[0].matrixWorld;
      return Array.from({ length: 41 + OFF * 2 }, (_, i) => {
        let top = 0;
        for (let k = 0; k < TURNS; k++) {
          const [n, age] = this.turn(from + (i - OFF) * STEP, side, k);
          if (age < 0) continue;
          const [wide, spot] = [this.wide(n, side, k), this.spot(n, side, k)];
          const [up, high] = [UP.copy(spot.n).transformDirection(m), AT.copy(spot.p).applyMatrix4(m).y - m.elements[13]];
          top = Math.max(top, wide * Math.exp(-(((bloom(age, wide) - 4.2) / 1.6) ** 2)) * span(up.z, -0.6, -0.1) * span(high, 0.6, 1));       // 꼭대기에 솟아야 도시를 등지고 또렷합니다
        }
        return top;
      });
    });
    let best = [-1];
    for (let i = 0; i <= 40; i++) {
      const slip = good.map((g) => { let [at, top] = [0, -1]; for (let j = -OFF; j <= OFF; j++) { const v = g[i + OFF + j] - 0.02 * Math.abs(j / OFF); if (v > top) [at, top] = [j, v]; } return [at * STEP, top]; });
      const sum = Math.min(slip[0][1], slip[1][1]) * 2 + slip[0][1] + slip[1][1];
      if (sum > best[0]) best = [sum, from + i * STEP, slip.map(([v]) => v)];
    }
    return best.slice(1);
  }
  /** 비의 시계를 돌립니다. 고요가 오면 고르게 느려지다가, 방울이 막 터져 가장 볼만한 때에 맞추어 멎습니다 */
  run(dt, still, tempo, falling) {
    const from = this.still || 0;
    this.still = still;
    if (falling || still <= 0 || still < from) this.brake = null;
    else if (!this.brake) {
      const [to, slip] = this.best(this.clock + tempo * 0.45);
      this.brake = { from: this.clock, way: to - this.clock, long: (2 * (to - this.clock)) / tempo, t: 0, slip: this.slip.map((v, i) => [v, slip[i]]) };
    }
    const { brake: b } = this;
    if (b) {
      b.t = still > 2.3 ? Math.max(b.t + dt, b.long) : b.t + dt;                // 고요 한가운데로 곧장 왔으면 이미 멎어 있습니다
      const [x, rest] = [Math.min(1, b.t / b.long), Math.max(0, b.t - b.long)];
      const near = 1 - (1 - x) ** 2;
      this.rate = (1 - x) * tempo + 0.006 * Math.exp(-rest / 4) * x;
      this.clock = b.from + b.way * near + 0.024 * (1 - Math.exp(-rest / 4));   // 멎은 뒤에도 숨 쉬듯 아주 조금 흐릅니다
      this.slip = b.slip.map(([a, c]) => lerp(a, c, near));
    } else {
      this.rate = tempo * (falling ? 1 : 1 - smooth(span(still, 0, 1.1)));
      this.clock += dt * this.rate;
      if (!falling) this.slip = this.slip.map((v) => v - Math.sign(v) * Math.min(Math.abs(v), dt * this.rate * 0.5));       // 다시 흐르기 시작하면 두 쪽의 시계도 천천히 맞춥니다
    }
  }
  /** 지금 떨어지고 있거나 터지고 있는 방울을 늘어놓습니다 */
  hit() {
    const { burst, pods, clock, wet } = this;
    burst.begin();
    const cut = [pods.left, pods.right].map((b, side) => {
      const m = b.children[0].children[0].matrixWorld;
      BACK3.setFromMatrix4(m).transpose();
      for (let k = 0; k < TURNS && b.visible; k++) {
        const [n, age] = this.turn(clock + this.slip[side], side, k);
        if (age < -LEAD || age + LEAD < clock - this.since) continue;          // 노래가 시작된 뒤에는 새로 떨어지지 않습니다
        const spot = this.spot(n, side, k);
        UP.copy(spot.n).transformDirection(m);
        if (UP.y < 0.3 || wet < 0.02) continue;
        const wide = this.wide(n, side, k) * smooth(span(wet, 0, 0.15)) * (1 + 0.6 * this.both);
        // 왕관의 밑동이 굽은 면을 따라 놓이도록, 이쪽 방향으로 재어 넘깁니다
        E1.crossVectors(UP, Math.abs(UP.x) > 0.8 ? TMP.set(0, 0, 1) : TMP.set(1, 0, 0)).normalize();
        E2.crossVectors(UP, E1);
        [E1, E2].forEach((e) => e.applyMatrix3(BACK3));
        const [ka, kb] = [E1.dot(TMP.copy(E1).applyMatrix3(spot.curve)), E2.dot(TMP)];
        burst.put(AT.copy(spot.p).applyMatrix4(m), UP, bloom(age, wide), wide, pick(n + side * 57, k + 3), smooth(span(wide, 0.03, 0.09)) * (0.75 + 0.45 * pick(n + 7, k + side * 23)), [ka, kb, E2.dot(TMP.copy(E2).applyMatrix3(spot.curve))]);
      }
      return burst.n;
    });
    burst.end();
    this.skin.step(...cut);
  }
  render(gl, cam) {
    const { u, stage: { view: v } } = this;
    u.uPixel.value = (2 * Math.tan((cam.fov * RAD) / 2)) / this.tall;
    u.uFocus.value = Math.max(3, Math.hypot(v.x - v.tx, v.y - v.ty, v.z - v.tz) - this.near);
    const [dx, dz] = [v.tx - v.x, v.tz - v.z], k = 16 / (Math.hypot(dx, dz) || 1);
    u.uMid.value.set(v.x + dx * k, BOX[1] / 2, v.z + dz * k);
    u.uAhead.value.set(dx, v.ty - v.y, dz).normalize();
    this.floor.step(this.clock, v, u.uAhead.value, u.uFocus.value, { words: this.words, edge: (this.at?.n ? 0.35 : -0.25) * cam.aspect * Math.tan((cam.fov * RAD) / 2), open: u.uOpen.value.x, back: u.uOpen.value.y > 0.5 });
    this.floor.render(gl);
    this.back.uPixel.value = u.uPixel.value * this.sparse;
    gl.setRenderTarget(this.seen);
    gl.render(this.sky, cam);
    gl.setRenderTarget(null);
  }
}
