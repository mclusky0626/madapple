/* =====================================================================
   iPad Pro 13, Magic Keyboard, Apple Pencil Pro 한 벌

     const set = await loadTablet();
     stage.scene.add(set.root);
     set.fold(1);                    자판 덮개: 0 닫힘 – 1 다 펼침 (경첩 두 개가 차례로 돕니다)
     set.pad / set.pencil            따로 움직이는 묶음 (T.Group). dockPad()·dockPencil()이 붙는 자리를 알려 줍니다
     set.press('KeyA', true);        실제 자판을 1mm 누릅니다
     set.dance((x, z) => 0–1)        자판마다 불을 켜고 그만큼 띄웁니다. x는 왼쪽 0 – 오른쪽 1, z는 아랫줄 0 – 윗줄 1
     set.hue([a, b], [c, d], r)        불빛의 빛깔: 왼쪽 a에서 오른쪽 b로. 화면 밑에서 r(m)까지는 다음 빛깔 c, d로 물듭니다

   원점은 책상 위 자판 한가운데, 화면은 +z를 봅니다. 단위는 미터.
   ===================================================================== */
import { T, RAD, clamp, smooth, span, glb, picture, texture, unpack } from './stage.js';
import { screenMaterial } from './fleet.js';
import { PARTS, KEYS } from './ipad-parts.js';

export { KEYS };
/** 화면 네모 (iPad 한가운데가 원점). 앱은 1376 × 1032pt입니다 */
export const PAD = { x: -0.13173, y: 0.099035, z: 0.0001, w: 0.26346, h: 0.19807 };
export const PT = { w: 1376, h: 1032 };
export const BODY = { w: 0.2808, h: 0.2158, d: 0.0053 };
export const FLOOR = -0.0081;   // 자판이 놓인 바닥의 높이
export const WELL = [-0.137, -0.0735, 0.274, 0.106]; // 글쇠가 놓인 네모: 왼쪽, 뒤쪽, 너비, 깊이
const H1 = [0, -0.00332, -0.113255];
export const KEY_TOP = -0.00342;
const TRAVEL = 0.0011;
const RISE = 0.0048;
const TILT = 30; // 다 펼쳤을 때 화면이 뒤로 기운 각도

export const shared = { uFold: { value: 0 }, uKey: { value: Array.from({ length: 80 }, () => new T.Vector2()) }, uKeyA: { value: new T.Color(1, 1, 1) }, uKeyB: { value: new T.Color(1, 1, 1) }, uKeyC: { value: new T.Color(1, 1, 1) }, uKeyD: { value: new T.Color(1, 1, 1) }, uFront: { value: -1 }, uScreen: { value: new T.Vector4(0, 0, 0, 0) }, uTint: { value: new T.Color(1, 1, 1) }, uDim: { value: 1 }, uBackA: { value: new T.Color() }, uBackB: { value: new T.Color() }, uBack: { value: 0 } };

/* 화면이 자판에 비추는 빛과 자판 뒷불빛은 재질마다 같은 조각을 끼워 넣어 그립니다 */
const LIGHT = `
  uniform vec4 uScreen; uniform vec3 uTint, uBackA, uBackB; uniform float uDim, uBack;
  varying vec3 vWorld;
`;
function patch(mat, { vert = '', head = '', body = '', frag = [], key }) {
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, shared);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vWorld;\n${head}`)
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>\n${body}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${vert}\nvWorld = (modelMatrix * vec4(transformed, 1.)).xyz;`);
    let f = s.fragmentShader.replace('#include <common>', `#include <common>\n${LIGHT}\n${frag[0] || ''}`);
    for (const [a, b] of frag.slice(1)) f = f.replace(a, b);
    s.fragmentShader = f.replace('#include <opaque_fragment>', `
      { // 화면에서 새어 나온 빛: 화면 아래 모서리에 가까울수록 밝습니다
        vec3 to = uScreen.xyz - vWorld; float d2 = dot(to, to);
        vec3 n = inverseTransformDirection(normal, viewMatrix);
        float lit = max(dot(n, normalize(to)) * .8 + .2, 0.) / (d2 * 60. + .35);
        outgoingLight = outgoingLight * uDim + (diffuseColor.rgb * .7 + .018) * uTint * lit * uScreen.w;
        if (uBack > 0.) { // 뒤에 선 빛의 커튼(js/veil.js)이 모서리에 비칩니다. iPad에 가린 자리는 어둡습니다
          vec3 v = normalize(vWorld - cameraPosition), r = reflect(v, n);
          float away = max(-r.z, .02), rise = vWorld.y + r.y / away * (vWorld.z + .16);
          float clear = vWorld.z < -.1 ? 1. : max(smoothstep(.15, .21, rise), smoothstep(.13, .17, abs(vWorld.x + r.x / away * (vWorld.z + .16))));
          float high = vWorld.y + r.y / away * (vWorld.z + .45);
          float shine = smoothstep(.0, .35, -r.z) * smoothstep(-.03, .04, high) * exp(-max(high, 0.) * 3.6) * clear;
          float edge = 1. - max(dot(n, -v), 0.);
          outgoingLight += mix(uBackA, uBackB, smoothstep(-.12, .12, vWorld.x)) * shine * (.1 + (vWorld.z < -.1 ? 4. : .4) * edge * edge * edge) * (1.1 - roughnessFactor * .6) * uBack;
        }
      }
      #include <opaque_fragment>`);
  };
  mat.customProgramCacheKey = () => `tablet-${key}`;
  return mat;
}

/** 부품 표의 색을 꼭짓점에 새깁니다 */
function bake(g) {
  const p = g.attributes._part;
  const color = new Float32Array(p.count * 4);
  const more = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const v = PARTS[Math.round(p.getX(i))];
    color.set([v[0], v[1], v[2], v[5]], i * 4);
    more.set([v[4], v[3], g.attributes._ao.getX(i)], i * 3);
  }
  g.setAttribute('aColor', new T.BufferAttribute(color, 4));
  g.setAttribute('aMore', new T.BufferAttribute(more, 3));
  g.deleteAttribute('_part');
  g.deleteAttribute('_ao');
}
const BITS = {
  head: 'attribute vec4 aColor; attribute vec3 aMore; varying vec4 vColor4; varying vec3 vMore;',
  vert: 'vColor4 = aColor; vMore = aMore;',
  frag: ['varying vec4 vColor4; varying vec3 vMore;',
    ['#include <color_fragment>', 'diffuseColor = vColor4;'],
    ['#include <roughnessmap_fragment>', 'float roughnessFactor = max(vMore.x, .06);'],
    ['#include <metalnessmap_fragment>', 'float metalnessFactor = vMore.y;'],
    ['#include <aomap_fragment>', 'reflectedLight.indirectDiffuse *= vMore.z; reflectedLight.indirectSpecular *= vMore.z * mix(.1, 1., vMore.z);']],
};
const BEND = { // 덮개 가죽: 아래 판에 붙은 쪽은 그대로, 위 판에 붙은 쪽은 경첩만큼 접힙니다
  head: `attribute float _bend; uniform float uFold;
    mat2 bend() { float a = _bend * uFold, c = cos(a), s = sin(a); return mat2(c, s, -s, c); }`,
  body: 'objectNormal.yz = bend() * objectNormal.yz;',
  vert: 'transformed.yz = bend() * (transformed.yz - vec2(.07862, -.00755)) + vec2(.07862, -.00755);',
};
/* 자판 하나에 값 둘: 높낮이(미터)와 불빛 */
const DOWN = {
  head: 'attribute float _key; uniform vec2 uKey[80]; varying vec4 vCap;',
  vert: 'vec2 mine = uKey[int(_key + .5)]; vCap = vec4(transformed.xz, transformed.y, mine.y); transformed.y += mine.x;',
};
/** 자리 p(x, z)에서의 불빛. 다음 빛깔은 화면 밑(z -0.08)에서 둥글게 번져 옵니다 */
export const HUE = `uniform vec3 uKeyA, uKeyB, uKeyC, uKeyD; uniform float uFront;
  vec3 hue(vec2 p) { float x = smoothstep(-.115, .115, p.x); return mix(mix(uKeyA, uKeyB, x), mix(uKeyC, uKeyD, x), 1. - smoothstep(uFront - .035, uFront, length(p + vec2(0., .08)))); }`;

/** pond를 켜면 화면에 물결이 지고, 위에 선 것이 비칩니다 (첫 페이지). app은 화면에 앱을 그리는 셰이더 조각입니다 (js/screen.js) */
/** 다른 것과 함께 받으려면 먼저 불러 두었다가 loadTablet에 넘깁니다 */
export const tabletFiles = () => Promise.all([glb('assets/ipad/ipad.glb'), picture('assets/ipad/wall-portrait.webp'), picture('assets/ipad/wall-landscape.webp')]);
export async function loadTablet({ pond = false, app = null, files = tabletFiles() } = {}) {
  const [gltf, portrait, landscape] = await files;
  // 세로 배경화면은 누운 화면에 맞춰 미리 돌려 둡니다
  const c = document.createElement('canvas');
  [c.width, c.height] = [portrait.naturalHeight, portrait.naturalWidth];
  const x = c.getContext('2d');
  x.translate(0, c.height);
  x.rotate(-Math.PI / 2);
  x.drawImage(portrait, 0, 0);
  return new Tablet(gltf.scene, { portrait: texture(c), landscape: texture(landscape) }, pond, app);
}

/* 자판 밑: 어두운 바닥과, 자판 틈으로 새어 나오는 불빛. 자리마다 가장 가까운 자판 둘을 미리 적어 둡니다 */
function well() {
  const [x0, z0, w, d] = WELL;
  const [W, H] = [548, 212];
  const map = new Uint8Array(W * H * 4);
  for (let j = 0; j < H; j++) {
    const z = z0 + ((j + 0.5) / H) * d;
    const near = KEYS.map((k, i) => [i, k]).filter(([, k]) => Math.abs(z - k[2]) < k[4] / 2 + 0.007);
    for (let i = 0; i < W; i++) {
      const x = x0 + ((i + 0.5) / W) * w;
      const near3 = near.map(([n, k]) => [n, Math.exp(-Math.hypot(Math.max(0, Math.abs(x - k[1]) - k[3] / 2), Math.max(0, Math.abs(z - k[2]) - k[4] / 2)) / 0.0016)]).sort((a, b) => b[1] - a[1]);
      const [a, b2, c] = [0, 1, 2].map((n) => near3[n] || [0, 0]);
      // 셋째 자판의 몫을 둘째에서 빼 두면, 둘째가 바뀌는 자리에서도 빛이 끊기지 않습니다
      map.set([a[0], a[1] * 255, b2[0], (b2[1] - c[1]) * 255], (j * W + i) * 4);
    }
  }
  const t = new T.DataTexture(map, W, H);
  t.needsUpdate = true;
  const flat = (y, mat) => { const m = new T.Mesh(new T.PlaneGeometry(w, d), mat); m.rotation.x = -Math.PI / 2; m.position.set(x0 + w / 2, y, z0 + d / 2); m.frustumCulled = false; return m; };
  const floor = flat(-0.0058, new T.MeshBasicMaterial({ color: 0x050506 }));
  const glow = flat(-0.0044, new T.ShaderMaterial({
    uniforms: { uMap: { value: t }, ...shared },
    vertexShader: `varying vec2 vUv, vP; void main() { vUv = vec2(uv.x, 1. - uv.y); vP = vec2(${x0}, ${z0}) + vUv * vec2(${w}, ${d}); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
    fragmentShader: `uniform sampler2D uMap; uniform vec2 uKey[80]; varying vec2 vUv, vP; ${HUE}
      void main() {
        vec4 m = texture2D(uMap, vUv) * 255.;
        float g = uKey[int(m.r + .5)].y * m.g / 255. + uKey[int(m.b + .5)].y * m.a / 255.;
        gl_FragColor = vec4(hue(vP) * g * .95, 0.);
        #include <colorspace_fragment>
        gl_FragColor.a = 0.;
      }`,
    transparent: true, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor,
  }));
  return { map: t, meshes: [floor, glow] };
}

/* ---------- 바닥: 밝은 방에서는 그림자, 어두운 방에서는 새어 나온 빛 ---------- */
export function makeFloor() {
  const u = { uShade: { value: 0 }, uGlow: { value: 0 }, uFall: { value: 17 }, uA: { value: new T.Color() }, uB: { value: new T.Color() } };
  const m = new T.Mesh(new T.PlaneGeometry(1.4, 1.2), new T.ShaderMaterial({
    uniforms: u, transparent: true, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor,
    vertexShader: 'varying vec2 vP; void main() { vP = vec2(position.x, -position.y); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `varying vec2 vP; uniform float uShade, uGlow, uFall; uniform vec3 uA, uB;
      float soft(float x, float h, float s) { return smoothstep(-h - s, -h + s, x) * (1. - smoothstep(h - s, h + s, x)); }
      float pool(vec2 p, vec2 h, float s) { return soft(p.x, h.x, s) * soft(p.y, h.y, s); }
      void main() {
        float a = .5 * pool(vP, vec2(.1385, .106), .007) + .2 * pool(vP - vec2(.004, .012), vec2(.134, .102), .045) + .1 * pool(vP - vec2(.01, .03), vec2(.13, .1), .13);
        float d = length(max(abs(vP) - vec2(.139, .1065), 0.));
        vec3 c = mix(uA, uB, smoothstep(-.17, .17, vP.x)) * exp(-d * uFall) * uGlow * (1. - smoothstep(.35, .6, length(vP)));
        c = pow(c * .16, vec3(1. / 2.2)) + (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) - .5) / 255.;
        gl_FragColor = vec4(max(c, 0.) * step(.001, uGlow), min(1., a) * uShade);
      }`,
  }));
  m.rotation.x = -Math.PI / 2;
  m.position.y = FLOOR;
  m.renderOrder = -2;
  m.userData.u = u;
  return m;
}

class Tablet {
  spark = 0;   // 누른 자판이 스스로 내는 빛
  rise = 1;    // 떠오르는 정도
  constructor(model, walls, pond, app) {
    this.walls = walls;
    this.pond = pond;
    this.app = app;
    this.root = new T.Group();
    this.kit = new T.Group();       // 자판 쪽
    this.pad = new T.Group();       // iPad
    this.pencil = new T.Group();
    this.root.add(this.kit, this.pad, this.pencil);
    const get = (n) => model.getObjectByName(n);
    this.base = get('base');
    this.lower = get('lower');
    this.upper = get('upper');
    this.dock = get('dock');
    const pad = get('ipad');
    const pen = get('pencil');
    this.pen0 = new T.Matrix4().compose(pen.position, pen.quaternion, pen.scale).premultiply(new T.Matrix4().compose(pad.position, pad.quaternion, pad.scale).invert());
    this.kit.add(this.base, this.lower);
    const list = [];
    model.traverse((o) => o.isMesh && list.push(o));
    this.kit.traverse((o) => o.isMesh && list.push(o));
    pad.traverse((o) => o.isMesh && list.includes(o) === false && list.push(o));
    for (const o of [...new Set(list)]) this.dress(o);
    for (const o of [...pad.children]) this.pad.add(o);
    for (const o of [...pen.children]) this.pencil.add(o);
    const pit = well();
    this.kit.add(...pit.meshes);
    this.pit = pit.map;                 // 글쇠가 놓인 네모를 내려다본 그림. 칸마다 가까운 글쇠 둘의 번호와 거리입니다
    this.down = new Float32Array(80);   // 손가락이 누른 만큼 (0–1)
    this.push = new Float32Array(80);
    this.lit = new Float32Array(80);    // 음악이 들어 올린 만큼 (0–1)
    this.fold(1);
  }

  dress(o) {
    const name = o.name.replace(/^[a-z]+-/, '');
    o.geometry = unpack(o);
    o.frustumCulled = false;
    if (name === 'screen') {
      this.screen = o;
      const g = o.geometry;
      // 그림을 화면 네모에 꼭 맞춥니다
      const p = g.attributes.position;
      const uv = new Float32Array(p.count * 2);
      for (let i = 0; i < p.count; i++) { uv[i * 2] = (p.getX(i) - PAD.x) / PAD.w; uv[i * 2 + 1] = (PAD.y - p.getY(i)) / PAD.h; }
      g.setAttribute('uv', new T.BufferAttribute(uv, 2));
      o.material = screenMaterial(1, 1, this.pond, null, this.app);
      o.material.envMapIntensity = 0.3;
      o.material.userData.u.uA.value = this.walls.landscape;
      o.material.userData.u.uB.value = this.walls.portrait;
      o.material.userData.u.uMix.value = 0;
      o.renderOrder = -1;
      return;
    }
    const m = o.material.clone();
    m.dithering = true;
    if (o.geometry.attributes._part) {
      bake(o.geometry);
      if (name === 'clear') { m.transparent = true; m.depthWrite = false; }
      patch(m, { ...BITS, key: `bits-${name === 'clear'}` });
      if (name === 'shell') patch(m, { frag: BITS.frag, head: BITS.head + BEND.head, body: BEND.body, vert: BITS.vert + BEND.vert, key: 'shell' });
    } else if (name === 'keys') {
      // 불빛은 자판 옆면을 타고 올라옵니다
      patch(m, { ...DOWN, key: 'keys', frag: [`varying vec4 vCap; ${HUE}`, ['#include <emissivemap_fragment>', 'totalEmissiveRadiance += hue(vCap.xy) * vCap.w * (1. - smoothstep(-.0049, -.00352, vCap.z)) * 1.5;']] });
    } else if (name === 'legends') {
      m.color.setScalar(0.5);
      patch(m, { ...DOWN, key: 'legends', frag: [`varying vec4 vCap; ${HUE}`, ['#include <emissivemap_fragment>', 'totalEmissiveRadiance += mix(hue(vCap.xy), vec3(1.), .45) * vCap.w * 2.4;']] });
    } else {
      if (m.transparent) m.depthWrite = false;
      if (name === 'glass') m.envMapIntensity = 0.3; // 비스듬히 볼 때 테두리 유리가 하얗게 뜨지 않게
      patch(m, { key: o.material.name });
    }
    o.material = m;
  }

  /** 0 닫힘 – 1 펼침. 먼저 아래 경첩이 서고, 끝에서 위 경첩이 화면을 눕힙니다 */
  fold(t) {
    this.open = t;
    const a = 90 * (1 - smooth(span(t, 0, 0.86)));
    const b = TILT * (1 - smooth(span(t, 0.5, 1)));
    this.lower.rotation.x = a * RAD;
    this.upper.rotation.x = b * RAD;
    shared.uFold.value = b * RAD;
  }
  /** iPad가 붙는 자리 (root 기준 행렬) */
  dockPad(out = new T.Matrix4()) {
    this.kit.updateMatrix();
    out.copy(this.kit.matrix);
    for (const n of [this.lower, this.upper, this.dock]) { n.updateMatrix(); out.multiply(n.matrix); }
    return out;
  }
  /** Pencil이 iPad 윗변에 붙는 자리 */
  dockPencil(out = new T.Matrix4()) { this.pad.updateMatrix(); return out.multiplyMatrices(this.pad.matrix, this.pen0); }

  /* ---------- 자판 ---------- */
  key(code) { return KEYS.findIndex((k) => k[0] === code); }
  press(code, on) { const i = typeof code === 'number' ? code : this.key(code); if (i >= 0) this.push[i] = on ? 1 : 0; }
  /** level(x, z)가 돌려주는 값만큼 자판에 불을 켜고 띄웁니다 */
  dance(level, rise = 1) {
    this.rise = rise;
    for (let i = 0; i < KEYS.length; i++) this.lit[i] = level ? level(clamp((KEYS[i][1] + 0.12) / 0.24), clamp((0.0245 - KEYS[i][2]) / 0.0905), i) : 0;
  }
  /** 불빛의 빛깔. 앞의 빛깔 둘과, 화면 밑에서 r(m)까지 번진 다음 빛깔 둘 */
  hue([a, b], [c, d] = [a, b], r = -1) { shared.uKeyA.value.copy(a); shared.uKeyB.value.copy(b); shared.uKeyC.value.copy(c); shared.uKeyD.value.copy(d); shared.uFront.value = r; }
  /** 눌리고 떠오르는 자판을 부드럽게 움직입니다. 움직이는 동안 true */
  step(dt) {
    let busy = false;
    for (let i = 0; i < KEYS.length; i++) {
      const gap = this.push[i] - this.down[i];
      this.down[i] = Math.abs(gap) < 0.004 ? this.push[i] : this.down[i] + gap * Math.min(1, dt * (gap > 0 ? 42 : 20));
      const u = shared.uKey.value[i];
      const y = this.lit[i] * RISE * this.rise * (1 - this.down[i]) - this.down[i] * TRAVEL;
      const lit = Math.max(this.lit[i], this.down[i] * this.spark);
      if (Math.abs(u.x - y) > 1e-7 || Math.abs(u.y - lit) > 1e-4) busy = true;
      u.set(y, lit);
    }
    return busy;
  }
  /** 방의 밝기 (1 낮 – 0 밤)와 화면이 뿜는 빛 */
  room(dim, glow = shared.uScreen.value.w, tint) { shared.uDim.value = dim; this.screen.material.envMapIntensity = 0.3 * dim; shared.uScreen.value.w = glow; if (tint) shared.uTint.value.set(tint); }
  /** 뒤에 선 빛의 커튼이 모서리에 비치는 정도와 빛깔 */
  back(k, a, b) { shared.uBack.value = k; shared.uBackA.value.copy(a); shared.uBackB.value.copy(b); }
  /** 화면에 띄울 그림: turn 0은 가로 배경화면, 1은 세로. hole이면 화면 자리를 비워 밑에 깔린 앱을 보입니다 */
  show(turn, hole, gain) {
    const u = this.screen.material.userData.u;
    u.uSpin.value = turn;
    u.uMix.value = smooth(span(turn, 0.25, 0.75));
    u.uHole.value = hole ? 1 : 0;
    u.uGain.value = gain;
  }
  /** 자판이 없는 장면에서는 붓끝의 빛이 Pencil과 iPad를 비춥니다 */
  lamp(at, power) { this.nib = power > 0.002 ? at.clone() : null; shared.uScreen.value.w = power * 0.55; shared.uTint.value.set(0xbfe4ff); }
  /** 화면 아래쪽 한 점을 빛의 자리로 씁니다 */
  update() {
    if (this.nib) { shared.uScreen.value.set(this.nib.x, this.nib.y, this.nib.z, shared.uScreen.value.w); this.nib = null; return; }
    const v = new T.Vector3(0, -PAD.h * 0.28, 0.012).applyMatrix4(this.pad.matrixWorld);
    shared.uScreen.value.x = v.x;
    shared.uScreen.value.y = v.y;
    shared.uScreen.value.z = v.z;
  }
  /** 광선이 닿은 자판 번호. 없으면 -1 */
  pickKey(ray) {
    const inv = new T.Matrix4().copy(this.base.matrixWorld).invert();
    const o = ray.origin.clone().applyMatrix4(inv);
    const d = ray.direction.clone().transformDirection(inv);
    if (d.y >= 0) return -1;
    const t = (KEY_TOP - o.y) / d.y;
    const [x, z] = [o.x + d.x * t, o.z + d.z * t];
    return KEYS.findIndex((k) => Math.abs(x - k[1]) < k[3] / 2 + 0.0012 && Math.abs(z - k[2]) < k[4] / 2 + 0.0012);
  }
}
