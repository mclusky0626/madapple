/* =====================================================================
   첫 페이지에 서는 AirPods Max. 제 페이지의 도형(js/max-parts.js)을 밝은 방의 조명으로 그립니다. 다른 기기(js/family.js)와 같은 이름으로 다룹니다.

     const max = await homeMax();
     scene.add(max.root, max.under); max.fade.value = 1;      원점은 두 이어컵 사이의 바닥, 단위는 미터. 쓴 사람은 -z를 봅니다
     max.press(1);                                             청취 모드 버튼을 누릅니다
     max.shade(x, y, z, yaw, lift, k)                          바닥의 그늘 (tools/airpods-max/floor.py)
   ===================================================================== */
import { T, picture, texture } from './stage.js';
import { FINISHES, parts, assemble } from './max-parts.js';

const TILT = -20;                                            // 이어컵이 바로 선 모습. 바닥의 그늘도 이 모습으로 구웠습니다
const FOOT = 6.04;                                           // 바닥에서 모델의 원점까지 (cm)
const GAIN = 0.92;                                           // 흰 종이 위에서 바탕과 갈라져 보일 만큼 가라앉힙니다
const { tones } = FINISHES.find((f) => f.id === 'orange');

/* 부품마다의 빛깔, 금속인 정도, 거칠기, 보풀. 번호는 tools/airpods-max/model.py의 PART와 같습니다. 쿠션과 그물의 빛깔은 짜임 그림에서 옵니다 */
const PAINT = [
  [tones[0], 1, 0.4], [tones[1], 1, 0.44], [tones[2], 0, 0.62], [[0.62, 0.625, 0.64], 1, 0.13], [[1, 1, 1], 0, 0.96, 1], [tones[4], 0, 0.96, 0.4], [[0.002, 0.002, 0.002], 0, 0.9],
  [tones[0].map((v) => 0.02 + 0.35 * v), 1, 0.6], [tones[3], 0, 0.35], [[0.05, 0.05, 0.05], 1, 0.4], [[0.43, 0.43, 0.43], 1, 0.35], [[0.012, 0.0135, 0.017], 0, 0.5], [[1, 1, 1], 0, 0.9, 0.5], [[1, 1, 1], 0, 0.9, 0.5],
];

function paint(maps, fade, net) {
  const m = new T.MeshStandardMaterial({ dithering: true });
  if (net) Object.assign(m, { transparent: true, side: T.DoubleSide });          // 두 겹의 그물이 머리띠의 가장자리에서 뒤바뀌어 겹치지 않게 깊이도 적습니다
  const v3 = (i) => ({ value: new T.Vector3(...tones[i]) });
  const u = {
    uFade: fade, uShade: { value: maps.shade }, uWeave: { value: net ? maps.net : maps.knit }, uInner: { value: maps.netIn }, uLow: v3(net ? 7 : 5), uHigh: v3(net ? 8 : 6),
    uPaint: { value: PAINT.flatMap(([c, metal, rough, fuzz = 0]) => [new T.Vector4(...c, metal), new T.Vector4(rough, fuzz, 0, 0)]) },
  };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\nattribute vec2 _ao; attribute vec4 _part; uniform vec4 uPaint[${PAINT.length * 2}]; varying vec2 vAo, vTex; flat varying vec4 vPaint; flat varying vec3 vFeel;`)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n{ int part = int(_part.r * 255. + .5); vPaint = uPaint[part * 2]; vFeel = vec3(uPaint[part * 2 + 1].xy, float(part)); vAo = _ao; vTex = vec2(uv.x, -uv.y) * 16.; }');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform sampler2D uShade, uWeave, uInner; uniform vec3 uLow, uHigh; uniform float uFade; varying vec2 vAo, vTex; flat varying vec4 vPaint; flat varying vec3 vFeel; float gAo; vec3 gRaw;
        /** 그림 좌표의 두 축을 화면에서 되짚어 올의 결을 세웁니다 */
        vec3 relief(vec3 N, vec2 n) {
          vec3 dx = dFdx(vViewPosition), dy = dFdy(vViewPosition); vec2 ux = dFdx(vTex), uy = dFdy(vTex);
          vec3 a = dy * ux.y - dx * uy.y, b = dx * uy.x - dy * ux.x;
          float s = -sign(ux.x * uy.y - uy.x * ux.y) * inversesqrt(max(max(dot(a, a), dot(b, b)), 1e-24));
          return normalize(a * s * n.x + b * s * n.y + N);
        }`)
      .replace('#include <color_fragment>', `
        vec4 weave = vec4(.5, .5, 1., 1.); gAo = texture2D(uShade, vAo).r; diffuseColor = vec4(vPaint.rgb, 1.);
        ${net ? `weave = vFeel.z < 12.5 ? texture2D(uWeave, vTex) : texture2D(uInner, vTex); gAo = vFeel.z < 12.5 ? 1. : .72;
        diffuseColor = vec4(mix(uLow, uHigh, weave.b * weave.b) * 1.3, weave.a);`
    : 'if (vFeel.z == 4.) { weave = texture2D(uWeave, vTex); diffuseColor.rgb = mix(uLow, uHigh, weave.b * weave.b) * 1.3; gAo *= mix(.74, 1., weave.b); }'}`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vFeel.x;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vPaint.a;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\ngRaw = normal; ${net ? '' : 'if (vFeel.z == 4.) '}normal = relief(normal, (weave.xy * 2. - 1.) * .85);`)
      .replace('#include <aomap_fragment>', `{ float o = gAo; reflectedLight.indirectDiffuse *= mix(vec3(o), vec3(1. - (1. - o) * .8), diffuseColor.rgb); reflectedLight.indirectSpecular *= o * mix(.35, 1., o); reflectedLight.directDiffuse *= mix(.5, 1., o); reflectedLight.directSpecular *= o;
        reflectedLight.indirectDiffuse *= 1. + vFeel.y * 1.1 * pow(1. - max(dot(gRaw, normalize(vViewPosition)), 0.), 3.); }`)     // 천의 보풀은 비스듬히 볼수록 환합니다
      .replace('#include <opaque_fragment>', `outgoingLight *= ${GAIN};\n#include <opaque_fragment>`)
      .replace('#include <dithering_fragment>', `#include <dithering_fragment>\ngl_FragColor${net ? '.a' : ''} *= uFade;`);
  };
  m.customProgramCacheKey = () => `home-max${net ? '-net' : ''}`;
  return m;
}

/** 바닥의 그늘. 짙기를 매기는 법은 js/lineup.js의 Ground와 같습니다 */
function ground(map) {
  const u = { uMap: { value: map }, uDark: { value: 1 } };
  const o = new T.Mesh(new T.PlaneGeometry(0.42, 0.42).rotateX(-Math.PI / 2), new T.ShaderMaterial({
    uniforms: u, transparent: true, depthWrite: false,
    vertexShader: 'varying vec2 vU; void main() { vU = vec2(uv.x, 1. - uv.y); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `varying vec2 vU; uniform sampler2D uMap; uniform float uDark;
      void main() { float a = texture2D(uMap, vU).r; a = a * (.5 + .34 * a) * uDark; a += (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) - .5) / 255. * step(.002, a); gl_FragColor = vec4(.10, .10, .125, a); }`,
  }));
  o.renderOrder = -2;
  o.look = (k) => { u.uDark.value = k; o.visible = k > 0.004; };
  return o;
}

export async function homeMax() {
  const [{ forms, maps }, img] = await Promise.all([parts(), picture('assets/airpods-max/floor.webp')]);
  for (const g of Object.values(forms)) { g.setAttribute('_ao', g.attributes.uv1); g.setAttribute('_part', g.attributes.color); g.deleteAttribute('uv1'); g.deleteAttribute('color'); }
  const fade = { value: 1 };
  const it = assemble(forms, paint(maps, fade, false), paint(maps, fade, true));
  it.tilt(TILT);
  it.root.scale.setScalar(0.01);
  it.root.position.y = FOOT / 100;
  const root = new T.Group();
  root.add(it.root);
  const under = ground(texture(img, false));
  return {
    root, under, fade, size: [0.1757, 0.2036, 0.0833], keep: 1, prop: { value: 1 }, detail() {}, press: it.press,
    shade(x, y, z, yaw, lift, k) { under.position.set(x, y, z); under.rotation.y = yaw; under.look(k * Math.exp(-Math.max(0, lift) / 0.05)); },
  };
}
