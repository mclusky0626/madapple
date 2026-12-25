/* =====================================================================
   유리 한 장 차이. 재생 막대와 탭 막대의 유리가 화면에서 떨어져 나와 녹고, 화면을 덮은 액체 유리 속으로 카메라가 잠수합니다.
   유리 속은 밖에서 보던 것보다 훨씬 넓습니다. 앨범 표지가 끝없이 깔린 바닥 위를 낮게 날고, 머리 위의 수면은 그 바닥을 거울처럼 되비춥니다.
   물빛이 버건디로 물들면 다시 떠올라, 버건디의 바다 건너에 칠한 벽 앞에 섭니다.

     const pool = new Pool(feed, walls);
     stage.scene.add(pool.mesh);
     pool.at(matrix);                     유리가 놓인 휴대폰의 자리
     pool.set(u, { rest, calm, dt });     u: 장면이 시작되고 화면 높이의 몇 배만큼 넘겼는지. 0 – END. rest: 막대가 앱에 붙어 보이는 정도 (0 – 1)
     pool.view(stage, u);                 카메라를 옮깁니다
     pool.aim(stage);                     카메라가 정해진 뒤에
     pool.deep                            유리 속이거나 바다 위라 휴대폰과 벽을 그릴 필요가 없는지

   길이는 모두 pt이고, 화면의 왼쪽 위가 (0, 0, 0), z는 화면에서 떨어진 높이입니다. 유리도 물결도 도형 없이 식으로 셈합니다.
   유리에 들어온 빛과 나가는 빛이 진짜 유리(굴절률 1.45)만큼 꺾이고, 얕은 각도로 올려다본 수면은 빛을 모두 되비춥니다(전반사).
   바닥에 어른거리는 그물 무늬는 물결이 볼록렌즈처럼 모은 빛입니다. 물결을 두 번 미분하면 곧바로 나옵니다.
   ===================================================================== */
import { T, RAD, clamp, course, lerp, smooth, smoother, span } from './stage.js';
import { SCREEN, RES } from './fleet.js';
import { FEED, MINI, TABS, STRIP, THUMB, WIDE, TALL } from './feed.js';

export const END = 4.3;
/** 이때부터 이때까지는 휴대폰도 벽도 보이지 않습니다. 그 사이에 벽을 칠해 둡니다 */
export const DEEP = [2.6, END];
const PT = SCREEN.w / WIDE;                    // 1pt의 길이 (m)
const LID = 84;                                // 화면을 덮은 유리의 깊이 (pt). 15mm입니다
const BASE = 22;                               // 무대의 화각
const TILT = 13;                               // 벽의 한가운데를 올려다보는 각도. 바다가 화면 밑으로 빠집니다
/* 물결: 물마루 사이의 거리 (pt), 나아가는 방향 (도), 높이 (pt) */
const WAVES = [[231, 24, 2.5], [149, -53, 1.9], [97, 78, 1.1], [61, -14, 0.6], [43, 131, 0.33], [29, 47, 0.14]];
const sines = (f) => WAVES.map(([l, a, h], i) => {
  const k = (Math.PI * 2) / l;
  const [x, y] = [k * Math.cos(a * RAD), k * Math.sin(a * RAD)];
  return f(x.toFixed(5), y.toFixed(5), h.toFixed(3), (5.6 * Math.sqrt(k)).toFixed(4), (i * 2.399).toFixed(3), k);
}).join('\n');

/* 카메라가 지나는 길: 때, 자리 (x, y, 높이 pt), 고개의 각도 (0이면 화면과 나란히 위쪽 끝을 봄), 화각, 고개를 돌린 각도, 기울인 각도 */
const PATH = [
  [1.0, 187, 1010, 430, -50, 42, 0, 0],
  [1.55, 187, 975, 300, -44, 46, 0, 0],
  [1.95, 184, 905, 190, -36, 52, 2, 1],
  [2.2, 180, 800, 112, -22, 58, 3, 3],
  [2.4, 180, 690, 80, -9, 62, 1, 1],
  [2.62, 184, 520, 48, -7, 65, -3, -5],
  [2.95, 204, 130, 38, -8, 66, -6, -9],
  [3.3, 176, -330, 44, 5, 64, 5, 7],
  [3.55, 180, -620, 78, 5, 58, 1, 1],
  [3.75, 187, -800, 106, 5, 50, 0, 0],
  [4.0, 187, -960, 118, 8, 36, 0, 0],
  [END, 187, -1080, 124, TILT, BASE, 0, 0],
];
/* 물결이 둥글게 퍼지는 곳: 언제부터 언제까지, 자리 */
const RINGS = [[2.3, 3.0, 180, 640], [3.5, 4.1, 181, -700]];

const VERT = `
  uniform vec3 uBoxA, uBoxB; varying vec3 vAt;
  void main() { vAt = mix(uBoxA, uBoxB, position); gl_Position = projectionMatrix * modelViewMatrix * vec4(vAt, 1.); }`;

const FRAG = `
  varying vec3 vAt;
  uniform vec3 uEye, uRight, uUp, uAccent, uWallTone; uniform vec2 uRes; uniform float uPix, uTime, uAir, uWallPix, uMurk, uSeed;
  uniform vec4 uLump;     // 유리 덩어리: 한가운데의 높이, 두께의 절반, 서로 들러붙는 폭, 번져 나간 거리
  uniform vec4 uLook;     // 서리, 글과 아이콘, 물결의 높이, 유리 전체가 보이는 정도
  uniform vec4 uRing;     // 고리 물결: 자리, 반지름, 높이
  uniform vec4 uTide;     // 밀려오는 버건디: 카메라의 자리, 바깥세상이 물든 정도, 물이 물든 정도 (-1이면 어디도, 1이면 모두)
  uniform sampler2D uWall, uThumb; uniform vec4 uWallAt; uniform mat3 uFar;
  ${FEED}
  const float IOR = 1.45, D = ${LID}., LENS = ${(LID * (1 - 1 / 1.45) * 1.7).toFixed(1)};
  const vec2 HALF = vec2(${WIDE / 2}, ${TALL / 2}.);

  float hash() { return fract(52.9829189 * fract(dot(gl_FragCoord.xy + uSeed, vec2(.06711056, .00583715)))); }
  float fall(float a, float b, float x) { return 1. - smoothstep(a, b, x); }
  vec3 srgb(vec3 c) { return mix(1.055 * pow(max(c, 0.), vec3(1. / 2.4)) - .055, c * 12.92, vec3(lessThanEqual(c, vec3(.0031308)))); }
  vec3 linear(vec3 c) { return mix(pow((c + .055) / 1.055, vec3(2.4)), c / 12.92, vec3(lessThanEqual(c, vec3(.04045)))); }

  /* ---------- 물결 ----------
     높이와 두 방향의 기울기. f는 이 자리에서 화소 하나가 덮는 너비이고, 그보다 잔 물결은 뭉개져 사라집니다 */
  vec3 waves(vec2 p, float f) {
    vec3 s = vec3(0.); float q, m; f *= f * .5;
    ${sines((x, y, h, w, o, k) => `q = ${x} * p.x + ${y} * p.y + uTime * ${w} + ${o}; m = ${h} * exp(-f * ${(k * k).toFixed(6)}); s += m * vec3(sin(q), vec2(${x}, ${y}) * cos(q));`)}
    s *= uLook.z;
    if (uRing.w > 0.) { vec2 v = p - uRing.xy; float r = length(v) + .01; q = (r - uRing.z) / 30.; m = uRing.w * exp(-q * q); s += m * vec3(cos(q * 3.), v / r * (-2. * q * cos(q * 3.) - 3. * sin(q * 3.)) / 30.); }
    return s;
  }
  /* 화소 하나 안에서 수면의 기울기가 흩어지는 정도. 그만큼 비친 것도 흐려집니다 */
  float fray(float f) { return .107 * uLook.z * (1. - exp(-.13 * f)); }
  /* 물결이 렌즈처럼 모은 빛. 고른 빛이면 1입니다 */
  float net(vec2 p, float sharp) {
    vec3 h = vec3(0.); float q;
    ${sines((x, y, h, w, o) => `q = ${x} * p.x + ${y} * p.y + uTime * ${w} + ${o}; h -= ${h} * sin(q) * vec3(${x} * ${x}, ${y} * ${y}, ${x} * ${y});`)}
    h *= LENS * uLook.z;
    return 1. / (abs((1. + h.x) * (1. + h.y) - h.z * h.z) + sharp);
  }
  /* 바닥에 맺힌 그물. 빛이 휘어 닿은 자리에서 수면의 어디를 지나왔는지 거꾸로 짚어 갑니다 */
  float web(vec2 q) { vec2 p = q - LENS * waves(q, 0.).yz; return net(q - LENS * waves(p, 0.).yz, .09); }

  /* ---------- 유리의 바깥 선 ----------
     (선까지의 거리, 그 거리가 늘어나는 방향). 안쪽이 음수입니다 */
  vec3 pill(vec2 p, vec2 b, float r) {
    vec2 w = abs(p) - b + r, s = vec2(p.x < 0. ? -1. : 1., p.y < 0. ? -1. : 1.), q = max(w, 0.); float g = max(w.x, w.y), l = length(q);
    return vec3((g > 0. ? l : g) - r, s * (g > 0. ? q / max(l, 1e-4) : w.x > w.y ? vec2(1., 0.) : vec2(0., 1.)));
  }
  vec3 fuse(vec3 a, vec3 b, float k) { float h = clamp(.5 + .5 * (b.x - a.x) / k, 0., 1.); return vec3(mix(b.x, a.x, h) - k * h * (1. - h), mix(b.yz, a.yz, h)); }
  vec3 foot(vec2 p) {
    vec3 e = pill(p - HALF, HALF + 1., 56.), d = e;                                     // 다 번지고 나면 화면의 모양 그대로입니다
    #if PART == 0
    if (uLump.w < 800.) d = fuse(pill(p - vec2(${MINI.x}, ${MINI.y}.), vec2(${MINI.w}, ${MINI.h}.), ${MINI.h}.), pill(p - vec2(${TABS.x}, ${TABS.y}.), vec2(${TABS.w}, ${TABS.h}.), ${TABS.h}.), uLump.z);
    if (uLump.w > 0. && uLump.w < 800.) {
      d.x -= uLump.w * (1. + .07 * sin(p.x * .021 + uTime * .5 + 1.) + .05 * sin(p.x * .047 - uTime * .7));
      d = -fuse(-d, -e, 26. * smoothstep(0., 60., uLump.w) + .01);   // 화면 가장자리에서는 표면장력이 붙잡습니다
    }
    #endif
    return d;
  }

  /* ---------- 바깥세상 ----------
     s는 비친 것이 흩어진 각도입니다 */
  vec3 wall(vec3 d, float s) {
    vec3 q = uFar * d;
    if (q.z < .03) return uWallTone;
    vec2 at = q.xy / q.z / uWallAt.xy * .5 + .5; at.x += uWallAt.w;
    return linear(textureLod(uWall, at, max(uWallAt.z, log2(max(s * uWallPix, 1.)))).rgb);
  }
  /* 유리 겉에 비치는 조명. 노래가 나오면 물결의 높이가 1을 넘는데, 그대로 쓰면 두 경계가 뒤집혀 수면 전체가 하얗게 켜집니다 */
  float lamps(vec3 r) {
    float k = min(uLook.z, 1.);
    return smoothstep(mix(.6, .925, k), mix(1.02, .955, k), dot(r, vec3(-.33, -.58, .745))) * 2.6 + fall(.05, .16, abs(r.x + .66 - .2 * r.y)) * smoothstep(-.1, .4, r.z) * 1.6 + fall(.03, .1, abs(r.x - .8)) * smoothstep(0., .4, r.z) * 1.2;
  }
  vec3 world(vec3 d, float s) {
    vec3 c = vec3(.86 + .1 * d.z);
    if (uTide.z > 0.) c = mix(c, wall(d, s) * (1. + uAir * (.7 * smoothstep(.3, 1., d.z) + 1.1 * exp(-abs(d.z) * 9.) * smoothstep(.2, 1., -d.y))), uTide.z);     // 벽 뒤에서 동이 틉니다
    return c;
  }
  /* 버건디는 저 멀리서부터 옅게 배어 와 차츰 짙어집니다. 거리를 로그로 재므로 수평선에서 발밑까지 경계 없이 이어집니다. q가 다 물들었으면 1입니다 */
  float tide(vec2 q) {
    float far = length(q - uTide.xy) + 46. * sin(q.x * .013 + 1.) * sin(q.y * .011) + 30. * sin(q.x * .031 + q.y * .023);
    return smoothstep(0., 1., uTide.w + .17 * log2(1. + max(far, 0.) / 60.));
  }
  vec3 lamp(float k) { return mix(vec3(.94, .98, 1.), vec3(1., .46, .5), k); }
  /* 물빛: 위를 볼수록 밝습니다 */
  vec3 water(vec3 d, float k) { return mix(mix(vec3(.36, .56, .69), vec3(.9, .97, 1.), smoothstep(-.3, .45, d.z)), uWallTone * mix(.4, 1.9, smoothstep(-.3, .55, d.z)), k); }

  /* ---------- 바닥 ----------
     ground는 휴대폰의 화면 하나, field는 유리 속에서 끝없이 이어지는 바닥입니다. len만큼 날아와 d로 닿은 빛이고, fan은 그동안 빛이 흩어진 각도입니다.
     화소가 덮는 넓이를 셈해 흐린 정도를 고릅니다. a는 휴대폰 바깥이면 0입니다 */
  vec4 ground(vec2 q, float len, vec3 d, float fan) {
    float e = max(len * uPix + fan, .02), edge = pill(q - HALF, HALF, 55.).x; vec2 a = d.xy / max(length(d.xy), 1e-4);
    vec3 c = vec3(.0014);
    if (edge < e) c = mix(feed(clamp(q, vec2(0.), HALF * 2.), a * e / max(-d.z, .03), vec2(-a.y, a.x) * e), c, smoothstep(-e, e, edge));
    return vec4(c, fall(8. - e, 8. + e, edge));
  }
  /* 촘촘한 줄무늬(한 칸에 한 줄, 너비 k)를 화소의 너비 w만큼 뭉갠 밝기 */
  vec3 comb(vec3 x, float w, float k) { vec3 a = x - w * .5, b = x + w * .5; return (floor(b) * k + clamp(fract(b) - .5 + k * .5, 0., k) - floor(a) * k - clamp(fract(a) - .5 + k * .5, 0., k)) / w; }
  vec3 field(vec2 q, float len, vec3 d, float fan, float red) {
    float e = max(len * uPix + fan, .02), down = max(-d.z, .02), far = e / down; vec2 a = d.xy / max(length(d.xy), 1e-4), b = vec2(-a.y, a.x), cell = q * 3.;
    vec3 c = tile(q, a * far, b * e), grid = vec3(1.);
    if (e < .25) { // 바짝 다가가면 화면의 화소가 한 알씩, 그 속의 빨강과 초록과 파랑까지 보입니다
      vec2 w = (abs(a) / down + abs(b)) * e * 3. + .01;
      c = mix(c, tile((floor(cell) + .5) / 3., vec2(.01, 0.), vec2(0., .01)), fall(.05, .11, e));
      grid = mix(vec3(comb(cell.xxx, w.x, .88).x), comb(cell.x + vec3(1. / 3., 0., -1. / 3.), w.x, .3) * 2.93, .35) * comb(cell.yyy, w.y, .88).x * 1.29;
    }
    c = mix(c, textureLod(uFeed, vec2(.5, .55), 9.).rgb, smoothstep(50., 240., far));                          // 아주 먼 곳은 한 빛깔로 섞입니다
    if (red > 0.) { // 앱의 종이와 글이 버건디로 물듭니다. 빛깔이 있는 표지는 그대로 빛납니다
      vec3 k = c / max(uPaper, .02); float gray = fall(.04, .2, max(k.r, max(k.g, k.b)) - min(k.r, min(k.g, k.b)));
      c = mix(c, uWallTone * 1.15 * dot(k, vec3(1. / 3.)), red * max(gray, .85 * smoothstep(3., 40., far)));
    }
    return c * grid;
  }
  vec3 dapple(vec2 q, float f, float red) { return mix(vec3(1.), vec3(1., .72, .74), red) * mix(1., .5 + .42 * web(q), min(uLook.z, 1.) * .9 * fall(4., 40., f)); }

  /* ---------- 유리 밖에서 ---------- */
  float lump(vec3 p, vec3 f, out float in1) {
    in1 = f.x + uLump.y; float z = p.z - uLump.x;
    return in1 > 0. ? length(vec2(in1, z)) - uLump.y : abs(z) - uLump.y;
  }
  vec3 face(vec3 p, vec3 f, float fine) {
    float in1 = f.x + uLump.y, z = p.z - uLump.x; vec3 n = vec3(0., 0., z < 0. ? -1. : 1.);
    if (in1 > 0.) n = normalize(vec3(f.yz * in1, z));
    if (uLook.z > 0. || uRing.w > 0.) n = normalize(n - vec3(waves(p.xy, fine).yz, 0.) * fall(0., uLump.y, in1));
    return n;
  }
  /* edge: 화소 하나 안에서도 빛이 크게 꺾이는 테두리이면 1. 여러 번 부르는 함수라서 중간에 돌아가지 않습니다 (그러면 만드는 데 오래 걸립니다) */
  vec4 outside(vec3 ro, vec3 rd, out float edge) {
    float r = uLump.y, high = uLump.x + r + uLook.z * 6.5 + uRing.w, t = 0., near = 1e3, in1 = 1e3, sd = 1e3; bool hit = false, on = uLook.w > 0.; edge = 0.;
    if (ro.z > high) { on = on && rd.z < -1e-3; t = (high - ro.z) / min(rd.z, -1e-3); }
    vec3 p = ro + rd * t, f = vec3(1e3, 0., 0.), g0 = f; vec4 by = vec4(p, t);
    if (on) for (int i = 0; i < 40; i++) {
      f = foot(p.xy); sd = lump(p, f, in1);
      if (in1 < r && p.z > uLump.x) sd -= waves(p.xy, 0.).x * fall(0., r, in1);
      if (sd < near * max(t * uPix, 1e-3)) { near = sd / max(t * uPix, 1e-3); by = vec4(p, t); g0 = f; }
      if (sd < .03) { hit = true; break; }
      if (p.z < 0. || (rd.z >= 0. && p.z > high)) break;
      t += in1 < 0. ? sd / max(-rd.z, .08) * .9 : sd * .92; p = ro + rd * t;                // 평평한 데서는 수면까지 곧장 건너뜁니다
    }
    float cover = hit ? 1. : on ? clamp(.5 - .5 * near, 0., 1.) * uLook.w : 0.;
    // 유리가 화면에 드리우는 그늘과, 유리가 모아 떨어뜨린 빛
    vec4 low = vec4(0.);
    if (on && cover < 1. && rd.z < 0.) {
      vec2 q = ro.xy - rd.xy * ro.z / rd.z; float up = smoothstep(2., 30., uLump.x), soft = 3. + .42 * uLump.x;
      float s = foot(q - vec2(.2, .36) * uLump.x).x, in2 = pill(q - HALF, HALF, 55.).x;
      float dark = mix(.2 * exp(-max(s, 0.) / 7.), .4 * fall(-soft, soft, s), up), shine = mix(.55 * exp(-pow((s - 7.) / 4.5, 2.)) * smoothstep(0., 30., uLump.w), .05 * exp(-pow((s + 9.) / 8., 2.)), up);
      low = vec4(vec3(shine), dark) * fall(-1., 1., in2) * uLook.w;
    }
    if (!hit) { p = by.xyz; t = by.w; f = g0; in1 = f.x + r; }                       // 빗나간 빛은 유리에 가장 가까이 스친 자리의 빛깔을 띱니다
    float turn = t * uPix / r;                                                       // 둥근 모서리에서 화소 하나 사이에 면이 돌아가는 각도
    if (!hit && near < 1.5 && turn > .006) edge = 1.;
    if (cover > 0.) {
      float fine = t * uPix / max(-rd.z, .05), bend = in1 > 0. ? turn : 0.;
      vec3 n = face(p, f, fine); float c1 = clamp(-dot(rd, n), 0., 1.);
      // 유리 끝에서 거울처럼 비치는 띠는 화소보다 얇으므로 한 화소만큼 고르게 펴고, 조명이 닿는 위아래에서 더 또렷하게 합니다
      float rim = pow(1. - sqrt(c1 * c1 * (1. - bend) + bend), 5.), lit = abs(dot(n.xy, vec2(.42, .907))) / max(length(n.xy), 1e-3), mirror = .035 + .965 * rim * mix(1., .3 + .7 * lit * lit * lit, rim);
      if (in1 > 0. && turn > .006 && c1 < (turn > .02 ? .8 : .3)) edge = 1.;
      vec3 d = refract(rd, n, 1. / IOR), o = p, m = n; bend = (bend / max(c1, .25) + fray(fine)) * .5;
      #if PART == 0
      if (uLump.x > .5) { // 떠 있는 유리는 밑면으로 한 번 더 빠져나옵니다
        // 반대쪽 면의 바로 앞까지는 셈으로 곧장 갑니다: 둥근 모서리에서는 원을 가로지르는 길이, 평평한 데서는 두께
        float s2, k2, side = max(in1, 0.), top = o.z - uLump.x, vx = dot(d.xy, f.yz), chord = -2. * (side * vx + top * d.z) / max(vx * vx + d.z * d.z, .01); vec3 f2;
        if (side <= 0. || side + chord * vx < 0.) chord = (top + r) / max(-d.z, .05);
        o += d * chord * .92;
        for (int i = 0; i < 10; i++) { f2 = foot(o.xy); s2 = -lump(o, f2, k2); if (abs(s2) < .05 || o.z <= 0.) break; o += d * s2; }
        if (o.z > 0.) { m = face(o, f2, 0.); vec3 out1 = refract(d, -m, IOR); d = normalize(mix(d, dot(out1, out1) < .5 ? reflect(d, m) : out1, smoothstep(0., .3 * r, o.z))); if (k2 > 0.) { bend = max(bend, turn) * 2.; if (turn > .02 && m.z > -.8) edge = 1.; } }
      }
      #endif
      vec2 q = o.xy - d.xy * max(o.z, 0.) / min(d.z, -.05), away = q - (ro.xy - rd.xy * ro.z / min(rd.z, -.02));
      float down = max(o.z, 0.) / max(-d.z, .05), len = t + down, fan = (down + length(o - p)) * bend; vec4 g = ground(q, len, d, fan); vec3 col = g.rgb;
      away *= .03 * min(1., 60. / max(length(away), 1.));
      if (dot(away, away) > .003) { col.r = ground(q - away, len, d, fan).r; col.b = ground(q + away, len, d, fan).b; }      // 붉은빛은 덜, 푸른빛은 더 꺾입니다
      col = mix(world(d, bend), col, g.a * fall(-.16, -.02, d.z));
      if (uLook.z > 0.) col *= dapple(q, fine, 0.);
      #if PART == 0
      if (uLook.x > 0.) { // 한가운데는 뒤가 뿌옇게 비치는 유리입니다. 모서리로 갈수록 맑아집니다
        vec3 mist = textureLod(uFeed, vec2(q.x, q.y + uPage.y) / vec2(${WIDE}., uPage.x), 5.2).rgb;
        col = mix(col, mix(mist, uPaper, .6), uLook.x * smoothstep(.55, .97, n.z));
      }
      #endif
      col += vec3(.05, .055, .06) * smoothstep(.25, .9, 1. - n.z);                                     // 모서리는 빛을 조금 머금습니다
      vec3 to = reflect(rd, n);
      col = mix(col, vec3(.55) + lamps(to) * 3.5, mirror);
      #if PART == 0
      if (uLook.y > 0. && n.z > .3) { // 윗면에 얹힌 글과 아이콘
        float bar = step(${(TABS.y - TABS.h - 4).toFixed(1)}, p.y), y0 = mix(${(MINI.y - MINI.h - STRIP.mini[0]).toFixed(1)}, ${(TABS.y - TABS.h - STRIP.tabs[0]).toFixed(1)}, bar);
        vec2 b = vec2(p.x, p.y - y0) / vec2(${WIDE}., ${STRIP.h}.); float px = t * uPix, lod = log2(max(px * 3., .5));
        if (bar > .5) { float cap = pill(p.xy - vec2(65.3, ${TABS.y}.), vec2(40.3, 27.), 27.).x; col = mix(col, uInk, .09 * uLook.y * fall(-px, px, cap)); }
        else { vec2 a = p.xy - vec2(${THUMB.x + THUMB.w / 2}., ${THUMB.y + THUMB.w / 2}.); float art = pill(a, vec2(${THUMB.w / 2}.), 7.).x; col = mix(col, textureLod(uThumb, a / ${THUMB.w}. + .5, log2(max(px * 4., 1.))).rgb, uLook.y * fall(-px, px, art)); }
        vec2 k = textureLod(uBars, b, lod).rg; col = mix(col, mix(uInk, uAccent, k.g / max(k.r, .01)), k.r * uLook.y);
      }
      #endif
      low = mix(low, vec4(srgb(col), 1.), cover);
    }
    return low;
  }

  /* ---------- 유리 속에서 ---------- */
  vec3 inside(vec3 ro, vec3 rd) {
    vec3 p = ro, d = rd, sum = vec3(0.); float left = 1., len = 0., fan = 0., first = 3e3, red;
    for (int i = 0; i < 3; i++) {
      bool up = d.z > 0.; float t = min(up ? (D - p.z) / max(d.z, 1e-3) : p.z / max(-d.z, 1e-3), 3e3);
      if (up && t < 1200.) for (int j = 0; j < 2; j++) t = clamp((D + waves(p.xy + d.xy * t, 0.).x - p.z) / max(d.z, 1e-3), 0., 3e3);
      float clear = exp(-t * .0011) * fall(1600., 3000., t); len += t; p += d * t; red = tide(p.xy); sum += left * (1. - clear) * water(d, red); left *= clear;
      if (i == 0) first = t;
      if (left < .01) break;
      if (!up) { sum += left * field(p.xy, len, d, min(t, 500.) * fan, red) * dapple(p.xy, len * uPix / max(-d.z, .02), red); break; }
      // 수면. 얕은 각도에서는 거울이고, 가파르게 올려다보면 바깥이 비칩니다
      float f = len * uPix / max(d.z, .02), s = fray(f), k = 1.; vec3 n = normalize(vec3(-waves(p.xy, f).yz, 1.)), o = refract(d, -n, IOR);
      if (dot(o, o) > .5) { k = .035 + .965 * pow(1. - clamp(dot(o, n), 0., 1.), 5.); sum += left * (1. - k) * (world(o, s) + lamps(o) * lamp(red) * .25); }
      left *= k; d = reflect(d, n); d.z = min(d.z, -.015); fan += 2. * s;
    }
    // 물결 사이로 내려오는 빛줄기
    float far = min(first, 520.), shaft = 0., s0 = hash();
    for (int i = 0; i < 9; i++) { float at = far * (float(i) + s0) / 9.; vec3 q = ro + rd * at; shaft += max(net(q.xy + vec2(-.32, .5) * (D - q.z), .2) - .95, 0.) * exp(-(D - q.z) * .012 - at * .004); }
    return sum + shaft / 9. * lamp(tide(ro.xy + rd.xy * far * .5)) * .3 * smoothstep(20., 160., first);
  }

  /* ---------- 바다 위에서 ---------- */
  vec3 sea(vec3 ro, vec3 rd) {
    vec3 o;
    if (rd.z > -.0008) o = world(rd, 0.);
    else {
      float t = (ro.z - D) / -rd.z;
      if (t < 1500.) for (int i = 0; i < 3; i++) t = clamp((ro.z - D - waves(ro.xy + rd.xy * t, 0.).x) / -rd.z, 0., 3e3);
      vec3 p = ro + rd * t; float f = t * uPix / max(-rd.z, .01), s = fray(f);
      vec3 n = normalize(vec3(-waves(p.xy, f).yz, 1.)), r = reflect(rd, n), sky = vec3(0.); float k = .035 + .965 * pow(1. - clamp(-dot(rd, n), 0., 1.), 5.), h = hash();
      for (int i = 0; i < 4; i++) { vec3 e = r; e.z = abs(e.z + s * (float(i) + h - 2.)); sky += world(normalize(e), s * .3); }    // 먼 물결에 비친 것은 위아래로 길게 번집니다
      vec3 d = refract(rd, n, 1. / IOR); float deep = D / max(-d.z, .1); vec2 q = p.xy + d.xy * deep;
      vec3 low = mix(water(d, 1.), field(q, t + deep, d, deep * s * .35, 1.) * dapple(q, f, 1.), exp(-deep * uMurk));
      o = mix(world(normalize(vec3(rd.xy, .002)), .004), mix(low, sky * .25 + lamps(r) * uWallTone * .6, k), exp(-t * .0002));
    }
    return o;
  }

  void main() {
    vec3 rd = normalize(vAt - uEye), ro = uEye; vec4 c;
    float edge;
    #if PART == 0
      // 유리의 둥근 모서리에서는 화소 하나 안에서도 빛이 크게 꺾입니다. 그런 화소는 다섯 갈래로 나누어 보고 섞습니다
      float many = 0.; c = vec4(0.);
      for (int i = 0; i < 5; i++) {
        vec2 o = i == 0 ? vec2(0.) : i == 1 ? vec2(.125, .375) : i == 2 ? vec2(.375, -.125) : i == 3 ? vec2(-.125, -.375) : vec2(-.375, .125);
        c += outside(ro, normalize(rd + (uRight * o.x + uUp * o.y) * uPix), edge); many++;
        if (i == 0 && edge <= 0.) break;
      }
      c /= many;
    #else
      // 렌즈에 걸친 수면. 카메라가 오르내리는 동안 화면을 위아래로 훑고 지나갑니다
      vec2 at = gl_FragCoord.xy / uRes * 2. - 1.; vec3 s = waves(ro.xy + uRight.xy * at.x * 70., 0.); float line = ro.z - D + at.y * 17. - s.x * 1.5, b = line / .55;
      rd = normalize(rd + uUp * sign(line) * .5 * exp(-b * b * .5));                         // 유리에 달라붙어 말려 올라간 가장자리
      if (line < 0.) { ro.z = min(ro.z, D - 2. + min(s.x, 0.)); c = vec4(srgb(inside(ro, rd)), 1.); }
      else {
        ro.z = max(ro.z, D + 2. + max(s.x, 0.));
        #if PART == 1
          c = outside(ro, rd, edge);
        #else
          c = vec4(srgb(sea(ro, rd)), 1.);
        #endif
      }
      c = mix(c, vec4(mix(c.rgb * .45, vec3(1.), .55 * smoothstep(-.1, .5, b) * fall(.5, 1.4, b)), 1.), fall(.9, 1.5, abs(b)) * .8);
    #endif
    gl_FragColor = c;
    if (c.a > .99) gl_FragColor.rgb += (hash() - .5) / 255.;
  }`;

const [X, Y, Z] = [new T.Vector3(), new T.Vector3(), new T.Vector3()];
const [E, G] = [new T.Vector3(), new T.Vector3()];
const [M, I] = [new T.Matrix4(), new T.Matrix4()];
const [Q, R] = [new T.Quaternion(), new T.Quaternion()];
const AXIS = new T.Vector3(0, 0, 1);
/** 고개를 e만큼 들고 yaw만큼 돌려 보는 방향 */
const look = (e, yaw) => [Math.sin(yaw) * Math.cos(e), -Math.cos(yaw) * Math.cos(e), Math.sin(e)];

export class Pool {
  constructor(feed, walls) {
    this.feed = feed;
    this.walls = walls;
    this.time = 0;
    this.part = 0;
    this.on = false;
    const four = () => ({ value: new T.Vector4() });
    const three = () => ({ value: new T.Vector3() });
    this.u = {
      ...feed.u, uRes: RES, uEye: three(), uRight: three(), uUp: three(), uPix: { value: 0.001 }, uTime: { value: 0 }, uTide: four(), uAir: { value: 1 },
      uLump: four(), uLook: four(), uRing: four(), uWall: { value: null }, uWallAt: four(), uWallPix: { value: 1 }, uMurk: { value: 0 }, uSeed: { value: 0 }, uWallTone: { value: new T.Color(walls.layers[0].wall) }, uFar: { value: new T.Matrix3() }, uBoxA: three(), uBoxB: three(),
    };
    const box = new T.BoxGeometry(1, 1, 1);
    box.attributes.position.array.forEach((v, i, a) => { a[i] = v + 0.5; });
    /* 셰이더는 셋으로 나눕니다: 떠서 녹는 막대, 수면을 뚫고 들어가 잠수, 바다 위. 하나로 두면 만드는 데에만 세 배가 넘게 걸립니다 */
    this.looks = [0, 1, 2].map((part) => new T.ShaderMaterial({ defines: { PART: part }, uniforms: this.u, vertexShader: VERT, fragmentShader: FRAG, side: T.BackSide, depthTest: !part, depthWrite: false, transparent: true, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor }));
    this.mesh = new T.Mesh(box, this.looks[0]);
    Object.assign(this.mesh, { matrixAutoUpdate: false, matrixWorldAutoUpdate: false, frustumCulled: false, renderOrder: 6, visible: false });
    this.mesh.matrix = this.mesh.matrixWorld;
    this.pt = new T.Matrix4().set(PT, 0, 0, SCREEN.x, 0, -PT, 0, SCREEN.y, 0, 0, PT, SCREEN.z, 0, 0, 0, 1);
    // 벽을 정면으로 볼 때의 오른쪽, 위, 앞
    this.u.uFar.value.set(1, 0, 0, 0, Math.sin(TILT * RAD), Math.cos(TILT * RAD), ...look(TILT * RAD, 0));
  }
  at(matrix) { this.mesh.matrixWorld.multiplyMatrices(matrix, this.pt); }
  /** 0 유리 밖, 1 수면과 유리 속, 2 유리 속과 바다 위 */
  wear(part) { this.part = part; this.mesh.material = this.looks[part]; }
  /** 벽을 그림 한 장에 담아 둡니다. 창의 크기가 바뀌면 다시 */
  paint(gl, w, h) {
    const k = Math.min(1.5, 2048 / w);
    if (this.shot) this.shot.dispose();
    this.shot = new T.WebGLRenderTarget(Math.round(w * k), Math.round(h * k), { samples: 4, depthBuffer: false, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter });
    this.walls.picture(gl, this.shot, 1);
    const tan = Math.tan((BASE / 2) * RAD);
    this.u.uWall.value = this.shot.texture;
    this.u.uWallAt.value.set((tan * w) / h, tan, 0, 0);
    this.u.uWallPix.value = this.shot.height / (2 * tan);
  }
  /** rest: 앱이 켜져 막대가 보이는 정도, drift: 벽의 글자가 옆으로 밀린 만큼 (화면 너비에 견준 비율) */
  set(u, { rest = 1, calm = false, dt = 0, beat = 0, drift = 0 } = {}) {
    const s = (a, b) => (calm && b > 0.5 ? 0 : span(u, a, b));
    this.time += calm ? 0 : dt * (1 + 0.8 * beat);
    const lift = smoother(s(-0.42, 0.14));
    const flood = 900 * s(0.98, 1.84) ** 1.7;
    const r = lerp(lerp(5, 9, lift), LID, smooth(flood / 190));
    const v = this.u;
    v.uTime.value = this.time;
    v.uSeed.value = calm ? 0 : (v.uSeed.value + 5.588238) % 64;                            // 빛줄기의 자글거림은 프레임마다 자리를 옮겨 눈에 띄지 않게 합니다
    v.uLump.value.set(lerp(lerp(5.6, 40, lift), 0, smooth(s(0.82, 1.2))), r, lerp(0.01, 60, smooth(s(0.8, 1.2))), flood);
    v.uLook.value.set(lerp(0.97, 0.88, lift) * (1 - smooth(s(0.84, 1.1))), rest * (1 - smooth(s(0.84, 1.12))), smooth(s(1.02, 1.7)) * (1 + 0.35 * beat) * lerp(1, 0.3, smooth(s(3.55, 4.0))), rest);
    v.uTide.value.z = smooth(s(2.75, 3.45));
    v.uTide.value.w = lerp(-1, 1, s(2.6, 3.5));
    v.uAir.value = 1 - smooth(s(3.8, END));
    v.uMurk.value = lerp(0.004, 0.024, smooth(s(3.6, 3.95)));                                // 떠오를수록 바다가 깊어 보입니다
    this.wear(calm || u <= 2.05 ? 0 : u <= 2.55 ? 1 : 2);
    v.uWallAt.value.w = -drift;
    // 카메라가 잠기는 자리와 떠오르는 자리에서 물결이 둥글게 퍼집니다
    v.uRing.value.w = 0;
    for (const [a, b, x, y] of RINGS) { const k = s(a, b); if (k > 0 && k < 1) v.uRing.value.set(x, y, 20 + 480 * k, 7.5 * (1 - k) ** 2 * smooth(k / 0.06)); }
    this.on = rest > 0 && u < END;
    this.mesh.visible = this.on;
    this.deep = !calm && u > DEEP[0] && u < DEEP[1];
    this.dark = v.uTide.value.w > 0.25;
  }
  /** 카메라를 지금 보는 자리에서 유리 위로 끌어와, 잠수하고, 벽 앞까지 데려갑니다 */
  view(stage, u) {
    const k = smoother(span(u, 1.0, 2.12));
    if (k <= 0 || u >= END) return;
    const [x, y, z, e, fov, yaw, roll] = course(PATH, u, [3]);
    const m = this.mesh.matrixWorld;
    const asp = stage.w / stage.h;
    // 세로로 긴 화면에서는 좌우가 답답하지 않게 더 넓게 봅니다. 벽 앞에 서면 무대의 화각으로 돌아옵니다
    const open = Math.tan((fov / 2) * RAD) * (asp < 1 ? lerp(Math.min(1.4, asp ** -0.5), 1, smooth(span(u, 3.8, END))) : 1);
    const f = look(e * RAD, yaw * RAD);
    // 보는 방향이 화면에 닿는 곳. 나란히 볼 때는 멀리 한 점을 잡습니다
    const far = clamp(z / Math.max(1e-3, -f[2]), 60, 420);
    E.set(x, y, z).applyMatrix4(m);
    G.set(x + f[0] * far, y + f[1] * far, z + f[2] * far).applyMatrix4(m);
    Z.subVectors(E, G);
    const dist = Z.length();
    Z.divideScalar(dist);
    Y.set(Math.sin(yaw * RAD) * -Math.sin(e * RAD), Math.cos(yaw * RAD) * Math.sin(e * RAD), Math.cos(e * RAD)).transformDirection(m);
    X.crossVectors(Y, Z).normalize();
    Y.crossVectors(Z, X);
    Q.setFromRotationMatrix(M.makeBasis(X, Y, Z));
    if (roll) Q.multiply(R.setFromAxisAngle(AXIS, roll * RAD));
    stage.rush(k, G, Q, dist * 2 * open * asp, (2 * Math.atan(open)) / RAD);
    stage.view.near = clamp(dist * 0.02, 0.0004, 0.02);
  }
  /** 카메라를 유리의 자리에서 본 값으로 옮겨 적습니다 */
  aim(stage) {
    if (!this.on) return;
    const { cam } = stage;
    const v = this.u;
    I.copy(this.mesh.matrixWorld).invert();
    const eye = v.uEye.value.copy(cam.position).applyMatrix4(I);
    v.uPix.value = (2 * Math.tan((cam.fov / 2) * RAD)) / RES.value.y;
    v.uRight.value.set(1, 0, 0).applyQuaternion(cam.quaternion).transformDirection(I);
    v.uUp.value.set(0, 1, 0).applyQuaternion(cam.quaternion).transformDirection(I);
    [v.uTide.value.x, v.uTide.value.y] = [eye.x, eye.y];
    v.uWallAt.value.z = Math.log2(Math.max(1, v.uPix.value * v.uWallPix.value));
    if (this.part) { v.uBoxA.value.copy(eye).addScalar(-900); v.uBoxB.value.copy(eye).addScalar(900); } else { v.uBoxA.value.set(-60, -70, 0.6); v.uBoxB.value.set(435, 890, 150); }
  }
}
