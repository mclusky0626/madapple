/* =====================================================================
   지하철 승강장과 열차.

   벽돌 하나, 타일 한 장까지 빛을 따라가며 미리 그린 그림을, 그 그림을 그린 자리에서 진짜 모양 위로 다시 비춥니다(tools/airpods-max/station/).
   모양이 있으므로 카메라가 움직이면 벽과 선로가 저마다의 거리만큼 어긋나고, 열차는 굽은 선로를 따라 들어옵니다.
   그림은 빛마다 따로 있습니다: 천장의 등(여덟 무리), 등이 꺼져도 남는 불, 열차가 가렸을 때, 열차가 비추는 빛.

   길이는 m. 원점은 헤드폰이 떠 있는 자리, x는 선로 쪽, y는 위, -z가 승강장 저편입니다.
   s는 선로를 따라 잰 거리로 헤드폰 옆이 0, 저편이 +입니다.
   ===================================================================== */
import { T, asset, picture, glb, unpack, clamp, lerp, smooth, RAD } from './stage.js';
import { FILM, SHELF } from './max-world.js';

const BANKS = [-6, 2, 9, 17, 26, 36, 48];                              // 천장 등 여덟 무리의 경계 (s)
const f = (v) => { const t = v.toFixed(5); return t.includes('.') ? t : `${t}.`; };

/* 승강장과 열차의 셰이더가 함께 쓰는 식 */
const SHOT = (g) => /* glsl */`
  uniform sampler2D uLamps, uNightly, uPass, uStand, uHazeA, uHazeB, uBanks;
  uniform vec4 uBank[2];              // 천장 등 여덟 무리의 밝기. 헤드폰 뒤편부터 저편으로
  uniform vec4 uGleam;                 // 등이 꺼져도 남는 불, 지나가는 열차가 비추는 빛, 문을 열고 선 열차가 비추는 빛, 열차 안의 밝기
  uniform vec4 uRun;                  // 열차가 놓인 자리(s)의 가까운 끝과 먼 끝, 문을 열고 선 정도, 있는 정도
  uniform vec4 uBeam;                 // 전조등의 자리와 세기
  uniform vec3 uHead, uEyeAt;         // 헤드폰과 카메라의 자리 (m)
  uniform vec4 uWave;                 // js/max-world.js와 같습니다
  uniform float uSoft;                // 초점이 나간 정도: 0 또렷함, 1 0.18도, 2 0.5도, 3 1.3도
  uniform vec2 uHood;                 // 위쪽의 글자가 등불에 묻히지 않도록 화면 위를 가리는 정도와, 가리기 시작하는 높이
  uniform float uFine;                // 큰 그림의 화소가 화면의 화소보다 얼마나 잔지 (밉맵의 단)
  ${FILM}
  vec3 open(vec3 c) { c = pow(c, vec3(2.2)); return c / (1.012 - c); }
  /* 그림을 그린 자리에서 본 방향이 곧 그림 속의 자리입니다 */
  vec2 shot(vec3 p) { vec3 d = p - vec3(${g.eye.map(f).join()}); return vec2((atan(d.x, -d.z) - ${f(g.lon[0] * RAD)}) * ${f(1 / ((g.lon[1] - g.lon[0]) * RAD))}, (${f(g.lat[1] * RAD)} - atan(d.y, length(d.xz))) * ${f(1 / ((g.lat[1] - g.lat[0]) * RAD))}); }
  /* 화소가 네모나게 보이지 않도록 둥글게 잇습니다 */
  vec3 silk(sampler2D t, vec2 uv) {
    vec2 size = vec2(textureSize(t, 0)), p = uv * size - .5, i = floor(p), f = p - i, e = 1. - f;
    vec2 a = e * e * e / 6., b = 2. / 3. - .5 * f * f * (2. - f), c = 2. / 3. - .5 * e * e * (1. + f), d = f * f * f / 6., g = a + b, h = c + d;
    vec2 u = (b / g - .5 + i) / size, v = (d / h + 1.5 + i) / size;
    return g.y * (g.x * textureLod(t, u, 0.).rgb + h.x * textureLod(t, vec2(v.x, u.y), 0.).rgb) + h.y * (g.x * textureLod(t, vec2(u.x, v.y), 0.).rgb + h.x * textureLod(t, v, 0.).rgb);
  }
  /* 흐린 그림들. k는 0 천장의 등, 1 남는 불, 2 열차가 가렸을 때, 3 선 열차의 빛, 4 지나가는 열차의 빛 */
  const vec2 A = vec2(${f(g.a[0])}, ${f(g.a[1])}), SA = vec2(${f(g.A[0])}, ${f(g.A[1])}), B = vec2(${f(g.b[0])}, ${f(g.b[1])}), C = vec2(${f(g.c[0])}, ${f(g.c[1])}), SB = vec2(${f(g.B[0])}, ${f(g.B[1])});
  vec3 hazeA(float k, vec2 q) { return open(textureLod(uHazeA, (vec2(k * (A.x + 8.) + 4., 4.) + clamp(q, 0., 1.) * A) / SA, 0.).rgb); }
  vec3 hazeB(float k, vec2 q) { return open(textureLod(uHazeB, (vec2(k * (B.x + 8.) + 4., 4.) + clamp(q, 0., 1.) * B) / SB, 0.).rgb); }
  vec3 hazeC(float k, vec2 q) { return open(textureLod(uHazeB, (vec2(k * (C.x + 8.) + 4., B.y + 12.) + clamp(q, 0., 1.) * C) / SB, 0.).rgb); }
  vec3 haze(float k, vec2 q, float b) { return b <= 1. ? hazeA(k, q) : b < 2. ? mix(hazeA(k, q), hazeB(k, q), b - 1.) : mix(hazeB(k, q), hazeC(k, q), b - 2.); }
  vec3 plate(sampler2D t, float k, vec2 q, float b) { return b <= 0. ? open(silk(t, q)) : b < 1. ? mix(open(silk(t, q)), hazeA(k, q), b) : haze(k, q, b); }
  /* 천장의 등이 켜진 그림만 크게 두었습니다. 반으로 줄인 다른 그림에는 이 그림의 잔무늬를 빌려줍니다 */
  vec3 sharp(vec2 q) { return open(uFine > .02 ? textureLod(uLamps, q, uFine).rgb : silk(uLamps, q)); }
  vec3 bright(vec2 q, vec3 fine, vec3 dim) { return uSoft < 1. ? mix(fine, dim, max(uSoft, 0.)) : haze(0., q, uSoft); }
  vec3 lend(sampler2D t, float k, vec2 q, vec3 grain) { return uSoft < 1. ? mix(open(textureLod(t, q, 0.).rgb) * grain, hazeA(k, q), max(uSoft, 0.)) : haze(k, q, uSoft); }
  /* 천장의 등. 자리마다 어느 무리의 빛이 얼마나 닿는지 적어 둔 그림으로 밝기를 셈합니다 */
  bool whole() { vec4 m = min(uBank[0], uBank[1]); return min(min(m.x, m.y), min(m.z, m.w)) > .999; }      // 등이 다 켜졌는지
  float day(vec2 q) {
    if (whole()) return 1.;
    vec3 a = textureLod(uBanks, vec2(q.x / 3., q.y), 0.).rgb, b = textureLod(uBanks, vec2((q.x + 1.) / 3., q.y), 0.).rgb, c = textureLod(uBanks, vec2((q.x + 2.) / 3., q.y), 0.).rgb;
    a *= a; b *= b; c *= c;
    return (dot(a, uBank[0].xyz) + b.x * uBank[0].w + dot(b.yz, uBank[1].xy) + dot(c.xy, uBank[1].zw)) / max(a.x + a.y + a.z + b.x + b.y + b.z + c.x + c.y, 1e-3);
  }
  float day(float s) {
    if (whole()) return 1.;
    float k = uBank[0].x;
    ${BANKS.map((s, i) => `k = mix(k, uBank[${(i + 1) >> 2}][${(i + 1) & 3}], smoothstep(${f(s - 2)}, ${f(s + 2)}, s));`).join('\n    ')}
    return k;
  }
  /* 고요가 번진 정도. 번지는 가장자리의 푸른 빛은 rim에 담깁니다 */
  float hush(vec3 p, out float rim) {
    rim = 0.;
    if (uWave.x <= 0. || uWave.x > 90.) return 0.;
    float far = length(p - uHead) / 1.6, deep = far * far * .006, e = uWave.y * .5 + deep, k = smoothstep(e, -e, far - uWave.x), r = (far - uWave.x) / (uWave.y + deep * .8);
    rim = exp(-r * r * 3.) * uWave.z * 1.6;
    return uWave.w > .5 ? k : 1. - k;
  }
  /* 가장자리가 지나가는 자리는 물결처럼 일렁입니다 */
  vec3 ripple(vec3 p) {
    if (uWave.x <= 0. || uWave.x > 90.) return p;
    vec3 v = p - uHead; float k = (length(v) / 1.6 - uWave.x) / uWave.y;
    return uHead + v * vec2(1. + uWave.z * exp(-k * k * .6) * sin(k * 2.2), 1.).xyx;
  }
  vec4 finish(vec3 c, vec3 p) {
    float rim, k = hush(p, rim);
    vec3 glow = vec3(.5, .68, 1.) * rim;
    return vec4(develop(c + glow) * (1. - uHood.x * smoothstep(uHood.y, .97, gl_FragCoord.y / uBand.w)) * (1. - k) + glow * k * .5, 1. - k);
  }`;

/* 헤드폰은 떠 있는 것이므로 승강장의 무엇에도 가려지지 않습니다. 승강장의 깊이는 먼 곳까지 고르게 가려낼 수 있도록 따로 셉니다 */
const DEEP = 'gl_Position.z = gl_Position.w - 10.;';
const wallVertex = /* glsl */`
  in vec2 along;                      // s, 선로에 열차가 있으면 가려지는 자리인지 (1), 무엇보다도 뒤에 두는 자리인지 (-1)
  out vec3 vP; out vec2 vS;
  void main() { vP = position; vS = vec2(along.x, max(along.y, 0.)); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); if (along.y < 0.) gl_Position.z = gl_Position.w * .9999999; else ${DEEP} }`;
const wallFragment = (g) => /* glsl */`
  precision highp float;
  in vec3 vP; in vec2 vS;
  out vec4 color;
  uniform vec4 uBead;                 // js/max-world.js와 같습니다
  ${SHOT(g)}
  void main() {
    if (shut()) { color = vec4(0., 0., 0., 1.); return; }
    vec3 p = vP, dx = dFdx(vP), dy = dFdy(vP); float bead = 0.;
    if (uBead.w > 0.) {                                        // 막의 가장자리에서는 뒤가 휘어 보입니다
      vec2 v = gl_FragCoord.xy - uBead.xy; float r = length(v), x = (r - uBead.z) / (uBand.w * .055);
      bead = exp(-x * x) * uBead.w;
      vec2 n = v / max(r, 1.) * -x * bead * .05 * uBand.w;
      p += dx * n.x + dy * n.y;
    }
    p = ripple(p);
    vec2 q = shot(p); float lit = day(q);
    vec3 fine = uSoft < 1. ? sharp(q) : vec3(0.), dim = uSoft < 1. ? hazeA(0., q) : vec3(0.), here = bright(q, fine, dim);
    vec3 c = here * lit + (uGleam.x > 1.05 ? plate(uNightly, 1., q, uSoft) : lend(uNightly, 1., q, vec3(1.))) * uGleam.x;
    float past = 0.;                                           // 열차의 창 너머로 보이는 정도
    if (uRun.w > 0.) {
      float on = uRun.w * smoothstep(uRun.x - 7., uRun.x + 3., vS.x) * smoothstep(uRun.y + 7., uRun.y - 3., vS.x);
      if (on > 0.) {
        past = vS.y * on * smoothstep(-1.5, -1.2, vP.y) * smoothstep(1.7, 1.4, vP.y);        // 승강장과 열차 사이의 틈으로 보이는 선로, 지붕 위로 보이는 천장은 제자리에서 지워집니다
        vec3 grain = uSoft < 1. && uFine < 1. ? clamp((fine + .01) / (open(textureLod(uLamps, q, 1.).rgb) + .01), .5, 2.) : vec3(1.), t = lend(uPass, 2., q, grain) * lit;
        if (uRun.z < 1.) t += haze(4., q, max(uSoft, 1.)) * (uSoft < 1. ? mix(clamp((fine + .01) / (dim + .01), .4, 2.2), vec3(1.), max(uSoft, 0.)) : vec3(1.)) * uGleam.y * (1. - uRun.z) * .34;      // 이 빛은 흐린 그림뿐이라 무늬를 빌립니다
        if (uRun.z > 0.) t += lend(uStand, 3., q, grain) * uGleam.z * uRun.z;
        c = mix(c, mix(t, c * .1, vS.y), on);                   // 열차 너머의 터널은 창과 틈으로만 어둑하게 보입니다
      }
    }
    if (uBeam.w != 0.) {                                       // 전조등이 벽과 바닥을 훑습니다
      vec3 v = p - uBeam.xyz, n = abs(vP.y + 1.6) < .07 ? vec3(0., 1., 0.) : normalize(cross(dx, dy)); float r = length(v); v /= r;      // 바닥의 얕은 턱은 바닥으로 칩니다
      c += (here + vec3(.030, .022, .014)) * vec3(1., .93, .8) * abs(uBeam.w) * abs(dot(n, v)) * smoothstep(.45, .97, v.z * sign(uBeam.w)) / (.02 + r * r * .012);
    }
    // 타일과 천장의 백색등은 차갑게, 터널 안쪽의 나트륨등과 신호등은 따뜻하게 남깁니다.
    c *= mix(vec3(.63, .91, 1.25), vec3(1., .95, .9), smoothstep(1.8, 3., p.x));
    if (abs(p.y + 1.6) < .07) {
      // 주황색 안전선에 점자블록을 새깁니다. 멀어지면 돌기보다 한 화소가 커지므로 명암만 남깁니다.
      float paint = smoothstep(.22, .35, (here.r - here.g) / (here.r + .004));
      // 가까운 선로의 곡률을 따릅니다. 안쪽 바닥에 비친 붉은 신호등은 안전선에서 제외합니다.
      float across = p.x + .00075 * p.z * p.z;
      paint *= smoothstep(.78, 1.17, across);
      vec2 tile = vec2(across, vS.x) / .05;
      vec2 stud = fract(tile) - .5;
      float detail = (1. - smoothstep(.22, .8, max(length(dx), length(dy)) / .05)) * (1. - smoothstep(.1, .65, uSoft));
      float bump = (1. - smoothstep(.16, .29, length(stud))) * (.24 + 2.6 * stud.y);
      c *= mix(vec3(1.), vec3(3.25, 2.4, .72) * (1. + detail * bump), paint);
    }
    color = finish(c + vec3(.55, .72, 1.) * bead * bead * .07, mix(vP, mix(uEyeAt, vP, .3), past));      // 창 너머의 벽은 열차의 옆면과 함께 지워집니다
  }`;

/* 차체 도색. 달릴 때와 서 있을 때 모두 이음매에서 잰 거리와 레일에서 잰 높이로 같은 위치에 칠합니다. */
const COACH = /* glsl */`
  float stripe(float z, float lo, float hi, float w) {
    return smoothstep(lo - w, lo + w, z) * (1. - smoothstep(hi - w, hi + w, z));
  }
  vec3 enamel(vec3 reflection, float z, float lit, float w) {
    float blue = stripe(z, 1.36, 1.71, w), green = stripe(z, 1.49, 1.71, w);
    float trim = stripe(z, 3.028, 3.09, w);
    vec3 paint = mix(vec3(.009, .035, .105), vec3(.003, .221, .203), max(green, trim));
    float shine = dot(reflection, vec3(.25, .55, .2));
    return mix(reflection, paint * (lit * .26 + 2.7 * shine) + reflection * .09, max(blue, trim));
  }
  vec3 coach(vec3 reflection, float along, float z, float lit, float motion) {
    float w = .005 + uSoft * .026;
    float glass = stripe(z, 1.8, 2.94, w);
    // 고정된 반사 위로 문짝 두 쌍, 창틀, 판 이음매가 흘러갑니다.
    float door = min(abs(along - 3.24), abs(along - 9.7));
    float blur = .012 + motion * .36 + w;
    float seam = min(door, abs(door - .65));
    float panel = stripe(z, 1., 2.96, w) * (1. - smoothstep(.64 - blur, .64 + blur, door));
    float join = 1. - smoothstep(.28, .56 + blur, along);
    float grain = dust(vec2(floor(along * .6), floor(z * 420.))) - .5;
    vec3 steel = vec3(.56, .78, 1.) * reflection + vec3(.065, .1, .145) * lit * smoothstep(.74, 2.45, z);
    steel *= 1. + .12 * grain - .2 * panel;
    vec3 c = mix(steel, reflection * vec3(.28, .56, .76) + vec3(.005, .017, .033) * lit, glass);
    c = enamel(c, z, lit, w);
    // 굽은 판의 모서리와 창틀, 스테인리스 판을 누른 가는 홈
    c += lit * vec3(.09, .12, .15) * (stripe(z, 1.776, 1.792, w) + stripe(z, 2.94, 2.952, w));
    c *= 1. - .4 * stripe(z, 1.27, 1.295, w);
    c *= 1. - .7 * join;
    c += vec3(.08, .12, .16) * lit * panel * (.018 / blur) * smoothstep(.56 - blur, .63 + blur, door);
    c *= 1. - (.014 / blur) * (1. - smoothstep(.0, blur, seam)) * stripe(z, 1., 2.97, w);
    return c * (.41 + .59 * smoothstep(.94, 1.69, z));
  }`;

/* 열차의 옆면. 문과 창은 빠르게 지나가며 번진 무늬이고, 강철에 비친 승강장은 그 자리에 머뭅니다 */
const hullVertex = /* glsl */`
  in vec2 along;                      // s, 레일에서 잰 높이 (열차의 m)
  out vec3 vP; out vec2 vS;
  void main() { vP = position; vS = along; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); ${DEEP} }`;
const hullFragment = (g) => /* glsl */`
  precision highp float;
  in vec3 vP; in vec2 vS;
  out vec4 color;
  uniform sampler2D uStrip;
  uniform vec4 uBlur;                 // 번지는 길이(m), 무늬가 놓인 자리(s), 한 대의 길이(m), 보이는 정도
  ${SHOT(g)}
  ${COACH}
  void main() {
    if (vS.x < uRun.x + 2.1 || vS.x > uRun.y || uBlur.w <= 0.) discard;
    if (shut()) { color = vec4(0., 0., 0., 1.); return; }
    vec3 p = ripple(vP); vec2 q = shot(p); float lit = day(vS.x);
    vec3 c = plate(uPass, 2., q, uSoft) * lit + haze(4., q, max(uSoft, 1.)) * uGleam.y * .42;
    float row = clamp(log2(max(uBlur.x, .3) / .3) / 1.585, 0., 2.), i = floor(row), x = (vS.x - uBlur.y) / uBlur.z, y = clamp((3.03 - vS.y) / 1.26, 0., 1.);
    #define ROW(i) textureLod(uStrip, vec2(x, (min(i, 2.) * 520. + 4. + y * 512.) / 2340.), 0.).rgb
    #define VEIL(i) textureLod(uStrip, vec2(x, (1560. + min(i, 2.) * 260. + 2. + y * 256.) / 2340.), 0.).rg
    vec3 room = mix(open(ROW(i)), open(ROW(i + 1.)), row - i);
    float glass = mix(VEIL(i), VEIL(i + 1.), row - i).x;
    float band = smoothstep(1.78, 1.82, vS.y) * smoothstep(3.02, 2.98, vS.y);
    float along = abs(fract(x) - .5) * (uBlur.z / 1.12);
    c = coach(c, along, vS.y, lit, uBlur.x);
    // 지붕으로 이어지는 둥근 어깨의 하이라이트
    c += vec3(.08, .1, .12) * lit * exp(-pow(abs(vS.y - 3.34) * 22., 2.));
    // 유리에 등과 벽의 반사를 남기고, 객실의 아래쪽과 창 가장자리는 어둡게 합니다.
    vec3 tint = mix(vec3(1., .81, .57), vec3(.28, .46, .61), smoothstep(.31, .96, y));
    c += room * tint * band * uGleam.w * (.12 + .28 * glass);
    color = finish(c, vP) * uBlur.w;
  }`;

/* 열차의 진짜 모양. 두 량을 이은 한 대의 반쪽(앞머리부터 이음매까지)을 여러 번 놓습니다.
   옆면의 강철에는 지나가는 열차와 같은 그림이 비치고, 객실 안은 구워 둔 빛(inside.webp)에 빛깔을 곱하고, 앞머리에는 둘레의 승강장이 비칩니다 */
const carVertex = /* glsl */`
  in vec4 color;                      // 재질의 번호, 어느 문짝인지
  in vec3 seat;                       // 이음매의 s, 나아가는 쪽, 앞머리의 등 (1 흰 전조등, -1 붉은 후미등)
  out vec3 vP, vN, vL, vM; out vec2 vUv; out float vS;
  flat out int vKind; flat out float vLamp; flat out vec3 vEye;
  uniform vec4 uRun;
  uniform vec3 uEyeAt;
  void main() {
    vec3 p = position; float part = floor(color.g * 255. + .5);
    p.y += (part == 1. ? -.6 : part == 2. ? .6 : 0.) * uRun.z;
    vec4 w = instanceMatrix * vec4(p, 1.);
    bool pane = abs(color.r * 255. - 9.) < .5 && p.y < -12.4 && abs(normal.y) > .5;      // 앞유리는 세 장으로 꺾여 있지만, 비치는 것은 둥근 유리 한 장처럼 잇습니다
    vP = w.xyz; vN = mat3(instanceMatrix) * (pane ? vec3(p.x * .22, -1., (p.z - 2.) * .2) : normal); vL = p; vM = normal; vUv = uv; vS = seat.x + seat.y * p.y * 1.12;
    vKind = int(color.r * 255. + .5); vLamp = seat.z; vEye = (uEyeAt - instanceMatrix[3].xyz) * mat3(instanceMatrix) / dot(instanceMatrix[0], instanceMatrix[0]);
    gl_Position = projectionMatrix * modelViewMatrix * w; ${DEEP}
  }`;
const carFragment = (g, clear) => /* glsl */`
  precision highp float;
  in vec3 vP, vN, vL, vM; in vec2 vUv; in float vS;
  flat in int vKind; flat in float vLamp; flat in vec3 vEye;
  out vec4 color;
  uniform sampler2D uInside;
  uniform vec4 uBlur;
  ${SHOT(g)}
  ${SHELF}
  ${clear ? '' : COACH}
  float lit;
  /* 창과 문 너머로 보이는 객실은, 눈길이 열차의 옆면을 지난 자리에서 함께 지워집니다 */
  vec3 gate() { float t = (-1.35 - vEye.x) / (vL.x - vEye.x); return vEye.x < -1.4 && t > 0. && t < 1. && mix(vEye.y, vL.y, t) > -13.2 ? mix(uEyeAt, vP, t) : vP; }
  vec3 around(vec3 r, float b) { vec2 at = pano(r); return open(blurry(at, 1., b)) * lit + open(blurry(at, 2., b)) * uGleam.x; }
  void main() {
    if (uBlur.w > .99 && vL.y > -11.2) discard;                // 빠르게 지나갈 때는 운전실의 뒷벽까지만 진짜 모양입니다
    if (shut()) { color = vec4(0., 0., 0., 1.); return; }
    vec3 V = normalize(vP - uEyeAt), N = normalize(vN); if (dot(N, V) > 0.) N = -N;
    vec3 R = reflect(V, N), p = ripple(vP); float face = max(dot(N, -V), 0.), fres = pow(1. - face, 5.) * smoothstep(.0, .3, face);      // 비스듬히 스쳐 보이는 얇은 테두리가 점선처럼 반짝이지 않게
    vec2 q = shot(p); lit = day(vS);
    bool side = vM.x < -.35 && vL.x < -1.2; vec3 c;
    #define HULL (plate(uPass, 2., q, uSoft) * lit + haze(4., q, max(uSoft, 1.)) * mix(uGleam.y * .42, uGleam.z * .25, uRun.z))
    ${clear ? `
    float a;
    if (vKind == 9) {
      c = around(R, .24) * vec3(.33, .51, .65) * (.042 + .7 * fres);
      // 앞유리를 스치는 천장의 긴 조명
      float streak = abs(vL.z - 2.75 + .48 * vL.x - .16 * vL.x * vL.x);
      c += vec3(.025, .042, .052) * lit * (1. - smoothstep(.0, .075, streak));
      c += vec3(.003, .015, .032) * lit * smoothstep(1.7, 3.2, vL.z);
      a = .66;
    } else {
      c = side ? HULL * vec3(.3, .56, .83) + vec3(.004, .012, .024) * lit : around(R, .6) * (.04 + .96 * fres);
      a = .29 + .18 * fres;
    }
    vec4 o = finish(c, gate()) * uRun.w; color = vec4(o.rgb, o.a * a);` : `
    float cup = length(vL.xz - vec2(0., 3.3835));              // 지붕의 전조등은 깔때기 안에 들어 있고, 깔때기도 그 빛에 환합니다
    if (vLamp > 0. && cup < .134 && vL.y < -12.75) c = vec3(1., .95, .84) * mix(60., 9., smoothstep(.07, .13, cup));
    else if (vKind == 16) c = vec3(1., .92, .80) * 30. * uGleam.w;
    else if (vKind == 17) { vec2 at = (vL.xz - vec2(sign(vL.x) * .602, 1.179)) / vec2(.08, .045); c = mix(vec3(.02), vLamp > 0. ? vec3(1., .95, .84) * 60. : vLamp < 0. ? vec3(1., .035, .02) * 26. : vec3(.05), smoothstep(1., .5, dot(at, at))); }      // 네모난 면 안의 둥근 등
    else if (vKind == 18) c = mix(vec3(.05), vec3(1., .95, .84) * 60., max(vLamp, 0.));
    else if (vKind == 4 || vKind == 5) {
      c = around(R, .9) * (.045 + .955 * fres) + around(N, 3.) * .02;
      if (vKind == 4 && vL.y < -12.86) {
        // 앞판을 감싸는 도색과 전조등 둘레의 금속 테두리
        float z = vL.z + .14 * (1. - smoothstep(.0, 1.23, abs(vL.x))) * (1. - smoothstep(1.7, 2., vL.z));
        float edge = smoothstep(.9, 1.31, abs(vL.x));
        c += vec3(.011, .021, .032) * lit * (1. + edge);
        c = enamel(c, z, lit * (.82 + edge), .012);
        c += vec3(.035, .061, .08) * lit * stripe(z, 1.776, 1.792, .008);
        c *= 1. - .72 * smoothstep(1.24, 1.35, abs(vL.x));
        vec2 ring = vec2(abs(vL.x) - .602, vL.z - 1.179);
        float r = length(ring / vec2(.126, .086));
        c += vec3(.15, .2, .24) * stripe(r, .84, 1.03, .05) * lit;
      }
    }
    else if (vKind == 2 || vKind == 6 || vKind == 7) c = around(N, 3.) * .04;
    else if (vKind == 14) c = (open(blurry(pano(R), 4., 1.)) * .8 + .35) * vec3(.80, .78, .74) * mix(.5, 1.5, smoothstep(1.0, 3.2, vL.z)) * uGleam.w;
    else if (vKind <= 3 && (side || (vL.z > 3.02 && vL.y > -11.6) || abs(vL.y + 11.9) < .01)) c = coach(HULL, abs(vL.y), vL.z, lit, 0.) * mix(.28, 1., smoothstep(.2, .85, -vM.x));      // -11.9는 앞머리와 몸통이 맞닿은 이음매
    else if (vKind <= 1 && vL.y < -11.6) c = enamel(around(R, 1.4) * vec3(.29, .44, .6) + around(N, 3.) * .05, vL.z, lit, .012);
    else {
      const vec3 TONE[8] = vec3[8](vec3(.62, .62, .60), vec3(.80, .80, .78), vec3(.09, .095, .105), vec3(.012, .16, .28), vec3(0.), vec3(.05, .05, .055), vec3(.5), vec3(.5));
      vec3 tone = vKind == 20 ? vec3(.02, .02, .022) : vKind == 19 ? vec3(.035) : vKind <= 3 ? vec3(.42, .43, .44) : TONE[clamp(vKind - 10, 0, 7)];
      if (vKind == 13) tone *= .72 + .45 * smoothstep(1.42, 1.8, vL.z);  // 등받이
      if (vKind == 10) tone *= vec3(1., .86, .7);
      c = open(textureLod(uInside, vUv, 0.).rgb) * tone * uGleam.w * mix(.05, 1., step(-11.27, vL.y));      // 운전실은 불을 끄고 달립니다
    }
    color = finish(c, gate()) * uRun.w;`}
  }`;

/* 전조등의 눈부심. 등마다 카메라를 보는 네모 한 장입니다 */
const glareVertex = /* glsl */`
  in vec4 spot;                       // 자리와 세기 (붉은 등은 음수)
  out vec2 vAt; out float vOn, vFar; out vec3 vP;
  void main() {
    vP = spot.xyz; vAt = position.xy; vOn = spot.w;
    vec4 v = modelViewMatrix * vec4(spot.xyz, 1.); float far = vFar = -v.z / 100.;
    v.xy += position.xy * (spot.w > 0. ? .55 + far * .06 : .3 + far * .03) * 100.;
    gl_Position = spot.w == 0. || far < .4 ? vec4(2., 2., 2., 1.) : projectionMatrix * v;
    gl_Position.z = gl_Position.w * (1. - 10. / max(gl_Position.w - 250., 20.));      // 비스듬한 앞머리에 잘리지 않도록 2.5m 앞으로 당겨 견줍니다
  }`;
const glareFragment = (g) => /* glsl */`
  precision highp float;
  in vec2 vAt; in float vOn, vFar; in vec3 vP;
  out vec4 color;
  ${SHOT(g)}
  void main() {
    float r = length(vAt); if (r > 1. || shut()) discard;
    float edge = 1. - smoothstep(.55, 1., r), on = abs(vOn);
    vec3 c = (vOn > 0. ? vec3(1., .93, .80) : vec3(1., .05, .03)) * (exp(-r * r * 160.) * 5. + (exp(-r * r * 22.) * .55 + .012 / (r * r + .03)) / (1. + vFar * .07)) * edge * on;
    float rim, k = hush(vP, rim);
    c = 1. - exp(-c * 1.3);
    color = vec4(c * (1. - k), 0.);
  }`;

const plain = (img, more) => Object.assign(new T.Texture(img), { colorSpace: T.NoColorSpace, flipY: false, generateMipmaps: false, minFilter: T.LinearFilter, magFilter: T.LinearFilter, wrapS: T.ClampToEdgeWrapping, wrapT: T.ClampToEdgeWrapping, needsUpdate: true }, more);

/** 굽은 선로. at(s)는 선로의 가운데와 나아가는 방향을, find(x, z)는 그 자리의 s를 돌려줍니다 */
class Rail {
  constructor({ start, x, z }) { Object.assign(this, { start, x, z }); }
  at(s) {
    const u = clamp(s - this.start, 0, this.x.length - 1.001), i = Math.floor(u), t = u - i, { x, z } = this;
    const j = Math.max(i - 1, 0), k = Math.min(i + 2, x.length - 1), over = s - this.start - u;
    const tan = (p, m) => lerp((p[i + 1] - p[j]) / (i + 1 - j), (p[k] - p[i]) / (k - i), t);
    const [dx, dz] = [tan(x), tan(z)], l = Math.hypot(dx, dz);
    return { x: lerp(x[i], x[i + 1], t) + (over * dx) / l, z: lerp(z[i], z[i + 1], t) + (over * dz) / l, dx: dx / l, dz: dz / l };
  }
  find(px, pz) {
    let best = 1e9, s = 0;
    const { x, z } = this, near = clamp(Math.round(-pz - this.start), 0, x.length - 2), a = Math.max(0, near - 12), b = Math.min(x.length - 1, near + 24);
    for (let i = a; i < b; i++) {
      const [ex, ez] = [x[i + 1] - x[i], z[i + 1] - z[i]], t = clamp(((px - x[i]) * ex + (pz - z[i]) * ez) / (ex * ex + ez * ez), i === 0 ? -99 : 0, i === x.length - 2 ? 99 : 1), [vx, vz] = [px - x[i] - ex * t, pz - z[i] - ez * t], d = vx * vx + vz * vz;
      if (d < best) { best = d; s = this.start + i + t; }
    }
    return s;
  }
}

export async function loadStation(world) {
  const dir = 'assets/airpods-max/station/';
  const [note, shell, car, ...img] = await Promise.all([fetch(asset(`${dir}rail.json`)).then((r) => r.json()), glb(`${dir}shell.glb`), glb(`${dir}car.glb`), ...['lamps', 'night', 'pass', 'stand', 'haze-0', 'haze', 'banks', 'inside'].map((n) => picture(`${dir}${n}.webp`))]);
  const [lamps, night, pass, stand, hazeA, hazeB, banks, inside] = img;
  const size = (im, w) => [w, im === hazeA ? hazeA.height - 8 : 0];
  const { lon, lat, eye: from } = note, tall = (w) => Math.round((w * (lat[1] - lat[0])) / (lon[1] - lon[0]) / 2) * 2;                // 그림에 담긴 방위와 높이(도), 그림을 그린 자리
  const g = { lon, lat, eye: from, a: size(hazeA, 1280), A: [hazeA.width, hazeA.height], b: [640, tall(640)], c: [320, tall(320)], B: [hazeB.width, hazeB.height] };
  const rail = new Rail(note);
  const u = {
    uLamps: { value: plain(lamps, { generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter }) }, uNightly: { value: plain(night) }, uPass: { value: plain(pass) }, uStand: { value: plain(stand) }, uHazeA: { value: plain(hazeA) }, uHazeB: { value: plain(hazeB) }, uBanks: { value: plain(banks) },
    ...Object.fromEntries(['uStrip', 'uBank', 'uGleam', 'uRun', 'uBlur', 'uBeam', 'uWave', 'uFilm', 'uBand', 'uBlurs'].map((k) => [k, world.u[k]])), uBead: world.own.uBead,
    uInside: { value: plain(inside) }, uHead: { value: new T.Vector3() }, uEyeAt: { value: new T.Vector3() }, uSoft: { value: 0 }, uFine: { value: 0 }, uHood: { value: new T.Vector2(0, 0.84) },
  };
  const grain = lamps.width / (lon[1] - lon[0]);                        // 큰 그림에서 1도에 담긴 화소
  const make = (vertexShader, fragmentShader, more) => new T.ShaderMaterial({ glslVersion: '300 es', vertexShader, fragmentShader, uniforms: u, transparent: true, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, side: T.DoubleSide, ...more });
  const group = new T.Group();
  group.matrixAutoUpdate = false;

  // 승강장. 카메라에서 보이는 면만 남긴 모양과, 그 너머를 막는 먼 배경
  const wall = make(wallVertex, wallFragment(g));
  let mesh = null;
  shell.scene.updateMatrixWorld(true);
  shell.scene.traverse((o) => { if (o.isMesh) mesh = o; });
  const form = unpack(mesh), pos = form.getAttribute('position'), hid = form.getAttribute('uv'), along = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) along.set([rail.find(pos.getX(i), pos.getZ(i)), hid.getX(i)], i * 2);
  form.setAttribute('along', new T.BufferAttribute(along, 2));
  form.deleteAttribute('uv');
  nearFirst(form, (x, y, z) => (x - from[0]) ** 2 + (y - from[1]) ** 2 + (z - from[2]) ** 2);
  const room = new T.Mesh(form, wall), back = new T.Mesh(dome(note), wall), under = new T.Mesh(slab(rail), wall);
  // 열차의 옆면
  const side = new T.Mesh(sweep(rail, note), make(hullVertex, hullFragment(g)));
  // 열차의 진짜 모양과 유리, 전조등의 눈부심
  const seat = new T.InstancedBufferAttribute(new Float32Array(MOST * 3), 3), cars = {};
  car.scene.updateMatrixWorld(true);
  car.scene.traverse((o) => { if (o.isMesh) { const geo = unpack(o); if (o.name !== 'glass') nearFirst(geo, (x) => x); geo.setAttribute('seat', seat); cars[o.name] = new T.InstancedMesh(geo, make(carVertex, carFragment(g, o.name === 'glass')), MOST); } });
  cars.glass.instanceMatrix = cars.body.instanceMatrix;
  const flare = new T.InstancedBufferGeometry(), spots = new T.InstancedBufferAttribute(new Float32Array(LAMPS.length * 4), 4);
  flare.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  flare.setIndex([0, 1, 2, 0, 2, 3]);
  flare.setAttribute('spot', spots);
  flare.instanceCount = LAMPS.length;
  const glare = new T.Mesh(flare, make(glareVertex, glareFragment(g), { depthWrite: false }));
  room.renderOrder = 5; under.renderOrder = 5.1; back.renderOrder = 5.2; cars.glass.renderOrder = 7; glare.renderOrder = 8;
  cars.glass.material.depthWrite = false;
  for (const m of [back, under, room, cars.body, side, cars.glass, glare]) { m.frustumCulled = false; group.add(m); }
  // 고요가 번지는 동안에는 깊이만 먼저 그립니다. 그러면 지워진 자리로 그 너머의 벽이나 바닥 밑이 아니라 곧바로 눈밭이 보입니다
  const twins = [room, under, cars.body, side].map((m) => {
    const material = make(m.material.vertexShader, m.material.fragmentShader, { colorWrite: false }), t = m.isInstancedMesh ? new T.InstancedMesh(m.geometry, material, MOST) : new T.Mesh(m.geometry, material);
    if (m.isInstancedMesh) t.instanceMatrix = m.instanceMatrix;
    Object.assign(t, { renderOrder: 4, frustumCulled: false, visible: false });
    group.add(t);
    return [t, m];
  });

  let whole = false, solid = false;                                    // 열차의 옆면이 온통 번진 무늬인지, 열차가 다 나타났는지
  const eye = new T.Matrix4(), turn = new T.Quaternion(), tilt = new T.Euler(0, 0, 0, 'YXZ'), spot = new T.Vector3(), CM = new T.Matrix4().makeScale(100, 100, 100);
  return {
    group, u, rail, note,
    /** 고요가 번지는 동안인지. 장면의 다른 것을 모두 정한 다음에 부릅니다. 반쯤 비치는 옆면은 깊이를 남기지 않아야 그 뒤의 진짜 모양이 지워지지 않습니다 */
    hush(on) {
      for (const [t, m] of twins) { t.visible = on && m.visible && (m !== side || whole); t.count = m.count; }
      // 비칠 것이 없는 면은 섞지 않고 덮어 그립니다. 가려진 면을 아예 셈하지 않는 그래픽 칩이 많습니다
      for (const [m, full] of [[wall, true], [cars.body.material, solid], [side.material, solid && whole]]) m.blending = full && !on ? T.NoBlending : T.CustomBlending;
    },
    /** 열차를 선로에 놓습니다. fast는 빠르게 지나가는 정도(1이면 앞머리만 진짜 모양이고 옆면은 번진 무늬), beam은 전조등의 세기 */
    ride({ near, far, way, on }, fast, beam) {
      const it = cars.body, long = 2 * note.half * note.scale, { array } = seat, { array: spot } = spots;
      let n = 0;
      spot.fill(0);
      if (on) for (let j = near + long / 2; j < far; j += long) for (const to of [-1, 1]) {          // to: 앞머리가 이쪽을 보는 반쪽, 저편을 보는 반쪽
        const tip = to < 0 ? j - long / 2 <= near + 1 : j + long / 2 >= far - 1, a = to < 0 ? j - long / 2 : j;
        if (n >= MOST || a + long / 2 < -6 || a > 95 || (fast >= 1 && !(tip && to < 0))) continue;
        const p = rail.at(j), q = rail.at(j + to * 9.5 * note.scale), l = Math.hypot(q.x - p.x, q.z - p.z) * to, [fx, fz] = [(q.x - p.x) / l, (q.z - p.z) / l], k = note.scale;
        CAR.set(-fz * k, -to * fx * k, 0, p.x, 0, 0, k, note.low, fx * k, -to * fz * k, 0, p.z, 0, 0, 0, 1);
        const lamp = !tip ? 0 : to === way ? 1 : -1;
        it.setMatrixAt(n, CAR);
        array.set([j, -to, lamp], n * 3);
        if (tip && to < 0) LAMPS.forEach(([x, y, z, red], i) => { AT.set(x, y, z).applyMatrix4(CAR); spot.set([AT.x, AT.y, AT.z, red ? (lamp < 0 ? -on : 0) : lamp > 0 ? on * beam : 0], i * 4); });
        n++;
      }
      it.count = cars.glass.count = n;
      it.visible = cars.glass.visible = n > 0;
      it.instanceMatrix.needsUpdate = seat.needsUpdate = spots.needsUpdate = true;
      side.visible = on > 0 && fast > 0;
      whole = fast >= 1;
      solid = on >= 1;
      // 다 나타난 열차는 벽보다 먼저 그립니다. 그러면 열차에 가려질 벽은 셈하지 않습니다
      it.renderOrder = solid ? 4.5 : 5.5;
      side.renderOrder = solid && whole ? 4.6 : 6;
      glare.visible = spot.some((v, i) => (i & 3) === 3 && v !== 0);
    },
    /** 선로를 따라 s만큼 간 자리의, 레일에서 h만큼 위 (m) */
    spot(s, h) { const p = rail.at(s); return [p.x, note.low + h * note.scale, p.z]; },
    /** 카메라가 승강장의 어디에 있는지 정합니다. face는 선로 쪽으로 돌린 각도, el은 내려다보는 각도(도), [x, y, z]는 자리(m). d는 헤드폰까지의 거리(cm), dots는 화면의 세로 화소 수 */
    place(cam, face, el, x, y, z, d, dots) {
      tilt.set(-el * RAD, -face * RAD, 0);
      eye.compose(spot.set(x, y, z), turn.setFromEuler(tilt), ONE);
      u.uEyeAt.value.copy(spot);
      u.uFine.value = Math.max(0, Math.log2((grain * cam.fov) / dots));
      u.uHead.value.set(0, 0, -d / 100).applyMatrix4(eye);
      group.matrix.copy(cam.matrixWorld).multiply(CM).multiply(eye.invert());
      group.matrixWorldNeedsUpdate = true;
    },
  };
}
const ONE = new T.Vector3(1, 1, 1), AT = new T.Vector3(), CAR = new T.Matrix4();
const MOST = 12;                                                       // 한꺼번에 놓는 반쪽의 수
const LAMPS = [[-0.602, -13.213, 1.179], [0.602, -13.213, 1.179], [0, -12.9, 3.384], [-0.602, -13.213, 1.179, 1], [0.602, -13.213, 1.179, 1]];      // 앞머리의 등이 있는 자리 (열차의 m)

/* 세모꼴을 가까운 것부터 늘어놓습니다. 그러면 가려질 자리를 두 번 칠하지 않습니다 */
function nearFirst(geo, far) {
  const p = geo.getAttribute('position'), was = geo.index.array, n = was.length / 3, key = new Float32Array(n), to = new was.constructor(was.length);
  for (let i = 0; i < n; i++) { let k = Infinity; for (let j = 0; j < 3; j++) { const v = was[i * 3 + j]; k = Math.min(k, far(p.getX(v), p.getY(v), p.getZ(v))); } key[i] = k; }
  Uint32Array.from(key, (_, i) => i).sort((a, b) => key[a] - key[b]).forEach((t, i) => { for (let j = 0; j < 3; j++) to[i * 3 + j] = was[t * 3 + j]; });
  geo.index.array.set(to);
}
/* 모양이 없는 곳까지 메우는 배경: 그림이 담은 방향만큼의 막. 고요가 번질 때 둘레와 함께 지워지도록 굴의 굵기만 한 자리에 두되, 깊이는 언제나 맨 뒤입니다 */
function dome({ lon: LON, lat: LAT, eye: FROM }) {
  const [n, m] = [60, 36], p = [], s = [], idx = [];
  for (let j = 0; j <= m; j++) for (let i = 0; i <= n; i++) {
    const a = lerp(LON[0] - 14, LON[1] + 14, i / n) * RAD, b = lerp(LAT[0] - 10, LAT[1] + 10, j / m) * RAD, x = Math.sin(a) * Math.cos(b), y = Math.sin(b), z = -Math.cos(a) * Math.cos(b);
    const R = Math.min(120, y < 0 ? 1.7 / -y : 2.2 / Math.max(y, 1e-6), x < 0 ? 7 / -x : 5 / Math.max(x, 1e-6)), v = [x * R + FROM[0], y * R + FROM[1], z * R + FROM[2]];
    p.push(...v); s.push(-v[2], -1);
  }
  for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i; idx.push(a, a + 1, a + n + 2, a, a + n + 2, a + n + 1); }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3));
  g.setAttribute('along', new T.Float32BufferAttribute(s, 2));
  g.setIndex(idx);
  return g;
}
/* 승강장 바닥의 조각들이 맞닿은 실금으로 선로가 비치지 않도록, 바닥 바로 밑에 까는 한 장 */
function slab(rail) {
  const p = [], s = [], idx = [];
  for (let a = -20, i = 0; a <= 100; a++, i += 2) {
    const { x, z, dx, dz } = rail.at(a);
    for (const w of [-1.4, -6.3]) { p.push(x - dz * w, -1.65, z + dx * w); s.push(a, 0); }
    if (i) idx.push(i - 2, i - 1, i + 1, i - 2, i + 1, i);
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3));
  g.setAttribute('along', new T.Float32BufferAttribute(s, 2));
  g.setIndex(idx);
  return g;
}
/* 옆면의 윤곽을 선로를 따라 뽑아냅니다 */
function sweep(rail, { hull, low, scale }) {
  // 윤곽의 꺾인 점 양쪽을 잘라 둥글게 잇습니다. 가는 홈은 그대로 둡니다.
  const profile = [hull[0]];
  for (let i = 1; i < hull.length - 1; i++) {
    const b = hull[i], c = hull[i + 1];
    if (b[1] < 3.33) { profile.push(b); continue; }
    for (const t of [.25, .75]) profile.push([lerp(b[0], c[0], t), lerp(b[1], c[1], t)]);
  }
  profile.push(hull.at(-1));
  const p = [], s = [], idx = [], n = profile.length, rows = [];
  for (let a = -16; a < 170; a += a < 24 ? 0.5 : 1) rows.push(a);
  for (const a of rows) { const { x, z, dx, dz } = rail.at(a); for (const [w, h] of profile) { const k = w * scale * 1.006; p.push(x + dz * k, low + h * scale, z - dx * k); s.push(a, h); } }      // 진짜 모양보다 머리카락만큼 밖에
  for (let i = 0; i < rows.length - 1; i++) for (let j = 0; j < n - 1; j++) { const a = i * n + j; idx.push(a, a + 1, a + n + 1, a, a + n + 1, a + n); }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3));
  g.setAttribute('along', new T.Float32BufferAttribute(s, 2));
  g.setIndex(idx);
  return g;
}
