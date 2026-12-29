/* =====================================================================
   Studio Display XDR

     const set = await loadPanel(film.map);
     stage.scene.add(set.root, set.floor);
     set.lift(0.5);            높이: 0 맨 아래 – 1 맨 위 (105mm)
     set.tilt(12);             고개를 뒤로 젖힌 각도: -5 – 25도
     set.split(0.6);           0 한 몸 – 1 다섯 겹으로 벌어짐
     set.light(1284);          조명판에서 켜진 칸의 수 (0 – 2304)
     set.rows(0.3);            화면에서 켜진 줄: 0 한가운데 한 줄 – 1 모두
     set.room(1);              방의 밝기: 1 낮 – 0 밤

   모델은 실제의 절반 크기로 세웁니다. 그러면 너비가 14인치 맥과 같아서, 바닥과 조명을 맥과 같은 치수로 씁니다.
   원점은 책상 위, 사람은 +z에 앉습니다. 조명판, 확산판, 액정은 모델에 없어 여기서 만듭니다.
   ===================================================================== */
import { T, RAD, clamp, lerp, smooth, smoother, span, glb, unpack } from './stage.js';
import { MIRRORED, UNDO } from './mirror.js';
import { LOD } from './reel.js';

export const K = 0.005;                                  // 모델의 1cm가 무대에서는 0.005m
export const COLS = 64;
export const ROWS = 36;
export const ALL = COLS * ROWS;
export const BODY = { w: 62.26 * K, h: 36.18 * K };
export const SCREEN = { w: 59.52, h: 33.43, z: 0.174 };  // 화면 네모 (cm)
export const MID = 34.93 * K;                            // 높이를 절반만 올렸을 때 화면 한가운데의 높이
const REAR = [-9.04, -12.45];                            // 팔이 기둥에 걸린 축 (y, z)
const FORE = [-9.04, -3.4];                              // 팔이 화면에 걸린 축
const REACH = FORE[1] - REAR[1];
const GAP = { board: 5.5, film: 17.5, lcd: 27.5, glass: 36.5 };  // 다 벌어졌을 때 몸통에서 떨어진 거리 (cm)

export const u = {
  uFilm: { value: null }, uRank: { value: null }, uCount: { value: ALL }, uRows: { value: 1 }, uZones: { value: 0 }, uBeads: { value: 0 }, uFade: { value: 1 }, uFlat: { value: new T.Vector2(-1, 0) },
  uFrame: { value: 0 }, uWhite: { value: 0 }, uInside: { value: 0 }, uPlane: { value: 0 }, uApart: { value: 0 }, uDay: { value: 0 }, uDim: { value: 0.05 }, uFace: { value: new T.Matrix4() }, uMirrored: MIRRORED,
};
const COMMON = `
  uniform sampler2D uFilm, uRank; uniform float uFrame, uCount, uRows, uZones, uBeads, uFade, uWhite, uInside, uApart, uDay, uMirrored; uniform vec2 uFlat;
  const vec2 GRID = vec2(${COLS}., ${ROWS}.);
  float lum(vec3 c) { return max(max(c.r, c.g), c.b) * .6 + dot(c, vec3(.2, .3, .1)) * .7; }
  /** 줄마다 켜진 정도: 한가운데 줄부터 위아래로 */
  float row(float y) { float d = abs(floor(y * GRID.y) - 17.); return uRows >= 1. ? 1. : smoothstep(0., 1.6, uRows * 21. - d + step(d, .5) * 2.); }
  /** 한 칸이 켜졌는지, 방금 켜졌으면 더 밝게 */
  float lit(vec2 cell) { float n = uCount - texture2D(uRank, (cell + .5) / GRID).r * ${ALL}.; return clamp(n, 0., 1.) * (1. + 1.6 * exp(-max(n, 0.) * .012) * step(uCount, ${ALL - 1}.)); }
  /** 그 칸의 밝기. 그림을 가로 64, 세로 36칸으로 줄인 것에서, 어두운 칸은 더 어둡게 눌러 밝은 곳만 또렷이 켭니다 */
  float zone(vec2 cell) { vec3 c = textureLod(uFilm, (cell + .5) / GRID, ${LOD.toFixed(3)}).rgb; float l = lum(c); return mix(1. - exp(-l * l * 1.5 - l * .06), 1., uWhite); }
  vec4 spline(float t) { float s = 1. - t; return vec4(s * s * s, 3. * t * t * t - 6. * t * t + 4., 3. * s * s * s - 6. * s * s + 4., t * t * t) / 6.; }
  float grain() { return (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) - .5) / 255.; }
  vec3 tone(vec3 c) { return pow(1. - exp(-max(c, 0.)), vec3(1. / 2.2)); }`;

/** 몸통, 유리 테두리, 팔, 기둥의 재질. 색과 거칠기와 그늘은 꼭짓점과 그림에 새겨져 있습니다 */
function skin(src, key) {
  const m = new T.MeshStandardMaterial({ dithering: true });
  const map = src.aoMap;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u, { uShade: { value: map } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 _part; attribute vec3 aTint; attribute vec2 aUv; varying vec4 vPart; varying vec3 vTint, vW; varying vec2 vAt;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPart = _part; vTint = aTint; vAt = aUv; vW = (modelMatrix * vec4(transformed, 1.)).xyz;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec4 vPart; varying vec3 vTint, vW; varying vec2 vAt; uniform sampler2D uFilm, uShade; uniform float uDim, uDay, uWhite, uRows, uApart, uFade, uPlane; uniform mat4 uFace; float gShade;`)
      .replace('#include <color_fragment>', `${key === 'glass' ? '' : `
        { // 화면에 가린 것은 미리 버립니다. 눈과 나란한 좁은 면은 깊이가 어긋나, 가려져 있어도 화면 위에 실금으로 비칩니다
          vec3 eye = (uFace * vec4(cameraPosition, 1.)).xyz, p = (uFace * vec4(vW, 1.)).xyz;
          if (eye.z > uPlane && (p.z < uPlane || p.y > -20.)) { vec2 q = mix(eye.xy, p.xy, (eye.z - uPlane) / max(eye.z - p.z, 1e-4)); if (abs(q.x) < 29.6 && abs(q.y) < 16.6) discard; }
        }`}
        diffuseColor.rgb = vTint; gShade = vPart.z * mix(1., texture2D(uShade, vAt).r, vPart.w);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = max(vPart.x, .08);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vPart.y;')
      .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse *= gShade; reflectedLight.indirectSpecular *= mix(.06, 1., gShade);')
      .replace('#include <opaque_fragment>', `
        {
          // 화면에서 나온 빛은 화면 앞에 있는 것만 비춥니다
          vec3 n = inverseTransformDirection(normal, viewMatrix), p = (uFace * vec4(vW, 1.)).xyz;
          vec2 near = clamp(p.xy / vec2(${SCREEN.w}, ${SCREEN.h}) + .5, .1, .9);
          vec3 glow = min(mix(textureLod(uFilm, near, ${(LOD + 2.2).toFixed(2)}).rgb, vec3(3.), uWhite), 3.) * uRows * uFade;
          vec3 to = vec3(clamp(p.xy, vec2(-24., -13.), vec2(24., 13.)), 0.) - p; float off = dot(to.xy, to.xy); to = normalize(to);
          float ahead = smoothstep(.1, 5., p.z) * max(dot(mat3(uFace) * n, to) * ${K.toFixed(4)}, 0.) / (1. + off * .006);
          outgoingLight = outgoingLight * uDim + (diffuseColor.rgb * .7 + .02) * glow * ahead * 1.1 * (1. - uDay * .85);
        }
        #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => `panel-${key}`;
  return m;
}
/** 네모 한 장. 화면의 자리 vUv는 왼쪽 아래가 0입니다 */
function sheet(w, h, body, more = {}, order = 0) {
  const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.ShaderMaterial({
    uniforms: u, side: T.DoubleSide, blending: T.NoBlending, ...more,
    vertexShader: 'varying vec2 vUv; varying vec3 vW, vN; void main() { vUv = uv; vW = (modelMatrix * vec4(position, 1.)).xyz; vN = normalize(mat3(modelMatrix) * vec3(0., 0., 1.)); gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.); }',
    fragmentShader: `varying vec2 vUv; varying vec3 vW, vN; ${COMMON}\n const vec2 SIZE = vec2(${w.toFixed(2)}, ${h.toFixed(2)});
      float rim() { vec2 q = min(vUv, 1. - vUv) * SIZE; return exp(-min(q.x, q.y) * 9.); }
      void main() { ${body} ${UNDO} }`,
  }));
  m.frustumCulled = false;
  m.renderOrder = order;
  return m;
}

/** 켜지는 차례. 한가운데에서 바깥으로 번지되 조금씩 뒤섞입니다 */
function order() {
  const cells = Array.from({ length: ALL }, (_, i) => {
    const [x, y] = [(i % COLS) - 31.5, Math.floor(i / COLS) - 17.5];
    const j = Math.sin(i * 12.9898) * 43758.5453;
    return [Math.hypot(x, y * 1.2) + (j - Math.floor(j)) * 11, i];
  }).sort((a, b) => a[0] - b[0]);
  const at = new Float32Array(ALL * 4);
  cells.forEach(([, i], n) => at.fill(n / ALL, i * 4, i * 4 + 4));
  const t = new T.DataTexture(at, COLS, ROWS, T.RGBAFormat, T.FloatType);
  t.minFilter = t.magFilter = T.NearestFilter;
  t.needsUpdate = true;
  return t;
}

/** 조명 한 칸마다 확산판까지 뻗는 빛기둥. 저마다 카메라를 보고 섭니다 */
function beams() {
  const g = new T.InstancedBufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute([0, -1, 0, 0, 1, 0, 1, -1, 0, 1, 1, 0], 3));
  g.setIndex([0, 1, 2, 2, 1, 3]);
  const at = new Float32Array(ALL * 2);
  for (let i = 0; i < ALL; i++) at.set([i % COLS, Math.floor(i / COLS)], i * 2);
  g.setAttribute('aCell', new T.InstancedBufferAttribute(at, 2));
  g.instanceCount = ALL;
  const m = new T.Mesh(g, new T.ShaderMaterial({
    uniforms: { ...u, uLong: { value: 1 } }, transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor,
    vertexShader: `attribute vec2 aCell; uniform float uLong; varying float vL, vX, vZ; varying vec3 vC; ${COMMON.replace(/float grain[^\n]*\n/, '')}
      void main() {
        float on = lit(aCell); vec3 c = textureLod(uFilm, (aCell + .5) / GRID, ${LOD.toFixed(3)}).rgb;
        float z = zone(aCell) * on; vL = z; vX = position.y; vZ = position.x;
        vec2 xy = ((aCell + .5) / GRID - .5) * vec2(${SCREEN.w}, ${SCREEN.h});
        vec3 p = (modelMatrix * vec4(xy, position.x * uLong, 1.)).xyz, ax = normalize(mat3(modelMatrix) * vec3(0., 0., 1.)), eye = cameraPosition - p;
        vec3 side = normalize(cross(ax, eye));
        p += side * position.y * mix(.12, .46, position.x) * ${K};
        vC = mix(vec3(.72, .84, 1.), c / max(lum(c), 1e-3), mix(.5, 1., uInside));
        // 눈앞을 스치는 기둥은 옅어집니다
        vL *= smoothstep(.004, .022, length(eye));
        gl_Position = z > .002 ? projectionMatrix * viewMatrix * vec4(p, 1.) : vec4(2., 2., 2., 1.);
      }`,
    fragmentShader: `uniform float uApart, uMirrored, uInside; varying float vL, vX, vZ; varying vec3 vC;
      void main() {
        float a = exp(-vX * vX * 4.5) * (1. - vX * vX) * mix(1., .34, vZ) * vL * (.16 + 1.5 * exp(-vZ * 9.));
        vec3 c = pow(1. - exp(-vC * a * 1.3 * mix(1., .022, uInside) * smoothstep(.1, .6, uApart)), vec3(1. / 2.2));
        gl_FragColor = vec4(c * .8, 0.);
        ${UNDO}
      }`,
  }));
  m.frustumCulled = false;
  m.renderOrder = 5;
  return m;
}

function ground() {
  const m = new T.Mesh(new T.PlaneGeometry(1.6, 1.4), new T.ShaderMaterial({
    uniforms: { ...u, uHigh: { value: 0 }, uPool: { value: 1 } }, transparent: true, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor,
    vertexShader: 'varying vec2 vP; varying vec3 vW; void main() { vP = vec2(position.x, -position.y); vW = (modelMatrix * vec4(position, 1.)).xyz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `varying vec2 vP; varying vec3 vW; uniform sampler2D uFilm; uniform float uDay, uHigh, uPool, uRows, uFade, uWhite; uniform mat4 uFace;
      float box(vec2 p, vec2 h, float r) { vec2 q = abs(p) - h + r; return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r; }
      void main() {
        vec2 p = vP - vec2(0., -.0348);
        float d = box(p, vec2(.0375, .0530), .008);
        float a = .5 * (1. - smoothstep(-.003, .0032, d)) + .2 * exp(-max(d, 0.) * 90.) + .12 * exp(-max(d, 0.) * 26.);
        vec2 q = vP - vec2(.012, .012); q.y *= 1.9;
        a += mix(.17, .11, uHigh) * exp(-pow(max(box(q, vec2(.12, .012), .01), 0.) * 15., 1.4));      // 화면이 드리운 넓은 그늘
        a += (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) - .5) / 255.;
        // 화면이 바닥에 던진 빛. 화면을 가로 여섯, 세로 셋으로 나눈 넓은 빛입니다
        vec3 c = vec3(0.), at = (uFace * vec4(vW, 1.)).xyz * ${K};
        for (int i = 0; i < 18; i++) {
          vec2 uv = (vec2(i % 6, i / 6) + .5) / vec2(6., 3.);
          vec3 to = vec3((uv - .5) * vec2(${(SCREEN.w * K).toFixed(4)}, ${(SCREEN.h * K).toFixed(4)}), 0.) - at; float d2 = dot(to, to);
          c += min(mix(textureLod(uFilm, uv, ${(LOD + 2.9).toFixed(2)}).rgb, vec3(3.), uWhite), 3.) * max(at.z, 0.) * smoothstep(0., .16, at.z) * (vW.y + .12 - at.y * .5) / (d2 * d2 + .0004);
        }
        c = pow(1. - exp(-c * .0026 * uRows * uFade * uPool), vec3(1. / 2.2)) * smoothstep(.68, .3, length(vP)) * smoothstep(-.003, .006, d);
        c += (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) - .5) / 255. * step(.002, c.r + c.g + c.b);
        gl_FragColor = vec4(max(c, 0.), clamp(a, 0., .8) * uDay);
      }`,
  }));
  m.rotation.x = -Math.PI / 2;
  m.position.y = 0.0002;
  m.renderOrder = -2;
  m.frustumCulled = false;
  return m;
}

export async function loadPanel(film) {
  u.uFilm.value = film;
  u.uRank.value = order();
  return new Panel((await glb('assets/display/display.glb')).scene);
}

class Panel {
  constructor(model) {
    this.root = new T.Group();                           // 책상 위
    this.root.scale.setScalar(K);
    this.head = new T.Group();                           // 화면 쪽. 팔 끝의 축을 따라 움직입니다
    this.arm = new T.Group();
    this.stand = new T.Group();
    this.root.add(this.head, this.arm, this.stand);
    const part = (name, to) => {
      const o = model.getObjectByName(name);
      const g = unpack(o);
      for (const [a, b] of [['color', 'aTint'], ['uv', 'aUv']]) { g.setAttribute(b, g.attributes[a]); g.deleteAttribute(a); }
      const m = new T.Mesh(g, skin(o.material, name));
      m.frustumCulled = false;
      to.add(m);
      return m;
    };
    this.back = part('back', this.head);
    this.glass = part('glass', this.head);
    part('arm', this.arm);
    part('stand', this.stand);
    const { w, h, z } = SCREEN;

    // 화면. 벌어지면 뒤의 빛을 받아 색을 입히는 액정이 됩니다
    this.lcd = sheet(w + 0.14, h + 0.14, `
      vec2 at = vUv, cell = floor(at * GRID), f = fract(at * GRID) - .5;
      vec3 pic = texture2D(uFilm, at, -.6).rgb;
      // UHD 한 프레임은 5K 패널의 가로와 세로를 각각 3/4씩 차지합니다.
      if (uFrame > 0.) {
        vec2 px = (abs(at - .5) - (.5 - .125 * uFrame)) / max(fwidth(at), vec2(1e-6));
        float edge = max(px.x, px.y);
        pic *= 1. - .86 * smoothstep(-.5, .5, edge) * uFrame;
        pic = mix(pic, vec3(2.), (1. - smoothstep(.25, 1.25, abs(edge))) * uFrame);
      }
      float on = row(at.y);
      // 한 판짜리 조명: 검정이어야 할 곳까지 뿌옇게 샙니다
      float side = smoothstep(-.0006, .0006, uFlat.x - at.x) * uFlat.y;
      pic = mix(pic, min(pic, 1.6) * .8 + vec3(.036, .042, .056) * (1. + .35 * length(at - .5)), side);
      pic += vec3(.9, .95, 1.) * exp(-abs(at.x - uFlat.x) * SIZE.x * 9.) * uFlat.y;
      // 칸마다의 조명만 보일 때
      vec3 bead = vec3(.78, .88, 1.) * (exp(-dot(f, f) * 34.) * 2.6 + exp(-dot(f, f) * 5.) * .22);
      // 분해 장면의 미니 LED와 동일한 64 × 36 영역을 사진 위로 비춘다.
      if (uZones > 0.) {
        float energy = zone(cell);
        pic = mix(pic, bead * energy + pic * .36, uZones);
      }
      vec3 c = mix(pic, bead, uBeads) * on;
      c = mix(c, vec3(5.), uWhite) * uFade;
      if (!gl_FrontFacing) c = vec3(.004);
      vec3 out_ = tone(c);
      vec3 v = normalize(cameraPosition - vW); float fr = pow(1. - abs(dot(v, vN)), 4.);
      out_ += (vec3(.1, .12, .16) * rim() + .02) * smoothstep(0., .2, uApart) * (1. - uDay);
      out_ += uDay * fr * .25;
      gl_FragColor = vec4(out_ + grain(), 1.);`);
    // 확산판. 점이던 빛을 고르게 폅니다
    this.film = sheet(w, h, `
      vec2 g = vUv * GRID - .5, i = floor(g), f = g - i; float s = 0.;
      vec4 wx = spline(f.x), wy = spline(f.y);
      for (int y = 0; y < 4; y++) for (int x = 0; x < 4; x++) { vec2 c = i + vec2(x, y) - 1.; if (c.x < 0. || c.y < 0. || c.x > 63. || c.y > 35.) continue; s += zone(c) * lit(c) * wx[x] * wy[y]; }
      vec3 c = vec3(.8, .9, 1.) * (s * 1.15 + .006) + vec3(.04, .05, .07) * rim();
      c *= mix(1., .16, uInside);
      gl_FragColor = vec4(tone(c) + grain(), 1.);`);
    // 조명판
    this.board = sheet(w + 0.6, h + 0.6, `
      vec2 at = (vUv - .5) * SIZE / vec2(${w}, ${h}) + .5, cell = floor(at * GRID), f = (fract(at * GRID) - .5) * vec2(${(w / COLS).toFixed(4)}, ${(h / ROWS).toFixed(4)});
      bool in_ = min(at.x, at.y) >= 0. && max(at.x, at.y) < 1.;
      float z = in_ ? zone(cell) * lit(cell) : 0., px = fwidth(at.x) * ${w};
      vec2 q = abs(f) - .105; float chip = 1. - smoothstep(-px, px, max(q.x, q.y));
      float well = smoothstep(.0, .06 + px, .44 - max(abs(f.x), abs(f.y)));
      vec3 c = vec3(.012, .013, .016) * (.5 + .5 * well) + vec3(.045, .046, .05) * chip * .7;
      c += vec3(.74, .86, 1.) * z * (chip * mix(9., 2.2, uInside) + exp(-dot(f, f) * 26.) * 1.3 + .1 * well);
      c += vec3(.05, .06, .08) * rim();
      if (!gl_FrontFacing) c = vec3(.006);
      gl_FragColor = vec4(tone(c) + grain(), 1.);`);
    // 앞유리. 벌어졌을 때만 모서리와 넓은 반사로 드러납니다
    this.pane = sheet(w + 2.4, h + 2.4, `
      float k = smoothstep(.05, .5, uApart), x = vUv.x * .8 + vUv.y * .5;
      float sheen = smoothstep(.36, .46, x) * smoothstep(.7, .58, x);
      vec3 c = (vec3(.35, .4, .5) * rim() + vec3(.05, .056, .072) * (.35 + sheen)) * k;
      gl_FragColor = vec4(c, .05 * k);`, { transparent: true, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor }, 6);
    this.beams = beams();
    this.head.add(this.lcd, this.film, this.board, this.pane, this.beams);
    this.floor = ground();
    this.high = 0.5;
    this.lean = 0;
    this.split(0);
    this.pose();
  }

  lift(k) { this.high = clamp(k); this.pose(); }
  tilt(deg) { this.lean = deg; this.pose(); }
  /** 팔은 기둥의 축에서 돌고, 화면은 팔 끝의 축에서 돕니다. 팔이 돌아도 화면은 고개를 그대로 둡니다 */
  pose() {
    const a = Math.asin(((this.high - 0.5) * 10.5) / REACH);
    const put = (o, y, z, r) => { o.rotation.x = r; const [c, s] = [Math.cos(r), Math.sin(r)]; o.position.set(0, MID / K + y, z); o.position.y -= c * this._y - s * this._z; o.position.z -= s * this._y + c * this._z; };
    [this._y, this._z] = REAR;
    put(this.arm, REAR[0], REAR[1], -a);
    [this._y, this._z] = FORE;
    put(this.head, REAR[0] + Math.sin(a) * REACH, REAR[1] + Math.cos(a) * REACH, -this.lean * RAD);
    this.stand.position.y = MID / K;
    this.floor.material.uniforms.uHigh.value = this.high;
    this.update();
  }
  split(k) {
    u.uApart.value = this.apart = k;
    const go = (a, b, x) => x * smoother(span(k, a, b));
    const { z } = SCREEN;
    this.glass.position.z = go(0, 0.62, GAP.glass);
    this.pane.position.z = z + 0.08 + this.glass.position.z;
    this.lcd.position.z = z + 0.012 + go(0.1, 0.74, GAP.lcd);
    u.uPlane.value = this.lcd.position.z;
    this.film.position.z = z - 0.05 + go(0.2, 0.86, GAP.film);
    this.board.position.z = z - 0.1 + go(0.3, 1, GAP.board);
    this.beams.position.z = this.board.position.z + 0.02;
    this.beams.material.uniforms.uLong.value = Math.max(0.01, this.film.position.z - this.board.position.z - 0.04);
    this.film.visible = this.board.visible = this.pane.visible = this.beams.visible = k > 0;
  }
  light(n) { u.uCount.value = n; }
  rows(k, beads = 0) { u.uRows.value = k; u.uBeads.value = beads; }
  room(day) { u.uDay.value = day; u.uDim.value = lerp(0.05, 1, day); }
  update() { this.root.updateMatrixWorld(true); u.uFace.value.copy(this.head.matrixWorld).invert(); }
  get face() { return this.head.matrixWorld; }
}
