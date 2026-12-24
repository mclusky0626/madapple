/* =====================================================================
   카메라 속. 벌어진 메인 카메라의 부품 사이에 유리알과 고리를 세우고, 맨 안쪽에 밤으로 난 창을 냅니다.

     const optics = new Optics(walls);
     stage.scene.add(optics.root);
     optics.set(matrix, apart);       matrix: 휴대폰의 자리, apart: 카메라가 벌어진 정도 (fleet.apart와 같은 값)
     optics.beam(light, hole);        부품을 꿰뚫는 빛줄기의 세기와, 조리개 날 사이를 지날 때의 반지름 (mm)
     optics.night(expose, rim);       창 너머 밤 사진의 밝기와 창틀 둘레의 어두운 정도
     optics.through(stage)            창이 화면을 다 덮었는지
     optics.aim(camera);              카메라가 정해진 뒤에. 눈 뒤로 지나간 유리알은 그리지 않습니다

   유리알은 구면 두 장과 갈아 낸 옆면입니다. 들어갈 때와 나올 때 두 번 꺾인 빛을 셈하고, 방금 그린 화면에서 그 자리를
   찾아 옵니다. 그래서 뒤에 선 조리개 날과 고리가 유리 속에서 커지고 휩니다. 붉은빛과 푸른빛은 조금씩 다르게 꺾입니다.
   ===================================================================== */
import { T, smooth, span } from './stage.js';
import { LENS, RES } from './fleet.js';

/* 앞에서부터: 나오는 거리, 반지름, 앞면과 뒷면이 불룩한 높이, 옆면의 두께 (mm), 코팅의 두께 (nm), 지나는 빛의 빛깔, 비치는 정도.
   맨 앞의 덮개 유리는 거의 평평해서 빛이 꺾이지 않습니다. 화면을 떠 오지 않고 그 위에 옅게 덮습니다 */
const GLASS = [
  { out: 58, r: 6.43, front: 0.16, back: 0, edge: 0.5, film: 300, tint: [0.97, 0.985, 1], gloss: 0.8, flat: true },
  { out: 51, r: 5.95, front: 1.7, back: 0.8, edge: 0.7, film: 395, tint: [1, 0.96, 0.9] },
  { out: 22.4, r: 5.5, front: 1.3, back: -0.9, edge: 1.9, film: 520, tint: [0.92, 0.98, 1] },
  { out: 16.2, r: 4.7, front: 1.5, back: 1.2, edge: 0.6, film: 455, tint: [0.96, 0.94, 1] },
  { out: 8.4, r: 3.1, front: 1.1, back: 0.5, edge: 0.4, film: 340, tint: [1, 1, 1] },
];
/* 유리를 물고 있던 고리: 나오는 거리, 안팎의 반지름, 두께 (mm), 바깥에 판 나사산의 수 */
const RINGS = [
  { out: 38.4, r: [3.5, 6.5], h: 0.7, cuts: 0 },
  { out: 26.6, r: [3.3, 5.9], h: 0.5, cuts: 0 },
  { out: 11.8, r: [3.2, 4.9], h: 1.3, cuts: 4 },
  { out: 4.6, r: [2.5, 4.1], h: 0.8, cuts: 0 },
];
const SEAT = -7.5;                 // 접혀 있던 깊이 (mm)
const PANE = { r: 5.5, z: -5.2 };  // 밤으로 난 창

/** 옆모습을 축 둘레로 돌려 도형을 만듭니다. 줄 하나가 이어진 면 하나이고, 점마다 [반지름, 높이, 법선의 반지름 쪽, 높이 쪽, 표시]입니다 */
function turned(lines, around = 96) {
  const [P, N, U, I] = [[], [], [], []];
  for (const line of lines) {
    const from = P.length / 3;
    for (let j = 0; j <= around; j++) {
      const [c, s] = [Math.cos((j / around) * Math.PI * 2), Math.sin((j / around) * Math.PI * 2)];
      for (const [r, z, n, m, k = 0] of line) { P.push(r * c, r * s, z); N.push(n * c, n * s, m); U.push(k, j / around); }
    }
    for (let j = 0; j < around; j++) for (let i = 0; i < line.length - 1; i++) {
      const [a, b] = [from + j * line.length + i, from + (j + 1) * line.length + i];
      I.push(a, a + 1, b, b, a + 1, b + 1);
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(P, 3));
  g.setAttribute('normal', new T.Float32BufferAttribute(N, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(U, 2));
  g.setIndex(I);
  return g;
}
const CUT = 0.13;                  // 갈아 낸 모서리의 너비 (mm)
/** 유리알. 늘 앞에서 보므로 앞면과 옆면뿐입니다. 표시는 앞면이 한가운데 0 – 테두리 1, 옆면이 2 */
function lens({ r, front, edge }) {
  const R = (r * r + front * front) / (2 * front);
  const cap = Array.from({ length: 25 }, (_, i) => { const a = i / 24; const s = (a * r) / R; const c = Math.sqrt(1 - s * s); return [a * r, edge / 2 + front - R + R * c, s, c, a]; });
  return turned([cap, [[r, edge / 2, 0.7, 0.7, 2], [r + CUT, edge / 2 - CUT, 0.7, 0.7, 2]], [[r + CUT, edge / 2 - CUT, 1, 0, 2], [r + CUT, -edge / 2, 1, 0, 2]]]);
}
/** 모서리를 비스듬히 갈고 바깥에 나사산을 판 고리 */
function ring({ r: [a, b], h, cuts }) {
  const c = 0.12;
  const lines = [[[a, -h / 2, -1, 0], [a, h / 2 - c, -1, 0]], [[a, h / 2 - c, -0.7, 0.7], [a + c, h / 2, -0.7, 0.7]], [[a + c, h / 2, 0, 1], [b - c, h / 2, 0, 1]], [[b - c, h / 2, 0.7, 0.7], [b, h / 2 - c, 0.7, 0.7]]];
  const step = (h - c) / Math.max(1, cuts);
  for (let i = 0; i < Math.max(1, cuts); i++) {
    const z = h / 2 - c - i * step;
    if (!cuts) lines.push([[b, z, 1, 0], [b, z - step, 1, 0]]);
    else lines.push([[b, z, 0.8, -0.6], [b - 0.09, z - step / 2, 0.8, -0.6]], [[b - 0.09, z - step / 2, 0.8, 0.6], [b, z - step, 0.8, 0.6]]);
  }
  return turned(lines);
}

/* ---------- 코팅의 빛깔 ----------
   얇은 막에서 되비친 빛끼리 겹쳐 나는 빛깔입니다. 두께가 정해진 유리알에서는 보는 각도로만 정해지므로, 각도마다 미리 셈해 둡니다.
   three의 iridescence와 같은 식이지만, 픽셀마다 풀면 화면을 가득 채운 유리 한 장에 3밀리초가 넘게 듭니다 */
const FILMS = 33;
const REC = [[3.2404542, -1.5371385, -0.4985314], [-0.969266, 1.8760108, 0.041556], [0.0556434, -0.2040259, 1.0572252]];
function film(nm, ior = 1.7, base = 0.04) {
  const flat = (a, b) => ((a - b) / (a + b)) ** 2;
  const schlick = (f, c) => f + (1 - f) * (1 - c) ** 5;
  const root = Math.sqrt(base);
  return Array.from({ length: FILMS }, (_, i) => {
    const c1 = i / (FILMS - 1);
    const c2 = Math.sqrt(Math.max(0, 1 - (1 - c1 * c1) / (ior * ior)));
    const R12 = schlick(flat(ior, 1), c1);
    const R23 = schlick(flat((1 + root) / (1 - root), ior), c2);
    const T121 = 1 - R12;
    const R123 = Math.min(0.9999, Math.max(1e-5, R12 * R23));
    const Rs = (T121 * T121 * R23) / (1 - R123);
    const shift = Math.PI + ((1 + root) / (1 - root) < ior ? Math.PI : 0);
    const sum = [R12 + Rs, R12 + Rs, R12 + Rs];
    let Cm = Rs - T121;
    for (let m = 1; m <= 2; m++) {
      Cm *= Math.sqrt(R123);
      const w = 2 * Math.PI * m * 2 * ior * nm * c2 * 1e-9;
      const lobe = (a, p, v) => a * Math.sqrt(2 * Math.PI * v) * Math.cos(p * w + m * shift) * Math.exp(-w * w * v);
      const xyz = [lobe(5.4856e-13, 1.681e6, 4.3278e9) + lobe(9.747e-14, 2.2399e6, 4.5282e9), lobe(4.4201e-13, 1.7953e6, 9.3046e9), lobe(5.2481e-13, 2.2084e6, 6.6121e9)].map((v) => v / 1.0685e-7);
      REC.forEach((r, k) => { sum[k] += Cm * 2 * (r[0] * xyz[0] + r[1] * xyz[1] + r[2] * xyz[2]); });
    }
    return new T.Vector3(...sum.map((v) => Math.max(0, v)));
  });
}
/** 테두리에서 면이 기운 정도. 반지름 r에 높이 h만큼 불룩한 구면 */
const lean = (r, h) => (2 * r * h) / (r * r + h * h);

/* 유리에 비치는 빛은 방의 반사 한 번과 조명 하나뿐입니다. three의 조명 조각 셋(lights_fragment_*)이 하는 셈에서 유리에 필요한 것만 남겼습니다.
   안쪽 유리 세 장은 화면을 한 번만 떠서 나눠 씁니다. 그래서 앞의 유리가 뒤에 선 유리까지 함께 셈합니다: 꺾인 빛을 다음 유리로 이어 보내
   거기서 또 꺾고, 그 유리에 비친 조명도 되짚어 얹습니다. 눈앞에서 비켜 갈 때는 제 몫만 거두어, 뒤에 선 유리만 셈한 그림이 남습니다.
   uNext = 뒤에 선 유리의 앞면을 이루는 공의 한가운데(눈에서 본 자리)와 반지름, uLean = (유리의 반지름, 뒷면이 테두리에서 기운 정도, 갈아 낸 모서리의 너비) */
const GLEAM = `
  varying float vRim; varying vec3 vAxis;
  uniform sampler2D uSeen; uniform vec2 uRes; uniform mat4 uEye; uniform float uReach, uBack, uClear; uniform vec3 uTint, uFilm[${FILMS} * (NEXT + 1)];
  #if NEXT > 0
    uniform vec4 uNext[NEXT], uStop; uniform vec3 uLean[NEXT], uHue[NEXT];
  #endif
  vec3 coat(float c, int n) { float k = c * ${FILMS - 1}., i = min(floor(k), ${FILMS - 2}.); int at = int(i) + n * ${FILMS}; return mix(uFilm[at], uFilm[at + 1], k - i); }
  float most(vec3 c) { return min(max(c.r, max(c.g, c.b)), 1.); }
  float rim(float r) { return mix(1., .7, smoothstep(.93, 1., r)); }
  /* 앞면에서 한 번, 뒷면에서 한 번 꺾인 빛 */
  vec3 bend(vec3 d, vec3 front, vec3 rear) { vec3 e = refract(refract(d, front, 1. / 1.52), rear, 1.52); return dot(e, e) < .01 ? d : e; }
  vec3 bowl(vec3 axis, vec3 out1, float k) { return axis * sqrt(1. - k * k) + out1 * k; }
  vec2 spot(vec3 at) { vec4 q = uEye * vec4(at, 1.); return q.xy / q.w * .5 + .5; }
`;
const SHINE = `
  vec3 gleam(vec3 n, vec3 v, int film, PhysicalMaterial m) {
    float facing = saturate(dot(n, v));
    vec3 peel = coat(facing, film), f0 = mix(m.specularColor, Schlick_to_F0(peel, 1., facing), m.iridescence);
    vec2 dfg = textureLod(dfgLUT, vec2(m.roughness, facing), 0.).rg;
    float left = 1. - dfg.x - dfg.y;
    vec3 once = f0 * dfg.x + dfg.y, avg = f0 + (1. - f0) * .047619;
    vec3 c = getIBLRadiance(v, n, m.roughness) * (once + once * avg / (1. - left * avg) * left);
    #if NUM_DIR_LIGHTS > 0
      IncidentLight sun; getDirectionalLightInfo(directionalLights[0], sun); m.iridescenceFresnel = peel;
      c += saturate(dot(n, sun.direction)) * sun.color * BRDF_GGX(sun.direction, v, n, m) * (1. + m.specularColorBlended * (1. / (1. - left) - 1.));
    #endif
    #ifdef TONE_MAPPING
      c = toneMapping(c);
    #endif
    return c;
  }
  vec3 lamp(vec3 c) { return c * c / (c + .006) * 1.6; }                                       // 방의 옅은 회색은 거두고 조명이 비친 자리만 남깁니다
`;
const LOOK = `
  vec3 v = normalize(vViewPosition), light = gleam(normal, v, 0, material);
  // 눈앞까지 다가온 유리는 스르르 비켜, 화면이 툭 끊기지 않게 합니다
  float near = smoothstep(NEAR, vViewPosition.z) * uClear;
  #ifdef FLAT
    vec3 shine = ground < .5 ? lamp(light) : sqrt(light);
    float seen = ground < .5 ? dot(uTint, vec3(1. / 3.)) * rim(vRim) : .12;                      // 옆면은 검게 칠해 빛이 새지 않습니다
    gl_FragColor = vec4(shine * near, mix(1., seen * (1. - .6 * most(shine)), near));
  #else
    vec3 c, axis = normalize(vAxis), at = -vViewPosition;
    #if NEXT > 0
      #define OWN near
    #else
      #define OWN 1.
    #endif
    if (ground > .5) { vec3 k = textureLod(uSeen, gl_FragCoord.xy / uRes, 0.).rgb; c = mix(k, sqrt(light) + k * .12, OWN); }
    else {
      vec3 side = normal - axis * dot(normal, axis), out1 = side / max(length(side), 1e-4), rear = bowl(axis, -out1, uBack * vRim);
      vec3 ray = mix(-v, bend(-v, normal, rear), OWN);
      #if NEXT > 0
        vec3 face[NEXT], from[NEXT]; float r[NEXT], in1[NEXT], edge[NEXT];
        for (int j = 0; j < NEXT; j++) {
          vec3 d = normalize(ray), o = at - uNext[j].xyz;
          float b = dot(o, d), k = b * b - dot(o, o) + uNext[j].w * uNext[j].w;
          vec3 p = at - d * (b + sqrt(max(k, 0.))), n = (p - uNext[j].xyz) / uNext[j].w, q = n - axis * dot(n, axis);
          float l = length(q) * uNext[j].w, px = max(fwidth(l), 1e-6), clear1 = k > 0. ? smoothstep(NEAR, -p.z) : 0.;
          if (j == NEXT - 1) { vec3 s = at + d * (dot(uStop.xyz - at, axis) / min(dot(d, axis), -.05)) - uStop.xyz; clear1 *= 1. - step(uStop.w, length(s - axis * dot(s, axis))); }
          r[j] = l / uLean[j].x; face[j] = n; from[j] = d;
          in1[j] = clamp((uLean[j].x - l) / px + .5, 0., 1.) * clear1;
          edge[j] = clamp((uLean[j].x + uLean[j].z - l) / px + .5, 0., 1.) * clear1 - in1[j];
          vec3 back = bowl(axis, -q * (uNext[j].w / max(l, 1e-6)), uLean[j].y * min(r[j], 1.));
          ray = mix(d, bend(d, n, back), in1[j]);
          at = p;
        }
      #endif
      vec2 here = gl_FragCoord.xy / uRes, off = spot(at + ray * uReach) - here, split = off * SPLIT;   // 푸른빛일수록 조금 더 꺾입니다
      split *= min(1., .007 / max(length(split * vec2(uRes.x / uRes.y, 1.)), 1e-6));                 // 너무 벌어지면 여섯 빛깔이 낱낱의 띠로 보입니다
      vec3 sum = vec3(0.), all = vec3(0.);
      for (int k = 0; k < 6; k++) {                                                              // 빛깔 여섯 가지
        float w = float(k) / 5.;
        vec3 hue = vec3(1. - smoothstep(.1, .62, w), 1. - smoothstep(0., .42, abs(w - .45)), smoothstep(.4, .9, w));
        sum += textureLod(uSeen, here + off + split * (w * 2. - 1.), 0.).rgb * hue; all += hue;
      }
      c = sum / all;
      #if NEXT > 0
        for (int j = NEXT - 1; j >= 0; j--) if (in1[j] + edge[j] > 0.) {
          vec3 s = lamp(gleam(face[j], -from[j], j + 1, material));
          c = mix(c, s + c * uHue[j] * rim(r[j]) * (1. - .6 * most(s)), in1[j]) * (1. - .88 * edge[j]);
        }
      #endif
      vec3 shine = lamp(light);
      c = mix(c, shine + c * uTint * rim(vRim) * (1. - .6 * most(shine)), OWN);
    }
    #if NEXT > 0
      gl_FragColor = vec4(c, 1.);
    #else
      gl_FragColor = vec4(c * near, near);
    #endif
  #endif
`;

/** next: 화면을 함께 쓰는, 뒤에 선 유리들 */
function glass(o, shared, next) {
  const m = new T.MeshPhysicalMaterial({ color: 0, roughness: 0.03, metalness: 0, iridescence: 0.85, iridescenceIOR: 1.7, iridescenceThicknessMinimum: o.film, iridescenceThicknessMaximum: o.film, envMapIntensity: o.gloss || 1.6 });
  const u = m.userData.u = { ...shared, uBack: { value: o.back ? lean(o.r, o.back) : 0 }, uTint: { value: new T.Vector3(...o.tint) }, uFilm: { value: [o, ...next].flatMap((g) => film(g.film)) },
    uNext: { value: next.map(() => new T.Vector4()) }, uStop: { value: new T.Vector4() }, uLean: { value: next.map((g) => new T.Vector3(g.r, lean(g.r, g.back), CUT)) }, uHue: { value: next.map((g) => new T.Vector3(...g.tint)) } };
  m.defines = { ...m.defines, NEXT: next.length, NEAR: '.05, .15', SPLIT: next.length ? '.014' : '.036' };   // 빛깔이 갈라지는 정도. 여러 장을 지나면 겹겹이 쌓이므로 조금만
  if (o.flat) m.defines.FLAT = 1;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vRim; varying vec3 vAxis;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRim = uv.x; vAxis = normalMatrix * vec3(0., 0., 1.);');
    let f = s.fragmentShader.replace('#include <common>', `#include <common>${GLEAM}`)
      .replace('void main() {', `${SHINE}\nvoid main() {`)
      .replace('#include <roughnessmap_fragment>', 'float ground = step(1.5, vRim), roughnessFactor = mix(roughness, .4, ground);')
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.iridescence *= 1. - ground;')
      .replace('#include <lights_fragment_begin>', '');
    for (const part of ['lights_fragment_maps', 'lights_fragment_end', 'opaque_fragment', 'tonemapping_fragment', 'colorspace_fragment', 'fog_fragment', 'premultiplied_alpha_fragment']) f = f.replace(`#include <${part}>`, '');
    s.fragmentShader = f.replace('#include <dithering_fragment>', LOOK);
  };
  m.customProgramCacheKey = () => (o.flat ? 'optics-flat' : `optics-glass-${next.length}`);
  m.transparent = true;            // 휴대폰을 다 그린 다음에
  if (next.length) m.blending = T.NoBlending;
  else Object.assign(m, { blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: o.flat ? T.SrcAlphaFactor : T.OneMinusSrcAlphaFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor });
  return m;
}

/* 부품을 꿰뚫는 빛줄기. 나란히 들어와 큰 유리에서 모이고, 조리개 날 사이를 지나 맨 안쪽에 맺힙니다.
   속이 찬 원뿔을 지나는 거리만큼 밝고, 가늘게 모일수록 짙어집니다. 도형의 x는 각도, y는 나온 거리(mm)입니다 */
function ray() {
  const [long, around] = [64, 48];
  const [P, I] = [[], []];
  for (let i = 0; i <= long; i++) for (let j = 0; j <= around; j++) P.push((j / around) * Math.PI * 2, (i / long) ** 1.3 * 150, 0);
  for (let i = 0; i < long; i++) for (let j = 0; j < around; j++) { const a = i * (around + 1) + j; const b = a + around + 1; I.push(a, a + 1, b, b, a + 1, b + 1); }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(P, 3));
  g.setIndex(I);
  const m = new T.Mesh(g, new T.ShaderMaterial({
    uniforms: { uHole: { value: 0.7 }, uLight: { value: 0 }, uApart: { value: 1 } },
    transparent: true, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor,
    vertexShader: `
      uniform float uHole, uApart; varying vec3 vN, vV; varying float vR, vO;
      float wide(float o) { return o > 51. ? 4.6 : o > 33. ? mix(uHole, 4.6, (o - 33.) / 18.) : o > 22.4 ? mix(uHole * 1.35, uHole, (o - 22.4) / 10.6) : mix(.3, uHole * 1.35, o / 22.4); }
      void main() {
        float o = position.y, r = wide(o), slope = (wide(o + .2) - wide(o - .2)) / (.4 * max(uApart, .05));
        vec2 c = vec2(cos(position.x), sin(position.x));
        vec4 at = modelViewMatrix * vec4(c * r, o * uApart, 1.);
        vN = normalMatrix * vec3(c, -slope); vV = -at.xyz; vR = r; vO = o;
        gl_Position = projectionMatrix * at;
      }`,
    fragmentShader: `
      uniform float uLight; varying vec3 vN, vV; varying float vR, vO;
      void main() {
        float f = max(dot(normalize(vN), normalize(vV)), 0.);
        float a = uLight * pow(f, 1.5) / (vR + .5) * smoothstep(150., 58., vO) * smoothstep(0., 3., vO);
        vec3 c = mix(vec3(1., .74, .5), vec3(.8, .88, 1.), smoothstep(4., 52., vO)) * a;
        c += (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) - .5) / 255. * step(.002, a);
        gl_FragColor = vec4(max(c, 0.), 0.);
      }`,
  }));
  m.renderOrder = 4;
  return m;
}

const V = new T.Vector3();
const AXIS = new T.Vector3();
const FLIP = new T.Matrix4().makeRotationY(Math.PI);

export class Optics {
  constructor(walls) {
    this.root = new T.Group();
    this.shared = { uSeen: { value: null }, uRes: RES, uEye: { value: new T.Matrix4() }, uReach: { value: 0.1 }, uClear: { value: 0 } };
    this.body = new T.Matrix4();
    const seen = (own) => (gl, scene, cam) => { // 유리를 그리기 직전의 화면을 떠 둡니다. 안쪽 유리 세 장은 하나를 나눠 씁니다
      if (!own && this.taken) return;
      this.taken = true;
      const { width, height } = gl.domElement;
      let t = this.shared.uSeen.value;
      if (!t || t.image.width !== width || t.image.height !== height) {
        if (t) t.dispose();
        t = this.shared.uSeen.value = new T.FramebufferTexture(width, height);
        t.minFilter = t.magFilter = T.LinearFilter;
      }
      gl.copyFramebufferToTexture(t);
      this.shared.uEye.value.copy(cam.projectionMatrix);
    };
    const add = (m, out) => { m.matrixAutoUpdate = m.frustumCulled = m.visible = false; m.userData.out = out; this.root.add(m); return m; };
    this.glass = GLASS.map((o, i) => {
      const m = add(new T.Mesh(lens(o), glass(o, this.shared, i > 1 ? GLASS.slice(i + 1) : [])), o.out);
      m.renderOrder = i > 1 ? 4 + i : 10 - i;      // 안쪽 세 장은 앞의 것부터, 바깥 두 장은 그것을 다 그린 다음에
      if (!o.flat) m.onBeforeRender = seen(i === 1);
      return m;
    });
    this.metal = new T.MeshStandardMaterial({ metalness: 1, roughness: 0.26 });
    this.rings = RINGS.map((o) => add(new T.Mesh(ring(o), this.metal), o.out));
    this.ray = add(ray(), 0);
    const disc = turned([[[0, 0, 0, 1, 0], [1, 0, 0, 1, 1]]], 72);
    this.pane = add(walls.porthole(disc), 0);
  }
  /** 휴대폰의 자리와 벌어진 정도 */
  set(matrix, apart) {
    this.body.copy(matrix);
    this.scale = V.setFromMatrixScale(matrix).x;
    const on = apart > 0.01;
    this.shared.uClear.value = smooth(span(apart, 0.01, 0.16));
    this.shared.uReach.value = this.scale * 0.013;
    this.metal.color.setScalar(0.13 * smooth(span(apart, 0.02, 0.2)));
    const put = (m, z, size = 0.001) => {
      m.visible = on;
      m.matrix.makeTranslation(LENS.x, LENS.y, z / 1000).multiply(FLIP).premultiply(matrix).scale(V.setScalar(size));
      m.matrixWorldNeedsUpdate = true;
    };
    for (const m of [...this.glass, ...this.rings]) put(m, SEAT - m.userData.out * apart);
    put(this.pane, PANE.z, PANE.r / 1000);
    put(this.ray, PANE.z);
    this.ray.material.uniforms.uApart.value = apart;
  }
  /** 눈 뒤로 지나간 유리알은 그리지도, 그 앞의 화면을 떠 두지도 않습니다. 눈에서 5cm 안쪽은 어차피 다 비켜 보이지 않습니다.
      안쪽 세 장은 앞의 것부터 그립니다. 뒤에 선 유리는 앞의 유리가 이미 셈했으므로, 가려진 자리를 두 번 그리지 않습니다 */
  aim(cam) {
    this.taken = false;
    if (!this.root.visible) return;
    const eye = (m, z) => V.set(0, 0, z).applyMatrix4(m.matrix).applyMatrix4(cam.matrixWorldInverse);
    this.glass.forEach((m, i) => {
      const o = GLASS[i];
      if (!m.visible) return;
      const { uNext, uStop, uLean } = m.material.userData.u;
      const mm = this.scale / 1000;
      uNext.value.forEach((v, k) => { const g = GLASS[i + 1 + k]; const R = (g.r * g.r + g.front * g.front) / (2 * g.front); eye(this.glass[i + 1 + k], g.edge / 2 + g.front - R); v.set(V.x, V.y, V.z, R * mm); uLean.value[k].set(g.r * mm, lean(g.r, g.back), CUT * mm); });
      if (uNext.value.length) { eye(this.rings[2], RINGS[2].h / 2); uStop.value.set(V.x, V.y, V.z, RINGS[2].r[0] * mm); }
      const at = V.setFromMatrixPosition(m.matrix).applyMatrix4(cam.matrixWorldInverse).z;
      const face = AXIS.setFromMatrixColumn(m.matrix, 2).transformDirection(cam.matrixWorldInverse).z;
      m.visible = -at + ((Math.abs(face) * o.edge) / 2 + Math.sqrt(1 - face * face) * o.r) * mm > 0.055;
    });
  }
  beam(light, hole) {
    const u = this.ray.material.uniforms;
    u.uLight.value = light;
    u.uHole.value = hole;
    this.ray.visible = this.ray.visible && light > 0.001;
  }
  night(expose, rim) {
    const u = this.pane.material.uniforms;
    u.uExpose.value = expose;
    u.uRim.value = rim;
  }
  /** 눈에서 창까지의 거리가, 창이 화면의 모서리까지 닿는 거리보다 가까우면 창이 화면을 다 덮은 것입니다 */
  through(stage) {
    V.set(LENS.x, LENS.y, PANE.z / 1000).applyMatrix4(this.body);
    const reach = Math.hypot(1, stage.w / stage.h) * stage.height(0.5);
    return stage.view.z - V.z < ((PANE.r / 1000) * this.scale) / reach;
  }
}
