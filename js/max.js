/* =====================================================================
   AirPods Max. 이어컵 두 짝, 그 사이를 잇는 헤드밴드, 그물.

   열네 가지 재질을 셰이더 하나로 그립니다. 둘레의 풍경은 js/max-world.js의 world()가 그대로 비치고,
   어두운 곳에서 윤곽을 세우는 가는 조명만 js/pods.js의 소프트박스에서 빌려 옵니다.
   도형과 그림, 마감은 js/max-parts.js에 있습니다.
   ===================================================================== */
import { T } from './stage.js';
import { Rig, LIGHT } from './pods.js';
import { WORLD, FILM, EYE } from './max-world.js';
import { FINISHES, parts, assemble } from './max-parts.js';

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
  uniform vec3 uCast;                 // 풍경의 빛에 더하는 색 온도. 푸른 저녁에도 제 빛깔이 남게 합니다
  uniform vec4 uTouch;                // 단추의 자리와, 눌린 순간의 빛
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
    if (shut()) discard;
    vec3 V = normalize(cameraPosition - vW), N = normalize(vN) * (gl_FrontFacing ? 1. : -1.), flat_ = N;
    vec3 o = vW / ${EYE.toFixed(1)};
    float ao = texture(uShade, vAo).r, alpha = 1.;
    vec3 base = uTone[0]; float metal = 0., rough = .6, look = 1.9, fuzz = 0.;
    vec2 at = vec2(vUv.x, -vUv.y);
    ${net ? `
    vec4 k = vPart == 12 ? texture(uNet, at) : texture(uNetIn, at);
    alpha = k.a;
    N = relief(N, (k.xy * 2. - 1.) * .8);
    base = mix(uTone[7], uTone[8], k.b * k.b) * 1.3; fuzz = .5; ao = vPart == 13 ? .72 : 1.;` : `
    if (vPart == 0) metal = 1.;
    else if (vPart == 1) { base = uTone[1]; metal = 1.; }
    else if (vPart == 2) { base = uTone[2]; rough = .7; look = 2.; }
    else if (vPart == 3) { base = vec3(.62, .625, .64); metal = 1.; look = -.85; rough = .15; }
    else if (vPart == 4) {
      vec3 k = texture(uKnit, at).rgb;
      N = relief(N, (k.xy * 2. - 1.) * .9);
      base = mix(uTone[5], uTone[6], k.b * k.b) * 1.3; fuzz = 1.;
      ao *= mix(.74, 1., k.b);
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
      vec3 E = world(o, N, 3.) * uCast + bath(N);
      c = base * E * mix(vec3(ao), vec3(1. - (1. - ao) * .8), base);          // 밝은 천의 골은 서로 되비춰 덜 어둡습니다
      c += fuzz * E * ao * (base * .5 + .02) * pow(1. - max(dot(flat_, V), 0.), 3.) * .9;
      c += E * ao * .035 * (1. - fuzz * .6);
    }
    if (metal > 0. || vPart == 2 || vPart == 8) {
      vec3 f0 = mix(vec3(.04), base, metal);
      vec3 f = f0 + (max(vec3(1. - rough), f0) - f0) * fres;
      float so = clamp(pow(nv + ao, exp2(-16. * rough - 1.)) - 1. + ao, 0., 1.) * mix(1., ao, .35);
      vec3 e = world(o, R, spread(R, look - fres * .5)) * uCast + studio(R, rough * .62);
      c += f * e * so;
    }
    if (uTouch.w > 0.) { vec3 v = vW - uTouch.xyz; c += vec3(.75, .87, 1.) * uTouch.w * exp(-dot(v, v) * .55) * (metal * base + .1); }
    ${net ? 'color = vec4(develop(c), clamp((alpha - .5) * 1.3 + .5 + (dust(gl_FragCoord.xy + 3.7) - .5) * .25, 0., 1.));' : 'color = vec4(develop(c), 1.);'}
  }`;

/** 헤드폰. world는 js/max-world.js의 loadWorld()가 돌려준 값들(u)입니다 */
export async function loadMax(world) {
  const { forms, maps } = await parts();
  const rig = new Rig();
  for (const k of ['uSky', 'uEven', 'uEarth']) rig.uniforms[k].value.setRGB(0, 0, 0);
  const shared = { ...rig.uniforms, ...world, uShade: { value: maps.shade }, uKnit: { value: maps.knit }, uNet: { value: maps.net }, uNetIn: { value: maps.netIn }, uTouch: { value: new T.Vector4(0, 0, 0, 0) } };

  /** 하나 더. 도형과 그림은 함께 쓰고 마감만 다릅니다 */
  function make(finish = 0) {
    const own = { uTone: { value: Array.from({ length: 9 }, () => new T.Vector3()) }, uCast: { value: new T.Vector3(1, 1, 1) } };
    const uniforms = { ...shared, ...own };
    const solid = new T.ShaderMaterial({ glslVersion: '300 es', vertexShader: vertex, fragmentShader: fragment(false), uniforms });
    // 그물은 비치는 만큼을 표본의 수로 바꿔 그립니다. 앞뒤로 겹친 두 겹의 차례를 따지지 않아도 됩니다
    const thin = new T.ShaderMaterial({ glslVersion: '300 es', vertexShader: vertex, fragmentShader: fragment(true), uniforms, side: T.DoubleSide, alphaToCoverage: true, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.ZeroFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor });
    const it = assemble(forms, solid, thin);
    it.own = own;
    /** 마감 a에서 b로 t만큼 바꿉니다 */
    it.wear = (a, b = a, t = 0) => { FINISHES[a].tones.forEach((q, i) => own.uTone.value[i].fromArray(q).lerp(TONE.fromArray(FINISHES[b].tones[i]), t)); return it; };
    return it.wear(finish);
  }
  return { make, rig, shared, forms };
}
const TONE = new T.Vector3();
