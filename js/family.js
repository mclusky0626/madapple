/* =====================================================================
   가족사진에 서는 기기 열여섯 가지. 제 페이지가 있는 기기는 그 페이지의 모델을 쓰고, 나머지는 여기서 받습니다.

     const kin = new Family();
     stage.scene.add(kin.root);
     await kin.load('iphone');              무리마다 따로 받습니다: iphone, ipad, mac
     const air = kin.of.air;
     air.root                               원점은 바닥에 닿은 한가운데, 앞은 +z. 단위는 미터
     air.show(texture, [0.5, 0.4]);         화면에 걸 사진과, 가운데로 삼을 자리 (0 – 1)
     air.fade.value = 0.4;                  0이면 종이 바탕으로 스며들어 보이지 않습니다
     air.open(60);                          덮개가 있는 것만. 원본은 110도로 열려 있습니다
     air.spin(90);                          기기를 눕힌 만큼 화면 속 사진을 돌려 세웁니다
     air.wear(1.5);                         색이 여럿인 것만. 1번 옷에서 2번 옷으로 반쯤 갈아입은 색입니다
     air.apart.value = 1;                   자판이나 펜슬이 떨어진 만큼, 또는 덮개를 닫은 만큼. 그늘이 그 모습의 것으로 바뀝니다
     kin.twin('sd');                        같은 기기를 한 대 더. 도형은 나눠 쓰고 화면과 진하기, 자리는 저마다입니다. kin.root에 넣지 않고 돌려줍니다
     air.detail(0.0004);                    한 픽셀에 담기는 길이. 작게 보이는 기기는 성긴 면으로 그립니다

   색과 거칠기는 꼭짓점에 새기지 않고 표(assets/home/family.json)에 두고, 꼭짓점에는 표의 몇 번째 줄인지만 적어 두었습니다.
   그래서 표를 바꾸면 기기의 색이 바뀝니다. 모델을 다듬은 과정은 tools/home/에 있습니다.
   ===================================================================== */
import { T, RAD, clamp, lerp, smooth, glb, asset, unpack } from './stage.js';
import { view, OUTSIDE } from './sky.js';

const ROWS = 48;           // 재질이 가장 많은 맥 프로가 마흔일곱 가지입니다
const LATTICE = 40;        // 격자의 자리는 40cm를 1로 적어 두었습니다
// 흰 종이 위에 서므로, 밝은 기기는 바탕과 갈라져 보일 만큼 가라앉힙니다
const GAIN = { pro: 0.7, sd: 0.76, sdx: 0.76, pdx: 0.76, macmini: 0.78, macstudio: 0.78, ipadair: 0.72, neo: 0.84, i17e: 0.84, i17: 0.82, mini: 0.84, mba13: 0.92, mba15: 0.92, imac: 0.92 };

const VERT = [
  ['#include <common>', `#include <common>
    #ifdef APART
      attribute vec3 _mat; uniform float uApart;
    #else
      attribute vec2 _mat;
    #endif
    uniform vec4 uTable[${ROWS * 2}]; uniform vec3 uFront; flat varying vec4 vPaint, vSeam; flat varying vec2 vFeel; varying float vAo, vLit, vInk; varying vec4 vIn;
    #if defined(CUPS) || defined(HOLES)
      attribute vec2 _cup; varying vec2 vCup; varying vec3 vAt;
    #endif
    #ifdef PLATE
      varying vec3 vFace;
    #endif`],
  ['#include <begin_vertex>', `#include <begin_vertex>
    { int row = int(_mat.x * 255. + .5) * 2; vPaint = uTable[row]; vec4 more = uTable[row + 1]; vFeel = vec2(vPaint.a, more.x); vPaint.a = more.y; vSeam = vec4(uTable[int(more.w)].rgb, more.z); vAo = _mat.y; vLit = 1.; vIn = vec4(position, normal.y);
      vInk = step(max(vPaint.r, max(vPaint.g, vPaint.b)), .05) * step(vFeel.y, .5) * smoothstep(.97, .995, dot(normal, uFront)); }   // 화면을 두른 까만 유리
    #ifdef APART
      vAo = mix(_mat.y, _mat.z, uApart); vLit = min(1., vAo / max(_mat.y, .01));   // 덮개가 내려와 가리는 자리에는 조명도 덜 듭니다
    #endif
    #ifdef PLATE
      vFace = normal;
    #endif
    #if defined(CUPS) || defined(HOLES)
      vCup = _cup * ${LATTICE}.; vAt = (modelViewMatrix * vec4(position, 1.)).xyz;
    #endif`],
];
/* 맥 프로와 Pro Display XDR의 격자. 앞과 뒤에서 반구를 엇갈려 파내어, 두 반구가 만나는 자리마다 구멍이 났습니다.
   원본은 구멍 하나하나가 도형이라 삼각형이 수십만 개입니다. 여기서는 평평한 판에, 눈에서 뻗은 선이 반구의 어디에 닿는지를 셈해 그립니다. 길이는 cm */
const CUPS = `
  const float PITCH = 2.277, ROW = 1.9719, BALL = .975;
  uniform vec2 uCups;                                     // 첫 줄의 한가운데에서 맨 끝 칸까지의 칸 수 (한가운데가 칸과 칸 사이면 반 칸이 붙습니다), 줄의 수
  uniform float uOpen; float gOpen = 0.;                  // uOpen이 1이면 구멍을 칠하지 않고 정말로 뚫습니다. gOpen은 이 자리가 뚫린 정도
  varying vec2 vCup; varying vec3 vAt;
  /* 돌려주는 값: 면의 방향(xyz)과 하늘이 보이는 정도(w). 구멍이면 w가 0입니다 */
  vec4 cups(vec3 n) {
    vec3 dx = dFdx(vAt), dy = dFdy(vAt); vec2 ux = dFdx(vCup), uy = dFdy(vCup);
    // 판에 붙은 좌표의 가로 a와 세로 b. 휜 자리는 좁고 평평한 조각을 이은 것이라, 조각마다 a가 꺾이지 않게 고르게 이어지는 n에서 다시 냅니다. 뒤쪽 판은 좌우가 뒤집혀 적혀 있어 부호를 봅니다
    float s = sign(ux.x * uy.y - ux.y * uy.x);
    vec3 b = normalize((dy * ux.x - dx * uy.x) * s), a = cross(b, n); s = sign(dot(a, dx * uy.y - dy * ux.y) * s); a = normalize(a) * s; b = cross(n, a) * s;
    float px = max(length(ux), length(uy));               // 한 픽셀에 담기는 길이
    float line = floor(-vCup.y / ROW + .5);
    vec3 rim = vec3(uCups.x * PITCH + .1, .1, (1. - uCups.y) * ROW - .1); // 격자의 옆 끝, 첫 줄 쪽 끝, 마지막 줄 쪽 끝
    vec2 best = vec2(0.); float near = 99.;
    for (int i = -1; i < 2; i++) {                         // 위아래 줄까지 보고 가장 가까운 칸을 고릅니다
      float l = line + float(i), o = fract(uCups.x + mod(l, 2.) * .5);   // 줄마다 반 칸씩 어긋납니다
      vec2 c = vec2((floor(vCup.x / PITCH - o + .5) + o) * PITCH, -l * ROW);
      float d = distance(c, vCup);
      if (d < near) { near = d; best = c; }
    }
    vec3 eye = normalize(vAt), v = vec3(dot(eye, a), dot(eye, b), dot(eye, n)); // 판에 붙은 좌표에서 본 눈길
    vec3 p = vec3(vCup - best, 0.);
    float soft = fwidth(near), inside = (1. - smoothstep(BALL - soft * .6, BALL + soft * .6, near)) * step(abs(best.x), rim.x) * step(best.y, rim.y) * step(rim.z, best.y);
    float k = -dot(p, v) + sqrt(max(dot(p, v) * dot(p, v) - dot(p, p) + BALL * BALL, 0.));
    vec3 hit = p + v * k, face = -hit / BALL;
    // 뒤에서 파낸 반구 셋 가운데 하나에 닿으면 구멍입니다. 첫 줄의 위와 양옆의 맨 끝에는 뒤에서 파낸 것이 없습니다
    float deep_ = 0., hole = 0., wall = 0.; vec3 side = vec3(0.);
    for (int i = 0; i < 3; i++) {
      float t = float(i) * 2.0944 + 1.5708;
      vec2 o = vec2(cos(t), sin(t)) * PITCH * .57735;
      float h = length(hit - vec3(o, -BALL)), w = min(fwidth(h), px) * .6;
      float in_ = (1. - smoothstep(BALL - w, BALL + w, h)) * step(abs(best.x + o.x), rim.x) * step(best.y + o.y, rim.y);
      hole = max(hole, in_);
      if (uOpen > 0. && in_ > .5) {                       // 구멍 너머에 뒤쪽 반구의 벽이 남아 있으면 그 벽을 그립니다
        vec3 q = hit - vec3(o, -BALL), z = q + v * (sqrt(max(dot(q, v) * dot(q, v) - dot(q, q) + BALL * BALL, 0.)) - dot(q, v));
        if (z.z > 0.) { wall = 1.; side = -z / BALL; deep_ = clamp(1. - z.z / BALL, 0., 1.); }
      }
    }
    float deep = clamp(-hit.z / BALL, 0., 1.), far = smoothstep(.5, 1.6, px);
    vec3 m = normalize(mix(vec3(0., 0., 1.), face, inside * (1. - far * .8)));
    gOpen = uOpen * hole * inside * (1. - wall);
    if (wall * inside > .5) return vec4(normalize(a * side.x + b * side.y + n * side.z), .3 - .2 * deep_);
    return vec4(normalize(a * m.x + b * m.y + n * m.z), mix(1., (1. - .72 * deep) * (1. - hole), inside));
  }`;
/* Mac Studio 뒷면의 통풍구. 지름 1.44mm의 구멍이 1.9mm마다 벌집처럼 엇갈려 이천육백 개 뚫려 있습니다. 구멍 속은 깊이 2mm까지 벽이 보이고 그 너머는 깜깜합니다. 길이는 cm */
const HOLES = `
  const float GAP = .18945, LINE = .16446, HOLE = .0721;
  uniform vec2 uCups;                                     // 첫 줄의 한가운데에서 맨 끝 구멍까지의 칸 수, 마지막 줄의 번호
  varying vec2 vCup; varying vec3 vAt;
  /** 이 자리의 빛 가운데 구멍에 빠지지 않고 남는 몫. b는 판의 위쪽 */
  float holes(vec3 n) {
    vec3 dx = dFdx(vAt), dy = dFdy(vAt); vec2 ux = dFdx(vCup), uy = dFdy(vCup);
    vec3 b = normalize((dy * ux.x - dx * uy.x) * sign(ux.x * uy.y - ux.y * uy.x)), a = normalize((dx * uy.y - dy * ux.y) * sign(ux.x * uy.y - ux.y * uy.x)), eye = normalize(vAt);
    float px = max(length(ux), length(uy));               // 한 픽셀에 담기는 길이
    float line = clamp(floor(vCup.y / LINE + .5), 0., uCups.y), odd = mod(line, 2.) * .5, end = uCups.x - odd;                 // 줄마다 반 칸씩 어긋납니다
    vec2 p = vCup - vec2(clamp(floor(vCup.x / GAP - odd + .5) + odd, -end, end) * GAP, line * LINE), v = vec2(dot(eye, a), dot(eye, b));
    float near = length(p), soft = length(vec2(dot(p, ux), dot(p, uy))) / max(near, 1e-5) * .6;
    float vv = max(dot(v, v), 1e-6), pv = dot(p, v), k = (sqrt(max(pv * pv - vv * (dot(p, p) - HOLE * HOLE), 0.)) - pv) / vv;           // 눈길이 구멍의 벽에 닿을 때까지의 길이
    float wall = .5 * exp(k * dot(eye, n) / HOLE) * (.6 - .4 * (p.y + v.y * k) / HOLE);                                                // 얕은 자리일수록, 위를 보는 벽일수록 밝습니다
    vec2 rim = clamp((vec2(uCups.x + .5, uCups.y * .5 + .5) * vec2(GAP, LINE) - abs(vCup - vec2(0., uCups.y * .5 * LINE))) / px + .5, 0., 1.);
    float all = .524 - .17 * sqrt(max(1. + dot(eye, n), 0.));                                                                          // 구멍이 가져가는 몫의 평균. 비스듬히 볼수록 벽이 더 보여 옅어집니다
    return 1. - mix((1. - smoothstep(HOLE - soft, HOLE + soft, near)) * (1. - wall), all * rim.x * rim.y, smoothstep(.045, .085, px));   // 구멍이 픽셀보다 잘아지면 고른 빛깔로 옮겨 갑니다
  }`;
const FRAG = [
  ['#include <common>', `#include <common>
    flat varying vec4 vPaint, vSeam; flat varying vec2 vFeel; varying float vAo, vLit, vInk; varying vec4 vIn; uniform float uFade, uGain, uGlare; uniform vec4 uEdge; uniform vec3 uLamp; float gSky = 1., gAo;
    /** 제 화면을 올려다보는 면이 화면에서 받는 빛: 화면의 아래 끝과 위 끝을 올려다보는 각도의 차이만큼 */
    vec3 lamp() {
      vec2 p = vec2(vIn.z, vIn.y), a = p - uEdge.yx, b = p - uEdge.wz;
      if (uLamp.r + uLamp.g + uLamp.b <= 0. || a.x * (uEdge.z - uEdge.x) - (uEdge.w - uEdge.y) * a.y <= 0.) return vec3(0.);
      return uLamp * max(0., a.x / length(vec2(a.x, min(a.y, 0.))) - b.x / length(b)) * .5 * clamp(vIn.w, 0., 1.);
    }
    #ifdef CUPS
      ${CUPS}
    #endif
    #ifdef HOLES
      ${HOLES}
    #endif
    #ifdef PLATE
      uniform vec3 uPlate[4]; uniform float uApart; varying vec3 vFace;
      /** 자판 위에 떠 있는 판이나 노트북의 덮개가 이 자리의 하늘을 가린 몫. 판의 네 변이 벌어진 각도를 더합니다 */
      float plate() {
        vec3 a[4], f = vec3(0.);
        for (int i = 0; i < 4; i++) a[i] = normalize(uPlate[i] - vIn.xyz);
        for (int i = 0; i < 4; i++) { vec3 p = a[i], q = a[(i + 1) & 3], c = cross(p, q); f += c * acos(clamp(dot(p, q), -1., 1.)) / max(length(c), 1e-5); }
        f *= sign(dot(f, a[0] + a[2])) / 6.2832; float l = length(f);
        return uApart * max(0., (l * l + dot(f, normalize(vFace))) / (l + 1.));
      }
    #endif`],
  /* vSeam: 부품 사이의 실금이면 둘레의 색(rgb)과 금의 너비(m). 한 픽셀보다 가늘어지면 점선으로 끊기므로 그만큼 둘레의 색에 묻습니다 */
  ['#include <color_fragment>', `diffuseColor = vPaint; gAo = vAo;
    { float seen = vSeam.a / max(length(fwidth(vIn.xyz)), 1e-6); if (vSeam.a > 0. && seen < 1.) { diffuseColor.rgb = mix(vSeam.rgb, vPaint.rgb, seen); gAo = mix(1., vAo, seen); } }`],
  ['#include <roughnessmap_fragment>', 'float roughnessFactor = max(vFeel.x, .06);'],
  ['#include <metalnessmap_fragment>', 'float metalnessFactor = vFeel.y;'],
  ['#include <normal_fragment_maps>', `#include <normal_fragment_maps>
    #ifdef CUPS
      { vec4 c = cups(normal); normal = c.xyz; gSky = c.w; }
    #endif`],
  ['#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.directDiffuse *= gSky * vLit; reflectedLight.directSpecular *= gSky * vLit;\n{ vec3 d = reflectedLight.directSpecular; reflectedLight.directSpecular /= 1. + 5. * vInk * max(d.r, max(d.g, d.b)); }'],
  ['#include <aomap_fragment>', '#ifdef PLATE\ngSky = 1. - plate();\nreflectedLight.directDiffuse *= gSky; reflectedLight.directSpecular *= gSky;\n#endif\n{ float o = gAo * gSky; reflectedLight.indirectDiffuse *= o; reflectedLight.indirectSpecular *= o * mix(.12, 1., o); }'],
  ['#include <opaque_fragment>', `
    { vec3 veil = outgoingLight * .34 * uGlare; veil /= 1. + 2.2 * max(veil.r, max(veil.g, veil.b)); outgoingLight = mix(outgoingLight * uGain, veil, vInk); }     // 화면과 한 장인 유리라, 비스듬히 볼 때 뜨는 정도가 화면과 같아야 합니다
    outgoingLight += (diffuseColor.rgb * .9 + .012) * lamp() * gAo;
    #ifdef HOLES
      outgoingLight *= holes(normal);
    #endif\n#include <opaque_fragment>`],
];

/** 표 하나를 나눠 쓰는 재질. kind: solid 속이 찬 것, glass 비치는 것, cups 반구를 파낸 격자, holes 구멍이 뚫린 판. apart는 떼어 놓거나 닫았을 때의 그늘이 따로 적혀 있는 것 */
function paint(kind, u, { cups, apart, plate }) {
  const m = new T.MeshStandardMaterial({ dithering: true });
  if (kind === 'cups') m.userData.open = { value: 0 };
  if (kind === 'glass') { m.transparent = true; m.depthWrite = false; }
  m.defines = { ...m.defines, ...(cups && { [kind.toUpperCase()]: 1 }), ...(apart && { APART: 1 }), ...(plate && { PLATE: 1 }) };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u, cups && { uCups: { value: cups }, uOpen: m.userData.open }, plate && { uPlate: { value: plate } });
    for (const [a, b] of VERT) s.vertexShader = s.vertexShader.replace(a, b);
    for (const [a, b] of FRAG) s.fragmentShader = s.fragmentShader.replace(a, b);
    // 덜 보이는 기기는 투명해지지 않고 바탕으로 스며듭니다. 앞뒤로 겹친 부품이 비치지 않습니다
    s.fragmentShader = s.fragmentShader.replace('#include <dithering_fragment>', `#include <dithering_fragment>\ngl_FragColor${kind === 'glass' ? '.a' : ''} *= uFade;${kind === 'cups' ? '\nif (gOpen > .5) discard;' : ''}`);
  };
  m.customProgramCacheKey = () => `family-${kind}${apart ? '-apart' : ''}${plate ? '-plate' : ''}`;
  return m;
}

/** 안감. 모델의 부품 사이에는 실낱같은 틈이 있고, 화면에는 앞면만 그려지므로 그 틈으로 기기 너머의 글자나 바탕이 비칩니다. 그런 픽셀만 면의 등으로 채웁니다.
    깊이를 12mm 물려 두어, 제 앞면이 하나라도 있는 픽셀에서는 그 뒤에 숨습니다. color는 가장 넓은 자리의 색이라 틈이 이음매처럼 옅게 보입니다 */
function lining({ uFade, uGain }, color) {
  const m = new T.MeshStandardMaterial({ side: T.BackSide, roughness: 1, dithering: true });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uFade, uGain, uColor: color });
    s.vertexShader = s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n{ vec4 back = projectionMatrix * vec4(mvPosition.xyz + normalize(mvPosition.xyz) * .012, 1.); gl_Position.z = back.z / back.w * gl_Position.w; }');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec4 uColor; uniform float uFade, uGain;')
      .replace('#include <color_fragment>', 'diffuseColor.rgb = uColor.rgb * uGain * .6;')
      .replace('#include <dithering_fragment>', '#include <dithering_fragment>\ngl_FragColor *= uFade;');
  };
  m.customProgramCacheKey = () => 'family-lining';
  return m;
}

/* ---------- 화면 ----------
   사진은 방의 밝기에 맞춰 다듬지 않고 본디 색 그대로 내보내고, 그 위에 유리의 반사만 얹습니다.
   uCut은 사진에서 화면에 보일 네모, uTwist는 그 네모가 돌아간 만큼입니다. uRaise만큼 사진이 블라인드처럼 걷히고 창밖(js/sky.js)이 보입니다.
   uRows가 36보다 작으면 화면의 조명을 한가운데 몇 줄만 남기고 끕니다 */
const none = new T.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
none.needsUpdate = true;
export function pane() {
  const u = { ...view, uPhoto: { value: none }, uCut: { value: new T.Vector4(0, 0, 1, 1) }, uTwist: { value: new T.Vector2() }, uRaise: { value: 0 }, uOn: { value: 1 }, uGlare: { value: 1 }, uFade: { value: 1 }, uRows: { value: 36 } };
  const m = new T.MeshStandardMaterial({ color: 0, roughness: 0.07, metalness: 0 });
  m.toneMapped = false;
  m.blending = T.NoBlending;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vS;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvS = uv;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec2 vS; uniform sampler2D uPhoto; uniform vec4 uCut; uniform vec2 uTwist; uniform float uRaise, uOn, uGlare, uFade, uRows;${OUTSIDE}
        /** 조명을 가로 64, 세로 36칸으로 나누어, 한가운데 줄에서 uRows줄 안에 드는 것만 켭니다. 꺼지기 직전의 줄과 마지막 한 줄에서는 칸마다의 불빛이 보입니다 */
        vec3 zones(vec3 pic) {
          vec2 g = vS * vec2(64., 36.), c = floor(g) + .5; float far = abs(c.y - 18.5), r = length(g - c), w = fwidth(g.x);
          vec3 bead = mix(vec3(0.), vec3(.09, .127, .216), smoothstep(.44, .24, r)) + smoothstep(.2 + w, .2 - w, r);
          vec3 lamp = mix(texture2D(uPhoto, uCut.xy + c / vec2(64., 36.) * uCut.zw).rgb * 1.6, vec3(1.), smoothstep(6., 0., uRows)) * bead;
          return mix(pic, lamp, smoothstep(6., 1.5, uRows - far)) * (far < .5 ? 1. : smoothstep(0., 1.5, uRows - far));
        }`)
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n{ vec3 d = reflectedLight.directSpecular; reflectedLight.directSpecular /= 1. + 5. * max(d.r, max(d.g, d.b)); }')      // 조명이 유리 위를 지나갈 때 번쩍이지 않게
      .replace('#include <opaque_fragment>', `
        vec3 glare = outgoingLight * .34 * uGlare;
        glare /= 1. + 2.2 * max(glare.r, max(glare.g, glare.b));   // 비스듬히 볼 때 화면이 하얗게 날아가지 않게
        vec2 at = vS + vec2(0., uRaise);
        vec3 pic = at.y > 1. ? outside(at.y - 1., uRaise) : texture2D(uPhoto, uCut.xy + at * uCut.zw + at.yx * uTwist).rgb;
        if (uRows < 36.) pic = zones(pic);
        gl_FragColor = vec4(glare + pic * uOn * (1. - dot(glare, vec3(.333))), 1.);`)
      .replace('#include <dithering_fragment>', 'gl_FragColor *= uFade;');
  };
  m.customProgramCacheKey = () => 'family-pane';
  m.userData = { u };
  return m;
}
/** 사진을 비율 aspect인 화면에 가득 채울 네모. at은 가운데로 삼을 자리 */
export function crop(out, map, aspect, at = [0.5, 0.5]) {
  const k = map.image.width / map.image.height / aspect;
  const [w, h] = [Math.min(1, 1 / k), Math.min(1, k)];
  return out.set(Math.min(1 - w, Math.max(0, at[0] - w / 2)), Math.min(1 - h, Math.max(0, at[1] - h / 2)), w, h);
}

const CUT = [new T.Vector4(), new T.Vector4()];
const DARK = { value: new T.Color(0, 0, 0) };
const UNDER = { value: 0.82 };                              // 덮개가 자판을 다 덮어도 남는 어둠의 정도. 서로 되비추는 빛만큼은 밝습니다
class Device {
  constructor(name, book, meshes) {
    this.name = name;
    this.book = book;
    this.size = book.size;
    this.face = book.face;
    this.nodes = book.nodes;                               // 부품마다의 [가장 작은 자리, 가장 큰 자리]
    this.clothes = book.wear;
    this.root = new T.Group();
    this.body = new T.Group();                             // 받침을 뺀 나머지. 모니터가 고개를 끄덕일 때 씁니다
    this.root.add(this.body);
    this.fade = { value: 1 };
    this.prop = { value: 1 };                               // 받침과 자판, 펜슬. 선으로 누울 때 먼저 스며듭니다
    this.keep = 1;
    this.awake = 1;                                         // 화면이 켜진 정도. 덮개를 닫으면 꺼집니다
    this.gain = { value: GAIN[name] || 1 };
    this.table = Array.from({ length: ROWS * 2 }, () => new T.Vector4(0, 0, 0, 1));
    this.paint(this.mats = book.mats);
    this.glow = { value: new T.Color(0, 0, 0) };            // 화면이 제 자판과 받침을 비추는 빛
    const edge = { value: new T.Vector4() };
    if (this.face) { const { o: [, y, z], v, h } = this.face; edge.value.set(y + v[1] * h, z + v[2] * h, y, z); }   // 화면의 아래 끝과 위 끝의 높이와 깊이
    this.glare = { value: 1 };                              // 화면과 그 둘레의 까만 유리에 비치는 방의 진하기
    this.apart = { value: 0 };                              // 자판이나 펜슬을 떼어 놓은 정도나 덮개를 닫은 정도. 서로에게 드리운 그늘이 달라집니다
    const u = { uTable: { value: this.table }, uFade: this.fade, uGain: this.gain, uEdge: edge, uLamp: this.glow, uApart: this.apart, uGlare: this.glare, uFront: { value: this.face ? new T.Vector3(0, this.face.v[2], -this.face.v[1]) : new T.Vector3() } };
    this.part = {};
    if (book.apart === 'kit' || book.hinge) this.plate = Array.from({ length: 4 }, () => new T.Vector3());   // 자판 위에 떠 있는 판이나 덮개의 네 모서리. 자판에 그늘을 드리웁니다
    if (book.hinge) {
      this.lid = new T.Group();
      this.lid.position.set(0, book.hinge[0], book.hinge[1]);
      this.rest = book.hinge[2];
      const [[y, z, rest], { o }, { hi }] = [book.hinge, this.face, book.nodes.lid], [c, s] = [Math.cos(rest * RAD), Math.sin(rest * RAD)];
      this.leaf = [hi[0], (hi[1] - y) / s, (o[1] - y) * c - (o[2] - z) * s];                                 // 덮개의 너비의 반, 축에서 끝까지의 길이, 축에서 화면까지 뜬 높이
      this.body.add(this.lid);
    }
    for (const [key, mesh] of Object.entries(meshes)) {
      const g = mesh.isBufferGeometry ? mesh : unpack(mesh);
      const lid = this.lid && /lid|screen/.test(key);
      const deck = key === 'kit' || this.lid && !lid;        // 판이나 덮개가 위에 드리우는 자리
      const own = { ...u, ...(lid && { uLamp: DARK }), ...(this.lid && !lid && { uApart: UNDER }), ...(/kit|stand|pencil/.test(key) && { uFade: this.prop }) };
      const { far, skin } = book.nodes[key];                // 성긴 세모의 [첫머리, 수], 안감의 색이 적힌 줄
      const m = key === 'screen' ? this.glass(g) : paint(key.startsWith('glass') ? 'glass' : key === 'grille' ? (book.holes ? 'holes' : 'cups') : 'solid', own, { cups: key === 'grille' && new T.Vector2(...(book.holes || book.cups)), apart: g.attributes._mat.itemSize === 3, plate: deck && this.plate });
      if (lid) g.translate(0, -book.hinge[0], -book.hinge[1]);
      const o = new T.Mesh(g, m);
      o.name = `${name}/${key}`;
      o.renderOrder = key === 'screen' ? -1 : m.transparent ? 2 : 0;
      o.userData = { far, lining: skin !== undefined && new T.Mesh(g, lining(own, { value: this.table[skin * 2] })) };
      if (o.userData.lining) o.add(o.userData.lining);
      this.part[key] = o;
      (lid ? this.lid : key === 'stand' || key === 'glass:stand' ? this.root : this.body).add(o);
    }
    if (this.lid) this.open(this.rest);
    this.detail(0);
  }
  /** 가까이서는 촘촘한 세모로, 모두 모여 작게 보일 때는 성긴 세모로 그립니다. 그때 안감은 세모가 적은 부분에만 남깁니다. px는 한 픽셀이 이 기기에서 덮는 길이 (m) */
  detail(px) {
    const far = px > 0.0006;
    if (far === this.coarse) return;
    this.coarse = far;
    for (const { geometry, userData: { far: f, lining } } of Object.values(this.part)) {
      if (f) geometry.setDrawRange(...(far ? f : [0, f[0]]));
      if (lining) lining.visible = !far || f[1] < 3e4;
    }
  }
  /** 화면. 그림은 화면 네모에 꼭 맞춥니다 */
  glass(g) {
    const { o, v, w, h } = this.face;
    const p = g.attributes.position;
    const uv = new Float32Array(p.count * 2);
    const n = new Float32Array(p.count * 3);
    const [ny, nz] = [-v[2], v[1]].map((x) => -x);         // 화면이 보는 쪽: 오른쪽과 위쪽에 모두 직각입니다
    for (let i = 0; i < p.count; i++) {
      uv.set([(p.getX(i) - o[0]) / w, ((p.getY(i) - o[1]) * v[1] + (p.getZ(i) - o[2]) * v[2]) / h], i * 2);
      n.set([0, ny, nz], i * 3);
    }
    g.setAttribute('uv', new T.BufferAttribute(uv, 2));
    g.setAttribute('normal', new T.BufferAttribute(n, 3));
    const m = pane();
    this.view = m.userData.u;
    this.view.uFade = this.fade;
    this.view.uGlare = this.glare;
    this.aspect = w / h;
    return m;
  }
  /** 화면에 사진을 겁니다. at은 가운데로 삼을 자리 */
  show(map, at = [0.5, 0.5]) { this.hung = { map, at }; this.view.uPhoto.value = map; crop(this.view.uCut.value, map, this.aspect, at); this.view.uTwist.value.set(0, 0); }
  /** 기기를 눕힌 각도 (도, 왼쪽으로). 사진은 보는 이에게 바로 선 채로 화면을 다시 채웁니다 */
  spin(deg) {
    if (!this.hung || deg === this.turned) return;
    this.turned = deg;
    const { hung: { map, at }, aspect: k, view: { uCut: { value: cut }, uTwist: { value: twist } } } = this;
    const [a, b, u] = [crop(CUT[0], map, k, at), crop(CUT[1], map, 1 / k, at), Math.abs(deg) / 90];
    const [c, s, zoom] = [Math.cos(deg * RAD), Math.sin(deg * RAD), 1 - 0.18 * Math.sin(Math.min(1, u) * Math.PI)];     // 도는 동안에는 모서리가 비지 않게 조금 당깁니다
    const [x, y, w, h] = [lerp(a.x + a.z / 2, b.x + b.z / 2, u), lerp(a.y + a.w / 2, b.y + b.w / 2, u), lerp(a.z / k, b.z, u) * zoom, lerp(a.w, b.w / k, u) * zoom];
    twist.set(s * w, -s * k * h);
    cut.set(x - (c * k * w + twist.x) / 2, y - (c * h + twist.y) / 2, c * k * w, c * h);
  }
  /** at번째 옷. 1.5면 1번과 2번의 가운데 색입니다 */
  wear(at) {
    const n = this.clothes.length;
    const i = Math.floor(at);
    const [a, b, t] = [this.clothes[((i % n) + n) % n], this.clothes[(((i + 1) % n) + n) % n], at - i];
    a.forEach((p, k) => { const v = p.map((x, c) => lerp(x, b[k][c], t)); this.table[p[0] * 2].set(v[1], v[2], v[3], v[4]); this.table[p[0] * 2 + 1].x = v[5]; });
  }
  /** 따로 움직일 부품을 한데 묶습니다 */
  bundle(...keys) { const g = new T.Group(); this.body.add(g); for (const k of keys) g.add(this.part[k]); return g; }
  paint(mats) { mats.forEach(([r, g, b, rough, metal, alpha, seam = 0, by = 0], i) => { this.table[i * 2].set(r, g, b, rough); this.table[i * 2 + 1].set(metal, alpha, seam, by * 2); }); }
  /** 덮개를 엽니다. 닫을수록 덮개의 그늘은 닫힌 모습의 것으로 바뀌고, 자판에는 내려온 만큼 그늘이 집니다. 거의 다 닫히면 화면이 꺼집니다 */
  open(deg) {
    const { lid: { rotation, position: { y, z } }, leaf: [w, long, off], rest } = this, [c, s] = [Math.cos(deg * RAD), Math.sin(deg * RAD)];
    this.angle = deg;
    rotation.x = (rest - deg) * RAD;
    this.apart.value = smooth(clamp(1 - deg / rest));
    this.awake = smooth(clamp(deg / 12));
    this.plate.forEach((p, i) => { const r = i > 1 ? long : 0; p.set(i % 3 ? w : -w, y + r * s + off * c, z + r * c - off * s); });
  }
}

let book = null;
export class Family {
  constructor() {
    this.root = new T.Group();
    this.of = {};
  }
  /** 무리의 파일은 assets/home/에 있습니다. 다른 자리의 것은 from에 적습니다 */
  async load(group, from = 'assets/home') {
    book ||= fetch(asset('assets/home/family.json')).then((r) => { if (!r.ok) throw new Error('family'); return r.json(); });
    const [file, all] = await Promise.all([glb(`${from}/${group}.glb`), book]);
    const meshes = {};
    file.scene.traverse((o) => { if (!o.isMesh) return; const [name, key] = (o.userData.name || o.name).split('/'); (meshes[name] ||= {})[key] = o; });
    for (const [name, list] of Object.entries(meshes)) {
      const d = this.of[name] = new Device(name, all[name], list);
      this.root.add(d.root);
    }
    return Object.keys(meshes);
  }
  /** 덮개가 있는 기기는 도형을 덮개의 축으로 옮겨 두므로 나눠 쓰지 못합니다 */
  twin(name) {
    const { book: b, part } = this.of[name];
    return new Device(name, b, Object.fromEntries(Object.entries(part).map(([key, { geometry }]) => [key, geometry])));
  }
}
