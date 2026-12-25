/* =====================================================================
   액체 유리. 뚜껑이 '탁' 여닫힐 때 케이스를 둘러싼 바닥이 맑은 유리물처럼 출렁입니다.

   물결은 그려 둔 모양이 아니라 물낯의 높이를 파동 방정식으로 GPU에서 푼 것입니다.
   케이스가 물을 밀어낸 자리에서 일어나, 케이스에 부딪혀 돌아가고, 겹치고, 잦아듭니다.
   물낯은 뒤의 화면을 꺾어 보이고, 조명과 케이스를 비추고, 모은 빛을 바닥에 떨어뜨립니다.
   잔잔해지면 아무것도 남지 않아 이음매 없는 바닥으로 돌아갑니다. 길이는 cm입니다.
   ===================================================================== */
import { T } from './stage.js';
import { LIGHT } from './pods.js';
import { Pass } from './pins.js';

const N = 384;                // 물낯의 칸 수
const SIZE = 76;              // 물낯의 너비
const TICK = 1 / 240;         // 셈의 한 걸음. 느린 화면에서도 물결의 빠르기는 같습니다
const DROPS = 4;
const DEEP = 0.42;            // 물의 깊이

const PLACE = /* glsl */`
  const float SIZE = ${SIZE.toFixed(1)}, CELL = SIZE / ${N.toFixed(1)}, DEEP = ${DEEP};
  /* 위에서 본 케이스: 알약 모양 */
  float pill(vec2 p) { return length(vec2(max(abs(p.x) - 2.01, 0.), p.y)) - 1.0; }`;

/* r 높이, g 빠르기 */
const FLOW = /* glsl */`
  precision highp float;
  out vec4 color;
  uniform sampler2D uPast;
  uniform vec4 uDrop[${DROPS}];  // 자리(x, z), 번짐, 미는 힘
  uniform vec2 uPush;            // 케이스가 사방으로 미는 힘과, 기우뚱하며 앞뒤로 미는 힘
  uniform float uSolid;
  ${PLACE}
  vec2 spot(ivec2 c) { return (vec2(c) + .5) * CELL - .5 * SIZE; }
  void main() {
    ivec2 c = ivec2(gl_FragCoord.xy);
    vec2 p = spot(c), s = texelFetch(uPast, c, 0).rg, sum = vec2(0.);
    float shore = pill(p);
    if (uSolid > .5 && shore < 0.) { color = vec4(0.); return; }
    for (int i = 0; i < 8; i++) {
      ivec2 d = i < 4 ? ivec2(i == 0 ? 1 : i == 1 ? -1 : 0, i == 2 ? 1 : i == 3 ? -1 : 0) : ivec2((i & 1) * 2 - 1, i < 6 ? 1 : -1);
      ivec2 q = clamp(c + d, ivec2(0), ivec2(${N - 1}));
      vec2 v = uSolid > .5 && pill(spot(q)) < 0. ? s : texelFetch(uPast, q, 0).rg;   // 케이스의 벽에서는 되돌아옵니다
      sum += (v - s) * (i < 4 ? 2. / 3. : 1. / 6.);                                   // 어느 쪽으로나 같은 빠르기로 번지는 아홉 칸 셈
    }
    sum /= CELL * CELL;
    float r = length(p), force = 0.;
    if (uSolid > .5) force += exp(-shore * shore * 2.2) * (uPush.x + uPush.y * p.y / (1. + abs(p.y)));
    for (int i = 0; i < ${DROPS}; i++) if (uDrop[i].w != 0.) { vec2 o = (p - uDrop[i].xy) / uDrop[i].z; force += uDrop[i].w * (1. - dot(o, o)) * exp(-dot(o, o)); }
    float calm = .9 + 26. * smoothstep(${(SIZE * 0.34).toFixed(1)}, ${(SIZE * 0.5).toFixed(1)}, r);   // 끝에서는 되튀지 않고 스며듭니다
    s.g += (sum.r * 576. + sum.g * .8 - s.r * 9. - s.g * calm + force) * ${TICK};
    s.r += s.g * ${TICK};
    color = vec4(s, 0., 1.);
  }`;

/* 그릴 때 쓸 값: 높이, 기울기, 오목한 정도 */
const FORM = /* glsl */`
  precision highp float;
  out vec4 color;
  uniform sampler2D uPast;
  uniform float uSolid;
  ${PLACE}
  float mid;
  float high(ivec2 c) {
    c = clamp(c, ivec2(0), ivec2(${N - 1}));
    return uSolid > .5 && pill((vec2(c) + .5) * CELL - .5 * SIZE) < 0. ? mid : texelFetch(uPast, c, 0).r;
  }
  void main() {
    ivec2 c = ivec2(gl_FragCoord.xy);
    mid = texelFetch(uPast, c, 0).r;
    float a = high(c + ivec2(1, 0)), b = high(c - ivec2(1, 0)), d = high(c + ivec2(0, 1)), e = high(c - ivec2(0, 1));
    float round1 = a + b + d + e + high(c + ivec2(1, 1)) + high(c + ivec2(-1, 1)) + high(c + ivec2(1, -1)) + high(c + ivec2(-1, -1));   // 둘레 여덟 칸으로 고르게 재서, 그대로 읽어도 칸의 모서리가 비치지 않습니다
    color = vec4(mid, (a - b) / (2. * CELL), (d - e) / (2. * CELL), (round1 - 8. * mid) / (3. * CELL * CELL));
  }`;

const vertex = /* glsl */`
  uniform sampler2D uForm;
  uniform mat4 uOnto;
  out vec3 vW, vStill;           // 잔잔한 물에 비칠 조명은 자리마다 조금씩만 달라, 그물의 점에서만 셈합니다
  ${LIGHT}
  ${PLACE}
  void main() {
    float h = textureLod(uForm, position.xz / SIZE + .5, 0.).r;
    vW = vec3(position.x, max(DEEP + h, .02), position.z);
    vec3 V = normalize(cameraPosition - vW);
    vStill = film(studio(vec3(-V.x, V.y, -V.z), .3));
    gl_Position = uOnto * vec4(vW, 1.);
  }`;

const fragment = /* glsl */`
  precision highp float;
  in vec3 vW, vStill;
  out vec4 color;
  uniform mat4 uOnto;            // 세상의 자리를 화면으로 옮깁니다
  uniform sampler2D uForm, uSeen;
  uniform float uSolid;
  ${LIGHT}
  ${PLACE}
  /* 칸 사이를 매끈하게 잇습니다. 반짝임에 칸의 모서리가 비치지 않습니다 */
  vec4 form(vec2 p) {
    vec2 q = (p / SIZE + .5) * ${N.toFixed(1)} - .5, i = floor(q), f = q - i, g = 1. - f;
    vec2 a = g * g * g / 6., d = f * f * f / 6., b = 2. / 3. - .5 * f * f * (2. - f), c = 1. - a - b - d;
    vec2 s = a + b, t = c + d, u = (i - .5 + b / s) / ${N.toFixed(1)}, v = (i + 1.5 + d / t) / ${N.toFixed(1)};
    return (textureLod(uForm, u, 0.) * s.x + textureLod(uForm, vec2(v.x, u.y), 0.) * t.x) * s.y + (textureLod(uForm, vec2(u.x, v.y), 0.) * s.x + textureLod(uForm, v, 0.) * t.x) * t.y;
  }
  vec2 onto(vec3 p) { vec4 q = uOnto * vec4(p, 1.); return q.xy / q.w * .5 + .5; }
  void main() {
    vec4 s = form(vW.xz);
    float there = 1. - exp(-(s.r * s.r * 260. + dot(s.gb, s.gb) * 90.));   // 출렁이는 곳에만 물이 있습니다
    there *= smoothstep(${(SIZE * 0.49).toFixed(1)}, ${(SIZE * 0.36).toFixed(1)}, length(vW.xz));
    if (there < .012) discard;
    vec2 at = gl_FragCoord.xy / vec2(textureSize(uSeen, 0));
    vec3 V = normalize(cameraPosition - vW), n = normalize(vec3(-s.g, 1., -s.b));
    if (dot(n, V) < .03) n = normalize(n + V * (.03 - dot(n, V)));

    // 물속으로 꺾여 든 빛이 바닥의 어디에 닿는지. 빛깔마다 조금씩 달라 가장자리에 무지개가 맺힙니다
    vec3 ground = vW - V * (vW.y / max(V.y, .05)), c = vec3(0.), lens;
    vec2 from = onto(ground);
    float a = 0., clear = 1.;
    if (uSolid > .5) clear = smoothstep(.2, 2.4, min(pill(vW.xz), min(pill(mix(vW.xz, ground.xz, .5)), pill(ground.xz))));   // 케이스 곁이거나 그 너머로 케이스가 비치는 물은 덜 꺾어, 케이스가 찢겨 보이지 않습니다
    for (int k = 0; k < 3; k++) {
      float ior = 1.36 + .07 * float(k);
      vec3 d = refract(-V, n, 1. / ior), e = refract(-V, vec3(0., 1., 0.), 1. / ior);
      vec3 off = d * (vW.y / max(-d.y, .2)) - e * (DEEP / -e.y);
      vec4 b = textureLod(uSeen, clamp(at + (onto(ground + vec3(off.x, 0., off.z) * (1.8 * clear * clear) / (1. + .5 * length(off.xz))) - from) * there, .001, .999), 0.);
      c[k] = b[k];
      a += b.a / 3.;
      lens[k] = -textureLod(uForm, (vW.xz + s.gb * (.1 + .55 * float(k) * clear)) / SIZE + .5, 0.).a;
    }
    // 볼록한 물은 렌즈처럼 빛을 모으고, 그 곁은 어두워집니다
    lens = clamp(lens * .1, -.6, .16) * there * clear;
    vec3 shade = 1. + min(lens, 0.);
    c = c * shade + max(lens, 0.) * max(max(c.r, c.g), c.b);
    a = 1. - (1. - a) * min(shade.r, min(shade.g, shade.b));

    // 비치는 것: 스튜디오의 조명과, 곁에 선 케이스. 잔잔한 물은 바닥만큼 밝고, 기울면 밝거나 어두워집니다
    vec3 d = reflect(-V, n);
    d.y = abs(d.y);
    vec3 lit = film(studio(d, .03));
    float level = max(c.r, max(c.g, c.b)) + (1. - a);
    vec3 mirror = lit * mix(1., clamp(level / max(max(vStill.r, max(vStill.g, vStill.b)), .05), 0., 2.), .8);
    float solid = 1.;
    float run = max(length(d.xz), .001);
    if (uSolid > .5 && dot(vW.xz, d.xz) < 0. && abs(vW.x * d.z - vW.z * d.x) < 3.1 * run) {   // 비친 시선이 케이스 쪽으로 갈 때만 따라가 봅니다
      float t = .05, near = 1.;
      for (int i = 0; i < 9; i++) { near = pill(vW.xz + d.xz * t); if (near < .03 || t > 24.) break; t += max(near, .04) / max(run, .05); }
      vec3 hit = vW + d * t;
      float on = smoothstep(.12, .03, near) * smoothstep(5.1, 4.3, hit.y) * exp(-t * .3);
      if (on > 0.) { vec4 b = textureLod(uSeen, clamp(onto(hit), .001, .999), 0.); mirror = mix(mirror, b.rgb, on); solid = mix(1., b.a, on); }
    }
    float f = min(.03 + .97 * pow(1. - max(dot(n, V), 0.), 5.), .86) * there;
    vec4 seen = vec4(mix(c, mirror, f), mix(a, solid, f));
    // 물마루에 맺히는 빛
    seen += pow(max(dot(n, normalize(normalize(vec3(-.42, .78, .36)) + V)), 0.), 420.) * .8 * there;
    // 물이 엷은 자리는 그리기 전의 화면으로 이어집니다
    color = min(mix(textureLod(uSeen, at, 0.), min(seen, 1.), smoothstep(0., .22, there)), 1.);
  }`;

export class Liquid {
  constructor(gl, shared) {
    this.gl = gl;
    const float = gl.extensions.has('EXT_color_buffer_float') ? T.FloatType : T.HalfFloatType;
    const rt = (type, filter) => new T.WebGLRenderTarget(N, N, { type, minFilter: filter, magFilter: filter, depthBuffer: false, generateMipmaps: false });
    this.state = [rt(float, T.NearestFilter), rt(float, T.NearestFilter)];
    this.form = rt(T.HalfFloatType, T.LinearFilter);
    this.u = {
      ...shared,
      uPast: { value: null }, uForm: { value: this.form.texture }, uSeen: { value: null },
      uDrop: { value: Array.from({ length: DROPS }, () => new T.Vector4(0, 0, 1, 0)) },
      uPush: { value: new T.Vector2() }, uSolid: { value: 1 }, uOnto: { value: new T.Matrix4() },
    };
    this.flow = new Pass(FLOW, this.u);
    this.shape = new Pass(FORM, this.u);

    // 가운데가 촘촘하고 바깥이 성긴 둥근 그물
    const [rows, around] = [96, 144];
    const P = new Float32Array((rows + 1) * around * 3);
    const I = new Uint32Array(rows * around * 6);
    for (let i = 0, k = 0; i <= rows; i++) for (let j = 0; j < around; j++) {
      const r = SIZE * 0.49 * (0.45 * (i / rows) + 0.55 * (i / rows) ** 2);
      const a = (j / around) * Math.PI * 2;
      P[k++] = r * Math.cos(a); P[k++] = 0; P[k++] = r * Math.sin(a);
    }
    for (let i = 0, k = 0; i < rows; i++) for (let j = 0; j < around; j++) {
      const [a, b] = [i * around + j, i * around + ((j + 1) % around)];
      for (const v of [a, b, a + around, b, b + around, a + around]) I[k++] = v;
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.BufferAttribute(P, 3));
    g.setIndex(new T.BufferAttribute(I, 1));
    this.mesh = new T.Mesh(g, new T.ShaderMaterial({ glslVersion: '300 es', vertexShader: vertex, fragmentShader: fragment, uniforms: this.u, transparent: true, side: T.DoubleSide, blending: T.NoBlending }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 4;
    this.mesh.onBeforeRender = (r, scene, cam) => { // 물을 그리기 직전의 화면을 떠 둡니다
      this.u.uOnto.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
      const { width, height } = r.domElement;
      let t = this.u.uSeen.value;
      if (!t || t.image.width !== width || t.image.height !== height) {
        if (t) t.dispose();
        t = this.u.uSeen.value = new T.FramebufferTexture(width, height);
        t.minFilter = t.magFilter = T.LinearFilter;
      }
      r.copyFramebufferToTexture(t);
    };
    this.pushes = [];
    this.clear();
  }

  clear() {
    const { gl } = this;
    const back = gl.getRenderTarget();
    for (const t of [...this.state, this.form]) { gl.setRenderTarget(t); gl.clear(); }
    gl.setRenderTarget(back);
    this.at = 0;
    this.pushes.length = 0;
    this.left = this.rest = 0;
    this.mesh.visible = false;
  }

  /** 케이스가 둘레의 물을 한 번 밀어냅니다 */
  strike(power) { this.pushes.push({ power, t: 0 }); this.left = 3.2; }
  /** (x, z)에 방울 하나가 떨어집니다 */
  drop(x, z, power, wide = 1) { this.pushes.push({ power, t: 0, x, z, wide }); this.left = 3.2; }

  /** dt초만큼 흘립니다. sway는 케이스가 기우뚱하는 빠르기, solid는 케이스가 서 있는지. 출렁이면 true */
  step(dt, sway, solid) {
    if (this.left <= 0) return this.mesh.visible = false;
    this.left -= dt;
    if (this.left <= 0) { this.clear(); return true; }
    const { u, gl } = this;
    u.uSolid.value = solid ? 1 : 0;
    this.rest += dt;
    for (; this.rest >= TICK; this.rest -= TICK) {
      let push = 0;
      let k = 0;
      for (const d of u.uDrop.value) d.w = 0;
      for (const p of this.pushes) {
        p.t += TICK;
        const f = p.power * Math.sin(p.t * 50) * Math.exp(-p.t * 9) * Math.min(1, p.t * 40);   // 밀려났다 되돌아오기를 두어 번
        if (p.x === undefined) push += f; else if (k < DROPS) u.uDrop.value[k++].set(p.x, p.z, p.wide, f);
      }
      u.uPush.value.set(push * 1250, sway * 1.6);
      u.uPast.value = this.state[this.at].texture;
      this.flow.run(gl, this.state[1 - this.at]);
      this.at = 1 - this.at;
    }
    this.pushes = this.pushes.filter((p) => p.t < 0.7);
    u.uPast.value = this.state[this.at].texture;
    this.shape.run(gl, this.form);
    return this.mesh.visible = true;
  }
}
