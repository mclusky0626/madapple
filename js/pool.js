/* =====================================================================
   유리 한 장 차이. 재생 막대와 탭 막대의 유리가 화면에서 떨어져 나와 녹고, 화면을 덮은 액체 유리 속으로 카메라가 잠수합니다.
   바닥에서는 앨범 표지가 빛나고, 머리 위의 수면은 그 표지를 거울처럼 되비춥니다. 다시 떠오르면 버건디로 칠한 벽 앞입니다.

     const pool = new Pool(feed, walls);
     stage.scene.add(pool.mesh);
     pool.set(u, { rest, calm, dt });     u: 장면이 시작되고 화면 높이의 몇 배만큼 넘겼는지. 0 – END. rest: 막대가 앱에 붙어 보이는 정도 (0 – 1)
     pool.at(matrix);                     유리가 놓인 휴대폰의 자리
     pool.view(stage, u);                 카메라를 옮깁니다
     pool.aim(stage);                     카메라가 정해진 뒤에
     pool.deep                            카메라가 유리 속이거나 버건디 벽 앞이라 휴대폰과 벽을 그릴 필요가 없는지

   길이는 모두 pt이고, 화면의 왼쪽 위가 (0, 0, 0), z는 화면에서 떨어진 높이입니다. 유리도 물결도 도형 없이 식으로 셈합니다.
   유리에 들어온 빛과 나가는 빛이 진짜 유리(굴절률 1.45)만큼 꺾이고, 얕은 각도로 올려다본 수면은 빛을 모두 되비춥니다(전반사).
   바닥에 어른거리는 그물 무늬는 물결이 볼록렌즈처럼 모은 빛입니다. 물결을 두 번 미분하면 곧바로 나옵니다.
   ===================================================================== */
import { T, RAD, clamp, course, lerp, smooth, smoother, span } from './stage.js';
import { SCREEN, RES } from './fleet.js';
import { FEED, MINI, TABS, STRIP, THUMB, WIDE, TALL } from './feed.js';

export const END = 3.95;
const PT = SCREEN.w / WIDE;                    // 1pt의 길이 (m)
const DEEP = 84;                               // 화면을 덮은 유리의 깊이 (pt). 15mm입니다
const BASE = 22;                               // 무대의 화각
const TILT = 9.5;                              // 버건디 벽의 한가운데를 올려다보는 각도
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
  [1.6, 187, 965, 300, -43, 46, 0, 0],
  [2.05, 180, 880, 176, -34, 54, 3, 2],
  [2.3, 176, 762, 80, -21, 58, 2, 3],
  [2.55, 180, 640, 45, -5, 60, 0, -2],
  [2.95, 196, 480, 42, 0, 60, -3, -3],
  [3.2, 192, 380, 60, 2, 57, -1, 0],
  [3.42, 187, 290, 97, 1, 52, 0, 0],
  [3.7, 187, 130, 112, 4, 36, 0, 0],
  [END, 187, -40, 118, TILT, BASE, 0, 0],
];

const VERT = `
  uniform vec3 uBoxA, uBoxB; varying vec3 vAt;
  void main() { vAt = mix(uBoxA, uBoxB, position); gl_Position = projectionMatrix * modelViewMatrix * vec4(vAt, 1.); }`;

const FRAG = `
  varying vec3 vAt;
  uniform vec3 uEye, uPortX, uPortY, uAccent; uniform vec2 uRes; uniform float uPix, uTime, uDusk, uAir, uSolid, uDive;
  uniform vec4 uLump;     // 유리 덩어리: 한가운데의 높이, 두께의 절반, 서로 들러붙는 폭, 번져 나간 거리
  uniform vec4 uLook;     // 서리, 글과 아이콘, 물결의 높이, 유리 전체가 보이는 정도
  uniform vec4 uRing;     // 고리 물결: 자리, 반지름, 높이
  uniform sampler2D uWall, uThumb; uniform vec4 uWallAt; uniform vec3 uWallTone; uniform mat3 uFar;
  ${FEED}
  const float IOR = 1.45, D = ${DEEP}.;
  const vec2 HALF = vec2(${WIDE / 2}, ${TALL / 2}.);

  float hash() { return fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))); }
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
  /* 물결이 렌즈처럼 모은 빛. 고른 빛이면 1입니다 */
  float net(vec2 p) {
    vec3 h = vec3(0.); float q;
    ${sines((x, y, h, w, o) => `q = ${x} * p.x + ${y} * p.y + uTime * ${w} + ${o}; h -= ${h} * sin(q) * vec3(${x} * ${x}, ${y} * ${y}, ${x} * ${y});`)}
    h *= ${(DEEP * (1 - 1 / 1.45) * 1.25).toFixed(2)} * uLook.z;
    return 1. / (abs((1. - h.x) * (1. - h.y) - h.z * h.z) + .16);
  }

  /* ---------- 유리의 바깥 선 ----------
     (선까지의 거리, 그 거리가 늘어나는 방향). 안쪽이 음수입니다 */
  vec3 pill(vec2 p, vec2 b, float r) {
    vec2 w = abs(p) - b + r, s = vec2(p.x < 0. ? -1. : 1., p.y < 0. ? -1. : 1.), q = max(w, 0.); float g = max(w.x, w.y), l = length(q);
    return vec3((g > 0. ? l : g) - r, s * (g > 0. ? q / max(l, 1e-4) : w.x > w.y ? vec2(1., 0.) : vec2(0., 1.)));
  }
  vec3 fuse(vec3 a, vec3 b, float k) { float h = clamp(.5 + .5 * (b.x - a.x) / k, 0., 1.); return vec3(mix(b.x, a.x, h) - k * h * (1. - h), mix(b.yz, a.yz, h)); }
  vec3 foot(vec2 p) {
    vec3 d = fuse(pill(p - vec2(${MINI.x}, ${MINI.y}.), vec2(${MINI.w}, ${MINI.h}.), ${MINI.h}.), pill(p - vec2(${TABS.x}, ${TABS.y}.), vec2(${TABS.w}, ${TABS.h}.), ${TABS.h}.), uLump.z);
    if (uLump.w > 0.) {
      d.x -= uLump.w * (1. + .07 * sin(p.x * .021 + uTime * .5 + 1.) + .05 * sin(p.x * .047 - uTime * .7));
      vec3 e = pill(p - HALF, HALF + 1., 56.); d = fuse(vec3(-d.x, -d.yz), vec3(-e.x, -e.yz), 26. * smoothstep(0., 60., uLump.w) + .01); d = -d;   // 화면 가장자리에서는 표면장력이 붙잡습니다
    }
    return d;
  }

  /* ---------- 바깥세상 ---------- */
  vec3 wall(vec3 d, float blur) {
    vec3 q = uFar * d;
    if (q.z < .03) return uWallTone;
    vec2 at = q.xy / q.z / uWallAt.xy * .5 + .5; at.x += uWallAt.w;
    vec2 in01 = smoothstep(vec2(-.02), vec2(.0), at) * smoothstep(vec2(1.02), vec2(1.), at);
    return mix(uWallTone, linear(textureLod(uWall, at, uWallAt.z + blur).rgb), in01.x * in01.y);
  }
  /* 유리 겉에 비치는 조명 */
  float lamps(vec3 r) {
    return smoothstep(.82, .97, dot(r, vec3(-.33, -.58, .745))) * 2.6 + smoothstep(.16, .05, abs(r.x + .66 - .2 * r.y)) * smoothstep(-.1, .4, r.z) * 1.6 + smoothstep(.1, .03, abs(r.x - .8)) * smoothstep(0., .4, r.z) * 1.2;
  }
  vec3 world(vec3 d, float blur) {
    vec3 c = vec3(.0);
    if (uDusk < 1.) c = vec3(.88) + .12 * d.z;
    if (uDusk > 0.) c = mix(c, wall(d, blur) * (1. + uAir * (.55 * smoothstep(.45, 1., d.z) - .35 * smoothstep(.0, -.4, d.z))), uDusk);
    return c;
  }

  /* ---------- 바닥: 앱이 켜진 화면 ----------
     len만큼 날아와 d로 닿은 빛. 화소가 덮는 넓이를 셈해 흐린 정도를 고릅니다. a는 휴대폰 바깥이면 0입니다 */
  vec4 ground(vec2 q, float len, vec3 d) {
    float e = max(len * uPix, .02), edge = pill(q - HALF, HALF, 55.).x; vec2 a = d.xy / max(length(d.xy), 1e-4);
    vec3 c = vec3(.0014);
    if (edge < e) c = mix(feed(clamp(q, vec2(0.), HALF * 2.), a * e / max(-d.z, .03), vec2(-a.y, a.x) * e), c, smoothstep(-e, e, edge));
    return vec4(c, 1. - smoothstep(8. - e, 8. + e, edge));
  }

  /* ---------- 유리 밖에서 ---------- */
  float lump(vec3 p, vec3 f, out float in1) {
    in1 = f.x + uLump.y; float z = p.z - uLump.x;
    return in1 > 0. ? length(vec2(in1, z)) - uLump.y : abs(z) - uLump.y;
  }
  vec3 face(vec3 p, vec3 f, float fine) {
    float in1 = f.x + uLump.y, z = p.z - uLump.x; vec3 n = vec3(0., 0., z < 0. ? -1. : 1.);
    if (in1 > 0.) n = normalize(vec3(f.yz * in1, z));
    if (uLook.z > 0. || uRing.w > 0.) n = normalize(n - vec3(waves(p.xy, fine).yz, 0.) * smoothstep(uLump.y, 0., in1));
    return n;
  }
  vec4 outside(vec3 ro, vec3 rd) {
    float r = uLump.y, high = uLump.x + r + uLook.z * 6.5 + uRing.w, t = 0., near = 1e3, in1 = 1e3, sd = 1e3; bool hit = false;
    vec4 none = uSolid > 0. ? vec4(srgb(world(rd, 0.)), 1.) : vec4(0.);
    if (ro.z > high) { if (rd.z > -1e-3) return none; t = (high - ro.z) / rd.z; }
    vec3 p = ro + rd * t, f = vec3(1e3, 0., 0.);
    if (uLook.w > 0.) for (int i = 0; i < 36; i++) {
      f = foot(p.xy); sd = lump(p, f, in1);
      if (in1 < r && p.z > uLump.x) sd -= waves(p.xy, 0.).x * smoothstep(r, 0., in1);
      near = min(near, sd / max(t * uPix, 1e-3));
      if (sd < .03) { hit = true; break; }
      if (p.z < 0. || (rd.z >= 0. && p.z > high) || f.x > 900.) break;
      t += in1 < 0. ? sd / max(-rd.z, .08) * .9 : sd * .92; p = ro + rd * t;                // 평평한 데서는 수면까지 곧장 건너뜁니다
    }
    float cover = hit ? 1. : clamp(.5 - .5 * near, 0., 1.) * uLook.w;
    // 유리가 화면에 드리우는 그늘과, 유리가 모아 떨어뜨린 빛
    vec4 low = none;
    if (cover < 1. && rd.z < 0.) {
      vec2 q = ro.xy - rd.xy * ro.z / rd.z; float up = smoothstep(2., 30., uLump.x), soft = 3. + .26 * uLump.x;
      float s = foot(q - vec2(.1, .3) * uLump.x).x, in2 = pill(q - HALF, HALF, 55.).x;
      float dark = mix(.2 * exp(-max(s, 0.) / 7.), .3 * smoothstep(soft, -soft, s), up), shine = mix(.55 * exp(-pow((s - 7.) / 4.5, 2.)) * smoothstep(0., 30., uLump.w), .34 * exp(-pow((s + 3. + .06 * uLump.x) / (1.6 + .035 * uLump.x), 2.)), up);
      low = mix(none, vec4(none.rgb * (1. - dark) + shine, max(dark, none.a)), smoothstep(1., -1., in2) * uLook.w);
      if (uSolid > 0. && in2 < 9.) { vec4 g = ground(q, ro.z / -rd.z, rd); low = vec4(mix(none.rgb, srgb(g.rgb), g.a), 1.); }
    }
    if (cover <= 0.) return low;

    vec3 n = face(p, f, t * uPix / max(-rd.z, .05)); float c1 = clamp(-dot(rd, n), 0., 1.), rim = pow(1. - c1, 5.), mirror = .035 + .965 * rim;
    vec3 d = refract(rd, n, 1. / IOR), o = p, m = n;
    if (uLump.x > .5) { // 떠 있는 유리는 밑면으로 한 번 더 빠져나옵니다
      o += d * .3; float s2, k2; vec3 f2;
      for (int i = 0; i < 9; i++) { f2 = foot(o.xy); s2 = -lump(o, f2, k2); if (s2 < .05 || o.z <= 0.) break; o += d * s2; }
      if (o.z > 0.) { m = face(o, f2, 0.); vec3 out1 = refract(d, -m, IOR); d = dot(out1, out1) < .5 ? reflect(d, m) : out1; }
    }
    float in2 = max(d.z, -1.); vec2 q0 = ro.xy - rd.xy * ro.z / min(rd.z, -.02), q = o.xy - d.xy * max(o.z, 0.) / min(d.z, -.05), away = q - q0;
    float len = t + max(o.z, 0.) / max(-d.z, .05); vec4 g = ground(q, len, d); vec3 col = g.rgb;
    if (dot(away, away) > 3.) { col.r = ground(q - away * .045, len, d).r; col.b = ground(q + away * .045, len, d).b; }      // 붉은빛은 덜, 푸른빛은 더 꺾입니다
    vec3 air = world(d, 1.); col = mix(air, col, g.a * smoothstep(-.02, -.16, d.z));
    if (uLook.z > 0.) { float k = net(q); col = col * mix(1., .5 + .5 * k, .75 * uLook.z) + max(k - 1., 0.) * mix(vec3(.045), uWallTone * .35, uDusk) * uLook.z; }
    if (uLook.x > 0.) { // 앱에 붙어 있을 때는 뒤가 뿌옇게 비치는 유리입니다
      vec3 mist = textureLod(uFeed, vec2(p.x, p.y + uPage.y) / vec2(${WIDE}., uPage.x), 5.2).rgb;
      col = mix(col, mix(mist, uPaper, .62) , uLook.x * smoothstep(1.02, .35, 1. - n.z + .0) * .9);
    }
    col += vec3(.05, .055, .06) * smoothstep(.25, .9, 1. - n.z) * (1. - uDusk);                       // 모서리는 빛을 조금 머금습니다
    vec3 to = reflect(rd, n); float lit = lamps(to);
    vec3 shell = uDusk > 0. ? mix(vec3(.55) + lit * 3.5, world(to, 1.2) + lit * .8 * uWallTone, uDusk) : vec3(.55) + lit * 3.5;
    col = mix(col, shell, mirror);
    if (uLook.y > 0. && n.z > .3) { // 윗면에 얹힌 글과 아이콘
      float bar = step(${(TABS.y - TABS.h - 4).toFixed(1)}, p.y), y0 = mix(${(MINI.y - MINI.h - STRIP.mini[0]).toFixed(1)}, ${(TABS.y - TABS.h - STRIP.tabs[0]).toFixed(1)}, bar);
      vec2 b = vec2(p.x, p.y - y0) / vec2(${WIDE}., ${STRIP.h}.); float px = t * uPix, lod = log2(max(px * 3., .5));
      if (bar > .5) { float cap = pill(p.xy - vec2(65.3, ${TABS.y}.), vec2(40.3, 27.), 27.).x; col = mix(col, uInk, .09 * uLook.y * (1. - smoothstep(-px, px, cap))); }
      else { vec2 a = p.xy - vec2(${THUMB.x + THUMB.w / 2}., ${THUMB.y + THUMB.w / 2}.); float art = pill(a, vec2(${THUMB.w / 2}.), 7.).x; col = mix(col, textureLod(uThumb, a / ${THUMB.w}. + .5, log2(max(px * 4., 1.))).rgb, uLook.y * (1. - smoothstep(-px, px, art))); }
      vec2 k = textureLod(uBars, b, lod).rg; col = mix(col, mix(uInk, uAccent, k.g / max(k.r, .01)), k.r * uLook.y);
    }
    return mix(low, vec4(srgb(col), 1.), cover);
  }

  /* ---------- 유리 속에서 ---------- */
  vec3 inside(vec3 ro, vec3 rd) {
    vec3 p = ro, d = rd, sum = vec3(0.), lamp = mix(vec3(1.), vec3(1., .42, .47), uDusk); float left = 1., len = 0., first = 0.;
    for (int i = 0; i < 4; i++) {
      float tf = d.z < -1e-4 ? -p.z / d.z : 1e5, tc = d.z > 1e-4 ? (D - p.z) / d.z : 1e5;
      vec2 w = vec2(d.x > 0. ? HALF.x * 2. - p.x : -p.x, d.y > 0. ? HALF.y * 2. - p.y : -p.y) / (abs(d.xy) + 1e-5) * sign(d.xy); float ts = max(min(w.x, w.y), 0.);
      if (tf < min(tc, ts)) { // 바닥
        vec2 q = p.xy + d.xy * tf; len += tf; if (i == 0) first = tf;
        vec4 g = ground(q, len, d); float k = net(q);
        sum += left * (g.rgb * (.5 + .5 * k) + max(k - 1.1, 0.) * lamp * .05); left = 0.; break;
      }
      if (tc < ts) { // 수면. 얕은 각도에서는 거울이고, 가파르게 올려다보면 바깥이 비칩니다
        for (int j = 0; j < 3; j++) tc = clamp((D + waves(p.xy + d.xy * tc, 0.).x - p.z) / d.z, 0., ts);
        len += tc; if (i == 0) first = tc;
        p += d * tc; vec3 n = normalize(vec3(-waves(p.xy, len * uPix / max(d.z, .05)).yz, 1.)); vec3 o = refract(d, -n, IOR);
        float k = 1.; if (dot(o, o) > .5) { float c = clamp(dot(o, n), 0., 1.); k = .035 + .965 * pow(1. - c, 5.); sum += left * (1. - k) * (world(o, 1.) + lamps(o) * lamp * .25); }
        left *= k; if (left < .02) break;
        d = reflect(d, n); d.z = min(d.z, -.012); p.z = min(p.z, D) - .01;
      } else { // 화면의 가장자리. 둥글게 말린 옆면으로 바깥의 빛이 들어옵니다
        vec3 e = p + d * ts; float s = clamp(e.z / D, 0., 1.); vec2 side = w.x < w.y ? vec2(sign(d.x), 0.) : vec2(0., sign(d.y));
        len += ts; if (i == 0) first = ts;
        vec3 n = normalize(vec3(side * sqrt(1. - s * s), s) - vec3(waves(e.xy, len * uPix * 3.).yz, 0.) * 1.5), o = refract(d, -n, IOR);
        vec3 c = dot(o, o) > .5 ? world(o, 1.) * mix(1.35, 1.7, s) : textureLod(uFeed, vec2(e.x, e.y + uPage.y) / vec2(${WIDE}., uPage.x), 6.).rgb * .8;
        sum += left * c; left = 0.; break;
      }
    }
    // 물속의 뿌연 빛: 바닥의 표지가 물을 물들이고, 물결 사이로 빛줄기가 내려옵니다
    float far = min(first, 520.), veil = 1. - exp(-first * .00155), shaft = 0., s0 = hash();
    for (int i = 0; i < 9; i++) { vec3 q = ro + rd * far * (float(i) + s0) / 9.; float k = net(q.xy + vec2(-.32, .5) * (D - q.z)); shaft += max(k - .95, 0.) * exp(-(D - q.z) * .012) * exp(-far * (float(i) + s0) / 9. * .004); }
    vec2 mid = ro.xy + rd.xy * min(first * .6, 260.);
    vec3 glow = textureLod(uFeed, vec2(clamp(mid.x, 30., 345.), mid.y + uPage.y) / vec2(${WIDE}., uPage.x), 6.6).rgb;
    vec3 water = glow * .42 + lamp * mix(.2, .1, uDusk);
    return mix(sum, water, veil) + shaft / 9. * lamp * .36 * smoothstep(20., 160., first);
  }

  void main() {
    vec2 at = gl_FragCoord.xy / uRes * 2. - 1.; vec3 rd = normalize(vAt - uEye), ro = uEye + uPortX * at.x + uPortY * at.y;
    vec4 c;
    if (uDive > 0.) {
      // 렌즈의 앞 유리에도 크기가 있어서, 물에 잠길 때는 아래쪽 화소부터 차례로 잠깁니다
      float up = ro.z - D - waves(ro.xy, 0.).x, wet = step(foot(ro.xy).x, 0.);
      if (up < 0. && wet > .5) c = vec4(srgb(inside(ro, rd)), 1.); else c = outside(ro, rd);
      float line = exp(-pow(up / (.35 * length(uPortY)), 2.)) * wet * uDive;
      c.rgb = mix(c.rgb, c.rgb * .55 + vec3(.5), line * .5 * smoothstep(-1., .6, up / (.35 * length(uPortY))));
    } else c = outside(ro, rd);
    gl_FragColor = c;
    if (c.a > .99) gl_FragColor.rgb += (hash() - .5) / 255.;
  }`;

const [X, Y, Z] = [new T.Vector3(), new T.Vector3(), new T.Vector3()];
const [E, G] = [new T.Vector3(), new T.Vector3()];
const [M, I] = [new T.Matrix4(), new T.Matrix4()];
const Q = new T.Quaternion();
const UP = (e, yaw) => [Math.sin(yaw) * Math.cos(e), -Math.cos(yaw) * Math.cos(e), Math.sin(e)];

export class Pool {
  constructor(feed, walls) {
    this.feed = feed;
    this.walls = walls;
    this.time = 0;
    this.on = false;
    const four = () => ({ value: new T.Vector4() });
    const three = () => ({ value: new T.Vector3() });
    this.u = {
      ...feed.u, uRes: RES, uEye: three(), uPortX: three(), uPortY: three(), uPix: { value: 0.001 }, uTime: { value: 0 }, uDusk: { value: 0 }, uAir: { value: 1 }, uSolid: { value: 0 }, uDive: { value: 0 },
      uLump: four(), uLook: four(), uRing: four(), uWall: { value: null }, uWallAt: four(), uWallTone: { value: new T.Color(walls.layers[0].wall) }, uFar: { value: new T.Matrix3() }, uBoxA: three(), uBoxB: three(),
    };
    const box = new T.BoxGeometry(1, 1, 1);
    box.attributes.position.array.forEach((v, i, a) => { a[i] = v + 0.5; });
    this.mesh = new T.Mesh(box, new T.ShaderMaterial({ uniforms: this.u, vertexShader: VERT, fragmentShader: FRAG, side: T.BackSide, depthWrite: false, transparent: true, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor }));
    Object.assign(this.mesh, { matrixAutoUpdate: false, matrixWorldAutoUpdate: false, frustumCulled: false, renderOrder: 6, visible: false });
    this.mesh.matrix = this.mesh.matrixWorld;
    this.pt = new T.Matrix4().set(PT, 0, 0, SCREEN.x, 0, -PT, 0, SCREEN.y, 0, 0, PT, SCREEN.z, 0, 0, 0, 1);
    // 벽을 정면으로 볼 때의 오른쪽, 위, 앞
    const [f, up] = [UP(TILT * RAD, 0), [0, Math.sin(TILT * RAD), Math.cos(TILT * RAD)]];
    this.u.uFar.value.set(1, 0, 0, ...up, ...f);
  }
  at(matrix) { this.mesh.matrixWorld.multiplyMatrices(matrix, this.pt); }
  /** 버건디 벽을 그림 한 장에 담아 둡니다. 창의 크기가 바뀌면 다시 */
  paint(gl, w, h) {
    const k = Math.min(1.5, 2048 / w);
    if (this.shot) this.shot.dispose();
    this.shot = new T.WebGLRenderTarget(Math.round(w * k), Math.round(h * k), { samples: 4, depthBuffer: false, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter });
    this.walls.picture(gl, this.shot, 1);
    this.u.uWall.value = this.shot.texture;
    const tan = Math.tan((BASE / 2) * RAD);
    this.u.uWallAt.value.set((tan * w) / h, tan, 0, 0);
  }
  /** rest: 앱이 켜져 막대가 보이는 정도, drift: 벽의 글자가 옆으로 밀린 만큼 (화면 너비에 견준 비율) */
  set(u, { rest = 1, calm = false, dt = 0, beat = 0, drift = 0 } = {}) {
    const s = (a, b) => span(u, a, b);
    this.time += calm ? 0 : dt * (1 + 0.8 * beat);
    const lift = smoother(s(-0.42, 0.14));
    const sink = smooth(s(0.82, 1.2));
    const flood = calm ? 0 : 900 * s(0.98, 1.95) ** 1.7;
    const r = lerp(lerp(5, 9.5, lift), DEEP, smooth(flood / 190));
    const v = this.u;
    v.uTime.value = this.time;
    v.uLump.value.set(lerp(lerp(5.6, 104, lift), 0, calm ? 0 : sink), r, lerp(0.01, 60, calm ? 0 : smooth(s(0.8, 1.2))), flood);
    v.uLook.value.set(0.92 * (1 - smooth(s(-0.4, -0.06))), rest * (calm ? 1 : 1 - smooth(s(0.84, 1.12))), calm ? 0 : smooth(s(1.02, 1.7)) * (1 + 0.35 * beat), rest);
    v.uDusk.value = calm ? 0 : smooth(s(2.4, 2.95));
    v.uAir.value = 1 - smooth(s(3.45, END));
    v.uSolid.value = !calm && u > 2.6 ? 1 : 0;
    v.uDive.value = !calm && u > 1.95 ? 1 : 0;
    v.uWallAt.value.w = -drift;
    // 카메라가 잠기는 자리와 떠오르는 자리에서 물결이 둥글게 퍼집니다
    const [i0, i1] = [s(2.24, 2.9), s(3.28, 3.9)];
    if (calm || (i0 <= 0 && i1 <= 0)) v.uRing.value.w = 0;
    else if (i1 > 0) v.uRing.value.set(188, 318, 20 + 420 * i1, 7 * (1 - i1) ** 2 * smooth(i1 / 0.06));
    else v.uRing.value.set(177, 780, 20 + 520 * i0, 8 * (1 - i0) ** 2 * smooth(i0 / 0.06));
    this.on = rest > 0 && u < END;
    this.mesh.visible = this.on;
    this.deep = !calm && u > 2.62 && u < END;
    this.dark = v.uDusk.value > 0.5;
    const big = v.uDive.value > 0;
    v.uBoxA.value.set(big ? -900 : -60, big ? -1400 : -70, big ? -40 : 0.6);
    v.uBoxB.value.set(big ? 1275 : 435, big ? 2000 : 890, big ? 700 : 150);
    this.mesh.material.depthTest = !this.deep;
  }
  /** 카메라를 지금 보는 자리에서 유리 위로 끌어와, 잠수하고, 버건디 벽 앞까지 데려갑니다 */
  view(stage, u) {
    const k = smoother(span(u, 1.0, 2.12));
    this.port = 7.5 * smooth(span(u, 1.9, 2.1));
    if (k <= 0 || u >= END) return;
    const [x, y, z, e, fov, yaw, roll] = course(PATH, u, [3]);
    const m = this.mesh.matrixWorld;
    const f = UP(e * RAD, yaw * RAD);
    // 보는 방향이 화면에 닿는 곳. 나란히 볼 때는 멀리 한 점을 잡습니다
    const far = clamp(z / Math.max(1e-3, -f[2]), 60, 420);
    E.set(x, y, z).applyMatrix4(m);
    G.set(x + f[0] * far, y + f[1] * far, z + f[2] * far).applyMatrix4(m);
    Z.subVectors(E, G);
    const dist = Z.length();
    Z.divideScalar(dist);
    const tall = [Math.sin(yaw * RAD) * -Math.sin(e * RAD), Math.cos(yaw * RAD) * Math.sin(e * RAD), Math.cos(e * RAD)];
    Y.set(...tall).transformDirection(m);
    X.crossVectors(Y, Z).normalize();
    Y.crossVectors(Z, X);
    Q.setFromRotationMatrix(M.makeBasis(X, Y, Z));
    if (roll) Q.multiply(I2Q.setFromAxisAngle(AXIS, roll * RAD));
    stage.rush(k, G, Q, dist * 2 * Math.tan((fov / 2) * RAD) * (stage.w / stage.h), fov);
    stage.view.near = clamp(dist * 0.02, 0.0004, 0.02);
  }
  /** 카메라를 유리의 자리에서 본 값으로 옮겨 적습니다 */
  aim(stage) {
    if (!this.on) return;
    const { cam, h } = stage;
    const v = this.u;
    I.copy(this.mesh.matrixWorld).invert();
    v.uEye.value.copy(cam.position).applyMatrix4(I);
    const tan = Math.tan((cam.fov / 2) * RAD);
    v.uPix.value = (2 * tan) / RES.value.y;
    X.set(1, 0, 0).applyQuaternion(cam.quaternion).transformDirection(I);
    Y.set(0, 1, 0).applyQuaternion(cam.quaternion).transformDirection(I);
    v.uPortX.value.copy(X).multiplyScalar((this.port || 0) * cam.aspect);
    v.uPortY.value.copy(Y).multiplyScalar(this.port || 0);
    if (this.shot) v.uWallAt.value.z = Math.log2(Math.max(1, (v.uPix.value * this.shot.height) / (2 * v.uWallAt.value.y)));
    void h;
  }
}
const AXIS = new T.Vector3(0, 0, 1);
const I2Q = new T.Quaternion();
