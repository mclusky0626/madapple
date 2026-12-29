/* =====================================================================
   AirPods Max. 이어컵 두 짝, 그 사이를 잇는 헤드밴드, 그물.

   열네 가지 재질을 셰이더 하나로 그립니다. 둘레의 풍경은 js/max-world.js의 world()가 그대로 비치고,
   어두운 곳에서 윤곽을 세우는 가는 조명만 js/pods.js의 소프트박스에서 빌려 옵니다.
   길이는 cm, 원점은 두 이어컵의 한가운데입니다. 오른쪽 이어컵이 +x에 있고, 쓴 사람은 -z를 봅니다.
   ===================================================================== */
import { T, glb, picture, unpack, clamp } from './stage.js';
import { Rig, LIGHT } from './pods.js';
import { WORLD, FILM, EYE } from './max-world.js';

export const MID = 0.52;                                  // 모델의 좌표에서 이어컵 한가운데의 높이
export const JOINT = [7.8, 4.25 - MID, 0];                // 이어컵이 기우는 축. 스테인리스 스틸 팔과 이어컵이 만나는 곳입니다
export const BUTTON = { at: [7.892, 4.359 - MID, -1.836], out: [0.4489, 0.8265, -0.3397] };   // 청취 모드 버튼의 한가운데와 바깥쪽
export const CROWN = { at: [7.916, 4.41 - MID, 1.786], out: [0.4522, 0.8338, 0.3167] };

/* 다섯 가지 마감 (빛의 세기). 알루미늄, 안쪽 테, 헤드밴드의 테, 크라운의 윗면, 드라이버를 덮은 천, 쿠션의 골과 결, 그물의 골과 결 */
export const FINISHES = [
  { id: 'midnight', name: '미드나이트', tones: [[0.111, 0.127, 0.15], [0.045, 0.055, 0.069], [0.026, 0.031, 0.04], [0.01, 0.013, 0.016], [0.022, 0.023, 0.028], [0.001, 0.001, 0.001], [0.199, 0.221, 0.264], [0.018, 0.02, 0.022], [0.045, 0.048, 0.056]] },
  { id: 'starlight', name: '스타라이트', tones: [[0.85, 0.705, 0.578], [0.62, 0.514, 0.422], [0.9, 0.758, 0.657], [0.9, 0.803, 0.684], [0.48, 0.385, 0.31], [0.36, 0.27, 0.18], [0.996, 0.934, 0.848], [0.614, 0.463, 0.372], [1, 0.841, 0.674]] },
  { id: 'blue', name: '블루', tones: [[0.429, 0.573, 0.65], [0.384, 0.532, 0.6], [0.124, 0.162, 0.19], [0.738, 0.833, 0.9], [0.046, 0.07, 0.092], [0.026, 0.041, 0.049], [0.514, 0.642, 0.709], [0.074, 0.098, 0.109], [0.211, 0.286, 0.331]] },
  { id: 'purple', name: '퍼플', tones: [[0.716, 0.62, 0.85], [0.506, 0.438, 0.6], [0.829, 0.792, 0.88], [0.829, 0.792, 0.88], [0.152, 0.128, 0.285], [0.193, 0.173, 0.223], [0.849, 0.796, 0.989], [0.403, 0.383, 0.434], [0.84, 0.794, 0.906]] },
  { id: 'orange', name: '오렌지', tones: [[1, 0.51, 0.4], [0.7, 0.357, 0.28], [1, 0.461, 0.276], [1, 0.764, 0.65], [0.945, 0.131, 0.028], [0.557, 0.113, 0.07], [0.988, 0.944, 0.652], [0.764, 0.171, 0.072], [0.982, 0.44, 0.246]] },
];

const vertex = /* glsl */`
  in vec2 uv1;
  in vec4 color;
  out vec3 vW, vN, vO;
  out vec2 vUv, vAo;
  flat out int vPart;
  void main() {
    vec4 w = modelMatrix * vec4(position, 1.);
    vW = w.xyz; vO = position;
    vN = mat3(modelMatrix) * normal;
    vUv = uv * 16.; vAo = uv1;
    vPart = int(color.r * 255. + .5);
    gl_Position = projectionMatrix * viewMatrix * w;
  }`;

/* 재질의 번호는 tools/airpods-max/model.py의 PART와 같습니다 */
const fragment = (net) => /* glsl */`
  precision highp float;
  in vec3 vW, vN, vO;
  in vec2 vUv, vAo;
  flat in int vPart;
  out vec4 color;
  uniform sampler2D uShade, uKnit, uNet, uNetIn;
  uniform vec3 uTone[9];              // 마감의 빛깔 (FINISHES와 같은 차례)
  uniform vec4 uBody;                 // 헤드폰의 자리 (cm)와, 바깥 풍경이 비치는 정도
  uniform vec4 uTouch;                // 단추의 자리와, 눌린 순간의 빛
  uniform float uFade;                // 옅어진 정도
  ${LIGHT}
  ${FILM}
  ${WORLD}
  /* 그림 좌표의 두 축을 화면에서 되짚어 올의 결을 세웁니다 */
  vec3 relief(vec3 N, vec2 n) {
    vec3 dx = dFdx(vW), dy = dFdy(vW); vec2 ux = dFdx(vUv), uy = dFdy(vUv);
    vec3 a = dx * uy.y - dy * ux.y, b = dy * ux.x - dx * uy.x;
    float s = sign(ux.x * uy.y - uy.x * ux.y) * inversesqrt(max(max(dot(a, a), dot(b, b)), 1e-20));
    return normalize(a * s * n.x + b * s * n.y + N);
  }
  /* 면이 좁은 화소에 몰려 있으면 그만큼 흐린 그림을 봅니다 */
  float spread(vec3 r, float b) { float w = max(length(dFdx(r)), length(dFdy(r))); return max(b, clamp(log2(max(w, 1e-5) / .035) * .9, -1., 2.6)); }

  void main() {
    vec3 V = normalize(cameraPosition - vW), N = normalize(vN) * (gl_FrontFacing ? 1. : -1.), flat_ = N;
    vec3 o = vW / ${EYE.toFixed(1)};
    float ao = texture(uShade, vAo).r, alpha = 1.;
    vec3 base = uTone[0]; float metal = 0., rough = .6, look = 1.75, fuzz = 0.;
    vec2 at = vec2(vUv.x, -vUv.y);
    ${net ? `
    vec4 k = vPart == 12 ? texture(uNet, at) : texture(uNetIn, at);
    alpha = k.a;
    N = relief(N, (k.xy * 2. - 1.) * .8);
    base = mix(uTone[7], uTone[8], k.b * k.b); fuzz = .5; ao = vPart == 13 ? .55 : 1.;` : `
    if (vPart == 0) metal = 1.;
    else if (vPart == 1) { base = uTone[1]; metal = 1.; }
    else if (vPart == 2) { base = uTone[2]; rough = .7; look = 2.; }
    else if (vPart == 3) { base = vec3(.62, .625, .64); metal = 1.; look = -.85; rough = .15; }
    else if (vPart == 4) {
      vec3 k = texture(uKnit, at).rgb;
      N = relief(N, (k.xy * 2. - 1.) * .9);
      base = mix(uTone[5], uTone[6], k.b * k.b); fuzz = 1.;
      ao *= mix(.55, 1., k.b);
    }
    else if (vPart == 5) { base = uTone[4]; fuzz = .4; }
    else if (vPart == 6) base = vec3(.002);
    else if (vPart == 7) { base = mix(vec3(.03), uTone[0], .35); metal = 1.; }
    else if (vPart == 8) { base = uTone[3]; look = 1.; rough = .4; }
    else if (vPart == 9) { base = vec3(.05); metal = 1.; look = 0.; }
    else if (vPart == 10) { base = vec3(.43); metal = 1.; look = 1.2; }
    else base = vec3(.012, .0135, .017);`}

    float nv = clamp(dot(N, V), 1e-3, 1.), fres = pow(1. - nv, 5.);
    vec3 R = reflect(-V, N), c = vec3(0.);
    if (metal < 1.) {
      vec3 E = world(o, N, 3.) * uBody.w + bath(N);
      c = base * E * mix(vec3(ao), vec3(1. - (1. - ao) * .8), base);          // 밝은 천의 골은 서로 되비춰 덜 어둡습니다
      c += fuzz * E * ao * (base * .5 + .02) * pow(1. - max(dot(flat_, V), 0.), 3.) * .9;
      c += E * ao * .035 * (1. - fuzz * .6);
    }
    if (metal > 0. || vPart == 2 || vPart == 8) {
      vec3 f0 = mix(vec3(.04), base, metal);
      vec3 f = f0 + (max(vec3(1. - rough), f0) - f0) * fres;
      float so = clamp(pow(nv + ao, exp2(-16. * rough - 1.)) - 1. + ao, 0., 1.) * mix(1., ao, .35);
      vec3 e = world(o, R, spread(R, look - fres * .5)) * uBody.w + studio(R, rough * .62);
      c += f * e * so;
    }
    if (uTouch.w > 0.) { vec3 v = vW - uTouch.xyz; c += vec3(.75, .87, 1.) * uTouch.w * exp(-dot(v, v) * .55) * (metal * base + .1); }
    ${net ? 'alpha *= uFade; color = vec4(develop(c) * alpha, alpha);' : 'color = vec4(develop(c), 1.) * uFade;'}
  }`;

const map = (img, repeat = true) => Object.assign(new T.Texture(img), { colorSpace: T.NoColorSpace, flipY: false, anisotropy: 8, wrapS: repeat ? T.RepeatWrapping : T.ClampToEdgeWrapping, wrapT: repeat ? T.RepeatWrapping : T.ClampToEdgeWrapping, needsUpdate: true });

/** 헤드폰. world는 js/max-world.js의 loadWorld()가 돌려준 값들(u)입니다 */
export async function loadMax(world) {
  const [file, ...pics] = await Promise.all([glb('assets/airpods-max/max.glb'), ...['shade', 'knit', 'net', 'net-in'].map((n) => picture(`assets/airpods-max/${n}.webp`))]);
  const rig = new Rig();
  for (const k of ['uSky', 'uEven', 'uEarth']) rig.uniforms[k].value.setRGB(0, 0, 0);
  const forms = {};
  for (const n of ['left', 'right', 'button', 'crown', 'band', 'net']) { forms[n] = unpack(file.scene.getObjectByName(n)); forms[n].translate(0, -MID, 0); }
  // 움직이는 부품은 제 축이 원점에 오게 옮겨 둡니다
  const pivot = (g, [x, y, z]) => g.translate(-x, -y, -z);
  pivot(forms.left, [-JOINT[0], JOINT[1], JOINT[2]]); pivot(forms.right, JOINT); pivot(forms.button, BUTTON.at); pivot(forms.crown, CROWN.at);
  const shared = { ...rig.uniforms, ...world, uShade: { value: map(pics[0], false) }, uKnit: { value: map(pics[1]) }, uNet: { value: map(pics[2]) }, uNetIn: { value: map(pics[3]) }, uTouch: { value: new T.Vector4(0, 0, 0, 0) } };

  /** 하나 더. 도형과 그림은 함께 쓰고 마감만 다릅니다 */
  function make(finish = 0) {
    const own = { uTone: { value: Array.from({ length: 9 }, () => new T.Vector3()) }, uBody: { value: new T.Vector4(0, 0, 0, 1) }, uFade: { value: 1 } };
    const uniforms = { ...shared, ...own };
    const solid = new T.ShaderMaterial({ glslVersion: '300 es', vertexShader: vertex, fragmentShader: fragment(false), uniforms });
    const thin = [T.BackSide, T.FrontSide].map((side) => new T.ShaderMaterial({ glslVersion: '300 es', vertexShader: vertex, fragmentShader: fragment(true), uniforms, side, transparent: true, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor }));
    const mesh = (n) => new T.Mesh(forms[n], solid);
    const root = new T.Group(), left = new T.Group(), right = new T.Group(), button = mesh('button'), crown = mesh('crown');
    left.position.set(-JOINT[0], JOINT[1], JOINT[2]); right.position.set(...JOINT);
    button.position.fromArray(BUTTON.at).sub(right.position); crown.position.fromArray(CROWN.at).sub(right.position);
    left.add(mesh('left')); right.add(mesh('right'), button, crown);
    const net = thin.map((m, i) => Object.assign(new T.Mesh(forms.net, m), { renderOrder: 6 + i }));
    root.add(left, right, mesh('band'), ...net);
    root.traverse((o) => { o.frustumCulled = false; });
    const rest = button.position.clone();
    const it = {
      root, left, right, button, crown, own,
      /** 마감 a에서 b로 t만큼 바꿉니다 */
      wear(a, b = a, t = 0) { FINISHES[a].tones.forEach((q, i) => own.uTone.value[i].fromArray(q).lerp(TONE.fromArray(FINISHES[b].tones[i]), t)); return it; },
      /** 이어컵을 안쪽으로 deg도 기울입니다. 놓여 있을 때는 아래가 안으로 모이고, 쓰면 바로 섭니다 */
      tilt(deg) { left.rotation.z = deg * Math.PI / 180; right.rotation.z = -deg * Math.PI / 180; },
      /** 단추를 누릅니다. 0 – 1 */
      press(k) { button.position.fromArray(BUTTON.out).multiplyScalar(-0.055 * k).add(rest); },
    };
    return it.wear(finish);
  }
  return { make, rig, shared, forms };
}
const TONE = new T.Vector3();
export const near = (v) => clamp(v);
