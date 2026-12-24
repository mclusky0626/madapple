/* =====================================================================
   밤의 도시.

   건물 여덟 채를 필지에 맞게 골라 세웁니다. 채마다 한 번씩만 그리도록 묶어, 천 채가 넘어도 그리는 횟수는 여덟 번입니다.
   창은 그림이 아니라 식입니다. 면의 크기를 알고 칸을 나누므로 모서리에서 창이 잘리지 않고,
   코앞을 지날 때는 창 너머로 방 안이 보입니다. 골목이 얼마나 깊은지는 도시를 위에서 본 작은 그림 한 장에 적어 둡니다.
   큰길 양쪽에는 붉은 빛줄기가 걸려 있고, 그 사이로 차들이 떠서 지나갑니다. 길이는 cm입니다.
   ===================================================================== */
import { T, unpack } from './stage.js';
import { LIGHT } from './pods.js';
import { Pass, SKY, HUSH, MIST, RND } from './pins.js';

export const RAIL = { x: 2.28, y: 2.5 };      // 붉은 빛줄기가 걸린 자리

const GONE = /* glsl */`
  /* 고요가 지나간 건물은 바닥으로 가라앉습니다 */
  float stands(vec2 at, float tall) { return uHush > 0. ? 1. - smoothstep(-.4, 3. + tall * .5, uHush - length(vec3(at.x, 0., at.y) - uHeart)) : 1.; }`;

const vertex = /* glsl */`
  in vec4 aBase;                 // 자리(x, z), 네 방향 가운데 어디를 보는지, 번호
  in vec4 aSize;                 // 가로, 높이, 세로, 불이 켜지는 차례
  in vec2 _size;
  in vec2 _shade;                // 그늘과, 네모반듯한 면인지
  out vec3 vW, vN;
  out vec2 vQ;
  out float vShade, vRise;
  flat out vec3 vFace;
  flat out vec4 vBase, vSize;
  flat out float vTier;
  invariant gl_Position;
  uniform float uHush;
  uniform vec3 uHeart;
  ${GONE}
  void main() {
    float up = stands(aBase.xy, aSize.y);
    vec3 s = aSize.xyz;
    vec3 p = position * s, n = normalize(normal / s);
    float a = aBase.z * 1.5707963, c = cos(a), e = sin(a);
    mat2 turn = mat2(c, e, -e, c);
    p.xz = turn * p.xz; n.xz = turn * n.xz;
    vRise = position.y;
    p.y *= up;
    vW = vec3(p.x + aBase.x, p.y + .06, p.z + aBase.y);
    vN = n;
    float flat1 = length(normal.xz);
    vec2 k = abs(normal.y) > .95 ? s.xz : vec2(length(vec2(normal.z * s.x, normal.x * s.z)) / max(flat1, 1e-3), s.y);
    vFace = vec3(_size * k, _shade.y);
    vQ = uv * vFace.xy;
    vShade = _shade.x;
    vTier = floor((position.y - uv.y * _size.y) * 40. + .5);         // 단마다 불이 다르게 켜지도록
    vBase = aBase; vSize = aSize;
    gl_Position = up > .002 ? projectionMatrix * viewMatrix * vec4(vW, 1.) : vec4(2., 2., 2., 1.);
  }`;

const WINDOWS = /* glsl */`
  /* 창 너머의 방. 시선이 네모난 방의 어느 면에 가 닿는지 셈하므로, 곁을 지나가면 방 안이 따라 기웁니다.
     f는 창 안의 자리, r은 안쪽을 z로 둔 시선, a는 방마다 다른 수 */
  vec3 inside(vec2 f, vec3 r, float a) {
    vec3 k = vec3(r.x > 0. ? 1. - f.x : f.x, r.y > 0. ? 1. - f.y : f.y, 1.) / max(abs(r), vec3(1e-3));
    float t = min(k.x, min(k.y, k.z)), b = fract(a * 91.7), q = fract(a * 37.3);
    vec3 h = vec3(f, 0.) + r * t, to = h - vec3(.5, .96, .55);
    vec3 c = t == k.y ? (r.y > 0. ? vec3(1.05) : vec3(.3, .33, .38)) : vec3(.86, .92, 1.) * (t == k.z ? .9 : .62);
    if (t == k.z) {
      vec2 g = abs(h.xy - vec2(.32 + .36 * q, .58)) - vec2(.08 + .12 * b, .11);
      c *= mix(1., .32, step(max(g.x, g.y), 0.));
      c *= mix(1., .4, step(h.y, .28 + .12 * q) * step(abs(h.x - b), .28));
    }
    c *= .3 + 1. / (1. + 7. * dot(to, to));
    if (t == k.y && r.y > 0.) c += 1.6 * smoothstep(.2, .13, max(abs(h.x - .5), abs(h.z - .5)));   // 천장의 등
    if (fract(a * 53.9) < .12) {                                                     // 창가에 선 사람
      vec2 m = f + r.xy * (.26 / max(r.z, 1e-3)) - vec2(.3 + .4 * q, 0.);
      float man = min(length((m - vec2(0., .6)) * vec2(1., .84)) - .066, max(abs(m.x) - .11 + .05 * smoothstep(.36, .52, m.y), m.y - .51));
      c *= .12 + .88 * smoothstep(0., .02, man);
    }
    return c;
  }
  /* 불빛의 색: 파랑에서 흰색까지. 아주 가끔 노란 방이 섞입니다 */
  vec3 tone(float t) { return t > .955 ? vec3(1., .74, .46) : mix(vec3(.012, .26, .95), vec3(.8, .9, 1.), smoothstep(.12, .62, t)); }
  /* 벽 하나의 창. q는 면 안의 자리, size는 면의 크기, r은 벽 안쪽으로 이어지는 시선 (cm), whole은 네모반듯한 면인지.
     a는 불 꺼진 유리가 차지하는 몫 */
  vec4 windows(vec2 q, vec2 size, float id, float side, vec3 r, float on, float whole, out float slab) {
    float style = fract(id * 17.3), busy = mix(.2, .5, fract(id * 7.7));
    bool tall = style > .82 && whole > .5, grid = style > .56 && !tall && whole > .5;
    vec2 cell = tall ? vec2(.135, .15) : grid ? vec2(.115, .155) : vec2(.085, .14);
    cell *= .9 + .35 * fract(id * 41.3);
    vec2 edge = min(vec2(.05, .045), size * .12) * vec2(whole, 1.), room = size - edge * 2.;
    slab = 0.;
    if (room.x < cell.x * .7 || room.y < cell.y * .7) return vec4(0.);
    vec2 count = max(floor(room / cell + .3), 1.); cell = room / count;                  // 면에 꼭 맞게 칸을 나눕니다
    vec2 g = (q - edge) / cell, i = floor(g), f = fract(g), px = fwidth(g);
    float big = max(px.x, px.y), within = step(0., g.x) * step(0., g.y) * step(g.x, count.x) * step(g.y, count.y);
    float key = id * 57. + side * 13.7;
    // 불은 방 하나씩이 아니라 층을 따라 길게 이어져 켜집니다. 어떤 건물은 세로로 이어집니다
    float line = tall ? i.x : i.y, pos = tall ? i.y : i.x;
    float run = floor(mix(3., tall ? 30. : 16., pow(rnd(vec2(line, key + 1.)), 1.6))), seg = floor((pos + floor(rnd(vec2(line, key + 2.)) * 40.)) / run);
    float k = rnd(vec2(seg + key, line * 1.37)), all1 = step(.95, rnd(vec2(line, key + 5.)));
    float zone = smoothstep(.2, .75, cloud(vec2(i.y * .11 + key, side + i.x * .02)));    // 층이 뭉텅이로 밝고 어둡습니다
    float lit = max(step(1. - busy * (.35 + 1.1 * zone), k), all1) * step(rnd(vec2(seg * 3.1, line + key)), on * 1.02);
    if (grid) lit *= step(.24, rnd(i + key));
    float hue = rnd(vec2(seg * 7.7 + key, line)), level = .16 + 1.15 * pow(rnd(vec2(line * 3.3, seg + key)), 1.7);
    float room1 = .72 + .5 * rnd(i.yx + key * 1.7);                                      // 방마다 조금씩 다른 밝기
    vec2 e = tall ? vec2(.22, .05) : grid ? vec2(.17, .2) : vec2(.035 * whole, .23);
    vec2 w = smoothstep(e - px, e + px, f) * smoothstep(e - px, e + px, 1. - f);
    w = mix(w, 1. - 2. * e, smoothstep(.45, 1.1, px));                                   // 멀리서는 창틀이 섞인 평균으로
    float glass = w.x * w.y * within;
    vec3 c = tone(hue) * level * mix(room1 * (.62 + .6 * f.y), 1., smoothstep(.2, .5, big)) * glass * lit;   // 천장의 등 쪽이 더 밝습니다
    float near = smoothstep(.085, .035, big) * whole;
    if (near > 0. && lit > 0.) c = mix(c, tone(hue) * inside(f, normalize(vec3(r.xy / cell, r.z / .18)), rnd(i + key)) * glass * (.3 + .8 * level) * room1, near);
    slab = (1. - w.y) * within;
    return vec4(c, glass * (1. - lit));
  }`;

const fragment = /* glsl */`
  precision highp float;
  in vec3 vW, vN;
  in vec2 vQ;
  in float vShade, vRise;
  flat in vec3 vFace;
  flat in vec4 vBase, vSize;
  flat in float vTier;
  out vec4 color;
  uniform sampler2D uMass;
  uniform vec3 uSun, uPaper, uPaperInk, uHeart;
  uniform vec4 uHorn[4];
  uniform vec3 uHue[4];
  uniform float uNight, uHush, uTime, uRise, uDin, uFar, uSpan;
  ${RND}
  ${LIGHT}
  ${SKY}
  ${HUSH}
  ${MIST}
  ${WINDOWS}
  void main() {
    vec3 V = cameraPosition - vW, n = normalize(vN);
    float far = length(V), id = vBase.w, tall = vSize.y;
    V /= far;
    float edge1 = uHush > 0. ? distance(vW, uHeart) - uHush : 1e3, quiet = smoothstep(.25, -.25, edge1);
    float on = smoothstep(0., 1., uRise * 1.75 - vSize.w * .75);
    vec2 at = vec2(vW.x, -vW.z) / uSpan + .5;
    vec4 mass = texture(uMass, at + vec2(n.x, -n.z) * .9 / uSpan);                       // 벽 앞의 골목: 둘레의 높이(g), 길의 빛(b), 넓은 둘레의 높이(a)
    float y = max(vW.y, 0.), deep = mass.a * 24.;
    float open = mix(.16, 1., smoothstep(-.15, 1.25, y / (deep * 1.25 + .6))) * (.35 + .65 * vShade);
    bool roof = n.y > .8;
    vec3 gl = vec3(0.), base = mix(vec3(.012, .015, .022), vec3(.03, .034, .043), fract(id * 3.7));
    float shiny = .5;
    if (roof) {
      vec2 q = vQ, m = vFace.xy - q, px = fwidth(q);
      float rim = min(min(q.x, q.y), min(m.x, m.y)), w = max(px.x, px.y);
      base *= .8 + .5 * rnd(floor(q / .5) + id * 31.);
      base *= 1. + 1.1 * smoothstep(.07 + w, .05, rim);                                  // 난간
      vec2 g = q / .46 + id * 9., i = floor(g), f = fract(g) - .5;                       // 냉각탑과 기계실
      float box = step(.62, rnd(i + id)) * step(.24, rim), a = .2 + .2 * rnd(i.yx + id), d = max(abs(f.x) - a, abs(f.y) - .3);
      base *= mix(1., 1.9 * (.7 + .6 * step(0., f.x + f.y)), box * smoothstep(w * 2., 0., d));
      base *= mix(1., .45, box * smoothstep(.13, 0., abs(max(abs(f.x + .1) - a, abs(f.y + .1) - .3))) * step(0., d));
      float lamp = step(.955, rnd(i.yx + id * 5.)) * step(.15, rim);
      gl += tone(rnd(i + 3.)) * lamp * (smoothstep(.09, .03, length(f)) * 1.6 + exp(-dot(f, f) * 22.) * .14) * on;
      if (min(vFace.x, vFace.y) > 1.1 && fract(id * 23.) < .22) {                        // 헬리패드
        vec2 h = q - vFace.xy * .5; float r = length(h), o = min(vFace.x, vFace.y) * .33;
        float ring = smoothstep(w + .012, w * .2, abs(r - o) - .012), bar = smoothstep(w, 0., min(max(abs(abs(h.x) - o * .32) - .02, abs(h.y) - o * .48), max(abs(h.x) - o * .32, abs(h.y) - .02)));
        base = mix(base, vec3(.02, .024, .032), smoothstep(o + .1, o + .08, r));
        gl += vec3(.55, .75, 1.) * (ring * .5 + bar * .2) * on;
      }
      shiny = .12;
    } else {
      vec3 side = normalize(cross(vec3(0., 1., 0.), n));
      vec3 into = vec3(-dot(V, side), -V.y, max(dot(V, n), .02));
      float slab;
      vec4 w = windows(vQ, vFace.xy, id, floor(atan(n.x, n.z) * 1.3 + 4.) + vTier * .37, into, on, vFace.z, slab);
      gl += w.rgb * (1.15 + .3 * uDin);
      base *= 1. + .6 * slab;
      float fin = abs(fract(vQ.x / max(vFace.x, .01) * max(floor(vFace.x / .52), 1.)) - .5);        // 벽을 세로로 나누는 기둥
      base *= 1. + .8 * smoothstep(.45, .47, fin) * vFace.z;
      shiny = .25 + w.a * 1.1;
      float strip = min(min(vQ.x, vFace.x - vQ.x), vFace.y - vQ.y), pw = fwidth(strip);
      if (fract(id * 61.) < .16 && vRise > .55 && vFace.x > .3) gl += mix(vec3(.05, .42, 1.), vec3(.75, .9, 1.), fract(id * 5.)) * smoothstep(.02 + pw, .008, abs(vFace.y - vQ.y - .03)) * 1.5 * on;     // 꼭대기를 두른 빛
      float shop = smoothstep(.6, .12, y) * step(.4, rnd(vec2(floor(vQ.x / .5), id * 9.)));
      gl += mix(vec3(.55, .78, 1.), vec3(1., .82, .6), step(.8, fract(id * 77.))) * shop * .5 * on;          // 1층의 가게
    }
    if (tall > 14. && vRise > .5) gl += vec3(.4, .7, 1.) * pow(max(1. - abs(dot(n, V)), 0.), 2.) * .12 * on;   // 첨탑의 옆선
    // 빛: 하늘에서 푸르스름하게, 골목에서 희게, 큰길의 빛줄기에서 붉게
    vec3 light = vec3(.32, .5, .95) * (.34 + .66 * max(dot(n, normalize(vec3(-.55, .62, .4))), 0.)) * open * 1.05;
    light += vec3(.6, .78, 1.) * mass.b * exp(-y * .62) * (roof ? .3 : 1.) * 3.4 * (.35 + .65 * vShade) * (.3 + .7 * on);
    light += vec3(.1, .3, .8) * (1. - open) * exp(-y * .16) * .7 * on;                    // 맞은편 창에서 건너온 빛
    for (int k = 0; k < 2; k++) {
      vec2 to = vec2(k == 0 ? -${RAIL.x} : ${RAIL.x}, ${RAIL.y}) - vW.xy; float l = dot(to, to);
      light += vec3(1., .035, .03) * max(dot(n.xy, to) / sqrt(l), 0.) / (.05 + l) * 1.6 * on;
    }
    gl += base * light;
    float f = pow(1. - max(dot(n, V), 0.), 5.);
    gl += dim(reflect(-V, n)) * shiny * (.1 + .9 * f) * open;
    if (!roof) gl += vec3(1., .02, .015) * shiny * (.02 + .3 * f) * exp(-pow(y - ${RAIL.y}, 2.) * 1.2) * smoothstep(9., 2., abs(vW.x)) * on;
    for (int i = 0; i < 4; i++) if (uHorn[i].w > 0.) {                                    // 소리가 난 자리에서 빛의 고리가 퍼집니다
      vec3 to = vec3(uHorn[i].x, .5, uHorn[i].y) - vW;
      float l = length(to), q = l - uHorn[i].z * 34., face = max(dot(n, to) / l, 0.), spill = uHorn[i].w * exp(-uHorn[i].z * 2.6) * exp(-y * .28);
      gl += uHue[i] * spill * (exp(-q * q * 1.6) * (.45 * face + .1) + face * 1.5 / (1. + l * l * .5));
    }
    vec3 k = mist(gl * uGlint, cameraPosition, vW, far, uTime);
    if (edge1 < 9.) k += vec3(.92, .96, 1.) * (exp(-max(edge1, 0.) * .55) * .34 + exp(-edge1 * edge1 * 2.4) * .8);   // 밀려오는 고요의 빛
    vec3 c = film(k);
    if (quiet > 0.) c = mix(c, uPaperInk * mix(.8, 1., .5 + .5 * n.y), quiet);
    float here = smoothstep(uFar, uFar * .72, length(vW.xz));
    if (here < 1.) c = mix(film(night(-V, 0.)), c, here);
    c = mix(c, uPaperInk, milk(through(cameraPosition, -V, far)));
    c += (rnd(gl_FragCoord.xy * .013 + .7) - .5) / 255.;
    color = vec4(c, 1.);
  }`;

/* ---------- 떠다니는 것들: 차, 붉은 빛줄기, 꼭대기의 표시등 ----------
   번지는 빛은 카메라를 보는 네모에 그려 더합니다 */
const FLOW = /* glsl */`
  /* aLane: 길을 가로지르는 자리, 높이, 빠르기(부호가 방향), 출발한 자리. 세로 길이면 z를 따라갑니다 */
  vec3 drive(vec4 lane, float axis, out float way) {
    way = sign(lane.z);
    float s = mod(lane.w + uTime * lane.z, 92.) - 46., bob = .05 * sin(uTime * 1.3 + lane.w * 3.);
    return axis < .5 ? vec3(lane.x + bob, lane.y + bob * .6, s) : vec3(s, lane.y + bob * .6, lane.x + bob);
  }`;
const glowVertex = /* glsl */`
  in vec4 aLane;                 // 차: 위의 설명대로. 표시등: 자리(x, y, z)와 박자
  in vec4 aLook;                 // 종류(0 차, 1 표시등), 크기, 축, 차례
  out vec2 vP;
  flat out vec3 vHue;
  out float vFar;
  uniform float uTime, uRise, uHush;
  uniform vec3 uHeart;
  ${FLOW}
  ${HUSH}
  void main() {
    vec3 p; float size = aLook.y, on = smoothstep(0., 1., uRise * 1.75 - aLook.w * .75);
    if (aLook.x < .5) {
      float way; p = drive(aLane, aLook.z, way);
      vec3 go = aLook.z < .5 ? vec3(0., 0., way) : vec3(way, 0., 0.);
      float seen = dot(normalize(cameraPosition - p), go);                          // 다가오면 흰 등, 멀어지면 붉은 등
      p += go * .125 * sign(seen);
      vHue = (seen > 0. ? vec3(.72, .86, 1.) * 1.1 : vec3(1., .04, .03) * 1.3) * (.25 + .75 * abs(seen)) * smoothstep(46., 38., abs(aLook.z < .5 ? p.z : p.x));
    } else { p = aLane.xyz; vHue = vec3(1., .03, .025) * (.25 + .9 * pow(.5 + .5 * sin(uTime * 2.4 + aLane.w), 3.)); }
    vec3 to = p - cameraPosition; float l = length(to);
    vHue *= on * (uHush > 0. ? smoothstep(-1., 1.5, distance(p, uHeart) - uHush) : 1.) * (1. - milk(through(cameraPosition, to / l, l)));
    vP = position.xy * 2.;
    vec4 v = viewMatrix * vec4(p, 1.);
    vFar = -v.z;
    v.xy += position.xy * 2. * max(size, vFar * .009);
    gl_Position = projectionMatrix * v;
  }`;
const glowFragment = /* glsl */`
  precision highp float;
  in vec2 vP; in float vFar;
  flat in vec3 vHue;
  out vec4 color;
  void main() { float d = dot(vP, vP); color = vec4(vHue * (exp(-d * 130.) * 1.5 + exp(-d * 9.) * .1 * (1. - d)) * step(d, 1.) * exp(-max(vFar - 26., 0.) * .024) * mix(.12, 1., smoothstep(6., 19., vFar)), 0.); }`;

const railVertex = /* glsl */`
  out vec2 vP; out float vAlong; out vec3 vW;
  uniform float uHush;
  void main() {                  // position: 어느 쪽인지, 빛줄기를 따라간 자리, 폭의 어느 쪽인지
    vec3 p = vec3(position.x * ${RAIL.x}, ${RAIL.y}, position.y), to = cameraPosition - p;
    vec3 wide = normalize(cross(vec3(0., 0., 1.), to));
    float r = max(.34, length(to) * .008);
    vP = vec2(position.z, r); vAlong = position.y; vW = p + wide * position.z * r;
    gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.);
  }`;
const railFragment = /* glsl */`
  precision highp float;
  in vec2 vP; in float vAlong; in vec3 vW;
  out vec4 color;
  uniform float uRise, uHush, uDin;
  uniform vec3 uHeart;
  ${HUSH}
  void main() {
    float d = abs(vP.x) * vP.y, far = distance(cameraPosition, vW), w = max(.026, far * .0011);
    float px = fwidth(vAlong), dash = mix(smoothstep(.5, .5 - max(px / 1.3, .03), abs(fract(vAlong / 1.3) - .5) + .07), .84, smoothstep(.3, 1., px));
    float on = smoothstep(0., .5, uRise * 1.9 - abs(vAlong) / 52.) * smoothstep(47., 34., abs(vAlong)) * exp(-max(far - 22., 0.) * .02);
    if (uHush > 0.) on *= smoothstep(-.5, 1.5, distance(vW, uHeart) - uHush) * (1. - milk(through(cameraPosition, (vW - cameraPosition) / far, far)));
    vec3 c = vec3(1., .16, .13) * smoothstep(w, w * .35, d) * 1.1 * dash + vec3(1., .012, .012) * exp(-d * d * 90.) * .3 + vec3(1., .01, .01) * exp(-d * 9.) * .1;
    color = vec4(c * on * (.85 + .3 * uDin) * (1. - smoothstep(.7, 1., abs(vP.x))), 0.);
  }`;

const carVertex = /* glsl */`
  in vec4 aLane; in vec4 aLook;
  out vec3 vN, vO, vW;
  uniform float uTime, uHush;
  uniform vec3 uHeart;
  ${FLOW}
  void main() {
    float way; vec3 c = drive(aLane, aLook.z, way), p = position * .72, n = normal;
    vO = position;
    p.z *= way; p.x *= way; n.z *= way; n.x *= way;
    if (aLook.z > .5) { p = vec3(p.z, p.y, -p.x); n = vec3(n.z, n.y, -n.x); }
    vN = n; vW = c + p;
    gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.);
    if (uHush > 0. && distance(c, uHeart) < uHush) gl_Position = vec4(2., 2., 2., 1.);
  }`;
const carFragment = /* glsl */`
  precision highp float;
  in vec3 vN, vO, vW;
  out vec4 color;
  uniform float uTime, uHush, uFar;
  uniform vec3 uHeart, uPaperInk;
  ${RND}
  ${LIGHT}
  ${SKY}
  ${MIST}
  ${HUSH}
  void main() {
    vec3 n = normalize(vN), V = cameraPosition - vW; float far = length(V); V /= far;
    vec3 c = vec3(.02, .026, .04) * (.4 + .6 * max(n.y, 0.)) + dim(reflect(-V, n)) * (.25 + .75 * pow(1. - max(dot(n, V), 0.), 4.));
    c += vec3(1., .03, .02) * step(vO.z, -.155) * smoothstep(.014, .004, abs(vO.y + .004)) * smoothstep(.085, .07, abs(vO.x)) * 1.5;
    c += vec3(.8, .92, 1.) * step(.15, vO.z) * smoothstep(.03, .02, abs(abs(vO.x) - .055)) * smoothstep(.014, .004, abs(vO.y + .008)) * 1.7;
    c += vec3(.1, .45, 1.) * step(n.y, -.5) * smoothstep(.05, .0, abs(vO.x)) * .7;                     // 밑에서 새는 빛
    c += vec3(1., .02, .02) * max(-n.y * .3 + .2, 0.) * .06;
    c = film(mist(c * uGlint, cameraPosition, vW, far, uTime));
    float here = smoothstep(uFar, uFar * .72, length(vW.xz));
    if (here < 1.) c = mix(film(night(-V, 0.)), c, here);
    color = vec4(mix(c, uPaperInk, milk(through(cameraPosition, -V, far))), 1.);
  }`;

const instanced = (attrs, index, count, more) => {
  const g = new T.InstancedBufferGeometry();
  for (const [k, a] of Object.entries(attrs)) g.setAttribute(k, a);
  if (index) g.setIndex(index);
  g.instanceCount = count;
  for (const [k, [list, size]] of Object.entries(more)) g.setAttribute(k, new T.InstancedBufferAttribute(new Float32Array(list), size));
  return g;
};
const mesh = (g, vertexShader, fragmentShader, uniforms, order, extra) => {
  const m = new T.Mesh(g, new T.ShaderMaterial({ glslVersion: '300 es', vertexShader, fragmentShader, uniforms, ...extra }));
  m.frustumCulled = false;
  m.renderOrder = order;
  return m;
};
const LIT = { blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneFactor, depthWrite: false, transparent: true };

export class City {
  /** pins의 설계도를 따라 gltf의 건물을 세웁니다. 빛과 고요를 정하는 값도 바닥과 함께 씁니다 */
  constructor(pins, gltf) {
    const { u, plan, n, pitch } = pins;
    this.root = new T.Group();
    this.root.visible = false;
    const kinds = Array.from({ length: 8 }, (_, i) => {
      const m = gltf.scene.getObjectByName(`b${i}`);
      const geometry = unpack(m);
      geometry.computeBoundingBox();
      const { min, max } = geometry.boundingBox;
      return { geometry, w: max.x - min.x, d: max.z - min.z, base: [], size: [] };
    });
    const mass = new Float32Array(n * n * 2);
    const beacons = [];
    const stand = (i, x, z, turn, id, sx, sy, sz, late) => {
      const k = kinds[i];
      k.base.push(x, z, turn, id);
      k.size.push(sx, sy, sz, late);
      const [w, d] = turn % 2 ? [k.d * sz, k.w * sx] : [k.w * sx, k.d * sz];
      const [cx, cy] = [x / pitch + n / 2, n / 2 - z / pitch];
      for (let b = Math.max(0, Math.round(cy - d / pitch / 2)); b < Math.min(n, cy + d / pitch / 2); b++) for (let a = Math.max(0, Math.round(cx - w / pitch / 2)); a < Math.min(n, cx + w / pitch / 2); a++) mass[(b * n + a) * 2] = Math.max(mass[(b * n + a) * 2], sy * (i === 5 ? 0.4 : 0.82));
    };
    /* 필지마다 가로세로와 높이가 가장 닮은 건물을 고릅니다. 너무 늘리지 않고, 남는 땅에는 낮은 채를 두릅니다 */
    for (const l of [...plan.lots].sort((a, b) => b.z - a.z)) {
      const [W, D] = [l.w - 0.22, l.d - 0.22];
      let best = null;
      kinds.forEach((k, i) => {
        if (l.spire ? i !== 5 : i === 5 && l.h < 7) return;
        for (const turn of [0, 1]) {
          const [w, d] = turn ? [k.d, k.w] : [k.w, k.d];
          const [fx, fz] = [W / (w * l.h), D / (d * l.h)];
          const fit = Math.min(fx, fz);
          const cost = Math.abs(Math.log(fit)) * 1.15 + Math.abs(Math.log(fx / fz)) * 0.7 + ((l.roll * 7.31 + i * 0.377 + turn * 0.53) % 1) * 0.75 + (i === 5 && !l.spire ? 0.5 : 0);
          if (!best || cost < best.cost) best = { cost, i, turn, fx, fz };
        }
      });
      const { i, turn } = best;
      const lim = (v) => Math.min(Math.max(v, 0.55), l.spire ? 1 : 1.5) ;
      const [fx, fz] = [Math.min(lim(best.fx), best.fx), Math.min(lim(best.fz), best.fz)];
      const [sx, sz] = (turn ? [fz, fx] : [fx, fz]).map((f) => f * l.h);
      const half = l.roll > 0.5 ? 2 : 0;
      stand(i, l.x, l.z, turn + half, l.id, sx, l.h, sz, l.late);
      if (l.h > 11) beacons.push([l.x, l.h + 0.1, l.z, l.id * 6.3, l.late]);
      const k = kinds[i];
      const [w, d] = turn ? [k.d * sz, k.w * sx] : [k.w * sx, k.d * sz];
      if (w * d < W * D * 0.62) {                                                       // 발치의 낮은 채
        const j = l.roll * 10 % 1 < 0.5 ? 0 : 7;
        const h = Math.min(l.h * 0.4, 0.9 + 1.5 * ((l.roll * 23.7) % 1));
        const o = +(W < D);
        const [a, b] = o ? [D, W] : [W, D];
        stand(j, l.x, l.z, o, (l.id + 0.37) % 1, a / kinds[j].w, h, b / kinds[j].d, l.late);
      }
    }
    this.count = kinds.reduce((s, k) => s + k.base.length / 4, 0);
    this.faces = kinds.reduce((s, k) => s + (k.base.length / 4) * (k.geometry.index.count / 3), 0);
    u.uMass.value = this.survey(mass, plan.map, n);
    u.uSpan.value = n * pitch;
    for (const k of kinds) if (k.base.length) {
      const { index, attributes } = k.geometry;
      const g = instanced(attributes, index, k.base.length / 4, { aBase: [k.base, 4], aSize: [k.size, 4] });
      // 깊이만 먼저 그려 두면, 앞 건물에 가린 벽의 창은 셈하지 않습니다
      this.root.add(mesh(g, vertex, 'precision highp float; out vec4 color; void main() { color = vec4(0.); }', u, 0.3, { blending: T.NoBlending, colorWrite: false }));
      this.root.add(mesh(g, vertex, fragment, u, 0.4, { blending: T.NoBlending }));
    }

    // 떠서 지나가는 차. 큰길을 따라 두 층으로, 가로지르는 길에는 한 층으로
    let s = 5;
    const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
    const [lane, look] = [[], []];
    for (const [x, y, v, count, axis] of [[0.62, 3.1, -4.6, 15, 0], [1.24, 3.7, -6.2, 12, 0], [-0.62, 3.1, 4.8, 15, 0], [-1.24, 3.7, 6.4, 12, 0], [0.6, 5.2, 5.4, 11, 1], [-0.6, 5.2, -5, 11, 1]]) for (let i = 0; i < count; i++) {
      lane.push(x + (rnd() - 0.5) * 0.16, y + (rnd() - 0.5) * 0.24, v, ((i + rnd() * 0.7) / count) * 92);
      look.push(0, 0.34, axis, 0.3);
    }
    const flying = lane.length / 4;
    const hull = [[0.075, 0, 0.17], [0.09, 0.012, -0.02], [0.08, 0.02, -0.165]];                  // 옆선: 앞, 가운데, 뒤
    const [P, I] = [[], []];
    const quad = (...p) => { const at = P.length / 3; p.forEach((v) => P.push(...v)); I.push(at, at + 1, at + 2, at, at + 2, at + 3); };
    const ring = hull.map(([w, y, z], i) => [[-w, y - 0.03, z], [w, y - 0.03, z], [w * [0.9, 0.62, 0.8][i], y + [0.012, 0.06, 0.025][i], z], [-w * [0.9, 0.62, 0.8][i], y + [0.012, 0.06, 0.025][i], z]]);
    quad(...ring[0]);
    quad(ring[2][1], ring[2][0], ring[2][3], ring[2][2]);
    for (let i = 0; i < 2; i++) for (let k = 0; k < 4; k++) { const [a, b] = [ring[i], ring[i + 1]]; quad(a[(k + 1) % 4], a[k], b[k], b[(k + 1) % 4]); }
    const car = new T.BufferGeometry();
    car.setAttribute('position', new T.Float32BufferAttribute(P, 3));
    car.setIndex(I);
    car.computeVertexNormals();
    this.root.add(mesh(instanced(car.attributes, car.index, flying, { aLane: [lane, 4], aLook: [look, 4] }), carVertex, carFragment, u, 0.5, { blending: T.NoBlending, side: T.DoubleSide }));

    for (const [x, y, z, beat, late] of beacons) { lane.push(x, y, z, beat); look.push(1, 0.3, 0, late); }
    const card = new T.PlaneGeometry(1, 1);
    this.root.add(mesh(instanced(card.attributes, card.index, lane.length / 4, { aLane: [lane, 4], aLook: [look, 4] }), glowVertex, glowFragment, u, 3, LIT));

    const [R, J] = [[], []];
    for (const side of [-1, 1]) for (let i = 0; i < 48; i++) {
      const at = R.length / 3;
      for (const [k, e] of [[0, -1], [0, 1], [1, 1], [1, -1]]) R.push(side, -48 + (i + k) * 2, e);
      J.push(at, at + 1, at + 2, at, at + 2, at + 3);
    }
    const rail = new T.BufferGeometry();
    rail.setAttribute('position', new T.Float32BufferAttribute(R, 3));
    rail.setIndex(J);
    this.root.add(mesh(rail, railVertex, railFragment, u, 3, { ...LIT, side: T.DoubleSide }));
  }

  /** 도시를 위에서 본 그림: r 그 칸의 높이, g 둘레의 높이, b 길에서 오는 빛, a 넓은 둘레의 높이 (높이는 24cm를 1로) */
  survey(mass, map, n) {
    const height = new Float32Array(n * n);
    const road = new Float32Array(n * n);
    for (let i = 0; i < n * n; i++) { height[i] = mass[i * 2]; road[i] = map[i * 4 + 2] < 3.5 ? 1 : 0.1; }
    const blur = (src, r) => {
      let a = src;
      for (let pass = 0; pass < 2; pass++) for (const [dx, dy] of [[1, 0], [0, 1]]) {
        const b = new Float32Array(n * n);
        for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
          let [t, c] = [0, 0];
          for (let k = -r; k <= r; k++) { const [i, j] = [x + dx * k, y + dy * k]; if (i >= 0 && j >= 0 && i < n && j < n) { t += a[j * n + i]; c++; } }
          b[y * n + x] = t / c;
        }
        a = b;
      }
      return a;
    };
    const [near, glow, wide] = [blur(height, 1), blur(road, 1), blur(height, 4)];
    const out = new Uint8Array(n * n * 4);
    for (let i = 0; i < n * n; i++) out.set([height[i] / 24, near[i] / 24, glow[i], wide[i] / 24].map((v) => Math.min(255, Math.round(v * 255))), i * 4);
    const t = new T.DataTexture(out, n, n);
    t.minFilter = t.magFilter = T.LinearFilter;
    t.needsUpdate = true;
    return t;
  }
}

/* ---------- 번지는 불빛 ----------
   밤에 렌즈가 그러듯 밝은 곳에서 빛이 새어 나옵니다. 그려진 화면을 떠서 네 번 줄였다가 되짚어 올리며 더합니다 */
const SHRINK = /* glsl */`
  precision highp float; out vec4 color; uniform sampler2D uFrom; uniform vec2 uStep; uniform float uFirst;
  vec3 take(vec2 p) { vec3 c = texture(uFrom, p).rgb; if (uFirst > .5) { c *= c; float a = max(c.r, max(c.g, c.b)); c *= smoothstep(.5, .96, a); } return c; }
  void main() { vec2 p = gl_FragCoord.xy * uStep; vec2 d = uStep * .25; color = vec4((take(p + d) + take(p - d) + take(p + vec2(d.x, -d.y)) + take(p + vec2(-d.x, d.y))) * .25, 1.); }`;
const GROW = /* glsl */`
  precision highp float; out vec4 color; uniform sampler2D uFrom, uHere; uniform vec2 uStep;
  void main() {
    vec2 p = gl_FragCoord.xy * uStep, d = uStep * 2.;
    vec3 c = texture(uFrom, p).rgb * 4.;
    for (int i = 0; i < 4; i++) { vec2 a = i < 2 ? vec2(i * 2 - 1, 0) : vec2(0, i * 2 - 5); c += texture(uFrom, p + a * d).rgb * 2.; }
    for (int i = 0; i < 4; i++) c += texture(uFrom, p + vec2((i & 1) * 2 - 1, (i >> 1) * 2 - 1) * d).rgb;
    color = vec4(c / 16. * .85 + texture(uHere, p).rgb, 1.);
  }`;
export class Bloom {
  constructor() {
    const v = () => ({ value: null });
    this.a = new Pass(SHRINK, { uFrom: v(), uStep: { value: new T.Vector2() }, uFirst: { value: 1 } });
    this.b = new Pass(GROW, { uFrom: v(), uHere: v(), uStep: { value: new T.Vector2() } });
    this.u = { uFrom: v(), uSize: { value: new T.Vector2() }, uPower: { value: 0 } };
    this.down = [];
    this.up = [];
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    this.mesh = mesh(g, 'void main() { gl_Position = vec4(position.xy, 0., 1.); }',
      'precision highp float; out vec4 color; uniform sampler2D uFrom; uniform vec2 uSize; uniform float uPower; void main() { color = vec4(texture(uFrom, gl_FragCoord.xy / uSize).rgb * uPower, 0.); }',
      this.u, 4, { ...LIT, depthTest: false });
    this.mesh.visible = false;
    this.mesh.onBeforeRender = (gl) => this.gather(gl);
  }
  size(w, h) {
    if (this.w === w && this.h === h) return;
    Object.assign(this, { w, h });
    for (const t of [this.seen, ...this.down, ...this.up]) if (t) t.dispose();
    this.seen = new T.FramebufferTexture(w, h);
    this.seen.minFilter = this.seen.magFilter = T.LinearFilter;
    const rt = (k) => new T.WebGLRenderTarget(Math.max(1, Math.ceil(w / k)), Math.max(1, Math.ceil(h / k)), { type: T.HalfFloatType, minFilter: T.LinearFilter, magFilter: T.LinearFilter, depthBuffer: false, generateMipmaps: false });
    this.down = [4, 8, 16, 32, 64].map(rt);
    this.up = [4, 8, 16, 32].map(rt);
    this.u.uSize.value.set(w, h);
  }
  gather(gl) {
    this.size(gl.domElement.width, gl.domElement.height);
    gl.copyFramebufferToTexture(this.seen);
    const { a, b, down, up } = this;
    down.forEach((t, i) => {
      const { uFrom, uStep, uFirst } = a.material.uniforms;
      uFrom.value = i ? down[i - 1].texture : this.seen; uFirst.value = i ? 0 : 1; uStep.value.set(1 / t.width, 1 / t.height);
      a.run(gl, t);
    });
    for (let i = 3; i >= 0; i--) {
      const { uFrom, uHere, uStep } = b.material.uniforms;
      uFrom.value = i === 3 ? down[4].texture : up[i + 1].texture; uHere.value = down[i].texture; uStep.value.set(1 / up[i].width, 1 / up[i].height);
      b.run(gl, up[i]);
    }
    this.u.uFrom.value = up[0].texture;
  }
}
