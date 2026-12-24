/* =====================================================================
   강물에 비친 도시. 소리는 물결이 되고, 고요는 거울이 됩니다.

   바닥은 끝없는 강입니다. 화면의 점마다 물에 닿는 자리를 구해, 그 자리의 물결이 되비추는 방향의 야경을 읽습니다.
   물결은 사방으로 이어지는 기울기 지도 한 장(256칸)을 크기와 방향을 바꿔 두 번 겹친 것입니다.
   멀어서 한 화소에 물결이 여럿 들면, 그 기울기가 흩어진 만큼 세로로 번진 그림(seoul-water.webp)을 읽습니다.
   소리의 세기가 물결의 높이가 되고, 경적은 고리가 되어 번집니다. 고요가 시작되면 이어버드 밑에서부터 물이 잠듭니다.
   ===================================================================== */
import { T, RAD, clamp, lerp, smooth, span } from './stage.js';
import { Pass } from './pins.js';
import { HOVER, mirror } from './pods.js';
import { SEOUL, Traffic, town } from './seoul.js';

const TILE = 40;      // 기울기 지도 한 장의 너비 (cm)
/* 물결 스물여섯 줄기. 바람은 강 건너에서 이쪽으로 붑니다. 지도의 끝과 끝이 이어지도록 줄기마다 정수 번 출렁입니다 */
const WAVES = (() => {
  let seed = 11;
  const rnd = () => { seed = (seed * 48271) % 2147483647; return seed / 2147483647; };
  return Array.from({ length: 26 }, (_, i) => {
    const n = 3.4 * 1.108 ** i;
    const a = (rnd() - 0.5) * 2.5 + 1.75;
    const [x, y] = [Math.round(Math.cos(a) * n), Math.round(Math.sin(a) * n) || 1];
    const k = (2 * Math.PI * Math.hypot(x, y)) / TILE;
    return [x, y, 0.3 * Math.sqrt(981 * k + 73 * k ** 3), 0.042 * (n / 10) ** -0.18 * (0.7 + 0.6 * rnd())];
  });
})();
const SLOPE = /* glsl */`
  precision highp float;
  out vec4 color;
  uniform float uTime;
  const vec4 W[${WAVES.length}] = vec4[](${WAVES.map((w) => `vec4(${w.map((v) => v.toFixed(5)).join()})`).join()});
  void main() {
    vec2 p = gl_FragCoord.xy / 256., s = vec2(0.), push = vec2(0.);
    for (int i = 0; i < ${WAVES.length}; i++) {
      vec2 k = W[i].xy;
      float x = 6.2831853 * dot(k, p + push) + W[i].z * uTime + float(i) * 2.4, crest = exp(sin(x) - .85);   // 마루는 좁고 골은 넓습니다
      float d = cos(x) * crest * W[i].w;
      s += normalize(k) * d;
      push -= normalize(k) * d * .016;
    }
    color = vec4(s, s * s);
  }`;

const VIEW = /* glsl */`
  out vec3 vRay;
  void main() { vec4 v = inverse(projectionMatrix) * vec4(position.xy, 1., 1.); vRay = transpose(mat3(viewMatrix)) * (v.xyz / v.w); gl_Position = vec4(position.xy, .9999, 1.); }`;
const WATER = /* glsl */`
  precision highp float;
  in vec3 vRay;
  out vec4 color;
  uniform sampler2D uSlope, uSeen;
  uniform vec2 uRes;
  uniform float uPixel, uHover, uChop, uFade, uGone;    // 화소 하나의 각도, 이어버드가 뜬 높이, 물결의 높이, 어둠에서 떠오른 정도, 도시가 사라진 정도
  uniform vec2 uOpen;                                  // 노래의 물결이 지나간 반지름. 둘째 값이 1이면 물이 되돌아오는 중입니다
  uniform vec4 uFeet;                                  // 두 이어버드의 자리 (x, z, x, z)
  uniform vec3 uCalm;                                  // 잠든 물의 반지름, 그 가장자리의 너비, 가장자리에 이는 물결
  uniform vec4 uRing[4];                               // 경적의 고리: 자리, 나이, 세기
  uniform vec3 uFlash;                                 // 구급차가 물에 끼얹는 빛
  ${SEOUL}
  float ring(float x, float wide, float wave) { return x * x > wide * wide * 9. ? 0. : sin(6.2831853 * x / wave) * exp(-x * x / (wide * wide)); }
  void main() {
    vec3 d = normalize(vRay), c;
    float keep = 1.;
    vec2 a = where(d);
    float lod = max(0., log2(uPixel * 57.29578 * 64.));
    if (d.y > 0.) { c = night(a, lod); keep = 1. - uGone; }
    else {
      float t = cameraPosition.y / max(-d.y, 1e-4), fx = t * uPixel, fz = min(fx / max(-d.y, .004), 90.);
      vec2 p = cameraPosition.xz + d.xz * t, ahead = normalize(d.xz);
      vec2 l = p - uFeet.xy, r = p - uFeet.zw;
      float near = min(length(l), length(r));
      vec2 out1 = length(l) < length(r) ? l : r; out1 /= max(near, .01);
      float still = 1. - smoothstep(uCalm.x - uCalm.y, uCalm.x + .02, near), chop = uChop * (1. - still);

      // 기울기: 가운데 값은 비친 그림을 밀고, 화소 안에서 흩어진 만큼은 그림을 번지게 합니다
      vec2 s = vec2(0.); float loose = 0.;
      if (chop > .002) {
        float foot = sqrt(fx * fz) * 1.2 / ${(TILE / 256).toFixed(5)};
        const mat2 R = mat2(.8253, .5646, -.5646, .8253), Q = mat2(.9511, -.3090, .3090, .9511);
        vec4 m = textureLod(uSlope, p / ${TILE}., log2(max(foot, 1.))), n = textureLod(uSlope, R * p / ${(TILE * 3.7).toFixed(1)}, log2(max(foot / 3.7, 1.)));
        vec2 big = n.xy * R;
        s = (m.xy * .72 + big * .8) * chop;
        if (foot < 1.) s += textureLod(uSlope, Q * p / ${(TILE / 3.3).toFixed(1)}, log2(max(foot * 3.3, 1.))).xy * Q * .6 * chop * smoothstep(1., .3, foot);     // 눈앞의 물에는 잔물결을 한 겹 더
        loose = (dot(max(m.zw - m.xy * m.xy, 0.), vec2(.52)) + dot(max(n.zw - n.xy * n.xy, 0.), vec2(.64))) * chop * chop;
      }
      for (int i = 0; i < 4; i++) if (uRing[i].w > .001) {
        vec2 q = p - uRing[i].xy; float far = length(q), x = far - uRing[i].z * 15.;
        s += q / max(far, .1) * ring(x, 1.5 + uRing[i].z * 2.2, 2.1) * uRing[i].w * exp(-uRing[i].z * 1.5) * smoothstep(3., .6, fz) * (1. - still);
      }
      s += out1 * ring(near - uCalm.x, uCalm.y * .55 + .5, uCalm.y * .42 + .7) * uCalm.z * smoothstep(uCalm.y * 1.4 + 3., .4, fz);

      vec3 N = normalize(vec3(-s.x, 1., -s.y)), R1 = reflect(d, N);
      R1.y = abs(R1.y);
      vec2 b = where(R1);
      float wide = 2. * sqrt(loose) * 57.29578, clear = 1. - smoothstep(.02, .5, wide);
      vec3 seen = wide > .02 ? smeared(b, wide) : vec3(0.);
      if (clear > 0.) seen = mix(seen, night(b, lod), clear);
      seen = max(mix(vec3(dot(seen, vec3(.3, .59, .11))), seen, 1.35), 0.) + uFlash * exp(-abs(b.y) * .16) * .5;
      float F = .02 + .98 * pow(1. - clamp(dot(-d, N), 0., 1.), 5.);
      F = mix(F, 1., .22 * exp(-max(b.y, 0.) * .03));
      c = seen * F * vec3(.9, .96, 1.02) + vec3(.0010, .0019, .0028) + smear(vec2(b.x, 7.), 4.) * (.03 + .11 * min(chop, 1.4) * exp(-max(b.y - 7., 0.) * .06)) * vec3(.8, .92, 1.25);     // 눈에 보이지 않을 만큼 잔 물결이 머금은 불빛

      // 이어버드의 비친 모습. 물에서 멀리 뜬 만큼 물결에 더 크게 흔들립니다
      float throw1 = uHover / (uHover + t);
      vec2 uv = gl_FragCoord.xy / uRes, tip = vec2(dot(s, vec2(-ahead.y, ahead.x)) * .35, -dot(s, ahead)) * 2. * throw1 / (uPixel * uRes.y);
      vec4 pod = textureLod(uSeen, vec2(1. - uv.x + tip.x * uRes.y / uRes.x, uv.y + tip.y), log2(1. + sqrt(loose) * throw1 / uPixel * .5));
      c = mix(c, pow(pod.rgb / max(pod.a, .001), vec3(2.2)) * mix(F, 1., .2) * vec3(.88, .94, 1.), clamp(pod.a, 0., 1.) * .96);
      if (uOpen.x > 0.) { float w = .5 + uOpen.x * .03; keep = smoothstep(uOpen.x - w, uOpen.x + w, length(p)); keep = uOpen.y > .5 ? max(1. - keep, 1. - uGone) : keep * (1. - uGone); }
    }
    c *= uFade;
    color = vec4(max(develop(c) + grain(gl_FragCoord.xy) / 255., 0.), 1.) * keep;
  }`;

const [FLIP, TURN] = [new T.Matrix4().makeScale(1, -1, 1), new T.Matrix4().makeScale(-1, 1, 1)];   // 물 밑에서 올려다보되, 도형의 앞뒤가 바뀌지 않게 좌우로 한 번 더 뒤집습니다

const spin = (yaw, pitch = 0, roll = 0) => new T.Quaternion().setFromEuler(new T.Euler(pitch * RAD, yaw * RAD, roll * RAD, 'YXZ'));

export class River {
  constructor(stage, pods) {
    this.stage = stage;
    this.pods = pods;
    this.group = new T.Group();
    this.slope = new T.WebGLRenderTarget(256, 256, { type: T.HalfFloatType, depthBuffer: false, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter, wrapS: T.RepeatWrapping, wrapT: T.RepeatWrapping });
    this.sea = new Pass(SLOPE, { uTime: { value: 0 } });
    this.seen = new T.WebGLRenderTarget(4, 4, { samples: 4, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter });
    this.eye = new T.PerspectiveCamera();
    this.eye.matrixAutoUpdate = this.eye.matrixWorldAutoUpdate = false;
    this.u = {
      uTown: { value: null }, uSmear: { value: null }, uSlope: { value: this.slope.texture }, uSeen: { value: this.seen.texture }, uRes: { value: new T.Vector2(1, 1) },
      uPixel: { value: 0.001 }, uHover: { value: 2.4 }, uChop: { value: 1 }, uFade: { value: 1 }, uOpen: { value: new T.Vector2() }, uGone: { value: 0 }, uFeet: { value: new T.Vector4() }, uCalm: { value: new T.Vector3(0, 1, 0) },
      uRing: { value: Array.from({ length: 4 }, () => new T.Vector4()) }, uFlash: { value: new T.Vector3() },
    };
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    this.water = new T.Mesh(g, new T.ShaderMaterial({ glslVersion: '300 es', uniforms: this.u, vertexShader: VIEW, fragmentShader: WATER, depthTest: false, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor }));
    this.water.renderOrder = -3;
    this.cars = new Traffic();
    this.glare = new Traffic();
    this.glare.u.uFlip.value = -1;
    this.cars.mesh.renderOrder = this.glare.mesh.renderOrder = -2;
    this.water.frustumCulled = false;
    this.group.add(this.water, this.cars.mesh, this.glare.mesh);
    this.group.visible = false;
    this.time = 0;
    this.chop = 0.6;
  }
  get textures() { return [this.u.uTown.value, this.u.uSmear.value]; }
  /** 도시 구간의 길. 물 위를 스치듯 낮게 날다가 고개를 들면 강 건너가 떠오르고, 고요에서는 수평선이 화면 한가운데에 놓입니다 */
  keys(at) {
    this.at = at;
    const { cutTo, T0, K, S0, H, n, asp, see } = at;
    const lens = { fov: 32, cx: 0.5, cy: 0.5, x: 0, z: 0, w: n ? 7.4 : 14.4, h: 9.7 };
    const over = (up, o) => { const k = { ...lens, ...o }; return { ...k, y: up - Math.exp(see(k)) * Math.sin(k.el * RAD) }; };   // up: 물에서 카메라까지의 높이
    const wide = Math.min(33, 47 - Math.atan(asp * Math.tan(16 * RAD)) / RAD);     // 화면이 넓을수록 덜 돌아섭니다. 그려 둔 도시는 좌우로 48도까지입니다
    const ear = n ? 1.95 : 3.5;
    const fall = [[cutTo + 0.5, { x: -ear, y: 13, z: 0 }], [T0 + 0.95 * H, {}], [T0 + 2.05 * H, { y: 2.75 }], [K + 0.1 * H, {}], [K + 1.1 * H, { y: 2.3 }]];
    const turn = (side) => { const pose = side < 0 ? HOVER : mirror(HOVER); return [[cutTo + 0.5, spin(side * 95, 16, side * -12).multiply(pose)], [T0 + 0.95 * H, spin(side * 95, 16, side * -12).multiply(pose)], [T0 + 2.1 * H, pose.clone()], [S0 + 0.04 * H, spin(side * -7).multiply(pose)]]; };
    return {
      eye: [
        [cutTo + 0.5, over(1.5, { az: -wide, el: 10.5 })], [T0 + 0.55 * H, over(1.1, { az: -0.75 * wide, el: 6 })], [T0 + 1.25 * H, over(1.6, { az: -0.28 * wide, el: 2.4 })],
        [T0 + 2 * H, over(1.9, { az: 5, el: 1.6 })], [K - 0.05 * H, over(2, { az: 1, el: 1.6 })], [K + 1.1 * H, over(1.3, { az: 0, el: 0, w: n ? 7.2 : 14, h: n ? 14 : 9.4, cy: n ? 0.525 : 0.55 })],
        [S0 - 0.04 * H, over(6.6, { az: 11, el: 11, w: n ? 8.4 : 17, h: 11 })],      // 노래의 바닥이 솟기 전에 물에서 떠오릅니다
      ],
      left: fall, right: fall.map(([s, k]) => [s, 'x' in k ? { ...k, x: ear } : k]), leftTurn: turn(-1), rightTurn: turn(1),
      lamp: [[S0 + 0.1 * H, 0], [S0 + 0.45 * H, 1]],
      lights: [[T0 + 0.7 * H, 'off'], [T0 + 1.3 * H, 'river'], [S0 + 0.04 * H, 'river'], [S0 + 0.3 * H, 'still']],
      rooms: { river: {
        air: 0.5, sky: [0.006, 0.008, 0.016], even: [0.012, 0.009, 0.012], earth: [0.012, 0.01, 0.014],
        // 카메라 등 뒤의 강 이쪽 불빛이 몸체에 가는 띠로 비치고, 강 건너의 불빛이 윤곽을 두릅니다
        panels: [{ az: 4, el: 3, w: 2.6, h: 0.045, soft: 0.03, light: 1.5, color: [1, 0.8, 0.56] }, { az: -128, el: 16, w: 0.3, h: 1.3, soft: 0.06, light: 7, color: [1, 0.62, 0.32], wash: 0.8 }, { az: 126, el: 14, w: 0.24, h: 1.3, soft: 0.06, light: 7.5, color: [0.4, 0.6, 1], wash: 0.8 }, { az: -30, el: 52, w: 0.62, h: 0.4, soft: 0.16, light: 1.7, color: [0.86, 0.92, 1] }],
      } },
    };
  }
  async load() { [this.u.uTown.value, this.u.uSmear.value] = await Promise.all([town('seoul', true), town('seoul-water')]); return this; }
  /** 이어버드의 비친 모습은 다른 곳에 그리므로, 그 셰이더도 미리 만들어 둡니다 */
  async warm(gl) {
    gl.setRenderTarget(this.seen);
    const ready = gl.compileAsync(this.pods.root, this.stage.cam);
    gl.setRenderTarget(null);
    await ready;
  }
  size(w, h) {
    this.u.uRes.value.set(w, h);
    for (const t of [this.cars, this.glare]) t.u.uSize.value.set(w, h);
    this.seen.setSize(Math.ceil(w / 2), Math.ceil(h / 2));
  }
  /** loud: 지금 들리는 크기, still: 고요가 시작된 뒤 흐른 시간 (초), fade: 어둠에서 떠오른 정도, open과 back: 노래의 물결이 지나간 반지름과 방향, gone: 도시가 사라진 정도 */
  step(dt, { s = 1e7, loud = 0.5, still = 0, fade = 1, open = 0, back = false, gone = 0, rings = [], siren = [0, 0, 0] } = {}) {
    const { u, pods: { left, right } } = this;
    const calm = still <= 0 ? 0 : 3.2 * (Math.exp(2.9 * still) - 1);        // 처음에는 발밑에서 천천히, 갈수록 빠르게 강 끝까지
    this.time += dt * lerp(1, 0.55, smooth(span(still, 0, 1)));
    const wild = this.at ? 1 + 0.9 * (1 - smooth(span(s, this.at.T0, this.at.T0 + 1.3 * this.at.H))) : 1;   // 처음 마주치는 강은 가장 거칠어, 불빛이 발밑까지 부서집니다
    this.chop += ((0.5 + 0.95 * loud) * wild - this.chop) * (dt ? 1 - Math.exp(-dt * 2.2) : 1);
    this.asleep = calm > 900;
    u.uChop.value = this.asleep ? 0 : this.chop;
    u.uCalm.value.set(calm, 0.6 + calm * 0.24, this.asleep || still <= 0 ? 0 : 0.3 * smooth(span(still, 0, 0.2)));
    u.uFeet.value.set(left.position.x, left.position.z, right.position.x, right.position.z);
    u.uHover.value = Math.max(0.6, (left.position.y + right.position.y) / 2);
    u.uFade.value = fade;
    u.uOpen.value.set(open, back ? 1 : 0);
    u.uGone.value = gone;
    u.uRing.value.forEach((v, i) => { const r = rings[i]; if (r && !this.asleep) v.set(r[0] * 0.5, r[1] * 0.5 - 3, r[2], r[3] * 0.34); else v.set(0, 0, 0, 0); });
    const awake = 1 - smooth(span(still, 0.2, 1.5));
    const [x, hue, power] = siren;
    for (const { u: c } of [this.cars, this.glare]) { c.uClock.value += dt; c.uOn.value = fade * (1 - gone); c.uSoft.value = awake; c.uSiren.value.set(0.573 + x * 0.0075, hue, power, 0); }
    u.uFlash.value.set(...(hue > 0.5 ? [1, 0.06, 0.05] : [0.08, 0.22, 1])).multiplyScalar(power * 0.05 * lerp(0.35, 1, awake));
  }
  /** 본 장면을 그리기 직전에: 물결의 기울기를 다시 재고, 이어버드의 비친 모습을 그립니다 */
  render(gl, cam) {
    const { u, eye } = this;
    u.uPixel.value = (2 * Math.tan((cam.fov * RAD) / 2)) / u.uRes.value.y;
    if (!this.asleep) { this.sea.material.uniforms.uTime.value = this.time; this.sea.run(gl, this.slope); }
    eye.matrixWorld.copy(FLIP).multiply(cam.matrixWorld).multiply(TURN);
    eye.matrixWorldInverse.copy(eye.matrixWorld).invert();
    eye.position.setFromMatrixPosition(eye.matrixWorld);
    eye.projectionMatrix.copy(cam.projectionMatrix);
    eye.projectionMatrix.elements[8] *= -1;
    eye.projectionMatrixInverse.copy(eye.projectionMatrix).invert();
    gl.setRenderTarget(this.seen);
    gl.clear();
    gl.render(this.pods.root, eye);
    gl.setRenderTarget(null);
  }
}
