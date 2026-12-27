/* iPad Air는 cm 단위입니다. 화면은 +z, 뒷면은 -z를 봅니다. 모델은 tools/air/model.py에서 옵니다. */
import { T, glb, unpack } from './stage.js';
import { Rig, LIGHT } from './pods.js';

export const PAD = { w: 28.06, h: 21.49, d: 0.61 };
export const SCREEN = { w: 26.294, h: 19.655, z: 0.4 };
export const LENS = [-12.796, 9.477];
/** 빛의 양. Apple의 제품 사진에서 뒤판을 재었습니다. 사진은 담지 않았습니다 */
export const HUES = { blue: [0.62, 0.755, 0.765], purple: [0.765, 0.705, 0.785], starlight: [0.79, 0.735, 0.665], gray: [0.235, 0.235, 0.245] };

const vertex = /* glsl */`
  in vec2 _part;
  centroid out vec3 vW, vN; out vec3 vO, vM; out float vFar; flat out int vPart;
  void main() {
    vec4 w = modelMatrix * vec4(position, 1.);
    vW = w.xyz; vN = mat3(modelMatrix) * normal; vO = position; vM = normal; vPart = int(_part.x + .5); vFar = _part.y;
    gl_Position = projectionMatrix * viewMatrix * w;
  }`;
const fragment = /* glsl */`
  precision highp float;
  centroid in vec3 vW, vN; in vec3 vO, vM; in float vFar; flat in int vPart; out vec4 color;
  uniform vec3 uHue, uSun, uSunC, uSpill; uniform mat3 uBack, uAhead; uniform vec3 uCenter; uniform bool uBehind;
  uniform sampler2D uWall, uChip, uFilm; uniform float uMotion, uSilicon, uBadge, uDeep, uDim, uCoat, uPencil;
  ${LIGHT}
  float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  float lobe(vec3 N, vec3 V, vec3 L, float rough) {
    float nl = max(dot(N, L), 0.), nv = max(dot(N, V), .02); if (nl <= 0.) return 0.;
    vec3 H = normalize(V + L); float nh = max(dot(N, H), 0.), a = rough * rough, a2 = a * a, d = nh * nh * (a2 - 1.) + 1., k = a * .5;
    return nl * a2 / (3.1416 * d * d) * .25 / ((nl * (1. - k) + k) * (nv * (1. - k) + k));
  }
  void main() {
    vec3 V = normalize(cameraPosition - vW), N = normalize(vN) * (gl_FrontFacing ? 1. : -1.);
    if (vPart == 5) {
      vec2 p = vO.xy, h = vec2(${(SCREEN.w / 2).toFixed(4)}, ${(SCREEN.h / 2).toFixed(4)});
      // Apple AR 모델의 원본 화면은 세로 UV입니다. 가로 유리의 전체 영역에 맞춥니다.
      vec2 uv = .5 + .5 * p / h;
      vec3 f = texture(uWall, uv.yx).rgb;
      if (uSilicon > 0.) {
        // M4 이미지 중앙의 칩은 666px 정사각형입니다. 카메라가 다가가도 비율은 유지합니다.
        vec2 pos = p / uBadge;
        vec2 offset = pos * vec2(666. / 1960., 666. / 1102.);
        vec3 chip = texture(uChip, .5 + offset).rgb;
        // 원본 테두리의 몇 픽셀이 검은 여백 끝까지 늘어나지 않게 합니다.
        chip *= 1. - smoothstep(.39, .49, max(abs(offset.x), abs(offset.y)));
        float dist = length(max(abs(pos) - .5, 0.));
        vec3 halo = mix(vec3(.08, .17, .34), vec3(.19, .13, .32), smoothstep(-.6, .6, pos.x));
        chip += halo * exp(-dist * 6.) * smoothstep(0., .06, dist);
        f = mix(f, chip, uSilicon);
      }
      // 16:9 장면은 양옆만 잘라 유리의 가로세로 비율을 유지합니다.
      if (uMotion > 0.) {
        vec2 crop = vec2(h.x / h.y * 9. / 16., 1.);
        f = mix(f, texture(uFilm, .5 + (uv - .5) * crop).rgb, uMotion);
      }
      vec2 o = min(p + h, h - p); f *= smoothstep(0., .03, min(o.x, o.y));
      // 영상에 스튜디오 노출을 다시 적용하지 않습니다. 유리의 옅은 반사광만 더합니다.
      vec3 reflection = studio(reflect(-V, N), .04) * .012;
      color = vec4((f + reflection * (1. - uSilicon)) * uDim, 1.);
      return;
    }
    vec3 base = mix(uHue, pow(uHue, vec3(2.7)) * 1.5, uDeep); float rough = .36, metal = 1., coat = 0., gloss = .04, sun = 1., soft = 0., ao = 1.; vec3 glow = vec3(0.);
    if (vPart == 0) {
      soft = .3;
      // 모래로 두드린 고운 결. 멀어서 화소보다 잘아지면 지웁니다
      vec3 a = abs(vM); vec2 q = a.z > .6 ? vO.xy : a.y > .6 ? vO.xz : vO.yz; float px = max(length(dFdx(q)), length(dFdy(q)));
      float fine = smoothstep(.016, .003, px);
      if (fine > 0.) { vec2 g = q * 130., i = floor(g), f = fract(g); f = f * f * (3. - 2. * f);
        vec2 h00 = vec2(hash(i), hash(i + 71.)), h10 = vec2(hash(i + vec2(1., 0.)), hash(i + vec2(72., 71.))), h01 = vec2(hash(i + vec2(0., 1.)), hash(i + vec2(71., 72.))), h11 = vec2(hash(i + 1.), hash(i + 72.));
        vec2 r = mix(mix(h00, h10, f.x), mix(h01, h11, f.x), f.y) - .5;
        vec3 t = normalize(cross(N, abs(N.y) < .9 ? vec3(0., 1., 0.) : vec3(1., 0., 0.))); N = normalize(N + (t * r.x + cross(N, t) * r.y) * .1 * fine); }
      // 카메라가 등판에 드리우는 그늘. 해가 낮을수록 길어집니다
      if (vM.z < -.8) {
        vec2 c = vec2(${LENS[0]}, ${LENS[1]}); float off = distance(vO.xy, c);
        if (off > .56) {
          vec3 L = uBack * uSun; float up = max(-L.z, .02), tall = .2; vec2 go = L.xy / up * tall, w = c - vO.xy; float t = clamp(dot(w, go) / max(dot(go, go), 1e-5), 0., 1.);
          float d = length(w - go * t); sun *= smoothstep(-.03 - .1 * t, .03 + .1 * t, d - .54);
          ao = 1. - .5 * exp(-(off - .56) * 5.);
        }
      }
    }
    else if (vPart == 1) { float k = smoothstep(0., .3, uDeep); rough = mix(.1, .16, k); base = uHue * mix(.82, .2, k); sun = .5; }
    else if (vPart == 2) { metal = 0.; base = uHue * .62; rough = .6; }
    else if (vPart == 3) { metal = 0.; base = vec3(.0015); coat = 1.; }
    else if (vPart == 4 || vPart == 6) { metal = 0.; base = vec3(.002); ao = .3; }
    else if (vPart == 7) {
      // 코팅된 렌즈. 볼록하게 휘어 방이 작게 맺힙니다
      vec2 r = vO.xy - (vO.z < 0. ? vec2(${LENS[0]}, ${LENS[1]}) : vec2(-.952, 10.325)); vec3 out_ = (vec3(r, 0.) * uBack);
      N = normalize(N + out_ * (vO.z < 0. ? 2.4 : 5.)); metal = 0.; base = vec3(.001, .0015, .004); coat = 1.; gloss = .02;
      float k = pow(1. - max(dot(N, V), 0.), 1.4); glow = mix(vec3(.012, .03, .09), vec3(.05, .012, .07), k) * bath(N);
    }
    else if (vPart == 8) { base = vec3(.16); rough = .4; ao = .45; }
    else if (vPart == 9) { metal = .3; base = uHue * .8; rough = .3; coat = .6; }
    else { base = vec3(.7, .69, .66); rough = .3; }

    float nv = max(dot(N, V), 1e-3), fres = pow(1. - nv, 5.); vec3 R = reflect(-V, N);
    vec3 E = bath(N), F = base + (1. - base) * fres * (1. - rough);
    vec3 c = base * E * (1. - metal * .999 + soft * .9) * ao;
    c += F * studio(R, rough) * metal * ao * (1. - soft * .35);
    c += (F * lobe(N, V, uSun, rough) * metal + base * max(dot(N, uSun), 0.) * .32 * (1. - metal + soft)) * uSunC * sun;
    // 화면에서 되돌아온 빛이 테두리에 묻습니다
    c += base * uSpill * max(0., .5 + .5 * dot(N, transpose(uBack) * vec3(0., 0., 1.))) * step(vPart == 0 ? 0. : 1., 0.);
    // 바로 앞 기기의 좌표로 빛을 따라가며 모서리에서 멀어질수록 그림자를 흐립니다.
    if (uBehind) {
      vec3 point = uAhead * (vW - uCenter), ray = uAhead * vec3(-.08, .12, 1.);
      float t = -point.z / (abs(ray.z) < .01 ? .01 : ray.z);
      vec2 q = abs(point.xy + ray.xy * t) - vec2(${PAD.w / 2}, ${PAD.h / 2}) + .9;
      float edge = length(max(q, 0.)) + min(0., max(q.x, q.y)) - .9;
      float penumbra = max(.3, .48 * t);
      if (t > 0.) c *= .43 + .57 * smoothstep(-penumbra, penumbra, edge);
    }
    if (coat > 0.) { float k = coat * uCoat * (.04 + .96 * fres); c = c * (1. - k) + studio(R, gloss) * k + lobe(N, V, uSun, .09) * k * uSunC * 3.; }
    if (uPencil > 0. && vO.y > 10.) {
      float gap = length(vec2(vO.y - 10.75, vO.z - .1));
      c *= 1. - .74 * uPencil * exp(-gap * 4.) * (1. - smoothstep(7.1, 8.35, abs(vO.x)));
    }
    vec3 o = film((c + glow) * uDim);
    o += (hash(gl_FragCoord.xy) - .5) / 255.;
    color = vec4(o, 1.);
  }`;

export async function loadAir(wall, chip) {
  const file = await glb('assets/air/air.glb');
  const rig = new Rig();
  const u = {
    ...rig.uniforms, uWall: { value: wall }, uChip: { value: chip }, uFilm: { value: wall },
    uMotion: { value: 0 }, uSilicon: { value: 0 }, uBadge: { value: 5 },
    uSun: { value: new T.Vector3(0, 1, 0) }, uSunC: { value: new T.Vector3() }, uSpill: { value: new T.Vector3() },
    uDeep: { value: 0 }, uDim: { value: 1 }, uCoat: { value: 1 }, uPencil: { value: 0 },
  };
  const forms = ['body', 'screen'].map((n) => unpack(file.scene.getObjectByName(n)));
  const root = new T.Group();
  const pads = [];
  for (const hue of Object.values(HUES)) {
    const pad = { root: new T.Group(), wall: { value: wall }, hue: new T.Vector3(...hue), back: new T.Matrix3() };
    const front = pads.at(-1) ?? pad;
    const skin = new T.ShaderMaterial({ glslVersion: '300 es', vertexShader: vertex, fragmentShader: fragment, side: T.DoubleSide, uniforms: { ...u, uWall: pad.wall, uHue: { value: pad.hue }, uBack: { value: pad.back }, uBehind: { value: pad !== front }, uAhead: { value: front.back }, uCenter: { value: front.root.position } } });
    for (const g of forms) {
      const m = new T.Mesh(g, skin);
      m.frustumCulled = false;
      pad.root.add(m);
    }
    root.add(pad.root);
    pads.push(pad);
  }
  return {
    root, pads, u, rig, barrel: unpack(file.scene.getObjectByName('pencil')),
    /** 자리를 정한 뒤에 부릅니다 */
    update() {
      root.updateMatrixWorld(true);
      for (const p of pads) p.back.setFromMatrix4(p.root.matrixWorld).transpose();
    },
  };
}
