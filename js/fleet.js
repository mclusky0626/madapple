/* =====================================================================
   아이폰 여러 대. 부품마다 인스턴스로 묶어, 몇 대를 놓아도 그리는 횟수가 같습니다.

     const fleet = await loadFleet(12);
     stage.scene.add(fleet.root);
     fleet.set(0, { x, y, z, yaw, pitch, roll, scale, show });    ax·ay·az를 주면 그 점이 (x, y, z)에 옵니다
     fleet.paint(0, 'glacier');           색 바꾸기
     fleet.screen(0, texture);            화면 그림. null이면 꺼진 화면
     fleet.app(0, 1);                     잠금 화면이 걷히고 앱이 보이는 정도 (js/feed.js)
     fleet.lit(0, 0.5);                   잠금 화면 위로 흐르는 빛 (js/flow.js)
     fleet.iris(0, 2.8);                  메인 카메라 조리개 (f/1.48 – f/4)
     fleet.apart(0, 1);                   메인 카메라의 부품이 축을 따라 벌어진 정도 (0 – 1)
     fleet.commit();
     fleet.cast(camera);                  카메라가 정해진 뒤에 부르면, 화면에 보이는 휴대폰과 거기에 그림자를 드리우는 휴대폰만 셈합니다

   원점은 몸체 한가운데, 화면은 +z를 봅니다. 단위는 미터.
   ===================================================================== */
import { T, RAD, clamp, glb, picture, texture } from './stage.js';
import { FINISH, parts, solo, pane } from './finish.js';
import { FLOW } from './flow.js';

export { FINISH };
export const PHONE = { w: 0.07196, h: 0.14976, d: 0.00875 };
/** 화면 네모의 왼쪽 위 모서리와 크기. 앱은 375 × 812pt입니다 */
export const SCREEN = { x: -0.03334, y: 0.0722441, z: 0.00443, w: 0.0666807, h: 0.1444882 };
/** 메인 카메라의 한가운데 */
export const LENS = { x: 0.021593, y: 0.041327, z: -0.00834 };

/* 조리개 날 여섯 장의 기울기(도) → 구멍의 지름(mm). 모델의 날을 축에 끼워 돌려 가며 쟀습니다 */
const OPEN = 3.739;
const SLOPE = 0.1917;
export const STOPS = [1.48, 1.8, 2.8, 4];
/** 조리개 구멍의 반지름 (mm) */
export const holeOf = (f) => (OPEN * STOPS[0]) / f / 2;
const bladeAngle = (f) => -(OPEN - (OPEN * STOPS[0]) / f) / SLOPE;

/* ---------- 카메라 벌리기 ----------
   메인 카메라의 부품마다 축을 따라 앞으로 나오는 거리(mm)와 벌어졌을 때 드러나는 금속의 거칠기.
   z0·z1은 부품의 앞과 뒤, r은 축에서 가장 먼 곳, n은 같은 도형 안에서의 차례입니다.
   작은 렌즈와 고리는 가까이서 보면 각이 져 있어, 안으로 조금 물러나 숨고 그 자리에 새로 깎은 것이 섭니다(js/optics.js) */
const HIDE = [-60, 0];
const TAKE = {
  clear: () => HIDE,
  lens: () => HIDE,
  iris: () => HIDE,
  bits: (z0, z1, r) => (r > 7 ? [44, 0.2] : z0 < -8.5 ? [44, 0.5] : z1 > -6 ? [0, 0] : HIDE),
  blades: (z0, z1, r, n) => [30 + n * 1.25, 0.34],
};
/** 카메라 둘레에서 이어진 덩어리를 찾아 꼭짓점마다 [나오는 거리(m), 거칠기]를 새깁니다 */
function take(g, far) {
  const p = g.attributes.position;
  const ix = g.index.array;
  const out = new Float32Array(p.count * 2);
  const off = (i) => Math.hypot(p.getX(i) - LENS.x, p.getY(i) - LENS.y) * 1000;
  const up = new Map();
  const id = (i) => [p.getX(i), p.getY(i), p.getZ(i)].map((v) => Math.round(v * 2e5)).join();
  const top = (k) => { while (up.get(k) !== k) k = up.get(k); return k; };
  const mine = [];
  for (let t = 0; t < ix.length; t += 3) {
    if (off(ix[t]) > 7.6 || p.getZ(ix[t]) > -0.004) continue;
    const k = [0, 1, 2].map((n) => { const v = id(ix[t + n]); if (!up.has(v)) up.set(v, v); return v; });
    up.set(top(k[1]), top(k[0]));
    up.set(top(k[2]), top(k[0]));
    mine.push(ix[t], ix[t + 1], ix[t + 2]);
  }
  const lumps = new Map();
  for (const i of mine) { const k = top(id(i)); if (!lumps.has(k)) lumps.set(k, new Set()); lumps.get(k).add(i); }
  [...lumps.values()].forEach((l, n) => {
    const z = [...l].map((i) => p.getZ(i) * 1000);
    const [d, rough] = far(Math.min(...z), Math.max(...z), Math.max(...[...l].map(off)), n);
    for (const i of l) out.set([d / 1000, rough], i * 2);
  });
  g.setAttribute('_out', new T.BufferAttribute(out, 2));
}

/* 라이다와 플래시. 창은 각이 져 있는데 그것이 앉은 구멍은 둥글어, 틈으로 구멍의 벽과 휴대폰 너머가 비칩니다.
   창 바로 밑에 같은 빛깔의 둥근 테를 깔고 벽도 그 빛깔로 칠해(well) 둘레를 둥글게 잇습니다. 라이다 창의 옆면은 비스듬한 빛에 하얀 금으로 보여 뺍니다.
   [x, y, 테가 놓이는 z, 테의 안쪽 반지름 (mm), 부품 번호, 이보다 안쪽에 있는 면은 뺍니다] */
const WELL = { r: 3.36, z: -7.02, at: [[-22.155, 40.78, -6.99, 3, 2, -7.05], [-22.142, 61.086, -6.7, 3.1, 12, 0]] };
function brim(g) {
  const [from, n] = [g.attributes.position.count, 64];
  const { _part, position } = g.attributes;
  const deep = (i) => WELL.at.some((w) => Math.round(_part.getX(i)) === w[4] && position.getZ(i) * 1000 > w[5]);
  const ix = [...g.index.array].filter((_, i, all) => !all.slice(i - i % 3, i - i % 3 + 3).some(deep));
  for (const [k, a] of Object.entries(g.attributes)) {
    const d = new Float32Array((from + WELL.at.length * n * 2) * a.itemSize);
    for (let i = 0; i < from; i++) for (let c = 0; c < a.itemSize; c++) d[i * a.itemSize + c] = a.getComponent(i, c);
    WELL.at.forEach(([x, y, z, r, part], w) => {
      for (let i = 0; i < n * 2; i++) {
        const [t, far] = [(i >> 1) * Math.PI * 2 / n, i & 1 ? WELL.r : r];
        const v = { position: [x + far * Math.cos(t), y + far * Math.sin(t), z].map((m) => m / 1000), normal: [0, 0, -1], _part: [part], _ao: [1] }[k];
        if (v) d.set(v, (from + w * n * 2 + i) * a.itemSize);
      }
    });
    g.setAttribute(k, new T.BufferAttribute(d, a.itemSize));
  }
  WELL.at.forEach((_, w) => {
    for (let i = 0; i < n; i++) { const [a, b] = [i, (i + 1) % n].map((j) => from + (w * n + j) * 2); ix.push(a, b + 1, a + 1, a, b, b + 1); }
  });
  g.setIndex(ix);
}

const num = (v) => v.toFixed(5);
const vec = (a, n) => `vec${n}(${a.slice(0, n).map(num).join(',')})`;

/* ---------- 셰이더 덧대기 ----------
   iFin  = (색 번호, –, –, 조리개 각도)
   iMore = (보이는 정도, 카메라가 벌어진 정도, 그림자를 드리우는 휴대폰들, –)  보이는 정도가 1보다 작으면 종이 바탕으로 스며듭니다 */
const VERT_HEAD = `
attribute vec4 iFin; attribute vec4 iMore;
varying float vShow; varying vec3 vWorld; flat varying int vF; flat varying int vCasts;
#if defined(F_LAYER) || defined(F_PANE)
  attribute vec2 fuv; varying vec2 vFuv;
#endif
#ifdef F_PART
  attribute float _part; attribute float _ao; uniform sampler2D uTable;
  flat varying vec4 vC; flat varying vec2 vMR; varying float vAo;
#endif
#ifdef F_BLADE
  attribute vec2 _pivot;
#endif
#ifdef F_APART
  attribute vec2 _out; varying vec2 vOut;
#endif
#ifdef F_WELL
  varying vec3 vIn;
#endif
`;
const VERT = `
#include <begin_vertex>
vShow = iMore.x; vF = int(iFin.x + .5);
#ifdef F_WELL
  vIn = position * 1000.;
#endif
#if defined(F_LAYER) || defined(F_PANE)
  vFuv = fuv;
#endif
#ifdef F_PART
  int part = int(_part + .5);
  vC = texelFetch(uTable, ivec2(part, vF * 2), 0);
  vMR = texelFetch(uTable, ivec2(part, vF * 2 + 1), 0).xy;
  vAo = _ao;
#endif
#ifdef F_BLADE
  { vec2 q = _pivot / 20.; float a = iFin.w, c = cos(a), s = sin(a); transformed.xy = mat2(c, s, -s, c) * (transformed.xy - q) + q; }
#endif
#ifdef F_APART
  transformed.z -= max(_out.x * iMore.y, -.003);
  vOut = vec2(step(.0001, abs(_out.x)) * smoothstep(0., .2, iMore.y), _out.y);
  #ifdef F_PART
    vAo = mix(vAo, 1., vOut.x);
  #endif
#endif
vWorld = (instanceMatrix * vec4(transformed, 1.)).xyz; vCasts = int(iMore.z + .5);
`;
const FRAG_HEAD = `
varying float vShow; varying vec3 vWorld; flat varying int vF; flat varying int vCasts;
uniform float uGain[4]; uniform vec4 uCast[PHONES * 4];
float gShade = 1.;
/* 다른 휴대폰이 드리운 그림자. 휴대폰을 모서리가 둥근 판으로 보고, 빛 쪽으로 쏜 선이 판의 가장자리에서
   얼마나 떨어져 지나는지로 셈합니다. 멀리서 드리운 그림자일수록 번집니다. 그림자 지도를 쓰지 않아 얼룩이 없습니다.
   uCast = 휴대폰마다 네 줄: 판까지의 거리와, 판에 닿는 자리의 x와 y를 내는 식, (휴대폰의 배율, 그림자의 세기).
   vCasts = 이 휴대폰에 그림자를 드리우는 것들의 번호를 네 비트씩 이은 수 */
float others() {
  float lit = 1.; vec4 at = vec4(vWorld, 1.);
  for (int m = vCasts; m > 0; m >>= 4) {
    int k = (m & 15) * 4 - 4; float t = dot(uCast[k], at);
    if (t <= 0. || t > 2.) continue;
    vec2 h = abs(vec2(dot(uCast[k + 1], at), dot(uCast[k + 2], at))) - vec2(HALF_W, HALF_H) + .0118, o = uCast[k + 3].xy;
    float d = length(max(h, 0.)) + min(max(h.x, h.y), 0.) - .0118, w = (.0025 + .17 * t) * o.x;
    lit *= mix(1., smoothstep(-w, w, d), o.y);
  }
  return lit;
}
#ifdef F_LAYER
  uniform mediump sampler2DArray uLayers; varying vec2 vFuv;
#endif
#ifdef F_PANE
  uniform vec3 uPane[16]; varying vec2 vFuv;
  vec3 pane(int f) { float v = fract(vFuv.y); int i = f * 4; vec3 c = uPane[i] + v * (uPane[i + 1] + v * (uPane[i + 2] + v * uPane[i + 3])); return sRGBTransferEOTF(vec4(c, 1.)).rgb; }
#endif
#ifdef F_PART
  flat varying vec4 vC; flat varying vec2 vMR; varying float vAo;
#endif
#ifdef F_APART
  varying vec2 vOut;
#endif
#ifdef F_WELL
  varying vec3 vIn;
  /* 구멍의 벽인지 (x는 라이다, y는 플래시) */
  vec2 well() { return step(vec2(${WELL.at.map((w) => `distance(vIn.xy, vec2(${num(w[0])}, ${num(w[1])}))`).join(', ')}), vec2(${num(WELL.r)})) * step(${num(WELL.z)}, vIn.z); }
#endif
`;
/* 색마다 밝기를 조금씩 맞춥니다. 밝은 종이 위에서 실버와 글레이셔는 하얗게 날아가고 블랙과 버건디는 가라앉습니다 */
const EVEN = [1.12, 0.82, 0.74, 1.3];
const GAIN = { value: EVEN };
/** 캔버스의 실제 픽셀 크기. 무대가 크기를 바꿀 때마다 채웁니다 */
export const RES = { value: new T.Vector2(1, 1) };
const row = (name) => solo[name];
const pick = (list, n) => `(vF == 0 ? ${n(list[0])} : vF == 1 ? ${n(list[1])} : vF == 2 ? ${n(list[2])} : ${n(list[3])})`;

function dress(mat, name, uniforms, defines, count) {
  mat.defines = Object.assign(mat.defines || {}, defines, { PHONES: count, HALF_W: num(PHONE.w / 2), HALF_H: num(PHONE.h / 2) });
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms, { uGain: GAIN });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>' + VERT_HEAD).replace('#include <begin_vertex>', VERT);
    let f = s.fragmentShader.replace('#include <common>', '#include <common>' + FRAG_HEAD);
    if (solo[name]) {
      const c = (v) => vec(v, 3);
      const m = (v) => num(v[3]);
      const color = defines.F_LAYER
        ? 'texture(uLayers, vec3(vFuv, float(vF))).rgb'
        : defines.F_PANE ? 'pane(vF)' : pick(row(name), c);
      f = f.replace('#include <color_fragment>', `diffuseColor.rgb = ${color};`)
        .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>\nmetalnessFactor = ${pick(row(name), m)};`);
      if (defines.F_WELL) f = f.replace('#include <normal_fragment_begin>', `{
        vec2 at = well();
        diffuseColor.rgb = mix(mix(diffuseColor.rgb, vec3(.012), at.x), ${pick(parts[12].v, c)}, at.y);
        roughnessFactor = mix(mix(roughnessFactor, .08, at.x), .4, at.y);
        metalnessFactor = mix(mix(metalnessFactor, 1., at.x), 0., at.y);
      }
      #include <normal_fragment_begin>`);
    }
    if (defines.F_PART) {
      f = f.replace('#include <color_fragment>', 'diffuseColor = vC;')
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vMR.x;')
        .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vMR.y;')
        .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse *= vAo; reflectedLight.indirectSpecular *= mix(.12, 1., vAo) * vAo;');
    }
    // 몸체 속에서는 검게 묻혀 있던 경통과 날이, 벌어지면 깎은 금속으로 드러납니다
    if (name === 'blades') {
      f = f.replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = mix(diffuseColor.rgb, vec3(.5, .5, .54), vOut.x);')
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, vOut.y, vOut.x);')
        .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = mix(metalnessFactor, 1., vOut.x);');
    }
    if (defines.F_PART && defines.F_APART) {
      f = f.replace('diffuseColor = vC;', 'float bare = vOut.y > 0. ? vOut.x : 0.; diffuseColor = vC; diffuseColor.rgb = mix(vC.rgb, vec3(.085, .085, .092), bare);')
        .replace('float roughnessFactor = vMR.x;', 'float roughnessFactor = mix(vMR.x, vOut.y, bare);')
        .replace('float metalnessFactor = vMR.y;', 'float metalnessFactor = mix(vMR.y, 1., bare);');
    }
    // 다른 휴대폰이 드리운 그림자를 주변 반사에도 조금 남겨, 겹친 자리가 떠 보이지 않게 합니다
    f = f.replace('#include <lights_fragment_begin>', 'gShade = others();\n' + T_LIGHTS)
      .replace('#include <aomap_fragment>', '#include <aomap_fragment>\n{ float o = mix(.34, 1., gShade); reflectedLight.indirectSpecular *= o; reflectedLight.indirectDiffuse *= o; }');
    if (defines.F_PART) f = f.replace('reflectedLight.indirectDiffuse *= vAo;', '{ float o = mix(.34, 1., gShade); reflectedLight.indirectSpecular *= o; reflectedLight.indirectDiffuse *= o; } reflectedLight.indirectDiffuse *= vAo;');
    if (solo[name] || defines.F_PART) f = f.replace('#include <opaque_fragment>', 'outgoingLight *= uGain[vF];\n#include <opaque_fragment>');
    // 덜 보이는 휴대폰은 투명해지지 않고 종이 바탕으로 스며듭니다 (앞뒤로 겹친 것이 비치지 않습니다)
    s.fragmentShader = f.replace('#include <dithering_fragment>', '#include <dithering_fragment>\n' + (mat.transparent ? `gl_FragColor.a *= vShow${defines.F_APART ? ' * (1. - vOut.x)' : ''};` : 'gl_FragColor *= vShow;'));
  };
  mat.customProgramCacheKey = () => `fleet-${name}-${count}`;
  return mat;
}
// three의 조명 조각에 '다른 휴대폰이 가린 정도'를 끼워 넣습니다
const T_LIGHTS = T.ShaderChunk.lights_fragment_begin.replace('getDirectionalLightInfo( directionalLight, directLight );', '$& directLight.color *= gShade;');

/** 세로로 네 칸을 이은 그림 → 색마다 한 겹인 배열 텍스처 */
function layers(img) {
  const s = img.naturalWidth;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s * 4;
  const x = c.getContext('2d', { willReadFrequently: true });
  x.drawImage(img, 0, 0);
  const t = new T.DataArrayTexture(new Uint8Array(x.getImageData(0, 0, s, s * 4).data.buffer), s, s, 4);
  t.format = T.RGBAFormat;
  t.colorSpace = T.SRGBColorSpace;
  t.minFilter = T.LinearMipmapLinearFilter;
  t.magFilter = T.LinearFilter;
  t.wrapS = t.wrapT = T.RepeatWrapping;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}
function table() {
  const d = new Float32Array(parts.length * 8 * 4);
  parts.forEach((p, i) => p.v.forEach((v, f) => {
    d.set([v[0], v[1], v[2], p.o], (f * 2 * parts.length + i) * 4);
    d.set([v[4], v[3], 0, 0], ((f * 2 + 1) * parts.length + i) * 4);
  }));
  const t = new T.DataTexture(d, parts.length, 8, T.RGBAFormat, T.FloatType);
  t.needsUpdate = true;
  return t;
}
/** 압축을 풀어 미터 단위의 도형으로 바꿉니다 */
function unpack(mesh) {
  const src = mesh.geometry;
  const g = new T.BufferGeometry();
  g.setIndex(src.index);
  for (const [k, a] of Object.entries(src.attributes)) {
    if (k === 'position' || k.startsWith('_') || a.isInterleavedBufferAttribute) {
      const f = new Float32Array(a.count * a.itemSize);
      for (let i = 0; i < a.count; i++) for (let c = 0; c < a.itemSize; c++) f[i * a.itemSize + c] = a.getComponent(i, c);
      g.setAttribute(k, new T.BufferAttribute(f, a.itemSize));
    } else g.setAttribute(k, a);
  }
  mesh.updateWorldMatrix(true, false);
  const p = g.attributes.position;
  p.applyMatrix4(mesh.matrixWorld);
  return g;
}
/* ---------- 화면 ----------
   화면마다 따로 그립니다. 'live'면 그 자리의 캔버스를 비워 밑에 깔린 DOM이 보이고, 유리의 반사만 남습니다 */
/* iPad를 돌리면 화면 속 그림이 따라 돌며 다시 바로 섭니다. 그림 밖은 검게 비웁니다 */
const SPIN = `vec3 spun(sampler2D t, vec2 uv, float k) {
  float a = k * 1.5707963, c = cos(a), s = sin(a);
  vec2 q = (uv - .5) * vec2(1.3302, 1.);
  q = vec2(c * q.x - s * q.y, s * q.x + c * q.y) / vec2(1.3302, 1.) + .5;
  vec2 in01 = step(vec2(0.), q) * step(q, vec2(1.));
  return texture2D(t, q).rgb * in01.x * in01.y;
}`;
/* 물결: uDrops = (떨어진 자리 u, v, 지난 시간, 세기). 유리에 서 있는 것은 uMirror에 뒤집어 그려 둔 그림으로 비칩니다. uPond는 비치는 정도 */
const POND = `
  uniform vec4 uDrops[8]; uniform sampler2D uMirror; uniform float uPond;
  vec3 pond(vec2 at) {
    vec3 sum = vec3(0.);
    for (int i = 0; i < 8; i++) {
      vec4 k = uDrops[i]; vec2 d = (at - k.xy) * vec2(1.3302, 1.); float r = length(d) + 1e-4, f = r - k.z * .62;
      float w = sin(f * 88.) * exp(-f * f * 210. - k.z * 2.1) * k.w * smoothstep(.0, .06, k.z);
      sum += vec3(d / r * w, w);
    }
    return sum;
  }`;
/** gain: 유리에 비치는 빛의 세기, clear: 진짜 앱이 보이는 자리에 남길 반사의 비율, pond: 물결과 비침을 쓸지, flow: 노래가 나올 때 흐를 빛,
    app: 그림 위에 앱을 그리는 셰이더 조각 { key, uniforms, head, body }. body는 자리 at(0 – 1)에서 빛의 양 pic을 고칩니다 */
export function screenMaterial(gain = 1, clear = 1, pond = false, flow = null, app = null) {
  const u = { uA: { value: null }, uB: { value: null }, uOn: { value: 1 }, uHole: { value: 0 }, uShow: { value: 1 }, uGain: { value: gain }, uClear: { value: clear }, uMix: { value: -1 }, uSpin: { value: 0 }, uRes: RES };
  const blank = new T.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
  blank.needsUpdate = true;
  u.uA.value = u.uB.value = blank;
  const m = new T.MeshStandardMaterial({ color: 0, roughness: 0.07, metalness: 0, envMapIntensity: 0.34 });
  m.toneMapped = false;
  m.blending = T.NoBlending;
  if (pond) { m.defines = { ...m.defines, F_POND: 1 }; u.uDrops = { value: Array.from({ length: 8 }, () => new T.Vector4(0.5, 0.5, 99, 0)) }; u.uMirror = { value: blank }; u.uPond = { value: 1 }; }
  if (flow) { m.defines = { ...m.defines, F_FLOW: 1 }; u.uLit = { value: 0 }; }
  if (app) u.uUp = { value: 0 };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u, flow ? flow.uniforms : null, app ? app.uniforms : null);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vS;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvS = uv;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vS; uniform sampler2D uA, uB; uniform float uOn, uShow, uGain, uClear, uMix, uSpin, uHole; uniform vec2 uRes;\n' + SPIN + (pond ? POND : '') + (flow ? `uniform float uLit;${FLOW}` : '') + (app ? app.head : ''))
      .replace('#include <opaque_fragment>', `
        vec3 glare = outgoingLight * uGain * mix(1., uClear, ${flow && app ? 'uUp' : 'uHole'});
        glare /= 1. + 2.2 * max(glare.r, max(glare.g, glare.b)); // 비스듬히 볼 때 화면이 하얗게 날아가지 않게
        vec2 at = vS;
        #ifdef F_POND
          vec3 wave = pond(vS);
          at += wave.xy * vec2(.0113, .015);
          vec3 seen = texture2D(uMirror, gl_FragCoord.xy / uRes + wave.xy * .012).rgb;
          glare += seen / (1. + seen) * uPond * (.12 + 1.1 * pow(1. - clamp(dot(normal, normalize(vViewPosition)), 0., 1.), 4.)) + max(wave.z, 0.) * vec3(.085, .1, .12);
        #endif
        vec3 pic = uMix < 0. ? texture2D(uA, at).rgb : mix(spun(uA, at, uSpin), spun(uB, at, uSpin - 1.), uMix);
        #ifdef F_FLOW
          if (uLit > 0.) pic = mix(pic, flow((gl_FragCoord.xy - .5 * uRes) / uRes.y), uLit);
          glare *= 1. - .8 * uLit;                               // 화면이 밝아지면 유리에 비친 방은 묻힙니다
        #endif
        ${app ? app.body : ''}
        pic *= uOn * (1. - uHole);
        gl_FragColor = vec4(glare + pic * (1. - dot(glare, vec3(.333))), 1.);`)
      .replace('#include <dithering_fragment>', `
        float veil = clamp(max(gl_FragColor.r, max(gl_FragColor.g, gl_FragColor.b)), 0., 1.);
        gl_FragColor.a = mix(1., veil, uHole);
        gl_FragColor *= uShow;`);
  };
  m.customProgramCacheKey = () => (app ? `screen-${app.key}` : pond ? 'screen-pond' : flow ? 'screen-flow' : 'screen');
  m.userData = { u, blank };
  return m;
}

/** flow를 주면 화면마다 그 빛의 한 조각이 흐릅니다 */
export async function loadFleet(count, { file = 'assets/iphone/iphone.glb', flow = null, app = null } = {}) {
  const [gltf, bands, ports, flash] = await Promise.all([
    glb(file), ...['bands', 'ports', 'flash'].map((n) => picture(`assets/iphone/${n}.webp`)),
  ]);
  return new Fleet(gltf.scene, { bands: layers(bands), ports: layers(ports), flash: layers(flash) }, count, flow, app);
}

const E = new T.Euler(0, 0, 0, 'YXZ');
const Q = new T.Quaternion();
const P = new T.Vector3();
const S = new T.Vector3();
const I = new T.Matrix4();
const HALF = Math.hypot(PHONE.w, PHONE.h, PHONE.d) / 2;
const LAST = { glass: 0.3, bezel: 0.4, body: 0.5 };   // 넓은 면은 그 위에 얹힌 부품보다 나중에 그립니다. 가려진 자리를 두 번 칠하지 않습니다

class Fleet {
  constructor(model, tex, count, flow, app) {
    this.count = count;
    this.root = new T.Group();
    this.matrices = Array.from({ length: count }, () => new T.Matrix4());
    this.iMat = new T.InstancedBufferAttribute(new Float32Array(count * 16), 16);
    this.iFin = new T.InstancedBufferAttribute(new Float32Array(count * 4), 4);
    this.iMore = new T.InstancedBufferAttribute(new Float32Array(count * 4), 4);
    this.sent = [this.iMat, this.iFin, this.iMore].map((a) => a.clone().setUsage(T.DynamicDrawUsage));   // 그래픽카드에 올리는 것. 보이는 휴대폰만 앞에서부터 채웁니다
    this.parts = [];
    for (let i = 0; i < count; i++) { this.iFin.setXYZW(i, 0, 0, 0, 0); this.iMore.setX(i, 1); }
    const uTable = { value: table() };
    this.uInv = { value: Array.from({ length: count }, () => new T.Matrix4()) };
    this.uCast = { value: Array.from({ length: count * 4 }, () => new T.Vector4()) };
    this.toSun = new T.Vector3(-0.35, 0.75, 0.9).normalize();
    this.screens = [];
    model.updateMatrixWorld(true);
    const meshes = {};
    model.traverse((o) => { if (o.isMesh) meshes[o.name] = o; });
    for (const [name, mesh] of Object.entries(meshes)) {
      const g = unpack(mesh);
      if (name === 'screen') { this.screenGeo = g; continue; }
      const mat = mesh.material.clone(); // 작은 부품끼리는 재질 하나를 나눠 씁니다
      const uniforms = { uCast: this.uCast };
      const defines = {};
      if (solo[name]) {
        if (tex[name]) {
          defines.F_LAYER = 1;
          uniforms.uLayers = { value: tex[name] };
          g.setAttribute('fuv', g.attributes.uv);
        } else if (name !== 'body') {
          defines.F_PANE = 1;
          uniforms.uPane = { value: pane.flat().map((c) => new T.Vector3(...c)) };
          g.setAttribute('fuv', g.attributes.uv1);
        }
        mat.color.set(0xffffff);
      }
      if (g.attributes._part) { defines.F_PART = 1; uniforms.uTable = uTable; if (name === 'clear') mat.transparent = true; }
      if (name === 'blades') defines.F_BLADE = 1;
      if (name === 'body') defines.F_WELL = 1;
      if (name === 'bits') brim(g);
      if (TAKE[name]) { defines.F_APART = 1; take(g, TAKE[name]); }
      if (name === 'bezel') { mat.color.set(0); mat.roughness = 0.6; mat.clearcoat = 0.06; mat.specularIntensity = 0.35; }
      if (name === 'blades') mat.color.setScalar(2.6);
      if (name.startsWith('iris')) mat.color.setScalar(1.7);
      mat.dithering = true; // 완만한 그러데이션에 층이 지지 않게
      if (mat.transparent) mat.depthWrite = false;
      dress(mat, name, uniforms, defines, count);
      this.add(g, mat, name);
    }
    const key = new T.DirectionalLight(0xffffff, 1.1);
    key.position.copy(this.toSun);
    this.root.add(key, key.target);
    for (let i = 0; i < count; i++) {
      const m = new T.Mesh(this.screenGeo, screenMaterial(1, 0.22, false, flow, app));
      m.matrixAutoUpdate = false;
      m.frustumCulled = false;
      m.matrix = m.matrixWorld = this.matrices[i];
      m.matrixWorldAutoUpdate = false;
      m.renderOrder = -1;
      this.screens.push(m);
      this.root.add(m);
    }
  }
  add(g, mat, name) {
    g.setAttribute('iFin', this.sent[1]);
    g.setAttribute('iMore', this.sent[2]);
    const m = new T.InstancedMesh(g, mat, this.count);
    m.instanceMatrix = this.sent[0];
    this.parts.push(m);
    m.frustumCulled = false;
    m.name = name;
    m.renderOrder = mat.transparent ? 2 : LAST[name] || 0;
    this.root.add(m);
    return m;
  }

  /** onto는 휴대폰이 올라선 바닥이 기운 만큼의 행렬 */
  set(i, p, onto) {
    E.set(p.pitch * RAD, p.yaw * RAD, p.roll * RAD);
    Q.setFromEuler(E);
    const s = p.show > 0.001 ? p.scale : 0;
    P.set(p.x, p.y, p.z);
    if (p.ax || p.ay || p.az) P.sub(S.set(p.ax, p.ay, p.az).multiplyScalar(p.scale).applyQuaternion(Q));
    this.matrices[i].compose(P, Q, S.setScalar(s || 1e-6));
    if (onto) this.matrices[i].premultiply(onto);
    this.matrices[i].toArray(this.iMat.array, i * 16);
    this.uInv.value[i].copy(this.matrices[i]).invert();
    this.iMore.array[i * 4] = p.show;
    this.screens[i].visible = s > 0;
    this.screens[i].material.userData.u.uShow.value = p.show;
  }
  paint(i, name) { this.iFin.setX(i, FINISH.indexOf(name)); }
  finish(i) { return FINISH[this.iFin.getX(i)]; }
  iris(i, f) { this.iFin.setW(i, bladeAngle(f) * RAD * -1); }
  /** 메인 카메라가 벌어진 정도 (0 – 1). 1보다 크면 그만큼 더 벌어집니다 */
  apart(i, k) { this.iMore.setY(i, k); }
  /** hole은 그림을 걷어 밑의 DOM을 보이는 정도 (0 – 1) */
  screen(i, picture, hole = 0) {
    const { u, blank } = this.screens[i].material.userData;
    u.uA.value = picture || blank;
    u.uHole.value = hole;
  }
  /** 앱이 보이는 정도 (0 – 1) */
  app(i, on) { this.screens[i].material.userData.u.uUp.value = on; }
  /** 잠금 화면 위로 흐르는 빛의 정도 (0 – 1) */
  lit(i, on) { this.screens[i].material.userData.u.uLit.value = on; }
  /** 화면 밝기 0 – 1 */
  glow(i, on) { this.screens[i].material.userData.u.uOn.value = on; }
  /** 무대 좌표(px)에 놓인 가장 앞쪽 휴대폰의 번호. 없으면 -1 */
  pick(stage, px, py) {
    const o = new T.Vector3();
    const d = new T.Vector3((px / stage.w) * 2 - 1, 1 - (py / stage.h) * 2, 0.5).unproject(stage.cam).sub(stage.cam.position);
    let [best, near] = [-1, Infinity];
    const half = [PHONE.w / 2, PHONE.h / 2, PHONE.d / 2];
    for (let i = 0; i < this.count; i++) {
      if (!this.screens[i].visible || this.iMore.getX(i) < 0.5) continue;
      const inv = I.copy(this.matrices[i]).invert();
      o.copy(stage.cam.position).applyMatrix4(inv);
      P.copy(d).transformDirection(inv);
      const s = d.length() / S.setFromMatrixScale(this.matrices[i]).x;
      let [a, b] = [0, Infinity];
      for (let k = 0; k < 3; k++) {
        const v = P.getComponent(k) || 1e-9;
        const [t0, t1] = [(-half[k] - o.getComponent(k)) / v, (half[k] - o.getComponent(k)) / v];
        a = Math.max(a, Math.min(t0, t1));
        b = Math.min(b, Math.max(t0, t1));
      }
      if (a <= b && a / s < near) { near = a / s; best = i; }
    }
    return best;
  }
  /** 방의 밝기 (0 – 1) */
  dim(v) { GAIN.value = EVEN.map((g) => g * v); }
  commit() { this.cast(); }
  /** 화면에 보이는 휴대폰만 그리고, 거기에 그림자를 드리울 수 있는 휴대폰만 추립니다. 비켜서 있는 것까지 그리고 재면 그것만으로 값이 곱절이 됩니다 */
  cast(cam) {
    const s = this.toSun;
    const all = this.balls ||= Array.from({ length: this.count }, () => ({ at: new T.Vector3(), r: 0, seen: false }));
    all.forEach((b, i) => {
      b.r = this.iMore.array[i * 4] > 0.001 ? HALF * S.setFromMatrixScale(this.matrices[i]).x : 0;
      b.at.setFromMatrixPosition(this.matrices[i]);
      b.seen = b.r > 0;
      if (!cam || !b.seen) return;
      P.copy(b.at).applyMatrix4(cam.matrixWorldInverse);
      const e = cam.projectionMatrix.elements;
      const w = -P.z;
      b.seen = w > -b.r && Math.abs(e[0] * P.x + e[8] * P.z) < w + b.r * (e[0] + 1.5) && Math.abs(e[5] * P.y + e[9] * P.z) < w + b.r * (e[5] + 1.5);
    });
    let drawn = 0;
    all.forEach((b, i) => {
      if (b.seen) b.slot = drawn++;
      this.screens[i].visible = b.seen;
      if (b.seen) [this.iMat, this.iFin, this.iMore].forEach((a, k) => { for (let c = 0; c < a.itemSize; c++) this.sent[k].array[b.slot * a.itemSize + c] = a.array[i * a.itemSize + c]; });
    });
    for (const a of this.sent) a.needsUpdate = true;
    for (const m of this.parts) m.count = drawn;
    // 휴대폰마다 빛 쪽으로 쏜 선이 그 판에 닿는 거리 T와 자리 (X, Y)를 내는 식
    all.forEach((c, i) => {
      if (!c.r) return;
      const m = this.uInv.value[i].elements;
      const l = P.copy(s).transformDirection(this.uInv.value[i]);       // 길이는 1로 맞춰 나옵니다
      const tilt = clamp((Math.abs(l.z) - 0.04) / 0.26);
      const size = HALF / c.r;
      const [T0, X0, Y0, O] = c.rows ||= this.uCast.value.slice(i * 4, i * 4 + 4);
      T0.set(m[2], m[6], m[10], m[14]).multiplyScalar(-1 / ((l.z || 1e-6) * size));
      X0.set(m[0], m[4], m[8], m[12]).addScaledVector(T0, l.x * size);
      Y0.set(m[1], m[5], m[9], m[13]).addScaledVector(T0, l.y * size);
      O.set(size, tilt * tilt * (3 - 2 * tilt), 0, 0);
    });
    // 보이는 휴대폰마다, 그 상자의 어딘가에 그림자를 드리우는 휴대폰의 번호를 가까운 것부터 여섯까지 한 수에 담습니다
    all.forEach((b, k) => {
      if (!b.seen) return;
      const e = this.matrices[k].elements;
      const mid = (r) => r.x * e[12] + r.y * e[13] + r.z * e[14] + r.w;
      const half = (r) => [PHONE.w, PHONE.h, PHONE.d].reduce((sum, d, a) => sum + Math.abs(r.x * e[a * 4] + r.y * e[a * 4 + 1] + r.z * e[a * 4 + 2]) * d / 2, 0);
      const list = [];
      all.forEach((c, i) => {
        if (i === k || !c.r || !c.rows[3].y) return;
        const [T0, X0, Y0, O] = c.rows;
        const t = mid(T0);
        const far = Math.min(2, t + half(T0));
        if (far <= 0 || t - half(T0) > 2) return;
        const w = (0.0025 + 0.17 * far) * O.x;
        if (Math.abs(mid(X0)) - half(X0) - PHONE.w / 2 < w && Math.abs(mid(Y0)) - half(Y0) - PHONE.h / 2 < w) list.push([t, i]);
      });
      this.sent[2].array[b.slot * 4 + 2] = list.sort((a, c) => a[0] - c[0]).slice(0, 6).reduce((sum, [, i], n) => sum + (i + 1) * 16 ** n, 0);
    });
  }
}

/* ---------- 잠금 화면: 색마다 다른 배경화면 위에 지금 시각 ---------- */
export async function lockScreen(name) {
  const img = await picture(`assets/iphone/wall-${name}.webp`);
  const c = document.createElement('canvas');
  [c.width, c.height] = [img.naturalWidth, img.naturalHeight];
  const x = c.getContext('2d');
  x.drawImage(img, 0, 0);
  const now = new Date();
  const k = c.width / 375;
  const face = getComputedStyle(document.body).fontFamily;
  x.textAlign = 'center';
  x.fillStyle = name === 'silver' ? 'rgba(40,40,42,.72)' : 'rgba(255,255,255,.88)';
  x.font = `600 ${21 * k}px ${face}`;
  x.fillText(new Intl.DateTimeFormat('ko', { month: 'long', day: 'numeric', weekday: 'long' }).format(now), c.width / 2, 98 * k);
  x.font = `600 ${98 * k}px ${face}`;
  if ('letterSpacing' in x) x.letterSpacing = `${-3 * k}px`;
  x.fillText(`${now.getHours() % 12 || 12}:${String(now.getMinutes()).padStart(2, '0')}`, c.width / 2, 192 * k);
  return texture(c);
}

/* ---------- 벽에 지는 그림자 ----------
   기기 뒤 벽(z)에 비스듬한 빛이 만드는 그림자를 식으로 그립니다. 네모를 흐린 결과를 곧바로 계산하므로
   그림자 지도도, 흐림 필터도 쓰지 않습니다. 벽에서 멀수록 넓고 옅습니다. DOM 글자 위에도 집니다. */
export class Shadows {
  constructor(count, { z = -0.06, light = [0.3, -0.62, -1], strength = 1 } = {}) {
    Object.assign(this, { z, light, strength });
    const g = new T.PlaneGeometry(2, 2);
    this.a = new T.InstancedBufferAttribute(new Float32Array(count * 4), 4);
    this.b = new T.InstancedBufferAttribute(new Float32Array(count * 4), 4);
    for (const x of [this.a, this.b]) x.setUsage(T.DynamicDrawUsage);
    g.setAttribute('iA', this.a);
    g.setAttribute('iB', this.b);
    this.uniforms = { uZ: { value: z } };
    this.mesh = new T.InstancedMesh(g, new T.ShaderMaterial({
      uniforms: this.uniforms, transparent: true, depthWrite: false, premultipliedAlpha: true,
      vertexShader: `
        attribute vec4 iA; attribute vec4 iB; uniform float uZ;
        varying vec2 vP; varying vec2 vQ; flat varying vec4 vA; flat varying vec4 vB;
        void main() {
          vA = iA; vB = iB; vQ = position.xy;
          vP = position.xy * (abs(iA.zw) + abs(iB.xy) + 3. * iB.z);
          gl_Position = iB.w > 0. ? projectionMatrix * viewMatrix * vec4(iA.xy + vP, uZ, 1.) : vec4(2., 2., 2., 1.);
        }`,
      fragmentShader: `
        varying vec2 vP; varying vec2 vQ; flat varying vec4 vA; flat varying vec4 vB;
        float erf(float x) { return sign(x) * sqrt(1. - exp(-1.27324 * x * x)); }
        float slab(float u, float h) { return .5 * (erf((1. + u) * h) + erf((1. - u) * h)); }
        void main() {
          vec2 a = vA.zw, b = vB.xy;
          float det = a.x * b.y - a.y * b.x, s = 1. / (vB.z * 1.4142);
          float u = (vP.x * b.y - vP.y * b.x) / det, v = (a.x * vP.y - a.y * vP.x) / det;
          float k = slab(u, abs(det) / length(b) * s) * slab(v, abs(det) / length(a) * s);
          k *= (1. - smoothstep(.62, 1., abs(vQ.x))) * (1. - smoothstep(.62, 1., abs(vQ.y)));
          gl_FragColor = vec4(0., 0., 0., k * vB.w);
        }`,
    }), count);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = -5;
  }
  /** matrix 자리에 놓인 상자(가로·세로·두께의 절반)의 그림자 */
  set(i, matrix, w, h, d, show) {
    const e = matrix.elements;
    const [lx, ly] = [this.light[0] / this.light[2], this.light[1] / this.light[2]];
    const far = Math.max(0.001, e[14] - this.z);
    const cast = (k, r) => [(e[k] - e[k + 2] * lx) * r, (e[k + 1] - e[k + 2] * ly) * r];
    const [ax, ay] = cast(0, w);
    const b = cast(4, h);
    const [dx, dy] = cast(8, d);
    const s = ax * dx + ay * dy < 0 ? -1 : 1;
    this.a.setXYZW(i, e[12] - far * lx, e[13] - far * ly, ax + dx * s, ay + dy * s);
    this.b.setXYZW(i, b[0], b[1], 0.004 + far * 0.2, show * this.strength / (1 + far * 3.2));
  }
  commit() { this.a.needsUpdate = this.b.needsUpdate = true; this.uniforms.uZ.value = this.z; }
}
