/* =====================================================================
   MacBook Pro 14

     const mac = await loadMac();
     stage.scene.add(mac.root, mac.desk, mac.haze);
     mac.open(108);                  덮개 각도: 0 닫힘 – 130
     mac.lid                         덮개 (T.Group). 원점은 경첩, 화면은 +z를 봅니다. 화면 네모는 SCREEN입니다
     mac.press('KeyA', true);        자판을 1mm 누릅니다
     mac.touch(x, z, 1);             트랙패드 위의 손끝
     mac.paint(1, [x, y, z]);        그 자리에서부터 색이 번집니다 (0 실버, 1 스페이스 블랙)
     mac.room(1);                    방의 밝기: 1 낮 – 0 밤
     mac.shine(colors, power);       화면이 뿜는 빛. 화면을 가로 넷, 세로 둘로 나눈 칸마다 한 색
     mac.split(0.6, phase);          0 한 몸 – 1 여덟 겹으로 벌어짐. phase는 떠오른 키캡이 일렁이는 때
     mac.poke(x, z, 1);              떠오른 키캡 밑에 손끝을 댑니다

   원점은 책상 위 본체 한가운데, 사람은 +z에 앉습니다. 단위는 미터.
   ===================================================================== */
import { T, RAD, clamp, smooth, smoother, span, glb, picture, texture, unpack } from './stage.js';
import { MIRRORED, UNDO } from './mirror.js';
import { PARTS, KEYS } from './mac-parts.js';

export { KEYS };
/** 화면 네모 (경첩이 원점). 바탕 화면은 1352 × 882pt입니다 */
export const SCREEN = { x: -0.15053, y: 0.21313, z: -0.00473, w: 0.30106, h: 0.19634 };
export const PT = { w: 1352, h: 882 };
export const BODY = { w: 0.312, d: 0.2217, foot: -0.0094, deck: 0.0035 };
const HINGE = [0, -0.0009, -0.1078];
const KEY_TOP = 0.00355;
const TRAVEL = 0.001;

/* ---------- 빛과 그림자 ----------
   화면은 여덟 칸으로 나눈 넓은 빛이고, 떠 있는 창과 덮개와 본체는 모서리가 둥근 판입니다.
   판마다 해를 향해 쏜 선이 가장자리에서 얼마나 떨어져 지나는지로 그림자를 셈합니다. 멀리 뜬 판일수록 번집니다 */
/* 덮개 틈으로 새는 빛깔. 0 – 5, 노을에서 하늘까지 */
const SUNSET = ['#ff8a2a', '#ff5a4a', '#ff3d8f', '#9a52ff', '#4a6dff', '#28b8ff'].map((c) => new T.Color(c));
const HUE = 'uniform vec3 uHue[6]; vec3 hue(float x) { x = clamp(x / .28 + .5, 0., 1.) * 4.999; int i = int(x); return mix(uHue[i], uHue[i + 1], fract(x)); }';
export const PLATES = 10;   // 0 덮개, 1 본체, 2– 떠 있는 창
export const shared = {
  uDim: { value: 1 }, uDay: { value: 1 }, uLid: { value: new T.Vector2(0, 1) },
  uLamp: { value: Array.from({ length: 8 }, () => new T.Vector3()) }, uLampC: { value: Array.from({ length: 8 }, () => new T.Color(0, 0, 0)) }, uFace: { value: new T.Vector3(0, 0, 1) },
  uKey: { value: Array.from({ length: 80 }, () => new T.Vector2()) }, uBack: { value: 0 }, uTouch: { value: new T.Vector3() },
  uInk: { value: new T.Vector2() }, uWave: { value: new T.Vector4(0, 0, 0, 9) }, uRim: { value: new T.Color(0, 0, 0) },
  uPlate: { value: Array.from({ length: PLATES }, () => new T.Matrix4()) }, uSize: { value: Array.from({ length: PLATES }, () => new T.Vector4()) },
  uSun: { value: new T.Vector3(-0.3, 0.8, 0.52).normalize() },
  uSplit: { value: new T.Vector2() }, uPoke: { value: new T.Vector3() }, uHue: { value: SUNSET },
};
export const SHADE = `
  #define PLATES ${PLATES}
  uniform mat4 uPlate[PLATES]; uniform vec4 uSize[PLATES]; uniform vec3 uSun; uniform float uDay;
  float shade(vec3 at, int self) {
    float lit = 1.;
    for (int k = 0; k < PLATES; k++) {
      if (k == self || uSize[k].w <= 0.) continue;
      vec3 p = (uPlate[k] * vec4(at, 1.)).xyz, l = mat3(uPlate[k]) * uSun;
      float t = -p.z / l.z;
      if (t <= 0. || t > 1.2) continue;
      float r = uSize[k].z;
      vec2 h = abs(p.xy + l.xy * t) - uSize[k].xy + r;
      float d = length(max(h, 0.)) + min(max(h.x, h.y), 0.) - r;
      float w = .0009 + .24 * t;
      lit *= 1. - uSize[k].w * (1. - smoothstep(-w, w, d)) * smoothstep(.02, .2, abs(l.z)) / (1. + t * 1.6);
    }
    return mix(1., lit, uDay);
  }`;
const LAMPS = `
  uniform vec3 uLamp[8]; uniform vec3 uLampC[8]; uniform vec3 uFace;
  vec3 lamps(vec3 at, vec3 n) {
    vec3 sum = vec3(0.);
    for (int i = 0; i < 8; i++) {
      vec3 to = uLamp[i] - at; float d2 = dot(to, to), up = -dot(to, uFace), near = 1. / (1. + d2 * 420.); vec3 l = to * inversesqrt(d2);
      // 바로 위에 덮인 넓은 빛은 점이 아니라 면으로 비춥니다
      sum += uLampC[i] * near * mix(max(dot(n, l) * .88 + .12, 0.) * max(up * inversesqrt(d2), 0.), .8 * smoothstep(0., .003, up), near * near);
    }
    return sum;
  }`;

function patch(mat, { key, self = 1, deck = false, head = '', body = '', vert = '', lit = '', frag = [] }) {
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, shared);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vWorld;\n${head}`)
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>\n${body}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${vert}\nvWorld = (modelMatrix * vec4(transformed, 1.)).xyz;`);
    let f = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vWorld; uniform float uDim; uniform vec2 uLid, uInk, uSplit; uniform vec4 uWave; uniform vec3 uRim;
      ${SHADE}\n${LAMPS}
      float gWave = 9.;
      /** 번지는 색: 물결이 지난 안쪽은 새 색, 바깥은 옛 색 */
      float inked() {
        vec3 p = vWorld - uWave.xyz; gWave = length(p) + .006 * sin(atan(p.x, p.z) * 5. + uWave.w * 30.) - uWave.w;
        return mix(uInk.y, uInk.x, smoothstep(-.0012, .0012, gWave));
      }
      ${frag[0] || ''}`);
    for (const [a, b] of frag.slice(1)) f = f.replace(a, b);
    s.fragmentShader = f.replace('#include <opaque_fragment>', `
      {
        vec3 n = inverseTransformDirection(normal, viewMatrix);
        float dim = uDim * mix(1., mix(.3, 1., shade(vWorld, ${self})), smoothstep(-.1, .25, dot(n, uSun))); // 해를 등진 면에는 그림자가 더 지지 않습니다
        ${deck ? `// 덮개가 가린 하늘만큼 어두워집니다
        float far = vWorld.z - ${HINGE[2].toFixed(4)};
        float sky = .5 - .5 * cos(atan(uLid.y, uLid.x - far));
        dim *= mix(1., mix(.03, 1., sky), clamp(n.y * 1.4 - .2, 0., 1.) * step(0., far) * (1. - uSplit.x));` : ''}
        ${lit}
        outgoingLight = (outgoingLight - totalEmissiveRadiance) * dim + totalEmissiveRadiance + (diffuseColor.rgb * .9 + .012) * lamps(vWorld, n);
        outgoingLight += uRim * exp(-gWave * gWave * 9000.) * step(gWave, 8.);
      }
      #include <opaque_fragment>`);
  };
  mat.customProgramCacheKey = () => `mac-${key}-${self}-${deck}`;
  return mat;
}

/** 부품 표의 색을 꼭짓점에 새깁니다. 색마다 다른 부품은 두 색을 함께 넣어 둡니다 */
function bake(g) {
  const p = g.attributes._part;
  const color = new Float32Array(p.count * 4);
  const other = new Float32Array(p.count * 3);
  const more = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const v = PARTS[Math.round(p.getX(i))];
    const [a, b] = [v[0], v[1] || v[0]];
    color.set([a[0], a[1], a[2], a[5]], i * 4);
    other.set(b.slice(0, 3), i * 3);
    more.set([a[4], a[3], g.attributes._ao.getX(i)], i * 3);
  }
  g.setAttribute('aColor', new T.BufferAttribute(color, 4));
  g.setAttribute('aOther', new T.BufferAttribute(other, 3));
  g.setAttribute('aMore', new T.BufferAttribute(more, 3));
  g.deleteAttribute('_part');
  g.deleteAttribute('_ao');
}
const BITS = {
  head: 'attribute vec4 aColor; attribute vec3 aOther, aMore; varying vec4 vColor4; varying vec3 vOther, vMore;',
  vert: 'vColor4 = aColor; vOther = aOther; vMore = aMore;',
  frag: ['varying vec4 vColor4; varying vec3 vOther, vMore;',
    ['#include <color_fragment>', 'diffuseColor = vec4(mix(vColor4.rgb, vOther, inked()), vColor4.a);'],
    ['#include <roughnessmap_fragment>', 'float roughnessFactor = max(vMore.x, .06);'],
    ['#include <metalnessmap_fragment>', 'float metalnessFactor = vMore.y;'],
    ['#include <aomap_fragment>', 'reflectedLight.indirectDiffuse *= vMore.z; reflectedLight.indirectSpecular *= vMore.z * mix(.1, 1., vMore.z);']],
};
const metal = (a, b) => [
  ['#include <color_fragment>', `float ink = inked(); diffuseColor.rgb = mix(vec3(${a}), vec3(${b}), ink);`],
  ['#include <roughnessmap_fragment>', 'float roughnessFactor = mix(.42, .5, ink);'],
];
/* 맥이 벌어지면 키캡은 왼쪽부터 차례로 떠올라 물결을 이룹니다. aCap은 키캡의 한가운데입니다 */
const RISE = `
  attribute float _key; attribute vec2 aCap; uniform vec2 uSplit; uniform vec3 uPoke;
  float rnd(float n) { return fract(sin(n * 91.3458 + 4.1) * 47453.5453); }
  float gone() { float x = aCap.x / .28 + .5; return smoothstep(0., 1., clamp((uSplit.x - .3 - .36 * x) / .34, 0., 1.)); }
  float rise(float k) {
    vec2 q = aCap - uPoke.xy;
    return k * (.03 + .078 * (.5 + .5 * sin(aCap.x * 19. + aCap.y * 9. + 1.1 + uSplit.y)) + .012 * rnd(_key) + .05 * uPoke.z * exp(-dot(q, q) * 640.));
  }
  mat3 tumble(float k) {
    float a = rnd(_key + 7.) * 6.2832, t = k * (.1 + .34 * rnd(_key + 3.)) * sin(uSplit.y * .8 + rnd(_key + 5.) * 6.2832) + uPoke.z * k * .5 * exp(-dot(aCap - uPoke.xy, aCap - uPoke.xy) * 640.);
    vec3 u = vec3(cos(a), 0., sin(a)); float c = cos(t), s = sin(t), i = 1. - c;
    return mat3(c + u.x * u.x * i, u.z * s, u.x * u.z * i, -u.z * s, c, u.x * s, u.x * u.z * i, -u.x * s, c + u.z * u.z * i);
  }`;
const DOWN = {
  head: `uniform vec2 uKey[80]; varying vec2 vCap; varying vec4 vTint; ${HUE} ${RISE}`,
  body: 'float gone_ = gone(); mat3 turn_ = tumble(gone_); objectNormal = turn_ * objectNormal;',
  vert: `vec2 mine = uKey[int(_key + .5)]; vCap = vec2(transformed.y, mine.y); transformed.y += mine.x;
    { vec3 c = vec3(aCap.x, .0028, aCap.y); transformed = c + turn_ * (transformed - c) + vec3(aCap.x * .1 * gone_, rise(gone_), aCap.y * .1 * gone_); }
    vTint = vec4(mix(vec3(.95, .97, 1.), hue(aCap.x) * 1.7, gone_), gone_);`,
};
/** 꼭짓점마다 제 키캡의 한가운데를 적어 둡니다 */
function caps(g) {
  const k = g.attributes._key;
  const c = new Float32Array(k.count * 2);
  for (let i = 0; i < k.count; i++) { const [, x, z] = KEYS[Math.round(k.getX(i))]; c.set([x, z], i * 2); }
  g.setAttribute('aCap', new T.BufferAttribute(c, 2));
}

export const sunset = (out, x) => { x = clamp(x, 0, 4.999); const i = Math.floor(x); return out.copy(SUNSET[i]).lerp(SUNSET[i + 1], x - i); };

/** skin(도형)이 재질을 돌려주면 화면을 그것으로 그립니다. 그런 맥은 벌어지지 않으므로 벌어질 때의 빛은 만들지 않습니다 (첫 페이지) */
export async function loadMac({ skin = null } = {}) {
  const [gltf, wall] = await Promise.all([glb('assets/mac/mac.glb'), skin ? null : picture('assets/mac/wall-soft.webp')]);
  return new Mac(gltf.scene, wall && texture(wall), skin);
}

class Mac {
  constructor(model, wall, skin) {
    this.wall = wall;
    this.skin = skin;
    this.root = new T.Group();
    this.base = model.getObjectByName('base');
    this.lid = model.getObjectByName('lid');
    this.lid.position.set(...HINGE);
    this.lid.quaternion.identity();
    this.root.add(this.base, this.lid);
    this.parts = {};
    for (const o of [...this.base.children, ...this.lid.children]) { this.parts[o.name] = o; this.dress(o); }
    if (!skin) { this.root.add(this.beams = beams()); this.lid.add(this.halo = halo(wall)); this.root.add(this.belly = belly()); }
    this.desk = desk();
    this.haze = haze();
    this.down = new Float32Array(80);
    this.push = new Float32Array(80);
    this.pad0 = { v: 0, to: 0 };       // 트랙패드가 눌린 만큼
    this.black = 0;
    this.high = 0;                     // 벌어지면서 트랙패드가 뜬 높이
    this.apart = 0;
    shared.uSize.value[0].set(BODY.w / 2, 0.1108, 0.011, 0.5);
    shared.uSize.value[1].set(BODY.w / 2, BODY.d / 2, 0.011, 0.62);
    this.open(108);
  }

  dress(o) {
    const [part, name] = o.name.split('-');
    const self = part === 'lid' ? 0 : 1;
    const deck = part === 'base';
    o.geometry = unpack(o);
    o.frustumCulled = false;
    if (name === 'screen') { // 테두리 유리 밑으로 조금 밀어 넣어, 맞닿은 선에 틈이 생기지 않게 합니다
      this.screen = o;
      o.geometry.translate(0, -(SCREEN.y - SCREEN.h / 2), 0).scale(1.004, 1.006, 1).translate(0, SCREEN.y - SCREEN.h / 2, -0.00006);
      o.material = this.skin ? this.skin(o.geometry) : screen(this.wall);
      o.renderOrder = -1;
      return;
    }
    const m = o.material.clone();
    m.dithering = true;
    if (name === 'bits') { bake(o.geometry); m.transparent = false; patch(m, { ...BITS, self, deck, key: 'bits' }); }
    else if (name === 'keys') { caps(o.geometry); patch(m, { ...DOWN, deck, key: 'keys', lit: 'dim = mix(dim, .9, vTint.a * .75);', frag: ['varying vec2 vCap; varying vec4 vTint; uniform float uBack;', ['#include <emissivemap_fragment>', 'totalEmissiveRadiance += (uBack * mix(.22, .5, vTint.a) + vCap.y) * (1. - smoothstep(.0021, .0034, vCap.x)) * vTint.rgb;']] }); }
    else if (name === 'legends') { caps(o.geometry); patch(m, { ...DOWN, deck, key: 'legends', frag: ['varying vec2 vCap; varying vec4 vTint; uniform float uBack;', ['#include <emissivemap_fragment>', 'totalEmissiveRadiance += vec3(.92, .96, 1.) * (uBack * .62 + vCap.y * 1.2);']] }); }
    else if (name === 'metal') patch(m, { self, deck, key: 'metal', frag: ['', ...metal('.685, .689, .7', '.093, .089, .095')] });
    else if (name === 'trackpad') {
      this.pad = o;
      patch(m, { deck, key: 'pad', frag: ['uniform vec3 uTouch;', ...metal('.62, .624, .633', '.0829, .08, .085'),
        ['#include <emissivemap_fragment>', '{ vec2 q = vWorld.xz - uTouch.xy; totalEmissiveRadiance += uTouch.z * (exp(-dot(q, q) * 26000.) * .55 + exp(-dot(q, q) * 1700.) * .16); }']] });
    } else {
      if (name === 'speaker') { m.depthWrite = false; m.polygonOffset = true; m.polygonOffsetFactor = -2; m.polygonOffsetUnits = -2; }
      if (name === 'glass') m.envMapIntensity = 0.3;
      patch(m, { self, deck, key: name, lit: name !== 'glass' ? '' : `if (uSplit.x > 0.) { // 화면에서 떨어진 유리는 모서리와 넓은 반사로 드러납니다
        vec3 p = (uPlate[0] * vec4(vWorld, 1.)).xyz; vec2 q = abs(p.xy) - uSize[0].xy + uSize[0].z;
        float d = length(max(q, 0.)) + min(max(q.x, q.y), 0.) - uSize[0].z, off = smoothstep(0., .4, uSplit.x);
        float sheen = smoothstep(.0, .06, p.x * .6 + p.y + .03) * smoothstep(.16, .08, p.x * .6 + p.y + .03);
        outgoingLight += (vec3(.5, .56, .7) * exp(-abs(d + .0012) * 1100.) + vec3(.055, .06, .078) * (.5 + sheen)) * off;
      }` });
    }
    o.material = m;
  }

  /** 덮개를 엽니다 (도) */
  open(deg) {
    this.angle = deg;
    this.lid.rotation.x = (90 - deg) * RAD;
    shared.uLid.value.set(Math.cos(deg * RAD) * 0.219, Math.sin(deg * RAD) * 0.219);
  }
  /** 벌립니다. 유리부터 차례로 떨어지고, 합칠 때는 거꾸로 돌아옵니다. 자판과 트랙패드는 손으로 누를 수 없게 됩니다 */
  split(k, phase = 0) {
    this.apart = k;
    shared.uSplit.value.set(k, phase);
    const go = (a, b, x) => x * smoother(span(k, a, b));
    const p = this.parts;
    p['lid-glass'].position.z = go(0, 0.5, 0.05);
    p['lid-bits'].position.z = -go(0.08, 0.6, 0.032);
    p['lid-metal'].position.z = -go(0.14, 0.68, 0.066);
    p['base-bits'].position.y = -go(0.16, 0.7, 0.036);
    this.high = go(0.24, 0.76, 0.026);
    this.pad.position.y = this.high - 0.00028 * this.pad0.v;
    this.lid.position.set(HINGE[0], HINGE[1] + go(0.02, 0.6, 0.02), HINGE[2] - go(0.02, 0.6, 0.03));
    this.root.position.y = go(0, 0.6, 0.062);
    this.beams.visible = k > 0.3;
    this.halo.visible = this.belly.visible = k > 0;
    this.halo.material.uniforms.uOn.value = smooth(span(k, 0, 0.5)) * (1 - shared.uDay.value);
    this.halo.position.z = SCREEN.z - go(0.08, 0.6, 0.012);
    this.belly.material.uniforms.uOn.value = smooth(span(k, 0.18, 0.7)) * (1 - shared.uDay.value);
    this.belly.position.y = -0.006 - go(0.16, 0.7, 0.014);
  }
  poke(x, z, k) { shared.uPoke.value.set(x, z, k); }
  /** 창이 얹힐 화면의 행렬 */
  get face() { return this.lid.matrixWorld; }

  /* ---------- 자판과 트랙패드 ---------- */
  key(code) { return KEYS.findIndex((k) => k[0] === code); }
  press(code, on) { const i = typeof code === 'number' ? code : this.key(code); if (i >= 0) this.push[i] = on ? 1 : 0; }
  touch(x, z, force, press) { shared.uTouch.value.set(clamp(x, -0.06, 0.06), clamp(z, 0.028, 0.101), force); this.pad0.to = press ? 1 : 0; }
  step(dt) {
    let busy = false;
    for (let i = 0; i < KEYS.length; i++) {
      const gap = this.push[i] - this.down[i];
      if (!gap && !shared.uKey.value[i].x) continue;
      this.down[i] = Math.abs(gap) < 0.004 ? this.push[i] : this.down[i] + gap * Math.min(1, dt * (gap > 0 ? 42 : 20));
      shared.uKey.value[i].set(-this.down[i] * TRAVEL, this.down[i] * (1 - shared.uDim.value) * 1.4);
      busy = true;
    }
    const p = this.pad0;
    if (p.v !== p.to) { p.v = Math.abs(p.to - p.v) < 0.01 ? p.to : p.v + (p.to - p.v) * Math.min(1, dt * 38); this.pad.position.y = this.high - 0.00028 * p.v; busy = true; }
    const w = shared.uWave.value;
    if (this._wave) {
      this._wave += dt;
      const t = this._wave / 1.15;
      w.w = 0.5 * t * t * (1.6 - 0.6 * t) + 0.02 * t;
      const { r, g, b } = this._glow;
      shared.uRim.value.setRGB(r, g, b).multiplyScalar(2.4 * (1 - smooth(span(t, 0.55, 1))));
      if (t >= 1) { this._wave = 0; shared.uInk.value.x = this.black; w.w = 9; shared.uRim.value.setRGB(0, 0, 0); }
      busy = true;
    }
    return busy;
  }
  /** 색 바꾸기. from에서부터 번지고, 가장자리에 glow가 탑니다. from이 없으면 곧바로 바꿉니다 */
  paint(black, from, glow = new T.Color('#ffffff')) {
    if (this._wave) shared.uInk.value.x = shared.uInk.value.y;
    this.black = black;
    shared.uInk.value.y = black;
    if (!from) { shared.uInk.value.x = black; this._wave = 0; shared.uWave.value.w = 9; shared.uRim.value.setRGB(0, 0, 0); return; }
    this._glow = glow;
    this._wave = 1e-6;
    shared.uWave.value.set(...from, 0);
  }
  /** 방의 밝기와 자판 조명. fill은 어두운 방에서도 기기에 비치는 조명 */
  room(day, back = 1 - day, fill = 0) {
    shared.uDim.value = Math.max(0.045 + 0.955 * day, fill);
    shared.uDay.value = day;
    shared.uBack.value = back;
    if (this.screen) this.screen.material.userData.u.uGlare.value = 0.05 + 0.95 * day;
  }
  /** 화면이 뿜는 빛 여덟 칸 (왼쪽 위부터)과 세기. on은 바탕 화면이 보이는 정도 */
  shine(colors, power, on = 1) {
    colors.forEach((c, i) => shared.uLampC.value[i].copy(c).multiplyScalar(power));
    if (this.screen) this.screen.material.userData.u.uOn.value = on;
  }
  /** 그림에서 보여 줄 너비(0~1). 0은 메뉴 막대를 올린 바탕 화면입니다. */
  show(desk, bar, width = 0) {
    const { u } = this.screen.material.userData;
    if (desk) {
      u.uDesk.value = desk;
      u.uPhoto.value = width;
    }
    if (bar) u.uBar.value = bar;
  }
  /** 자리가 정해진 뒤에 부릅니다: 빛 여덟 개와 덮개·본체의 그림자 자리 */
  update() {
    this.root.updateMatrixWorld(true);
    const m = this.lid.matrixWorld;
    for (let i = 0; i < 8; i++) shared.uLamp.value[i].set(SCREEN.x + SCREEN.w * ((i % 4) + 0.5) / 4, SCREEN.y - SCREEN.h * (i < 4 ? 0.25 : 0.75), SCREEN.z).applyMatrix4(m);
    shared.uFace.value.set(0, 0, 1).transformDirection(m);
    shared.uPlate.value[0].copy(m).multiply(LID).invert();
    shared.uPlate.value[1].copy(this.root.matrixWorld).multiply(BASE).invert();
  }
  /** 틈에 걸린 빛을 카메라 쪽으로 세웁니다. 앞모서리를 축으로 돌려, 맥이 어디를 보아도 빛의 양 끝이 모서리에 맞습니다 */
  mist(cam) {
    const h = this.haze;
    const m = this.root.matrixWorld;
    X.setFromMatrixColumn(m, 0);
    h.position.set(0, 0.004, 0.112).applyMatrix4(m);
    Z.copy(cam.position).sub(h.position);
    const front = Y.setFromMatrixColumn(m, 2).dot(Z) / Z.length(); // 앞면이 보이는 정도
    Z.addScaledVector(X, -Z.dot(X)).normalize();
    h.quaternion.setFromRotationMatrix(B.makeBasis(X, Y.crossVectors(Z, X), Z));
    const u = h.material.uniforms;
    u.uGap.value = Math.sin(this.angle * RAD) * 0.2186;
    u.uFront.value = smooth(span(front, 0.05, 0.45));
    h.visible = seam.uLeak.value > 0.004 && front > 0.05;
  }
  /** 광선이 닿은 자판 번호. 없으면 -1 */
  pickKey(ray) {
    if (ray.direction.y >= 0 || this.apart > 0) return -1;
    const t = (KEY_TOP - ray.origin.y) / ray.direction.y;
    const [x, z] = [ray.origin.x + ray.direction.x * t, ray.origin.z + ray.direction.z * t];
    return KEYS.findIndex((k) => Math.abs(x - k[1]) < k[3] / 2 + 0.0012 && Math.abs(z - k[2]) < k[4] / 2 + 0.0012);
  }
}
const [X, Y, Z] = [new T.Vector3(), new T.Vector3(), new T.Vector3()];
const B = new T.Matrix4();
const LID = new T.Matrix4().makeTranslation(0, 0.1078, -0.002);
const BASE = new T.Matrix4().makeRotationX(-Math.PI / 2).setPosition(0, -0.003, 0);

/* ---------- 화면 ----------
   찍어 둔 바탕 화면 한 장을 그대로 내보내고, 유리의 반사와 떠 있는 창의 그림자를 얹습니다. 메뉴 막대의 왼쪽(BAR)은 맨 앞에 있는 앱의 것으로 바뀝니다 */
const BAR = [520, 37];
function screen(wall) {
  const m = new T.MeshStandardMaterial({ color: 0, roughness: 0.12, metalness: 0, envMapIntensity: 0.3 });
  const u = { uOn: { value: 1 }, uGlare: { value: 1 }, uWall: { value: wall }, uDesk: { value: null }, uPhoto: { value: 0 }, uBar: { value: null }, uMirrored: MIRRORED };
  m.toneMapped = false;
  m.blending = T.NoBlending;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u, shared);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWorld; varying vec2 vS;').replace('#include <begin_vertex>', `#include <begin_vertex>\nvWorld = (modelMatrix * vec4(transformed, 1.)).xyz; vS = vec2(transformed.x - (${SCREEN.x}), ${SCREEN.y} - transformed.y) / vec2(${SCREEN.w}, ${SCREEN.h});`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vWorld; varying vec2 vS; uniform float uOn, uGlare, uMirrored, uPhoto; uniform sampler2D uWall, uDesk, uBar;\n${SHADE}`)
      .replace('#include <opaque_fragment>', `
        vec3 glare = outgoingLight * uGlare * mix(1., .07, uOn);
        glare /= 1. + 2.6 * max(glare.r, max(glare.g, glare.b));
        gl_FragColor = vec4(glare, 1.);`)
      .replace('#include <dithering_fragment>', `
        float veil = clamp(max(gl_FragColor.r, max(gl_FragColor.g, gl_FragColor.b)), 0., 1.);
        vec2 bar = vS * vec2(${(PT.w / BAR[0]).toFixed(5)}, ${(PT.h / BAR[1]).toFixed(5)});
        vec2 uv = uPhoto > 0. ? vec2((vS.x - .5) * uPhoto + .5, vS.y) : vS;
        vec3 pic = texture2D(uDesk, uv, -.5).rgb;
        if (uPhoto == 0. && max(bar.x, bar.y) <= 1.) pic = texture2D(uBar, bar, -.5).rgb;
        gl_FragColor.rgb += pic * uOn * (1. - veil) * shade(vWorld, 0);
        gl_FragColor.a = 1.;
        if (uMirrored > .5) gl_FragColor = vec4(texture2D(uWall, vS).rgb * uOn * 2.4, 1.);   // 젖은 바닥에는 창 없이 배경화면만 비칩니다`);
  };
  m.customProgramCacheKey = () => 'mac-screen';
  m.userData = { u };
  return m;
}

/* ---------- 책상 ----------
   밝은 방에서는 그림자가, 어두운 방에서는 덮개 틈으로 새어 나온 빛이 앉습니다 */
const LEAK = `
  uniform vec3 uSeam[6]; uniform float uLeak;
  vec3 seam(float x, float blur) {
    vec3 sum = vec3(0.); float all = 0.;
    for (int i = 0; i < 6; i++) { float d = (x - (float(i) - 2.5) * .054) / blur, w = exp(-d * d); sum += uSeam[i] * w; all += w; }
    return sum / (all + .02);
  }`;
export const seam = { uSeam: { value: Array.from({ length: 6 }, () => new T.Color()) }, uLeak: { value: 0 } };
function desk() {
  const m = new T.Mesh(new T.PlaneGeometry(3, 2.4), new T.ShaderMaterial({
    uniforms: { ...shared, ...seam }, transparent: true, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor,
    vertexShader: 'varying vec3 vWorld; varying vec2 vP; void main() { vP = vec2(position.x, -position.y); vWorld = (modelMatrix * vec4(position, 1.)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.); }',
    fragmentShader: `varying vec3 vWorld; varying vec2 vP; uniform vec2 uSplit; ${SHADE}\n${LAMPS}\n${LEAK}
      void main() {
        vec2 p = vP;   // 맥이 돌면 함께 도는 자리
        float a = 1. - shade(vWorld, -1);
        vec2 q = abs(p) - vec2(.144, .099); float d = length(max(q, 0.)) + min(max(q.x, q.y), 0.) - .012;
        float sit = uDay * (1. - smoothstep(0., .3, uSplit.x));
        a = 1. - (1. - a * .5) * (1. - .42 * sit * (1. - smoothstep(-.004, .0055, d))) * (1. - .16 * sit * exp(-max(d, 0.) * 26.));
        // 틈에서 새어 나온 빛: 멀어질수록 옅어지고 색이 섞입니다. 틈은 앞이 가장 넓고 경첩 쪽으로 좁아집니다
        float f = length(vec2(max(abs(p.x) - .152, 0.), max(p.y - .1108, 0.))), gap = clamp((p.y + .1078) / .2186, 0., 1.);
        float corner = smoothstep(0., 1.5, atan(max(p.y - .1108, 0.), max(abs(p.x) - .152, .0001)));
        float side = smoothstep(.13, .2, abs(p.x)) * (1. - corner);   // 옆구리로는 앞보다 덜, 더 부드럽게 샙니다. 모서리를 돌며 이어집니다
        vec3 c = seam(p.x, .04 + f * .5) * (mix(.9, .2, side) * exp(-f * mix(34., 15., side)) + .3 * exp(-f * 11.) + .1 * exp(-f * 4.5)) * smoothstep(-.001, .001, d) * gap * gap * uLeak;
        c += lamps(vWorld, vec3(0., 1., 0.)) * (1. - uDay) * .5 * step(0., d) * smoothstep(-.12, .05, p.y);   // 화면의 뒤쪽 경계는 부드럽게
        c *= 1. - smoothstep(.5, 1.05, length(p));
        c = pow(max(c, 0.) * .5, vec3(1. / 2.2)) * smoothstep(0., .02, max(c.r, max(c.g, c.b)));
        c += (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) - .5) / 255. * step(.002, c.r + c.g + c.b);
        a = 1. - (1. - a) * (1. - .85 * uDay * clamp(max(c.r, max(c.g, c.b)), 0., 1.));   // 밝은 종이는 빛을 더해도 하얗기만 하므로, 그만큼 종이를 걷어 물들입니다
        gl_FragColor = vec4(max(c, 0.), clamp(a, 0., 1.));
      }`,
  }));
  m.rotation.x = -Math.PI / 2;
  m.position.y = BODY.foot;
  m.renderOrder = -2;
  m.frustumCulled = false;
  return m;
}
/** 자판이 빠져나간 자리에서 키캡까지 선 빛기둥. 빛깔은 배경화면을 따라 노을에서 하늘까지입니다 */
function beams() {
  const [P, C, K, I] = [[], [], [], []];
  KEYS.forEach(([, x, z, w, d], i) => {
    const o = P.length / 3;
    const [a, b] = [w * 0.4, d * 0.4];
    [[-a, -b], [a, -b], [a, b], [-a, b]].forEach(([u, v]) => { for (const y of [0, 1]) { P.push(x + u, y, z + v); C.push(x, z); K.push(i); } });
    for (let j = 0; j < 4; j++) { const [p, q] = [o + j * 2, o + ((j + 1) % 4) * 2]; I.push(p, q, p + 1, p + 1, q, q + 1); }
  });
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(P, 3));
  g.setAttribute('aCap', new T.Float32BufferAttribute(C, 2));
  g.setAttribute('_key', new T.Float32BufferAttribute(K, 1));
  g.setIndex(I);
  const m = new T.Mesh(g, new T.ShaderMaterial({
    uniforms: { ...shared, uMirrored: MIRRORED }, transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor,
    vertexShader: `varying float vV, vK, vX; varying vec3 vW; ${RISE}
      void main() {
        float k = gone(); vec3 p = position; vV = p.y; vK = k; vX = aCap.x;
        p.xz += aCap * .1 * k * p.y;
        p.y = mix(-.002, .0018 + rise(k), p.y);
        vW = (modelMatrix * vec4(p, 1.)).xyz;
        gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.);
      }`,
    fragmentShader: `uniform float uBack, uMirrored; varying float vV, vK, vX; varying vec3 vW; ${HUE}
      void main() {
        float face = abs(dot(normalize(cross(dFdx(vW), dFdy(vW))), normalize(cameraPosition - vW)));   // 비스듬한 면은 옅게: 네모난 상자가 아니라 빛으로 보이게
        vec3 c = hue(vX) * (.008 + .1 * exp(-vV * 4.2)) * face * vK * uBack;
        c = pow(1. - exp(-c), vec3(1. / 2.2));
        c += (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) - .5) / 255.;
        gl_FragColor = vec4(max(c, 0.), max(c.r, max(c.g, c.b)) * .9);
        ${UNDO}
      }`,
  }));
  m.frustumCulled = false;
  m.renderOrder = 4;
  m.visible = false;
  return m;
}
/** 층과 층 사이로 새어 나오는 빛 한 장. 네모 바깥으로 번지며 앞뒤의 층을 물들입니다. inner는 네모 안의 밝기, tint는 자리(vec2 vP)의 빛깔 */
function sheet(w, h, r, inner, tint, uniforms = {}) {
  const M = 0.1;
  const m = new T.Mesh(new T.PlaneGeometry(w + M * 2, h + M * 2), new T.ShaderMaterial({
    uniforms: { uOn: { value: 0 }, uMirrored: MIRRORED, uHue: shared.uHue, ...uniforms }, transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor,
    vertexShader: 'varying vec2 vP; void main() { vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `uniform float uOn, uMirrored; varying vec2 vP; ${HUE} ${tint}
      void main() {
        vec2 q = abs(vP) - vec2(${w / 2}, ${h / 2}) + ${r};
        float s = length(max(q, 0.)) + min(max(q.x, q.y), 0.) - ${r}, d = max(s, 0.);
        vec3 c = tint() * (3. * exp(-d * 190.) + exp(-d * 46.)) * mix(${inner.toFixed(2)}, 1., smoothstep(-.004, .001, s)) * smoothstep(${M}, ${M * 0.4}, d) * uOn;
        c = pow(1. - exp(-c), vec3(1. / 2.2));
        c += (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) - .5) / 255.;
        gl_FragColor = vec4(max(c, 0.), max(c.r, max(c.g, c.b)) * .9);
        ${UNDO}
      }`,
  }));
  m.frustumCulled = false;
  m.renderOrder = 1;
  m.visible = false;
  return m;
}
/** 화면과 테두리 사이: 화면의 가장자리 빛깔이 번집니다 */
function halo(wall) {
  const m = sheet(SCREEN.w, SCREEN.h, 0.006, 0, `uniform sampler2D uWall;
    vec3 tint() {
      vec2 at = clamp(vP / vec2(${SCREEN.w}, ${SCREEN.h}) + .5, .06, .94); at.y = 1. - at.y;
      vec3 sum = vec3(0.);
      for (int i = -1; i < 2; i++) for (int j = -1; j < 2; j++) sum += textureLod(uWall, at + vec2(i, j) * .06, 4.).rgb;
      return sum / 8.;
    }`, { uWall: { value: wall } });
  m.position.set(SCREEN.x + SCREEN.w / 2, SCREEN.y - SCREEN.h / 2, SCREEN.z);
  return m;
}
/** 몸통과 밑판 사이: 덮개 틈으로 새던 빛과 같은 빛깔 */
function belly() {
  const m = sheet(BODY.w - 0.004, BODY.d - 0.004, 0.011, 0.5, 'vec3 tint() { return hue(vP.x) * .075; }');
  m.rotation.x = -Math.PI / 2;
  return m;
}
/** 틈에서 뿜어 나와 공기에 걸린 빛 */
function haze() {
  const m = new T.Mesh(new T.PlaneGeometry(0.9, 0.36), new T.ShaderMaterial({
    uniforms: { ...seam, uGap: { value: 0 }, uFront: { value: 1 }, uMirrored: MIRRORED }, transparent: true, depthWrite: false, depthTest: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor,
    vertexShader: 'varying vec2 vP; void main() { vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `varying vec2 vP; uniform float uGap, uFront, uMirrored; ${LEAK}
      void main() {
        float y = max(abs(vP.y) - uGap * .5, 0.) * (vP.y > 0. ? 1.9 : 1.), x = .152 - abs(vP.x);   // 덮개가 위를 막아 빛은 아래로 더 흐르고, 틈의 양 끝에서는 멀리 간 빛일수록 천천히 사그라집니다
        vec3 c = seam(vP.x, .035 + y * .4) * (.5 * exp(-y * 150.) * smoothstep(-.008, .035, x) + .16 * exp(-y * 38.) * smoothstep(-.05, .07, x) + .05 * exp(-y * 13.) * smoothstep(-.17, .13, x)) * uLeak * uFront * (1. - smoothstep(.016, .066, uGap));
        c *= (1. - smoothstep(.2, .45, abs(vP.x))) * (1. - smoothstep(.08, .18, abs(vP.y)));
        c = pow(max(c, 0.) * .55, vec3(1. / 2.2)) * smoothstep(0., .012, max(c.r, max(c.g, c.b)));
        c += (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) - .5) / 255. * step(.002, c.r + c.g + c.b);
        gl_FragColor = vec4(max(c, 0.), 0.);
        ${UNDO}
      }`,
  }));
  m.renderOrder = 6;
  m.frustumCulled = false;
  return m;
}
