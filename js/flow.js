/* =====================================================================
   노래가 흐르는 동안 화면에 비치는 빛.

   휴대폰은 몇 대든 저마다 다른 그림을 그리지 않습니다. 무대 전체에 걸린 그림 한 장에서 자기가 선 자리만 비춥니다.
   그래서 나란히 선 화면들이 한 폭으로 이어지고, 휴대폰이 움직이면 그림을 훑고 지나갑니다.
   박자마다 튀지 않도록, 소리는 천천히 차오르고 더 천천히 가라앉는 숨으로만 받습니다.

     const flow = new Flow();
     flow.step(dt, app.playing, (i) => voices.at(i), ['#…', '#…', '#…', '#…']);
     screenMaterial(1, 1, false, flow)      화면에 (js/fleet.js)
     new Glow(12, flow)                     화면에서 새어 나와 뒤쪽 벽에 번지는 빛
   ===================================================================== */
import { T, Spring } from './stage.js';

/* 무대의 한 점에서 보이는 색. p는 화면 한가운데가 (0, 0), 화면 높이가 1 */
export const FLOW = `
  uniform vec3 uTone[4]; uniform float uFlowTime; uniform vec4 uBreath;
  vec3 flow(vec2 p) {
    float t = uFlowTime;
    // 깊은 바탕. 첫 빛깔이 어둠 속에서 천천히 밀려왔다 물러갑니다
    float m = .5 + .5 * sin(p.x * 1.2 + t * .11 + 1.3 * sin(p.y * 1.8 - t * .08));
    vec3 deep = uTone[0] * (.2 + .8 * m * m) + uTone[1] * .03, c = deep;
    // 비단 네 폭. 위 모서리는 또렷하고 아래로는 길게 번집니다.
    // 앞의 폭이 뒤의 폭을 가리므로 빛깔끼리 섞여 탁해지지 않습니다
    for (int i = 0; i < 4; i++) {
      float k = float(i), b = uBreath[i], x = p.x * (1.2 + .29 * k);
      float y = p.y - (.3 - .21 * k) - (.1 + .015 * k + .04 * b) * sin(x + t * (.2 + .04 * k) + k * 2.1) - .04 * sin(x * 2.4 - t * .32 + k * 4.);
      float w = .115 + .03 * k + .05 * b, glint = .5 + .5 * sin(p.x * 1.9 + t * .23 + k * 2.6);
      float s = y > 0. ? 1. : exp(y / w), over = y > 0. ? exp(-y * y / (w * w * .009)) : .9;
      vec3 hue = uTone[1 + i % 2];
      vec3 fold = deep * (.55 + .3 * s) + hue * (s * (.5 + .46 * b) * (.72 + .28 * sin(p.x * 1.1 - t * .14 + k * 1.9)) + .05);
      fold += mix(hue, uTone[3], .7) * pow(s, 14.) * (.1 + .34 * b) * glint;
      c = mix(c, fold, over);
    }
    return c / (1. + .12 * c);
  }`;

const linear = (hex) => new T.Color(hex);

export class Flow {
  constructor() {
    this.uniforms = { uTone: { value: Array.from({ length: 4 }, () => new T.Color(0)) }, uFlowTime: { value: 0 }, uBreath: { value: new T.Vector4() } };
    this.on = new Spring(0, 7, 5.3);
    this.breath = [0, 0, 0, 0];
    this.goal = null;
  }
  /** tones: 앨범의 네 빛깔. calm이면 흐르지 않고 색만 바뀝니다 */
  step(dt, playing, voice, tones, calm) {
    this.on.to = playing ? 1 : 0;
    if (calm) this.on.jump(this.on.to); else this.on.step(dt);
    if (this.on.v <= 0.001) return;
    const goal = tones.map(linear);
    const first = !this.goal || this.on.v < 0.02;
    this.goal = goal;
    this.uniforms.uTone.value.forEach((c, i) => (first || calm ? c.copy(goal[i]) : c.lerp(goal[i], 1 - Math.exp(-dt / 0.7))));
    if (calm) return;
    this.breath = this.breath.map((b, i) => { const to = voice(i); return b + (to - b) * (1 - Math.exp(-dt / (to > b ? 0.42 : 1.3))); });
    this.uniforms.uBreath.value.set(...this.breath);
    this.uniforms.uFlowTime.value += dt * (0.8 + 0.7 * (this.breath[0] + this.breath[1]));
  }
  /** 왼쪽에서 오른쪽으로 켜지는 정도. k는 줄에서의 자리 (0 – 1) */
  lit(k) { const u = Math.min(1, Math.max(0, this.on.v * 1.5 - k * 0.5)); return u * u * (3 - 2 * u); }
}

/** 화면에서 새어 나온 빛이 벽에 번진 자리. 화면이 벽을 볼수록 밝습니다 */
export class Glow {
  constructor(count, flow, z = -0.06) {
    this.z = z;
    const g = new T.PlaneGeometry(2, 2, 6, 6);
    this.a = new T.InstancedBufferAttribute(new Float32Array(count * 4), 4);
    this.b = new T.InstancedBufferAttribute(new Float32Array(count * 4), 4);
    for (const x of [this.a, this.b]) x.setUsage(T.DynamicDrawUsage);
    g.setAttribute('iA', this.a);
    g.setAttribute('iB', this.b);
    this.uniforms = { ...flow.uniforms, uZ: { value: z }, uRatio: { value: 1 } };
    this.mesh = new T.InstancedMesh(g, new T.ShaderMaterial({
      uniforms: this.uniforms, transparent: true, depthWrite: false, premultipliedAlpha: true,
      vertexShader: `
        attribute vec4 iA; attribute vec4 iB; uniform float uZ, uRatio;
        varying vec2 vP; varying vec2 vQ; varying vec3 vC; flat varying vec4 vA; flat varying vec4 vB;
        ${FLOW}
        void main() {
          vA = iA; vB = iB; vQ = position.xy;
          vP = position.xy * (abs(iA.zw) + abs(iB.xy) + 2.6 * iB.z);
          gl_Position = iB.w > 0. ? projectionMatrix * viewMatrix * vec4(iA.xy + vP, uZ, 1.) : vec4(2., 2., 2., 1.);
          vC = flow(gl_Position.xy / gl_Position.w * .5 * vec2(uRatio, 1.));
          vC /= max(.001, max(vC.r, max(vC.g, vC.b)));          // 밝은 종이 위에서는 밝기 대신 물든 정도로 보입니다
        }`,
      fragmentShader: `
        varying vec2 vP; varying vec2 vQ; varying vec3 vC; flat varying vec4 vA; flat varying vec4 vB;
        float erf(float x) { return sign(x) * sqrt(1. - exp(-1.27324 * x * x)); }
        float slab(float u, float h) { return .5 * (erf((1. + u) * h) + erf((1. - u) * h)); }
        void main() {
          vec2 a = vA.zw, b = vB.xy;
          float det = a.x * b.y - a.y * b.x, s = 1. / (vB.z * 1.4142);
          float u = (vP.x * b.y - vP.y * b.x) / det, v = (a.x * vP.y - a.y * vP.x) / det;
          float k = slab(u, abs(det) / length(b) * s) * slab(v, abs(det) / length(a) * s);
          k *= (1. - smoothstep(.55, 1., abs(vQ.x))) * (1. - smoothstep(.55, 1., abs(vQ.y))) * vB.w;
          gl_FragColor = vec4(pow(vC, vec3(1. / 2.2)) * k, k);
        }`,
    }), count);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = -6;
  }
  /** matrix 자리에 놓인 화면(가로·세로의 절반)이 벽에 비추는 빛 */
  set(i, matrix, w, h, on) {
    const e = matrix.elements;
    const s = Math.hypot(e[8], e[9], e[10]) || 1;
    const [nx, ny, nz] = [e[8] / s, e[9] / s, e[10] / s];
    const far = Math.max(0.002, e[14] - this.z);
    const face = Math.min(1, Math.max(0, 0.3 - nz * 0.95));
    const push = (far * 0.55) / Math.max(0.4, -nz);
    const ax = Math.abs(nz) * Math.sign(e[0] || 1) * s * w + 1e-5;
    this.a.setXYZW(i, e[12] + nx * push, e[13] + ny * push, ax, e[1] * w);
    this.b.setXYZW(i, e[4] * h, e[5] * h, 0.012 + far * 0.4, (on * (0.1 + 0.62 * face)) / (1 + far * 1.1));
    this.mesh.visible = this.mesh.visible || on > 0;
  }
  commit(ratio) { this.a.needsUpdate = this.b.needsUpdate = true; this.uniforms.uZ.value = this.z; this.uniforms.uRatio.value = ratio; }
}
