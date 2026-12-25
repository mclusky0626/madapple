/* =====================================================================
   부딪혀 터지는 물방울. 빗방울 하나가 닿는 순간부터 다 흩어질 때까지를 시간의 식으로 적어 둔 것입니다.

     0      닿는 순간. 방울이 가라앉는 동안 잔 물보라가 면을 따라 옆으로 튑니다
     1      종이처럼 얇은 물막이 낮고 넓게 퍼지며 솟습니다
     2      테두리를 도는 파동의 마루가 뾰족해져 머리카락 같은 물줄기가 되고, 그 끝에서 방울이 하나씩 떨어져 나갑니다
     6      물막이 찢어지고 테두리도 토막토막 끊어집니다. 떨어져 나간 방울은 저마다 다른 쪽으로 날아갑니다

   시간은 튀는 물이 빗방울의 지름만큼 가는 동안을 1로, 길이는 빗방울의 지름을 1로 봅니다. 번지는 빠르기와 솟는 높이는
   4.2mm 물방울을 초고속으로 찍은 사진에서 잰 값입니다. 테두리의 모양은 파동 서른두 개를 겹친 것이고, 파동마다의 세기와 위상은
   무작위로 뽑으므로 부딪힐 때마다 다릅니다. 어느 때나 식으로 정해지므로, 시간이 멎으면 그 모양 그대로 허공에 걸립니다.
   ===================================================================== */
import { T } from './stage.js';
import { LIGHT } from './pods.js';
import { SEOUL } from './seoul.js';

export const SPAN = 1.7;                       // 마지막 방울이 사라지는 때 (비의 시계)
const FAST = 2.6;                              // 비의 시계로 1 동안 튀는 물이 가는 길이 (cm). 떨어지는 비보다 느리게 보여, 터지는 모양을 눈으로 좇을 수 있습니다
export const FALL = 11;                        // 비의 시계로 1 동안 굵은 빗방울이 떨어지는 길이 (cm)
const HEAVY = 1.4;                             // 튀어 오른 물이 떨어지는 빠르기 (비의 시계로, cm)
export const LEAD = 0.5;                       // 닿기 전에 떨어지는 동안 (비의 시계)
const AROUND = 128;                            // 테두리를 나눈 수
const JETS = 16;                               // 왕관 하나의 물줄기
const KINDS = 48;                              // 미리 겹쳐 둔 파동의 가짓수. 돌리고 뒤집고 크기를 바꿔 쓰므로 되풀이되어 보이지 않습니다
/** 지름이 d(cm)인 방울이 제 지름만큼 가는 동안이 비의 시계로 얼마인지. 큰 방울일수록 느리게 터집니다 */
export const pace = (d) => d / FAST;
/** 닿은 지 age(비의 시계)가 지난 왕관의 나이. 닿는 순간에는 떨어지던 빠르기 그대로 확 튀고, 이내 눈으로 좇을 수 있을 만큼 느려집니다 */
export const bloom = (age, d) => (age <= 0 ? age : age / pace(d) + 1.1 * (1 - Math.exp((-age * (FALL - FAST)) / (1.1 * d))));
/** 0과 1 사이의 정해진 수 */
export const pick = (a, b) => { const x = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return x - Math.floor(x); };

export const LENS = /* glsl */`
  uniform sampler2D uLens;
  /* 초점이 나간 도시. 방울 속의 도시도 여기서 읽습니다 */
  vec3 lens(vec2 a, float lod) { vec3 c = textureLod(uLens, vec2(side(a.x), clamp((18. - a.y) / 36., .001, .999)), lod).rgb; return c * c * 2.; }
  const float ZOOM = .62;           // 도시를 조금 당겨 봅니다`;

/* 도형으로 된 물의 빛깔 */
export const WATER = /* glsl */`
  ${SEOUL}${LENS}${LIGHT}
  /* 겉면에 되비친 도시와 조명. M은 되비치는 쪽 */
  vec3 shine(vec3 M, float lod, float rough) { return lens(where(M) * ZOOM, lod) * mix(.5, 1.6, smoothstep(.2, -.5, M.z)) + studio(M, rough); }
  /* 두꺼운 물은 렌즈입니다. 뒤의 도시를 뒤집어 머금고, 가장자리는 어둡습니다 */
  vec3 bead(vec3 N, vec3 V, float lod) {
    vec3 across = normalize(cross(V, vec3(0., 1., 0.)));
    vec2 n = vec2(-dot(N, across), dot(N, cross(across, V)));
    float e = min(length(n), .995);
    return lens(vec2(where(-V).x * ZOOM, 0.) - n * (13. + 19. * e * e) * .8 + vec2(0., 1.), lod) * 2.4 * smoothstep(1.05, .6, e)
      + (vec3(1., .56, .24) * smoothstep(.2, .95, -n.x + n.y * .2) + vec3(.34, .56, 1.) * smoothstep(.2, .95, n.x + n.y * .2)) * pow(e, 4.) * .8;
  }`;

/* 방울 하나를 화면을 보는 네모로 세웁니다. at은 지금 있는 자리, r은 반지름, run은 셔터가 열린 동안 지나온 길, fat은 옆으로 퍼진 정도 */
export const STAND = /* glsl */`
  uniform float uPixel, uFocus, uIris, uWobble, uFade, uGone; uniform vec3 uFlash;
  out vec2 vQ; flat out vec3 vIs; flat out vec4 vAim; flat out float vShow; flat out vec3 vTint, vDull;
  ${SEOUL}${LENS}
  void stand(vec3 at, float r, vec3 run, float fat, float show, float lift) {
    vec4 v = viewMatrix * vec4(at, 1.);
    float z = -v.z, blur = uIris * abs(z - uFocus) / uFocus, edge = max(blur, z * uPixel * .75), R = r + edge;
    vec3 m = mat3(viewMatrix) * run;
    vec2 w = -m.xy - v.xy * (m.z / max(z, .1));                    // 화면에서 지나온 쪽. 눈앞으로 다가오는 것은 비스듬히 벌어집니다
    float tail = length(w); fat += uWobble;
    vec2 up = tail > 1e-4 ? w / tail : vec2(0., 1.), q = vec2(position.x, position.y > 0. ? 1. + tail / (R * (1. - fat)) : -1.) * R;
    vQ = q / r;                                                  // 방울의 반지름을 1로 본 자리. y는 지나온 쪽입니다
    vIs = vec3(tail / r, edge / r, z * uPixel / r);
    vec3 d = at - cameraPosition;
    vAim = vec4(vec2(atan(d.x, -d.z), asin(clamp(d.y / length(d), -1., 1.))) * 57.29578, up);
    vShow = show * uFade * smoothstep(.28, .5, z / uFocus) * smoothstep(8., 5., edge / r);      // 너무 흐려져 거의 보이지 않는 것은 그리지 않습니다
    if (vShow <= .003 || z <= 0.) { gl_Position = vec4(2., 2., 2., 1.); return; }
    // 지나온 자국의 빛과, 초점에서 아주 벗어나 고른 원이 된 방울의 빛은 방울마다 한 번만 읽습니다
    vTint = tail > r * .3 ? lens(vec2(vAim.x * ZOOM, 1.), 6.) * 1.8 + uFlash * .5 : vec3(0.);
    vDull = develop(lens(vec2(vAim.x * ZOOM, 1.), 5.) * 2.08 + vec3(.16, .144, .131) + uFlash * .54);
    v.xy += vec2(up.y, -up.x) * q.x * (1. + fat) + up * q.y * (1. - fat);
    v.z += lift;
    gl_Position = projectionMatrix * v;
  }`;
export const DROP = /* glsl */`
  precision highp float;
  in vec2 vQ; flat in vec3 vIs; flat in vec4 vAim; flat in float vShow; flat in vec3 vTint, vDull;
  out vec4 color;
  uniform vec3 uFlash;
  ${SEOUL}${LENS}
  const vec3 LEFT = vec3(1., .56, .24), RIGHT = vec3(.34, .56, 1.);        // 등 뒤의 조명. 왼쪽은 도시의 주황, 오른쪽은 다리의 파랑
  void main() {
    float tail = vIs.x, soft = vIs.y, R = 1. + soft;
    vec2 q = vec2(vQ.x, vQ.y > 0. ? vQ.y / (1. + min(tail * .05, .32)) : vQ.y);      // 빠를 때는 방울도 지나온 쪽으로 조금 늘어집니다
    float d = length(q);
    // 흐려진 만큼 넓게 번지고, 번진 만큼 옅어집니다
    float thin = min(1., 1.35 / (R * R) + .02), cover = soft < .35 ? 1. - smoothstep(1. - soft, R, d) : (1. - smoothstep(max(R - 1.6, 0.) , R, d)) * thin;
    // 셔터가 닫히는 순간의 방울은 또렷하고, 그때까지 지나온 길은 옅은 자국으로 남습니다. 멀리 온 것일수록 가늘고 흐립니다
    float k = clamp(vQ.y / max(tail, .01), 0., 1.), x = vQ.x / (R * mix(.92, .4, k)), trail = 0.;
    if (tail > .3) trail = max(1. - x * x, 0.) * smoothstep(-.2 * R, .9 * R, vQ.y) * pow(1. - k, 1.4) * min(1., 1.5 / R) * 3.4 / (5. + tail) * smoothstep(.3, 1.5, tail);
    color = vec4(0.);
    if (cover + trail < .004) return;
    vec4 sum = vec4(0.);
    if (trail > .002) {
      vec3 c = vTint + (x < 0. ? LEFT : RIGHT) * x * x * .35 + vec3(.9, .92, 1.) * exp(-x * x * 7.) * .2;
      sum = vec4(develop(c), .6) * trail;
    }
    if (soft > 1.3) { cover *= .95; sum = vec4(vDull, 1.) * cover + sum * (1. - cover); }
    else if (cover > .002) {
      float e = min(d / (1. + soft * .6), .995), up = sqrt(1. - e * e), dull = smoothstep(.3, 1.3, soft);      // 초점에서 멀면 속은 사라지고 고른 원만 남습니다
      vec2 n = d > 1e-3 ? q / d * e * (1. - dull) : vec2(0.);
      n = vec2(vAim.w, -vAim.z) * n.x + vAim.zw * n.y;                     // 비스듬히 날아도 도시는 바로 봅니다
      // 구슬을 지난 빛: 뒤의 도시가 상하좌우로 뒤집힙니다
      float bend = 13. + 19. * e * e, lod = clamp(log2(bend * 21. * vIs.z * ZOOM) + dull * 3., 0., 7.);
      vec3 c = lens(vec2(vAim.x, 0.) * ZOOM - n * bend * .8 + vec2(0., 1.), lod) * 2.6 * mix(smoothstep(1.04, .62, e), .8, dull);
      float rim = pow(e, 5.) * (1. - dull), f = .03 + .97 * pow(1. - up, 4.) * (1. - dull);
      c += (LEFT * smoothstep(.1, .95, -n.x + n.y * .25) + RIGHT * smoothstep(.1, .95, n.x + n.y * .25)) * rim * .85;
      c += lens(vec2(vAim.x * ZOOM + n.x * 40., 2.), 5.) * f * 2.;
      // 위쪽 왼편의 반짝임과, 모인 빛이 맺히는 아래쪽 오른편
      vec2 s = n - vec2(-.4, .5), g = n - vec2(.34, -.52);
      c += vec3(1., .97, .92) * (exp(-dot(s, s) * 80.) * 2.4 + exp(-dot(g, g) * 12.) * .3) * (1. - dull) + vec3(1., .9, .82) * dull * .16;
      c += uFlash * (f + .15) * 3.;
      cover *= .95;
      sum = vec4(develop(c), 1.) * cover + sum * (1. - cover);
    }
    color = sum * vShow;
  }`;
export const PREMUL = { depthWrite: false, transparent: true, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor };

/** 네모 many장. attributes는 네모마다 하나씩 */
export function quads(many, attributes = {}) {
  const q = new T.InstancedBufferGeometry();
  q.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  q.setIndex([0, 1, 2, 0, 2, 3]);
  for (const k in attributes) q.setAttribute(k, new T.InstancedBufferAttribute(new Float32Array(attributes[k]), attributes[k].length / many));
  q.instanceCount = many;
  return q;
}

/* 둥근 물줄기는 저절로 방울로 갈라집니다(레일리-플래토 불안정). 흔들림의 파수에 굵기를 곱한 값이 q일 때 흔들림이 자라는 빠르기는
   √(q²(1-q²)/2)에 비례해서, 0.7 둘레의 파동이 가장 빨리 자랍니다. 왕관의 테두리도 둥글게 말린 물줄기라 같은 식을 따릅니다. */
const COS = Float32Array.from({ length: AROUND }, (_, i) => Math.cos((i / AROUND) * 2 * Math.PI));
/** 테두리를 한 바퀴 도는 파동들을 겹칩니다. m번 굽이치는 파동의 세기는 size(m)이고, 처음의 흔들림은 무작위입니다. 고르게 흔들린 정도가 1이 되게 맞춥니다 */
function waves(rnd, most, size) {
  const list = new Float32Array(AROUND);
  const gauss = () => Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(2 * Math.PI * rnd());
  for (let m = 1; m <= most; m++) {
    const [a, b] = [size(m) * gauss(), size(m) * gauss()];
    for (let i = 0; i < AROUND; i++) list[i] += a * COS[(m * i) % AROUND] + b * COS[(m * i + AROUND * 0.75) % AROUND];
  }
  const even = Math.sqrt(list.reduce((s, v) => s + v * v, 0) / AROUND) || 1;
  return list.map((v) => v / even);
}
/** 가장 빨리 자라는 파동이 peak번 굽이칠 때의 테두리. 자란 물마루는 뾰족하고 골은 완만합니다 (0..1.25) */
const rim = (rnd, peak, grown) => waves(rnd, AROUND / 4, (m) => { const q = Math.min(((m / peak) * Math.SQRT1_2) ** 2, 1); return Math.exp(grown * (2 * Math.sqrt(q * (1 - q)) - 1)); })
  .map((v) => Math.min(1.25, Math.exp(1.05 * v) / 11));

/** 파동을 겹친 것들을 그림 한 장에 적어 둡니다. 한 줄이 왕관 하나이고, 앞의 AROUND칸은 둘레의 자리마다 (다 자란 테두리, 막 갈라지기 시작한 테두리,
    한쪽으로 치우친 정도, 찢어지는 차례), 뒤의 JETS칸은 물마루마다 (자리, 세기, 무작위 수 둘)입니다 */
function shapes() {
  let seed = 4021;
  const rnd = () => { seed = (seed * 48271) % 2147483647; return seed / 2147483647; };
  const wide = AROUND + JETS;
  const data = new Float32Array(wide * KINDS * 4);
  for (let k = 0; k < KINDS; k++) {
    const late = rim(rnd, 14 + 6 * rnd(), 2.8);
    const [early, tilt, tear] = [rim(rnd, 27, 2.2), waves(rnd, 4, (m) => 1 / m), waves(rnd, 9, (m) => (m > 2 ? 1 : 0.3))];
    for (let i = 0; i < AROUND; i++) data.set([late[i], early[i], tilt[i], tear[i]], (k * wide + i) * 4);
    const tops = [];
    for (let i = 0; i < AROUND; i++) if (late[i] > late[(i + 1) % AROUND] && late[i] >= late[(i + AROUND - 1) % AROUND]) tops.push(i);
    tops.sort((a, b) => late[b] - late[a]);
    for (let j = 0; j < JETS; j++) data.set(j < tops.length ? [tops[j], late[tops[j]], rnd(), rnd()] : [0, 0, 0, 0], (k * wide + AROUND + j) * 4);
  }
  const map = new T.DataTexture(data, wide, KINDS, T.RGBAFormat, T.FloatType);
  map.needsUpdate = true;
  return map;
}

/* 왕관의 식. x는 부딪힌 뒤 흐른 시간, i는 둘레의 자리, u는 밑동(0)에서 테두리(1)까지 */
const CROWN = (many) => /* glsl */`
  const float TURN = 6.2831853;
  uniform sampler2D uShape;
  uniform vec3 uRun;                // 비가 떨어지는 빠르기와 방향
  uniform vec4 uHitA[${many}];      // 부딪힌 자리와 나이
  uniform vec4 uHitB[${many}];      // 면이 향한 쪽과 빗방울의 지름
  uniform vec4 uHitC[${many}];      // 저마다 다른 수, 솟는 정도
  uniform vec4 uHitD[${many}];      // 면이 굽은 정도 (E1, E2 방향으로)
  vec3 O, N, UP, E1, E2, SLIDE; vec4 K; float D, X, S, HIGH; int ROW; vec2 ROLL;
  float rnd(float k) { return fract(sin(k * 78.233 + S * 412.17) * 43758.5453); }
  void open(int n) {
    O = uHitA[n].xyz; X = uHitA[n].w; N = uHitB[n].xyz; D = uHitB[n].w; S = uHitC[n].x; HIGH = uHitC[n].y; K = uHitD[n];
    E1 = normalize(cross(N, abs(N.x) > .8 ? vec3(0., 0., 1.) : vec3(1., 0., 0.))); E2 = cross(N, E1);
    UP = normalize(N + vec3(0., .5, 0.));
    vec3 way = normalize(uRun); SLIDE = way - N * dot(way, N);              // 비스듬히 부딪히면 물은 가던 쪽으로 더 많이, 더 멀리 튑니다
    ROW = int(S * ${KINDS}.); ROLL = vec2(fract(S * 911.7) * TURN, fract(S * 373.1) > .5 ? 1. : -1.);
  }
  vec3 around(int i) { float th = ROLL.x + ROLL.y * TURN * float(i) / ${AROUND}.; return cos(th) * E1 + sin(th) * E2; }
  vec3 wall(float x, int i, float u) {
    vec4 w = texelFetch(uShape, ivec2(i & ${AROUND - 1}, ROW), 0);
    vec3 o = around(i);
    float a = pow(max(x, 1e-3), .75), ahead = max(1. + .85 * dot(o, SLIDE), .15), far = D * (.7 + .3 * ahead);
    float r0 = 2.9 * (1. - exp(-.6 * a)) * far, r1 = 3.2 * (1. - exp(-.72 * a)) * far * (1. + .07 * w.z), tall = 1.5 * (1. - exp(-.78 * a)) * D * HIGH * ahead * (1. + .16 * w.z);
    vec2 c = vec2(dot(o, E1), dot(o, E2)) * r0;
    float crest = .8 * mix(w.y * .7, w.x, smoothstep(.8, 3.2, x)) * (1. - exp(-.7 * x)) * (1. - .75 * smoothstep(5., 9., x)) * D * ahead * HIGH;
    return O + o * r0 - N * dot(vec3(c.x * c.x, 2. * c.x * c.y, c.y * c.y), K.xyz) * .5                 // 밑동은 굽은 면을 따라 번집니다
      + o * (r1 - r0) * u * (.3 + .7 * u) + UP * tall * u * (1.35 - .35 * u) + (o * .72 + UP * .7) * crest * u * u * u;
  }
  /* 테두리의 i번째 자리에서 때 from에 떨어져 나온 물이 때 x에 있는 자리. 떨어져 나올 때의 빠르기로 날아가며 공기에 느려집니다 */
  vec3 thrown(int i, float from, float x, vec3 luck, out vec3 v) {
    vec3 p = wall(from, i, 1.);
    v = (p - wall(from - .06, i, 1.)) / .06;
    v = v * .85 + (UP * .5 + luck) * length(v);
    float t = max(x - from, 0.), k = exp(-.1 * t), g = D * D * ${(HEAVY / (2 * FAST * FAST)).toFixed(4)};
    p += v * (1. - k) / .1 - vec3(0., g * t * t, 0.);
    v = v * k - vec3(0., 2. * g * t, 0.);
    return p;
  }
  /* 물줄기마다, 떨어져 나오는 때마다 조금씩 다른 방향. 그래서 물줄기가 곧지 않고 굽이칩니다 */
  vec3 whim(vec4 a, float from) {
    float f = log(from + .05);
    return (vec3(rnd(a.x + 3.), rnd(a.x + 5.), rnd(a.x + 7.)) - .5) * .42 + .075 * vec3(sin(f * 7. + a.z * 40.), sin(f * 9. + a.w * 40.), sin(f * 6. + a.z * 90.));
  }`;

/* 물막. x는 둘레의 자리, y는 높이 */
const SHEET_V = (many, near) => /* glsl */`
  uniform float uFade, uFocus, uIris; uniform vec4 uBall[8];
  out vec3 vP, vN, vS; out vec4 vIs;         // 둘레의 각도, 높이, 옅어진 정도, 찢어지는 차례
  out float vSky; flat out vec2 vWhen;       // 뒤가 이어버드가 아니라 도시인 정도
  ${CROWN(many)}
  void main() {
    open(gl_InstanceID);
    int i = int(position.x + .5); float u = position.y;
    if (X <= 0. || X > 12. || HIGH < .02) { gl_Position = vec4(2., 2., 2., 1.); return; }
    vec3 p = wall(X, i, u), a = wall(X, i + 1, u) - wall(X, i - 1, u), b = wall(X, i, min(u + .08, 1.)) - wall(X, i, max(u - .08, 0.)), V = normalize(p - cameraPosition);
    vP = p; vN = normalize(cross(a, b)); vS = normalize(a);
    vSky = 1.;
    for (int k = 0; k < 8; k++) { vec3 o = uBall[k].xyz - p; float t = dot(o, V); if (t > 0.) vSky *= smoothstep(.85, 1.05, length(o - V * t) / max(uBall[k].w, 1e-3)); }
    vec4 v = viewMatrix * vec4(p, 1.);
    float z = -v.z / uFocus;
    vIs = vec4(TURN * position.x / ${AROUND}., u, uFade * smoothstep(${near.toFixed(2)}, ${(near + 0.22).toFixed(2)}, z) * smoothstep(.0, .35, X) / (1. + 9. * uIris * abs(z - 1.)), texelFetch(uShape, ivec2(i & ${AROUND - 1}, ROW), 0).w);
    vWhen = vec2(X, S);
    gl_Position = projectionMatrix * v;
  }`;
const SHEET_F = /* glsl */`
  precision highp float;
  in vec3 vP, vN, vS; in vec4 vIs; in float vSky; flat in vec2 vWhen;
  out vec4 color;
  uniform vec3 uFlash;
  ${WATER}
  void main() {
    float th = vIs.x, u = vIs.y, x = vWhen.x, s = vWhen.y * 40.;
    // 찢어지는 물막. 구멍도 파동을 겹친 무늬를 따라 뚫려 번집니다
    float hold = vIs.w * .22 + .3 * sin(th * 3. + s + u * 4.) * sin(th * 7. - s * 2. + u * 9.) + .8 - max(x - 3.6, 0.) * .26 - u * .22;
    float whole = smoothstep(0., .07, hold) * vIs.z;
    if (whole < .004) { color = vec4(0.); return; }
    // 막에는 여러 쪽으로 가는 잔물결이 겹쳐 있어 비친 빛이 조각조각 부서지고, 밑동에는 촘촘한 세로 결이 남습니다
    vec4 w = cos(th * vec4(9., 23., -17., 34.) + u * vec4(8., -6., 14., 7.) + s * vec4(1., 2.3, 3.1, .7) - x * vec4(.9, 1.3, 1.7, 1.9));
    vec2 tilt = .1 * (w.x * vec2(.55, .83) + w.y * vec2(.9, -.43) + w.z * vec2(-.5, .87) + .6 * w.w * vec2(.95, .3));
    tilt.x += (sin(th * 53. + s) + sin(th * 83. - s * 3.)) * .06 * smoothstep(.45, 0., u) * smoothstep(1.8, .5, fwidth(th) * 53.);
    vec3 V = normalize(cameraPosition - vP), B = normalize(vN), N = normalize(B + vS * tilt.x + cross(B, vS) * tilt.y);
    if (dot(N, V) < 0.) N = -N;
    // 비스듬할수록 많이 되비칩니다. 잔물결마다 따지면 가는 금이 생기므로 막이 놓인 방향으로 재고, 늘 일렁이는 막이라 거울처럼 다 되비치지는 않습니다
    float nv = abs(dot(B, V)), F = .02 + .5 * pow(1. - nv, 5.);
    // 두꺼운 곳: 테두리 바로 밑, 구멍의 둘레, 밑동, 비스듬히 겹쳐 보이는 곳
    float thick = clamp(smoothstep(.35, 1., u) * smoothstep(.35, 1., u) * .55 + smoothstep(.12, 0., hold) * .45 + smoothstep(.2, 0., u) * .3 + .35 * pow(1. - nv, 2.) + .12 + tilt.y * .5, .05, .9);
    vec3 seen = shine(reflect(-V, N), 5., .2), Q = N - V * dot(N, V);
    vec2 at = where(-V) + vec2(dot(Q, normalize(cross(V, vec3(0., 1., 0.)))) * -14., Q.y * -10.);
    vec3 through = lens(at * ZOOM, 4.5) * mix(.95, .75, thick) + vec3(.06, .057, .055) * (.6 + u);
    float glass = thick * mix(.12, .62, vSky), glint = min(F * 1.1 + .006 + thick * .02, .9);
    color = vec4(develop(through) * glass * (1. - glint) + develop(seen * glint + uFlash * glint * 2.), glass + glint * (1. - glass)) * whole;
  }`;

/* 가는 물줄기. 화면을 보는 띠 한 줄에 둥근 단면을 식으로 그립니다. 한 화소보다 가늘면 그만큼 옅어집니다 */
const THREAD = /* glsl */`
  uniform float uPixel, uFocus, uIris, uFade;
  out float vY; out vec2 vR; flat out vec3 vTint; out vec3 vGlint; out vec2 vSide; out float vShow; out vec3 vPinch;
  ${SEOUL}${LENS}
  /* pinch: 물줄기를 따라 도는 물결의 위상, 그 물결이 자란 정도(1이면 끊어집니다), 끊어진 뒤 방울로 뭉친 정도 */
  void thread(vec3 p, vec3 along, float r, float across, float show, vec3 pinch) {
    vec4 v = viewMatrix * vec4(p, 1.);
    vec3 t = normalize(mat3(viewMatrix) * along + 1e-6), side = normalize(cross(t, v.xyz)), V = -normalize(v.xyz);
    float z = -v.z, soft = max(uIris * abs(z - uFocus) / uFocus, z * uPixel * .7), half1 = r * 1.95 + soft;
    vY = across * half1; vR = vec2(r, soft); vSide = side.xy; vPinch = pinch;
    vShow = show * uFade * smoothstep(.28, .5, z / uFocus);
    vec3 d = p - cameraPosition;
    vTint = lens(vec2(atan(d.x, -d.z) * 57.29578 * ZOOM, 1.), 4.5) * .95 + vec3(.03, .028, .026);
    // 둥근 물줄기는 등불과 직각으로 놓인 곳에서만 반짝입니다
    vec3 a = normalize(V + vec3(-.46, .64, .615)), b = normalize(V + vec3(.52, .36, .775)), c = normalize(V + vec3(.1, .5, -.86));
    vGlint = pow(max(1. - vec3(dot(t, a), dot(t, b), dot(t, c)) * vec3(dot(t, a), dot(t, b), dot(t, c)), vec3(0.)), vec3(22., 22., 9.));
    v.xyz += side * vY;
    gl_Position = projectionMatrix * v;
  }`;
const THREAD_F = /* glsl */`
  precision highp float;
  in float vY; in vec2 vR; flat in vec3 vTint; in vec3 vGlint; in vec2 vSide; in float vShow; in vec3 vPinch;
  out vec4 color;
  uniform vec3 uFlash;
  ${SEOUL}
  void main() {
    // 부피는 그대로 둔 채 잘록해지다가, 끊어지면 둥글게 뭉칩니다. 한 물결의 길이는 반지름의 열 배쯤입니다
    float w = abs(mod(vPinch.x + 3.14159, 6.28319) - 3.14159), swell = mix(1. + vPinch.y * cos(w), 3.6 - w * w * 2.5, vPinch.z);
    if (swell <= .02) { color = vec4(0.); return; }
    float r = max(vR.x, 1e-5) * sqrt(swell), soft = vR.y, y = clamp(vY / r, -1., 1.);
    float cover = smoothstep(r + soft, max(r - soft, 0.), abs(vY)) * min(1., 1.5 * r / soft) * vShow;
    if (cover < .004) { color = vec4(0.); return; }
    vec2 n = vSide * y;
    vec3 c = vTint * mix(1.15, .3, y * y) + (vec3(1., .56, .24) * smoothstep(.1, .95, -n.x + n.y * .2) + vec3(.34, .56, 1.) * smoothstep(.1, .95, n.x + n.y * .2)) * y * y * .45;
    vec3 shine = vGlint * mix(1., 1.6 * pow(.5 + .5 * cos(w), 3.), vPinch.y);                       // 잘록해질수록 반짝임도 토막토막 끊어집니다
    c += vec3(1., .97, .92) * shine.x * exp(-(y + .35) * (y + .35) * 7.) * 1.3 + vec3(.8, .88, 1.) * shine.y * exp(-(y - .3) * (y - .3) * 9.) * .7 + vTint * shine.z * .8 + uFlash * 1.5;
    color = vec4(develop(c), .88) * cover;
  }`;
/* 테두리. x는 둘레의 자리, y는 가로 */
const RIM_V = (many) => /* glsl */`
  ${CROWN(many)}${THREAD}
  void main() {
    open(gl_InstanceID);
    int i = int(position.x + .5);
    vec4 w = texelFetch(uShape, ivec2(i & ${AROUND - 1}, ROW), 0);
    float th = TURN * position.x / ${AROUND}., late = X + w.w * .9 + .5 * sin(th * 11. + S * 80.) + (1. - HIGH) * 1.5, broke = 5.8;                // 물막이 찢어지는 차례를 따라 테두리도 끊어집니다
    float r = D * (.016 + .008 * sqrt(max(X, 0.))) * (.55 + .85 * w.x + .3 * w.y) * (1. - smoothstep(6.6, 8.4, late));
    if (X <= .1 || X > 13. || HIGH < .02) { gl_Position = vec4(2., 2., 2., 1.); return; }
    vec3 p = wall(X, i, 1.), v;
    if (late > broke) p = thrown(i, max(broke - (late - X), .3), X, .22 * vec3(sin(th * 5. + S * 40.), .6 * sin(th * 7. + S * 90.), sin(th * 6. - S * 70.)), v);
    thread(p, wall(X, i + 1, 1.) - wall(X, i - 1, 1.), r, position.y, smoothstep(.1, .5, X), vec3(46. * th + 3. * sin(th * 5. + S * 60.) + 2.2 * sin(th * 9. - S * 30.) + 1.2 * sin(th * 14. + S * 20.), smoothstep(3., broke, late), smoothstep(broke, broke + .8, late)));
  }`;
/* 물마루에서 뻗은 물줄기. x는 테두리(0)에서 끝(1)까지. 끝으로 갈수록 먼저 떨어져 나온 물입니다 */
const JET_V = (many, jets) => /* glsl */`
  ${CROWN(many)}${THREAD}
  void main() {
    open(gl_InstanceID / ${jets});
    vec4 a = texelFetch(uShape, ivec2(${AROUND} + gl_InstanceID % ${jets}, ROW), 0);
    float q = position.x, back = mix(.24, .5, a.z), life = 6. + 3. * a.w;
    if (X <= .4 || X > life || a.y < mix(.55, .1, min(HIGH, 1.)) || HIGH < .02) { gl_Position = vec4(2., 2., 2., 1.); return; }
    int i = int(a.x + .5);
    float from = max(X * mix(1., back, q), .3), d = X * back * .06 + .01, f1 = max(from - d, .28), f0 = min(from + d, X);
    vec3 v, p = thrown(i, from, X, whim(a, from), v), p1 = thrown(i, f1, X, whim(a, f1), v), p0 = thrown(i, f0, X, whim(a, f0), v);
    float r = D * .027 * (.6 + .6 * a.y) * mix(1., .6, q) * (1. - smoothstep(life - 2., life, X + q));
    // 물줄기는 끝에서부터 잘록해지며 방울로 끊어집니다
    float grown = q * 1.1 + (X - 2.) * .12;
    thread(p, p1 - p0, r, position.y, smoothstep(0., .06, 1. - q), vec3(q * mix(22., 36., a.w) + a.z * 40., smoothstep(.2, .85, grown), smoothstep(.8, 1.1, grown)));
  }`;

/* 흩어지는 방울. 앞의 것들은 물줄기 끝에서 차례로 떨어져 나옵니다. 먼저 나온 것일수록 잘고 빠르고, 나중 것일수록 굵고 느립니다.
   다음 것들은 테두리가 끝내 갈라지며 생기고, 마지막 것들은 닿는 순간 면을 따라 튀는 잔 물보라입니다 */
const SPRAY_V = (many, [jets, shed, last, mist]) => /* glsl */`
  uniform float uShut;                       // 셔터가 열린 동안 흐르는 비의 시간
  ${CROWN(many)}${STAND}
  void main() {
    open(gl_InstanceID / ${jets * shed + last + mist});
    int k = gl_InstanceID % ${jets * shed + last + mist};
    float f = float(k), h1 = rnd(f + 10.), h2 = rnd(f + 190.), h3 = rnd(f + 370.), h4 = rnd(f + 550.), size, t; vec3 at, v;
    float age = X * D / ${FAST.toFixed(1)}, end = ${SPAN.toFixed(1)} * (.62 + .38 * h4), bell = exp(.62 * (h2 + h3 + rnd(f + 730.) - 1.5));      // 굵기의 운. 대개 고만고만하고 드물게 굵습니다
    if (X <= 0. || age > end || k < ${jets * shed + last} && HIGH < .02) { gl_Position = vec4(2., 2., 2., 1.); return; }
    if (k < ${jets * shed}) {
      vec4 a = texelFetch(uShape, ivec2(${AROUND} + k / ${shed}, ROW), 0);
      float from = .34 * pow(${(10 ** (1 / (shed - 0.5)) * 1.12).toFixed(3)}, float(k % ${shed}) + h1 * .9);
      t = X - from;
      if (t <= 0. || a.y < mix(.55, .1, min(HIGH, 1.))) { gl_Position = vec4(2., 2., 2., 1.); return; }
      at = thrown(int(a.x + .5), from, X, whim(a, from) + (vec3(h2, h3, h4) - .5) * .16, v);
      size = D * (.034 + .024 * sqrt(from)) * bell * (.65 + .5 * a.y) * smoothstep(0., .5 * from + .2, t);
    } else if (k < ${jets * shed + last}) {
      // 테두리가 토막 난 방울. 저마다 다른 쪽으로 흩어집니다
      float from = 5.4 + 1.8 * h1 - (1. - HIGH) * 1.5;
      t = X - from;
      if (t <= 0.) { gl_Position = vec4(2., 2., 2., 1.); return; }
      int i = int(h4 * ${AROUND}.);
      at = thrown(i, from, X, vec3(0.), v);
      vec3 own = (around(i) * (.1 + .5 * h2) + UP * (.05 + .5 * h3) + (vec3(h2, h3, rnd(f + 910.)) - .5) * .5) * D * .5;
      at += own * (1. - exp(-.1 * t)) / .1; v += own * exp(-.1 * t);
      size = D * .062 * bell * smoothstep(0., .8, t);
    } else {
      float th = TURN * h1, el = mix(.1, .8, h2 * h2), k1;
      vec3 o = cos(th) * E1 + sin(th) * E2;
      t = max(X - .08 - .25 * h3, 0.); k1 = exp(-.3 * t);
      v = (o * cos(el) + N * sin(el)) * D * mix(1.2, 2.7, h4) * max(1. + dot(o, SLIDE), .3);
      at = O + o * D * .6 + v * (1. - k1) / .3 - vec3(0., D * D * ${(HEAVY / (2 * FAST * FAST)).toFixed(4)} * t * t, 0.);
      v *= k1;
      size = D * mix(.018, .045, h3 * h3) * step(1e-3, t);
    }
    stand(at, max(size, 1e-5), v * uShut * ${FAST.toFixed(1)} / D, 0., step(1e-4, size) * smoothstep(end, end * .75, age), 0.);
  }`;
/* 아직 닿지 않은 빗방울. 곧장 왕관이 솟을 자리로 떨어지고, 닿으면 납작해지며 가라앉습니다 */
const COMING_V = (many) => /* glsl */`
  uniform float uShut;
  ${CROWN(many)}${STAND}
  void main() {
    open(gl_InstanceID);
    float sink = clamp(X, 0., 1.);
    stand(O + N * D * (.5 - sink) + uRun * min(X, 0.), D * .5, uRun * uShut * (1. - sink), .05 + .3 * sink, step(X, .95) * smoothstep(-${LEAD.toFixed(2)}, -${(LEAD * 0.7).toFixed(2)}, X), 0.);
  }`;

export class Splash {
  /** u: 비와 함께 쓰는 값들, many: 한꺼번에 떠 있을 수 있는 왕관의 수, fine: 도형을 촘촘하게, near: 초점까지의 거리에 견주어 이보다 앞에 있으면 보이지 않습니다 */
  constructor(u, many, fine = true, near = 0.2) {
    const hits = () => ({ value: Array.from({ length: many }, () => new T.Vector4()) });
    this.many = many;
    this.n = 0;
    this.u = { ...u, uShape: { value: (Splash.map ||= shapes()) }, uHitA: hits(), uHitB: hits(), uHitC: hits(), uHitD: hits() };
    const mesh = (g, vertexShader, fragmentShader, order) => { const m = new T.Mesh(g, new T.ShaderMaterial({ glslVersion: '300 es', uniforms: this.u, vertexShader, fragmentShader, side: T.DoubleSide, ...PREMUL })); m.frustumCulled = false; m.renderOrder = order; return m; };
    const [jets, spray, step] = fine ? [JETS, [JETS, 8, 40, 18], 1] : [8, [8, 4, 8, 4], 2];
    const ring = Array.from({ length: AROUND / step + 1 }, (_, i) => i * step);
    this.parts = [1, 1, jets, spray[0] * spray[1] + spray[2] + spray[3], 1];              // 왕관 하나에 몇 번씩 그리는지
    this.meshes = [
      mesh(net(ring, fine ? [0, 0.16, 0.36, 0.6, 0.82, 1] : [0, 0.4, 1]), SHEET_V(many, near), SHEET_F, 5),
      mesh(net(ring, [-1, 1]), RIM_V(many), THREAD_F, 5),
      mesh(net(fine ? Array.from({ length: 17 }, (_, i) => i / 16) : [0, 0.25, 0.5, 0.75, 1], [-1, 1]), JET_V(many, jets), THREAD_F, 5),
      mesh(quads(many * this.parts[3]), SPRAY_V(many, spray), DROP, 6),
      mesh(quads(many), COMING_V(many), DROP, 6),
    ];
  }
  begin() { this.n = 0; }
  /** 왕관 하나. at과 up은 부딪힌 자리와 면의 방향, x는 나이(0보다 작으면 아직 떨어지는 중, 크면 pace로 나눈 값), wide는 빗방울의 지름,
      seed는 저마다 다른 수(0..1), high는 솟는 정도, bend는 면이 굽은 정도 [e1·e1, e1·e2, e2·e2] (1/cm) */
  put(at, up, x, wide, seed, high = 1, bend = FLAT) {
    if (this.n >= this.many || x * pace(wide) >= SPAN) return;
    const { uHitA, uHitB, uHitC, uHitD } = this.u;
    uHitA.value[this.n].set(at.x, at.y, at.z, x);
    uHitB.value[this.n].set(up.x, up.y, up.z, wide);
    uHitC.value[this.n].set(seed, high, 0, 0);
    uHitD.value[this.n++].set(...bend, 0);
  }
  end() {
    for (let i = this.n; i < this.many; i++) this.u.uHitA.value[i].w = -9;
    this.meshes.forEach((m, i) => { m.geometry.instanceCount = this.n * this.parts[i]; m.visible = this.n > 0; });
  }
}
const FLAT = [0, 0, 0];
/** 가로세로로 이은 그물. x는 rows에서, y는 cols에서 */
function net(rows, cols) {
  const [p, index] = [[], []];
  rows.forEach((x, j) => cols.forEach((y, i) => {
    p.push(x, y, 0);
    const a = j * cols.length + i;
    if (j && i) index.push(a - cols.length - 1, a - cols.length, a - 1, a - 1, a - cols.length, a);
  }));
  const g = new T.InstancedBufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3));
  g.setIndex(index);
  return g;
}
