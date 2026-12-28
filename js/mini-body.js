/* iPad mini. 길이는 cm, 화면은 +z, 전면 카메라가 있는 긴 변이 +y입니다. 모델은 tools/mini/model.py에서 옵니다.
   화면 속에서 일어나는 일(칩, 물고기, 물방울, 펜슬이 그리는 글씨)은 모두 화면의 셰이더 한 곳에서 그립니다. */
import { T, glb, unpack } from './stage.js';
import { Rig, LIGHT } from './pods.js';

export const PAD = { w: 19.53, h: 13.26, d: 0.54, r: 1.4 };
export const SCREEN = { w: 18.045, h: 11.78, z: 0.273 };
/** 옆에 세우는 iPad Air 11 */
export const AIR = { w: 24.76, h: 17.85, sw: 22.706, sh: 15.779 };
/** 펜슬의 심 끝. 몸통의 한가운데에서 잰 자리입니다 */
export const NIB = 8.32;
/** 알루미늄의 색. Apple의 제품 사진에서 재었습니다 */
export const HUES = [[0.128, 0.156, 0.186], [0.83, 0.765, 0.68]];

const vertex = /* glsl */`
  in vec2 _part;
  centroid out vec3 vW, vN; out vec3 vO, vM; flat out int vPart;
  void main() {
    vec4 w = modelMatrix * vec4(position, 1.);
    vW = w.xyz; vN = mat3(modelMatrix) * normal; vO = position; vM = normal; vPart = int(_part.x + .5);
    gl_Position = projectionMatrix * viewMatrix * w;
  }`;
const fragment = /* glsl */`
  precision highp float;
  centroid in vec3 vW, vN; in vec3 vO, vM; flat in int vPart; out vec4 color;
  uniform int uKind;                                   // 0 iPad mini, 1 iPad Air 11, 2 Apple Pencil Pro
  uniform vec3 uHue, uSun, uSunC, uCenter; uniform mat3 uBack, uAhead; uniform float uBehind, uTint, uPlain;
  uniform sampler2D uNight, uCream, uNightBare, uCreamBare, uStroke, uChip, uFish, uNear;
  uniform float uSilicon, uBadge, uSea, uSway, uPen, uInk, uWet, uRun, uDim, uRoom, uRim;
  uniform vec4 uNib;                                   // 화면 위 펜슬의 심 끝과 몸통이 누운 방향
  ${LIGHT}
  const vec2 HALF = vec2(${SCREEN.w / 2}, ${SCREEN.h / 2});
  float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x), mix(hash(i + vec2(0., 1.)), hash(i + 1.), f.x), f.y); }
  float lobe(vec3 N, vec3 V, vec3 L, float rough) {
    float nl = max(dot(N, L), 0.), nv = max(dot(N, V), .02); if (nl <= 0.) return 0.;
    vec3 H = normalize(V + L); float nh = max(dot(N, H), 0.), a = rough * rough, a2 = a * a, d = nh * nh * (a2 - 1.) + 1., k = a * .5;
    return nl * a2 / (3.1416 * d * d) * .25 / ((nl * (1. - k) + k) * (nv * (1. - k) + k));
  }

  /* ---- 물 ---- */
  // 흘러내리는 물의 앞머리. 이보다 위는 이미 씻겨 말랐습니다
  float front(float x) { return ${(PAD.h / 2 + 2.2).toFixed(2)} - uRun * ${(PAD.h + 5).toFixed(2)} * (.86 + .3 * noise(vec2(x * .55, 4.)) - .12 * noise(vec2(x * 1.7, 9.))); }
  // 동그란 뚜껑 하나를 얹습니다. drop = 한가운데에서의 거리(1이면 가장자리), 기울기 xy, 반지름
  void lay(inout vec4 drop, vec2 q, float r) { float d = length(q) / r; if (d < drop.x) drop = vec4(d, q / r, r); }
  vec4 water(vec2 p) {
    vec4 drop = vec4(9., 0., 0., 1.);
    if (uWet <= 0.) return drop;
    vec2 bend = vec2(noise(p * 1.9), noise(p * 1.9 + 31.)) - .5;
    for (int k = 0; k < 3; k++) {
      float s = k == 0 ? 1.75 : k == 1 ? .92 : .4, few = k == 0 ? .62 : k == 1 ? .62 : .55;
      mat2 turn = k == 0 ? mat2(.956, .292, -.292, .956) : k == 1 ? mat2(.819, -.574, .574, .819) : mat2(.743, .669, -.669, .743);   // 층마다 돌려 두어 줄이 맞아 보이지 않게 합니다
      vec2 g = turn * p / s + float(k) * 7.3, i = floor(g), f = fract(g) - .5; vec2 seed = i + float(k) * 41.;
      float a = hash(seed), b = hash(seed + 17.), c = hash(seed + 53.);
      if (a > few) continue;
      vec2 off = ((f - (vec2(b, c) - .5) * .4) * s) * turn, at = p - off;      // 방울의 한가운데에서 잰 자리와 그 한가운데
      float r = s * (.13 + .17 * hash(seed + 91.)) * smoothstep(a * 1.2, a * 1.2 + .3, uWet);
      r *= smoothstep(front(at.x) + .1, front(at.x) - .5, at.y);       // 앞머리가 지나가며 데려갑니다
      if (r > .008) lay(drop, off + bend * r * .34, r);
    }
    // 앞머리에 매달려 내려가는 큰 방울
    if (uRun > 0.) for (int k = -1; k <= 1; k++) {
      float n = floor(p.x / 1.5) + float(k), x = (n + .5 + .5 * (hash(vec2(n, 3.)) - .5)) * 1.5, r = .22 + .26 * hash(vec2(n, 8.));
      vec2 q = p - vec2(x + .12 * sin(p.y * 1.3 + n * 2.), front(x)); q.y *= q.y > 0. ? .5 : 1.; q.x *= 1. + .25 * smoothstep(0., 2. * r, q.y);
      lay(drop, q + bend * .06, r);
    }
    return drop;
  }

  /* ---- 화면 ---- */
  float unwritten(ivec2 i) {
    vec2 t = texelFetch(uStroke, clamp(i, ivec2(0), textureSize(uStroke, 0) - 1), 0).rg * 255.; float when = (t.x * 256. + t.y - 1000.) / 64000.;
    return when < 0. ? 0. : smoothstep(-.0015, .0015, when - uInk);
  }
  vec3 wall(vec2 p) {
    vec2 uv = .5 + .5 * p / HALF; uv.y = 1. - uv.y;
    vec3 a = uTint < 1. ? texture(uNight, uv).rgb : vec3(0.), b = uTint > 0. ? texture(uCream, uv).rgb : vec3(0.);
    vec3 full = mix(a, b, uTint);
    float gone = 0.;
    if (uPen > 0.) {
      // 펜슬이 그 자리를 지나는 때를 견줍니다. 때끼리 섞으면 다른 때가 되므로, 이웃 네 곳에서 견준 답을 섞습니다
      vec2 q = uv * vec2(textureSize(uStroke, 0)) - .5; ivec2 i = ivec2(floor(q)); vec2 k = fract(q);
      gone = mix(mix(unwritten(i), unwritten(i + ivec2(1, 0)), k.x), mix(unwritten(i + ivec2(0, 1)), unwritten(i + 1), k.x), k.y);
    }
    if (uRun > 0. && uPen <= 0.) gone = smoothstep(-.1, .35, p.y - front(p.x));
    if (gone > 0.) {
      vec3 bare = mix(texture(uNightBare, uv).rgb, texture(uCreamBare, uv).rgb, uTint);
      full = mix(full, bare, gone * smoothstep(.012, .05, distance(full, bare)));   // 바탕과 거의 같은 곳은 그대로 두어 붓이 지난 테두리가 비치지 않게 합니다
    }
    return full;
  }
  vec3 shown(vec2 p) {
    vec3 f = uSilicon < 1. && uSea < 1. ? wall(p) : vec3(0.);
    if (uSea > 0.) {
      vec2 q = p / HALF; float tail = length(q - vec2(-.05, -.72));
      q += vec2(.05, .028) * sin(vec2(uSway * 5. - tail * 3.4, uSway * 4. - tail * 2.8 + 1.)) * smoothstep(.2, 1.5, tail);   // 머리는 두고 지느러미만 물살을 탑니다
      q = .5 + .5 * q; f = mix(f, texture(uFish, vec2(q.x, 1. - q.y)).rgb, uSea);
    }
    if (uSilicon > 0.) {
      vec2 q = p / uBadge * .605; float far = max(abs(q.x), abs(q.y));
      vec3 chip = far < .5 ? texture(uChip, vec2(.5 + q.x, .4975 - q.y)).rgb * smoothstep(.5, .4, far) : vec3(0.);
      f = mix(f, chip, uSilicon);
    }
    vec2 o = min(p + HALF, HALF - p); return f * smoothstep(0., .02, min(o.x, o.y));
  }

  void main() {
    vec3 V = normalize(cameraPosition - vW), N = normalize(vN) * (gl_FrontFacing ? 1. : -1.);
    float veil = 1.;
    // 앞 기기가 드리우는 그늘. 모서리에서 멀수록 흐려집니다
    if (uBehind > 0.) {
      vec3 point = uAhead * (vW - uCenter), ray = uAhead * normalize(vec3(-.12, .34, 1.));
      float t = -point.z / (abs(ray.z) < .01 ? .01 : ray.z);
      vec2 q = abs(point.xy + ray.xy * t) - vec2(${PAD.w / 2}, ${PAD.h / 2}) + ${PAD.r};
      float edge = length(max(q, 0.)) + min(0., max(q.x, q.y)) - ${PAD.r}, soft = max(.3, .5 * t);
      if (t > 0.) veil = mix(1., .42 + .58 * smoothstep(-soft, soft, edge), uBehind);
    }

    if (uKind != 2 && vM.z > .5 && (vPart == 5 || vPart == 4 || vPart == 6 || vPart == 7)) {
      vec2 p = vO.xy; vec3 f = vec3(0.);
      if (uKind == 1) { if (vPart == 5) { vec2 uv = .5 + p / vec2(${AIR.sw}, ${AIR.sh}); f = texture(uNear, vec2(uv.x, 1. - uv.y)).rgb; } }
      else {
        vec4 drop = water(p); float in_ = smoothstep(1., 1. - .035 / drop.w, drop.x); vec2 q = drop.yz;
        vec3 dry = vPart == 5 ? shown(p) : vec3(vPart == 7 ? .02 : .0);
        if (drop.x < 1.9) {
          // 방울 밑에 고이는 그늘과, 방울을 지나 모이는 빛
          vec2 s = q + vec2(-.16, .3); dry *= 1. - .5 * smoothstep(1.32, .8, length(s));
        }
        if (in_ > 0.) {
          float d2 = min(dot(q, q), .985), z = sqrt(1. - d2);
          vec2 at = p - q * drop.w * (.30 + .62 * d2 * d2);
          vec3 seen = abs(at.x) < HALF.x && abs(at.y) < HALF.y ? shown(at) : vec3(0.);
          vec3 n = normalize(vec3(q, z * 1.15 + .12)), nw = n * uBack;
          float nv = max(dot(nw, V), 0.), fr = .02 + .98 * pow(1. - nv, 5.);
          float sink = smoothstep(.3, 1., dot(normalize(q + 1e-5), vec2(.42, -.9)) * sqrt(d2));
          vec3 w = seen * (.80 + .85 * sink) * (1. - .42 * smoothstep(.62, 1., d2));
          w += film(studio(reflect(-V, nw), .05)) * (fr * .55 + .012) * uRoom + vec3(1.) * lobe(nw, V, uSun, .13) * .05 * uRoom;
          dry = mix(dry, w, in_);
        }
        f = dry;
        // 펜슬이 유리에 드리우는 그늘
        if (uNib.w != 0. || uNib.z != 0.) {
          vec2 d = uNib.zw, v = p - uNib.xy; float along = clamp(dot(v, d), 0., 17.), off = length(v - d * along);
          f *= 1. - .62 * exp(-off * 1.25 / (.2 + along * .13)) * exp(-along * .16);
        }
      }
      vec3 back = studio(reflect(-V, N), .04) * .0135 * uRoom;
      color = vec4((f + back) * uDim * mix(1., veil, .75) + (hash(gl_FragCoord.xy) - .5) / 255., 1.);
      return;
    }

    vec3 base = uHue; float rough = .36, metal = 1., coat = 0., gloss = .04, sun = 1., soft = 0., ao = 1.; vec3 glow = vec3(0.);
    if (vPart == 0) {
      soft = .3;
      // 모래로 두드린 고운 결. 멀어서 화소보다 잘아지면 지웁니다
      vec3 a = abs(vM); vec2 q = a.z > .6 ? vO.xy : a.y > .6 ? vO.xz : vO.yz; float px = max(length(dFdx(q)), length(dFdy(q)));
      float fine = smoothstep(.016, .003, px);
      if (fine > 0.) { vec2 r = vec2(noise(q * 130.), noise(q * 130. + 71.)) - .5;
        vec3 t = normalize(cross(N, abs(N.y) < .9 ? vec3(0., 1., 0.) : vec3(1., 0., 0.))); N = normalize(N + (t * r.x + cross(N, t) * r.y) * .12 * fine); }
      // 카메라가 등에 드리우는 그늘
      if (uKind == 0 && vM.z < -.6) {
        vec2 c = vec2(-8.365, 5.23); float off = distance(vO.xy, c);
        if (off > .62) {
          vec3 L = uBack * uSun; float up = max(-L.z, .02); vec2 go = L.xy / up * .16, w = c - vO.xy; float t = clamp(dot(w, go) / max(dot(go, go), 1e-5), 0., 1.);
          float d = length(w - go * t); sun *= smoothstep(-.03 - .1 * t, .03 + .1 * t, d - .6);
          ao = 1. - .42 * exp(-(off - .62) * 6.);
        }
      }
    }
    else if (vPart == 1) { rough = .13; base = uHue * .62; sun = .5; }                 // 사과
    else if (vPart == 2) { metal = 0.; base = uHue * .78; rough = .6; }               // 자석 단자
    else if (vPart == 3) { metal = 0.; base = vec3(.0025); coat = 1.; }               // 카메라 유리
    else if (vPart == 4 || vPart == 6) { metal = 0.; base = vec3(.002); ao = .3; }
    else if (vPart == 7) {
      vec2 r = vO.xy - vec2(-8.365, 5.23);
      N = normalize(N + (vec3(r, 0.) * uBack) * 3.); metal = 0.; base = vec3(.001, .0015, .004); coat = 1.; gloss = .02;
      float k = pow(1. - max(dot(N, V), 0.), 1.4); glow = mix(vec3(.012, .03, .11), vec3(.05, .012, .08), k) * bath(N) * smoothstep(.17, .05, length(r));
    }
    else if (vPart == 8) { base = vec3(.16); rough = .4; ao = .45; }
    else if (vPart == 9) { base = uHue * .95; rough = .3; }
    else if (vPart == 10) {                                                          // 플래시의 동심원 렌즈
      vec2 r = vO.xy - vec2(-6.555, 5.23); float d = length(r);
      N = normalize(N + (vec3(normalize(r + 1e-5), 0.) * uBack) * (.5 * sin(d * 62.) * smoothstep(.32, .2, d) + .2)); metal = 0.; rough = .3; coat = .8;
      base = mix(vec3(.62, .56, .5), vec3(.8, .72, .5), smoothstep(.17, .05, d));
    }
    else if (vPart == 11) { metal = 0.; base = vec3(.82, .82, .815); rough = .42; coat = .35; gloss = .3; }     // 펜슬
    else if (vPart == 12) { metal = 0.; base = vec3(.3); }
    else { metal = 0.; base = vec3(.79); rough = .5; coat = .2; gloss = .35; }

    float nv = max(dot(N, V), 1e-3), fres = pow(1. - nv, 5.); vec3 R = reflect(-V, N);
    vec3 E = bath(N), F = base + (1. - base) * fres * (1. - rough);
    vec3 c = base * E * (1. - metal * .999 + soft * .9) * ao;
    c += F * studio(R, rough) * metal * ao * (1. - soft * .35);
    c += (F * lobe(N, V, uSun, rough) * metal + base * max(dot(N, uSun), 0.) * .32 * (1. - metal + soft)) * uSunC * sun;
    if (coat > 0.) { float k = coat * (.04 + .96 * fres); c = c * (1. - k) + studio(R, gloss) * k + lobe(N, V, uSun, .09) * k * uSunC * 3.; }
    c *= uRoom * veil;
    // 어두운 방에서 뒤쪽 위의 불 하나가 테두리만 긋습니다
    if (uRim > 0.) c += (base * .55 + .45) * (lobe(N, V, normalize(vec3(-.25, .82, -.55)), .42) * 2.6 + lobe(N, V, normalize(vec3(.95, .12, -.35)), .42) * 1.4) * uRim * (vPart == 0 || vPart == 9 ? 1. : .3);
    vec3 o = film((c + glow * uRoom) * uDim);
    color = vec4(o + (hash(gl_FragCoord.xy) - .5) / 255., 1.);
  }`;

export async function loadMini(maps) {
  const file = await glb('assets/mini/mini.glb');
  const rig = new Rig();
  const u = { ...rig.uniforms, uSun: { value: new T.Vector3(0, 1, 0) }, uSunC: { value: new T.Vector3() }, uNib: { value: new T.Vector4() } };
  for (const [k, map] of Object.entries(maps)) u[k] = { value: map };
  for (const k of ['uSilicon', 'uSea', 'uSway', 'uPen', 'uInk', 'uWet', 'uRun', 'uRim']) u[k] = { value: 0 };
  for (const k of ['uBadge', 'uDim', 'uRoom']) u[k] = { value: 1 };
  const form = (n) => unpack(file.scene.getObjectByName(n));
  const root = new T.Group();
  const lead = { back: new T.Matrix3(), root: new T.Group() };
  const stand = (forms, kind, hue, own = {}) => {
    const one = own.root ? own : { root: new T.Group(), back: new T.Matrix3() };
    Object.assign(one, { hue: new T.Vector3(...hue), tint: { value: 0 }, behind: { value: kind === 0 && one !== lead ? 1 : +(kind === 1) } });
    const skin = new T.ShaderMaterial({ glslVersion: '300 es', vertexShader: vertex, fragmentShader: fragment, side: T.DoubleSide,
      uniforms: { ...u, uKind: { value: kind }, uHue: { value: one.hue }, uTint: one.tint, uBack: { value: one.back }, uBehind: one.behind, uAhead: { value: lead.back }, uCenter: { value: lead.root.position } } });
    for (const g of forms) { const m = new T.Mesh(g, skin); m.frustumCulled = false; one.root.add(m); }
    root.add(one.root);
    return one;
  };
  const mini = [form('body'), form('screen')];
  const pads = [stand(mini, 0, HUES[0], lead), stand(mini, 0, HUES[0])];
  const air = stand([form('air')], 1, [0.62, 0.755, 0.765]);
  const pencil = stand([form('pencil')], 2, [1, 1, 1]);
  return {
    root, pads, air, pencil, u, rig,
    /** 자리를 정한 뒤에 부릅니다 */
    update() {
      root.updateMatrixWorld(true);
      for (const p of [...pads, air, pencil]) p.back.setFromMatrix4(p.root.matrixWorld).transpose();
    },
  };
}
