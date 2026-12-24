/* =====================================================================
   부딪혀 터지는 물방울. 빗방울 하나가 닿는 순간부터 다 흩어질 때까지를 시간의 식으로 적어 둔 것입니다.

     0      닿는 순간. 가장 잘고 빠른 물보라가 면을 따라 옆으로 튑니다
     0.1    얇은 물막이 왕관처럼 솟고, 테두리에 물이 모입니다
     0.4    테두리에서 손가락 같은 물줄기가 뻗고, 그 끝이 방울로 맺혀 끊어집니다
     1.7    물막이 주저앉고, 끊어진 방울만 날아가다 떨어집니다

   왕관은 손가락 하나만 한 조각을 돌려 가며 이어 붙인 진짜 도형입니다. 겉면은 밑동에서 물막을 타고 올라 손가락 끝의 방울을
   돌아 안쪽으로 내려옵니다. 어느 때나 식 하나로 정해지므로, 시간이 멎으면 그 모양 그대로 허공에 걸리고 둘레를 돌아볼 수 있습니다.
   길이는 왕관의 크기를, 시간은 왕관의 수명을 1로 봅니다.
   ===================================================================== */
import { T } from './stage.js';
import { LIGHT } from './pods.js';
import { SEOUL } from './seoul.js';

export const LIFE = 2.5;                       // 마지막 방울이 사라지는 때
const FINGERS = 13;                            // 왕관 하나의 손가락
const SPRAY = 56;                              // 왕관 하나에서 따로 튀는 잔방울
/** 크기가 size(cm)인 왕관의 수명 1이 비의 시계로 얼마인지. 큰 왕관일수록 느립니다 */
export const pace = (size) => 0.95 * Math.sqrt(size / 0.5);

export const LENS = /* glsl */`
  uniform sampler2D uLens;
  /* 초점이 나간 도시. 방울 속의 도시도 여기서 읽습니다 */
  vec3 lens(vec2 a, float lod) { vec3 c = textureLod(uLens, vec2(side(a.x), clamp((18. - a.y) / 36., .001, .999)), lod).rgb; return c * c * 2.; }
  const float ZOOM = .62;           // 도시를 조금 당겨 봅니다`;

/* 방울 하나를 화면을 보는 네모로 세웁니다. at은 가운데, r은 반지름, run은 셔터가 열린 동안 움직인 거리와 방향 */
export const STAND = /* glsl */`
  uniform float uPixel, uFocus, uIris, uWobble, uFade, uGone;
  out vec2 vQ; flat out vec4 vIs; flat out vec4 vAim; flat out float vShow;
  void stand(vec3 at, float r, vec3 run, float show, float lift) {
    vec4 v = viewMatrix * vec4(at, 1.);
    float z = -v.z, blur = uIris * abs(z - uFocus) / uFocus, edge = max(blur, z * uPixel * .75), R = r + edge;
    vec3 m = mat3(viewMatrix) * run;
    vec2 w = m.xy + v.xy * (m.z / max(z, .1));                     // 화면에서 움직인 만큼. 눈앞으로 다가오는 것은 비스듬히 벌어집니다
    float long1 = length(w), h = long1 * .5;
    vec2 up = long1 > 1e-4 ? w / long1 * (w.y < 0. ? -1. : 1.) : vec2(0., 1.), size = vec2(R * (1. + uWobble), R * (1. - uWobble) + h);
    vQ = position.xy * vec2(R, R + h) / r;                       // 반지름을 1로 본 자리
    vIs = vec4(h / r, edge / r, z * uPixel / r, long1 / (long1 + 2. * r));
    vec3 d = at - cameraPosition;
    vAim = vec4(vec2(atan(d.x, -d.z), asin(clamp(d.y / length(d), -1., 1.))) * 57.29578, up);
    vShow = show * uFade * smoothstep(.2, .42, z / uFocus);
    v.xy += vec2(up.y, -up.x) * position.x * size.x + up * position.y * size.y;
    v.z += lift;
    gl_Position = vShow > .003 && z > 0. ? projectionMatrix * v : vec4(2., 2., 2., 1.);
  }`;
export const DROP = /* glsl */`
  precision highp float;
  in vec2 vQ; flat in vec4 vIs; flat in vec4 vAim; flat in float vShow;
  out vec4 color;
  uniform vec3 uFlash;
  ${SEOUL}${LENS}
  void main() {
    float h = vIs.x, soft = vIs.y, line = vIs.w;
    vec2 q = vec2(vQ.x, sign(vQ.y) * max(abs(vQ.y) - h, 0.));
    float d = length(q);
    // 흐려진 만큼 넓게 번지고, 번진 만큼 옅어집니다
    float R = 1. + soft, thin = min(1., 1.35 / (R * R) + .02), cover = soft < .35 ? 1. - smoothstep(1. - soft, R, d) : (1. - smoothstep(max(R - 1.6, 0.) , R, d)) * thin;
    // 움직이는 동안에는 그 원이 줄기를 따라 쓸고 간 자국이라, 가운데가 짙고 양옆으로 갈수록 옅습니다
    float w = sqrt(max(R * R - vQ.x * vQ.x, 0.)), to = max(h, .01), sweep = clamp((min(vQ.y + w, to) - max(vQ.y - w, -to)) / (2. * min(to, R)), 0., 1.);
    cover = mix(cover, sweep * (soft < .35 ? 1. : thin), smoothstep(.3, .8, line));
    if (cover < .004) discard;
    float e = min(d / (1. + soft * .6), .995), up = sqrt(1. - e * e);
    vec3 c;
    if (line > .8) {                                                      // 줄기로 보일 만큼 빠를 때는 색만 읽습니다. 화면에 가장 많이 깔리는 것이라 가볍게 둡니다
      float x = q.x / R;
      c = lens(vec2(vAim.x * ZOOM - x * 14., 1.), 6.) * 1.7 + vec3(.9, .92, 1.) * exp(-x * x * 9.) * .16 + uFlash * .5;
      c += (x < 0. ? vec3(1., .56, .24) : vec3(.34, .56, 1.)) * x * x * .3;
    } else {
      float dull = smoothstep(.3, 1.3, soft);                              // 초점에서 멀면 속은 사라지고 고른 원만 남습니다
      vec2 n = d > 1e-3 ? q / d * e * (1. - dull) : vec2(0.);
      n = vec2(vAim.w, -vAim.z) * n.x + vAim.zw * n.y;                     // 누운 줄기도 도시는 바로 봅니다
      // 구슬을 지난 빛: 뒤의 도시가 상하좌우로 뒤집힙니다
      float bend = 13. + 19. * e * e, lod = clamp(log2(bend * 21. * vIs.z * ZOOM) + line * 2.5 + dull * 3., 0., 7.);
      c = lens(vec2(vAim.x, 0.) * ZOOM - n * bend * .8 + vec2(0., 1.), lod) * mix(2.6, 1.6, line) * mix(smoothstep(1.04, .62, e), .8, dull);
      // 등 뒤의 조명이 양옆 테두리에 맺힙니다. 왼쪽은 도시의 주황, 오른쪽은 다리의 파랑
      float rim = pow(e, 5.) * (1. - dull), f = .03 + .97 * pow(1. - up, 4.) * (1. - dull);
      c += (vec3(1., .56, .24) * smoothstep(.1, .95, -n.x + n.y * .25) + vec3(.34, .56, 1.) * smoothstep(.1, .95, n.x + n.y * .25)) * rim * mix(.85, .5, line);
      c += lens(vec2(vAim.x * ZOOM + n.x * 40., 2.), 5.) * f * 2.;
      // 위쪽 왼편의 반짝임과, 모인 빛이 맺히는 아래쪽 오른편
      vec2 s = n - vec2(-.4, .5), g = n - vec2(.34, -.52);
      c += vec3(1., .97, .92) * (exp(-dot(s, s) * 80.) * 2.4 + exp(-dot(g, g) * 12.) * .3) * (1. - line * .8) * (1. - dull) + vec3(1., .9, .82) * dull * .16;
      c += vec3(.9, .92, 1.) * line * exp(-n.x * n.x * 9.) * .16;            // 줄기의 심
      c += uFlash * (f + .15) * 3.;
    }
    float bead = 1. + line * .2 * sin(vQ.y / max(h, 1.) * (4. + 3. * sin(vAim.x * 71.)) + vAim.x * 9.);   // 떨리며 떨어지는 방울은 줄기가 굵어졌다 가늘어집니다
    float a = cover * mix(.95, .5 * bead * (1. - smoothstep(.4, 1., abs(vQ.y) / (h + R))), smoothstep(.0, .75, line)) * vShow;
    color = vec4(develop(c) * a, a * mix(1., .6, line));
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

/* 왕관의 식. x는 왕관의 나이, th는 둘레의 각도, u는 밑동에서 테두리까지 */
const CROWN = (many) => /* glsl */`
  const float PI = 3.14159265;
  uniform vec4 uHitA[${many}];     // 부딪힌 자리와 나이
  uniform vec4 uHitB[${many}];     // 면이 향한 쪽과 왕관의 크기
  uniform vec4 uHitC[${many}];     // 저마다 다른 수, 면이 굽은 정도, 쏠리는 쪽 (x, z)
  vec3 O, U, E1, E2, LEAN; float R, X, S, BEND;
  float rnd(float k) { return fract(sin(k * 78.233 + S * 412.17) * 43758.5453); }
  void open(int i) {
    vec4 b = uHitB[i], c = uHitC[i];
    O = uHitA[i].xyz; X = uHitA[i].w; U = b.xyz; R = b.w; S = c.x; BEND = c.y; LEAN = vec3(c.z, 0., c.w);
    E1 = normalize(cross(U, abs(U.x) > .8 ? vec3(0., 0., 1.) : vec3(1., 0., 0.))); E2 = cross(U, E1);
  }
  vec3 wall(float x, float th, float peak, float u) {
    float m = 1. + .13 * sin(th + S * 40.) + .07 * sin(2. * th + S * 91.) + .05 * sin(3. * th + S * 23.);
    float foot = R * (.2 + .62 * (1. - exp(-3.6 * x))), wide = R * (.06 + .66 * (1. - exp(-1.5 * x))) * m;
    float tall = R * 1.2 * sin(PI * pow(clamp(x / 1.7, 0., 1.), .56)) * m * (1. + .3 * peak);
    return O + (cos(th) * E1 + sin(th) * E2) * (foot + wide * u * (.4 + .6 * u)) + U * (tall * u * (1.25 - .25 * u) - BEND * foot * foot * .5) + LEAN * (u * R * x) - vec3(0., (1. - U.y) * .5 * u * R * x * x, 0.);
  }`;

const CROWN_V = (many) => /* glsl */`
  uniform float uFade, uFocus;
  out vec3 vP, vN; out vec4 vIs;            // 두께, 밑동에서의 높이, 손가락에서 옆으로, 옅어진 정도
  flat out vec4 vTear;                      // 양옆의 구멍이 벌어진 정도와 높이
  ${CROWN(many)}
  float finger(float i) { return 2. * PI * (i + .62 * (rnd(mod(i, ${FINGERS}.)) - .5)) / ${FINGERS}.; }
  /* 손가락의 끝이 뻗은 자리 */
  vec3 tip(float x, float th, float g) { vec3 p = wall(x, th, g, 1.), d = normalize(p - wall(x, th, g, .88)); return p + d * R * g * 1.7 * (1. - exp(-2.6 * max(x - .05, 0.))); }
  void main() {
    open(gl_InstanceID / ${FINGERS});
    float i = float(gl_InstanceID % ${FINGERS}), a = position.x, r = position.y, face = position.z;
    float c0 = finger(i), th = c0 + a * .5 * (a < 0. ? c0 - finger(i - 1.) : finger(i + 1.) - c0);
    float h1 = rnd(i + 20.), h2 = rnd(i + 40.), h3 = rnd(i + 60.);
    float cut = .3 + .55 * h2, loose = smoothstep(cut - .2, cut, X);           // 끊어지는 때. 직전부터 목이 가늘어집니다
    float g = (.22 + .78 * h1 * h1) * smoothstep(.02, .16, X) * (1. - smoothstep(cut, cut + .4, X)), g0 = .22 + .78 * h1 * h1;
    float wide = abs(th - c0) * 4.2, peak = g * exp(-wide * wide * 2.2) * (1. - a * a);
    float lip = R * (.034 + .02 * h3) * smoothstep(0., .12, X) * (1. - .8 * smoothstep(.7, 1.25, X)), sheet = R * .012;
    vec3 out1 = cos(th) * E1 + sin(th) * E2, p, n;
    vIs = vec4(1., r, a, 1.);
    // 물막
    vec3 w1 = wall(X, th, peak, min(r, 1.)), w0 = wall(X, th, peak, min(r, 1.) - .08), d = normalize(w1 - w0), nn = normalize(out1 * dot(d, U) - U * dot(d, out1));
    if (r <= 1.) {
      float fat = smoothstep(.74, 1., r);
      p = w1 + nn * face * mix(sheet, lip, fat);
      n = nn * face;
      vIs.x = fat;
      vIs.w = 1. - smoothstep(.8, 1.25, X);
    } else {
      vec3 side1 = -sin(c0) * E1 + cos(c0) * E2, root = wall(X, c0, g, 1.), end, along;
      float ball = R * (.045 + .075 * h3 * h3 + .02 * h1) * smoothstep(.06, .34, X) * (1. - smoothstep(${(LIFE - 0.5).toFixed(2)}, ${LIFE.toFixed(2)}, X));
      if (X < cut) end = tip(X, c0, g0 * smoothstep(.02, .16, X));
      else {                                                                  // 끊어진 뒤로는 던져진 대로 납니다
        vec3 e1 = tip(cut, c0, g0), v = (e1 - tip(cut - .03, c0, g0)) / .03;
        float t = X - cut;
        end = e1 + v * (1. - exp(-.5 * t)) / .5 + LEAN * R * t - vec3(0., .85 * R * t * t, 0.);
      }
      vec3 d0 = normalize(root - wall(X, c0, g, .9));
      along = normalize(mix(d0, end - root, .75) + d0 * 1e-4);
      vec3 nf = normalize(cross(side1, along));
      float turn1 = a * PI * .5, close1 = mix(2.55, PI, loose);
      vec3 ring = sin(turn1) * side1 + cos(turn1) * face * nf;
      if (r <= 2.) {                                                          // 목. 방울이 끊어지면 테두리로 되감깁니다
        float q = r - 1., web = smoothstep(-.03, .17, q), thick;
        vec3 c;
        if (X < cut) {
          vec3 far = end + along * ball * cos(close1), mid = root + d0 * length(far - root) * .45;
          c = mix(mix(root, mid, q), mix(mid, far, q), q);
          thick = R * .036 * (.6 + .6 * g0) * (1. - .45 * q) * (1. + .3 * sin(q * 15. + S * 60. + i) * smoothstep(.2, cut, X)) * (1. - loose * smoothstep(.1, .85, q));
          thick = mix(thick, ball * sin(close1), smoothstep(.72, 1., q));
        } else {
          float k = min(q / .88, 1.), left = exp(-7. * (X - cut));
          c = q > .94 ? end - along * ball : root + d0 * (R * g0 * 1.7 * (1. - exp(-2.6 * (cut - .05))) * left + lip) * k;
          thick = q > .94 ? 0. : mix(lip, R * .036 * (.6 + .6 * g0) * (1. - .45 * q), left) * sqrt(max(1. - k * k, 0.));
        }
        p = mix(w1 + d * lip * .9 + nn * face * lip * cos(turn1), c + ring * thick, web);
        n = normalize(mix(nn * face * .6 + d, ring, web));
        vIs.w = 1. - smoothstep(.9, 1.3, X);
      } else {                                                                // 끝에 맺힌 방울
        float o = mix(close1, 0., r - 2.);
        p = end + (along * cos(o) * 1.12 + ring * sin(o)) * ball;
        n = normalize(along * cos(o) + ring * sin(o));
      }
    }
    // 물막은 손가락 사이에서부터 구멍이 뚫려 찢어지고, 물줄기와 테두리만 남습니다
    vec2 t = vec2(rnd(mod(i, ${FINGERS}.) + 80.), rnd(mod(i + 1., ${FINGERS}.) + 80.));
    vTear = vec4((X - .34 - .5 * t) * 1.5, .38 + .34 * fract(t * 7.3));
    vP = p; vN = n;
    vec4 v = viewMatrix * vec4(p, 1.);
    vIs.w *= uFade * smoothstep(.2, .42, -v.z / uFocus);
    gl_Position = X > 0. && X < ${LIFE.toFixed(2)} ? projectionMatrix * v : vec4(2., 2., 2., 1.);
  }`;
const CROWN_F = /* glsl */`
  precision highp float;
  in vec3 vP, vN; in vec4 vIs; flat in vec4 vTear;
  out vec4 color;
  uniform vec3 uFlash;
  ${SEOUL}${LENS}${LIGHT}
  void main() {
    vec3 N = normalize(vN), V = normalize(cameraPosition - vP);
    float thick = vIs.x;
    if (vIs.y < 1.) {                                                       // 찢어진 구멍과, 그 둘레에 말려 두꺼워진 물
      vec2 t = vIs.z < 0. ? vTear.xz : vTear.yw;
      float far = length(vec2((1. - abs(vIs.z)) * .9, (vIs.y - t.y) * mix(1.25, .9, step(vIs.y, t.y)))) - t.x;
      if (far < 0.) discard;
      thick = max(thick, smoothstep(.09, .02, far) * step(0., t.x));
    }
    vec3 across = normalize(cross(V, vec3(0., 1., 0.))), up = cross(across, V);
    float nv = clamp(dot(N, V), 0., 1.), F = .02 + .98 * pow(1. - nv, 5.);
    vec3 M = reflect(-V, N);
    vec2 a = where(-V) * ZOOM, n = vec2(-dot(N, across), dot(N, up)), b = where(M);
    float e = clamp(length(n), 0., .995), back = smoothstep(.2, -.5, M.z);
    vec3 seen = lens(b * ZOOM, 2.5) * mix(.5, 1.6, back) + studio(M, .05);
    // 두꺼운 곳은 렌즈입니다. 뒤의 도시를 뒤집어 머금고, 가장자리는 어둡습니다
    float bend = 13. + 19. * e * e;
    vec3 body = lens(vec2(a.x, 0.) - n * bend * .8 + vec2(0., 1.), 2.5) * 2.4 * smoothstep(1.05, .6, e) + (vec3(1., .56, .24) * smoothstep(.2, .95, -n.x + n.y * .2) + vec3(.34, .56, 1.) * smoothstep(.2, .95, n.x + n.y * .2)) * pow(e, 4.) * .8;
    // 얇은 막은 비쳐 보이고, 비스듬한 곳만 빛을 되비춥니다
    vec3 film1 = seen * min(F * 2.4 + .03, 1.);
    vec3 c = mix(film1, body + seen * (F + .03), thick) + uFlash * (F + .1) * 2.;
    float alpha = mix(min(F * 1.6 + .05, .9), .92, thick) * vIs.w;
    color = vec4(develop(c) * vIs.w * mix(1., 1., thick), alpha);
  }`;

/* 따로 튀는 잔방울. 앞의 것들은 닿는 순간 옆으로, 뒤의 것들은 솟는 테두리에서 떨어져 나옵니다 */
const SPRAY_V = (many) => /* glsl */`
  uniform float uShut;                       // 셔터가 열린 동안 흐르는 비의 시간
  ${CROWN(many)}${STAND}
  void main() {
    open(gl_InstanceID / ${SPRAY});
    float i = float(gl_InstanceID % ${SPRAY}), h1 = rnd(i + 100.), h2 = rnd(i + 140.), h3 = rnd(i + 180.), h4 = rnd(i + 220.);
    float th = 2. * PI * (i * .38197 + .3 * h1), size, t, life; vec3 at, v, out1 = cos(th) * E1 + sin(th) * E2;
    if (i < ${(SPRAY * 0.6).toFixed(1)}) {
      t = X - .03 * h4; life = .5 + .9 * h2;
      float el = mix(.16, .95, h3 * h3);
      v = (out1 * cos(el) + U * sin(el)) * R * mix(7.5, 2.6, h2);
      size = R * mix(.012, .04, h2 * h2);
      at = O + out1 * R * .2 + U * R * (.04 - BEND * R * .02);
    } else {
      float from = .12 + .5 * h4;
      t = X - from; life = 1.1 + .8 * h2;
      at = wall(from, th, 0., 1.);
      v = (at - wall(from - .03, th, 0., 1.)) / .03 * mix(.9, 1.5, h3) + (out1 * (h2 - .3) + U * h3) * R * .8;
      size = R * mix(.022, .06, h1 * h1);
    }
    float drag = 1.7, k = exp(-drag * max(t, 0.));
    at += v * (1. - k) / drag + LEAN * R * max(t, 0.) - vec3(0., .85 * R * t * t, 0.);
    v = v * k - vec3(0., 1.7 * R * t, 0.);
    size *= smoothstep(0., .04, t) * (1. - smoothstep(life * .7, life, t));
    stand(at, max(size, 1e-4), v * uShut / (.95 * sqrt(R * 2.)), step(0., t) * step(1e-3, size), 0.);
  }`;
/* 아직 닿지 않은 빗방울. 곧장 왕관이 솟을 자리로 떨어집니다 */
const COMING_V = (many) => /* glsl */`
  uniform vec3 uRun; uniform float uShut;    // 비가 떨어지는 빠르기와 방향
  ${CROWN(many)}${STAND}
  void main() {
    open(gl_InstanceID);
    stand(O + U * R * .1 + uRun * X, R * .24, uRun * uShut, step(X, 0.) * smoothstep(-.95, -.7, X), 0.);
  }`;

export class Splash {
  /** u: 비와 함께 쓰는 값들, many: 한꺼번에 떠 있을 수 있는 왕관의 수, fine: 도형을 촘촘하게 */
  constructor(u, many, fine = true) {
    const hits = () => ({ value: Array.from({ length: many }, () => new T.Vector4()) });
    this.many = many;
    this.n = 0;
    this.u = { ...u, uHitA: hits(), uHitB: hits(), uHitC: hits() };
    const mesh = (g, vertexShader, fragmentShader, more, order) => { const m = new T.Mesh(g, new T.ShaderMaterial({ glslVersion: '300 es', uniforms: this.u, vertexShader, fragmentShader, ...more })); m.frustumCulled = false; m.renderOrder = order; return m; };
    this.crowns = mesh(Splash.patch(many, fine), CROWN_V(many), CROWN_F, PREMUL, 5);
    this.spray = mesh(quads(many * SPRAY), SPRAY_V(many), DROP, PREMUL, 6);
    this.coming = mesh(quads(many), COMING_V(many), DROP, PREMUL, 6);
    this.meshes = [this.crowns, this.spray, this.coming];
  }
  /** 손가락 하나만 한 조각. x는 옆으로(-1..1), y는 물막(0..1)과 목(1..2)과 방울(2..3), z는 바깥쪽(1)인지 안쪽(-1)인지 */
  static patch(many, fine) {
    const A = fine ? [-1, -0.74, -0.45, -0.16, 0.16, 0.45, 0.74, 1] : [-1, -0.6, -0.2, 0.2, 0.6, 1];
    const Y = fine ? [0, 0.3, 0.55, 0.76, 0.9, 1, 1.05, 1.15, 1.3, 1.5, 1.7, 1.88, 2, 2.2, 2.42, 2.64, 2.84, 3] : [0, 0.4, 0.76, 1, 1.07, 1.3, 1.65, 2, 2.35, 2.7, 3];
    const [p, index] = [[], []];
    for (const face of [1, -1]) for (const y of Y) for (const x of A) p.push(x, y, face);
    for (let f = 0; f < 2; f++) for (let j = 0; j < Y.length - 1; j++) for (let i = 0; i < A.length - 1; i++) {
      const a = (f * Y.length + j) * A.length + i;
      const [b, c, d] = [a + 1, a + A.length, a + A.length + 1];
      if (f) index.push(a, c, b, b, c, d); else index.push(a, b, c, b, d, c);
    }
    const g = new T.InstancedBufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(p, 3));
    g.setIndex(index);
    g.instanceCount = many * FINGERS;
    return g;
  }
  begin() { this.n = 0; }
  /** 왕관 하나. at과 up은 부딪힌 자리와 면의 방향, x는 나이(0보다 작으면 아직 떨어지는 중), bend는 면이 굽은 정도 (1/cm) */
  put(at, up, x, size, seed, bend = 0, lx = 0, lz = 0) {
    if (this.n >= this.many || x >= LIFE) return;
    const { uHitA, uHitB, uHitC } = this.u;
    uHitA.value[this.n].set(at.x, at.y, at.z, x);
    uHitB.value[this.n].set(up.x, up.y, up.z, size);
    uHitC.value[this.n++].set(seed, bend, lx, lz);
  }
  end() {
    [FINGERS, SPRAY, 1].forEach((k, i) => { this.meshes[i].geometry.instanceCount = this.n * k; this.meshes[i].visible = this.n > 0; });
  }
}
