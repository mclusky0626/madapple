/* =====================================================================
   헤드폰이 떠 있는 두 곳. 지하철 승강장과, 노이즈 캔슬링을 켜면 그 자리에 펼쳐지는 눈밭입니다.

   둘 다 360도 사진 한 장씩입니다(tools/airpods-max/places.py). 뒤에 보이는 풍경과 헤드폰에 비치는 풍경이
   같은 식 world() 하나를 부르므로, 열차가 지나가거나 고요가 번지면 금속에 비친 것도 함께 달라집니다.

   길이는 눈높이를 1로 셉니다(약 1.6m). 원점은 헤드폰의 한가운데이고 바닥은 y = -1입니다.
   선로는 z축을 따라 뻗고, 승강장의 끝은 x = ±3.44입니다.
   ===================================================================== */
import { T, picture, RAD } from './stage.js';

export const EYE = 160;             // 눈높이 (cm). 헤드폰의 좌표는 cm입니다
export const CAR = 13.3;            // 열차 한 량의 길이

/* 카메라와 헤드폰이 함께 쓰는 필름. 밝은 곳은 천천히 희어지고, 네 귀퉁이는 조금 어둡습니다. 화면은 위아래를 가린 띠 안에만 맺힙니다 */
export const FILM = /* glsl */`
  uniform vec4 uFilm;                 // 밝기, 귀퉁이의 어두움, 알갱이, 알갱이가 놓인 자리
  uniform vec4 uBand;                 // 띠의 아래와 위 (px), 캔버스의 크기
  bool shut() { return gl_FragCoord.y < uBand.x || gl_FragCoord.y > uBand.y; }
  float dust(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  vec3 develop(vec3 c) {
    vec2 at = (gl_FragCoord.xy - .5 * vec2(uBand.z, uBand.x + uBand.y)) / uBand.zw;
    c *= uFilm.x * (1. - uFilm.y * smoothstep(.06, .56, dot(at, at) * 1.25));
    c = clamp(c * (2.51 * c + .03) / (c * (2.43 * c + .59) + .14), 0., 1.);
    c = mix(c * 12.92, 1.055 * pow(max(c, vec3(1e-5)), vec3(1. / 2.4)) - .055, step(.0031308, c));
    float g = dust(gl_FragCoord.xy + uFilm.w) + dust(gl_FragCoord.xy * 1.37 + 71.7 + uFilm.w) - 1.;
    return c + g * (.0045 + uFilm.z * (1. - c) * smoothstep(0., .25, c));
  }`;

export const WORLD = /* glsl */`
  uniform sampler2D uStation, uStationSoft, uSnow, uSnowSoft, uBlurs, uTrain, uAurora;
  uniform vec4 uTurn;                 // 승강장과 눈밭을 돌려 놓은 각도 (cos, sin, cos, sin)
  uniform vec4 uLamp;                 // 승강장의 불: 켜진 곳의 밝기, 불이 켜져 오는 자리, 꺼진 곳의 밝기, 열차가 비추는 정도
  uniform vec4 uWave;                 // 번지는 물결: 거리, 가장자리의 두께, 휘는 정도, 안쪽에 있는 곳(1 눈밭, 0 승강장)
  uniform vec4 uCar[2];               // 왼쪽과 오른쪽 선로의 열차: 앞머리의 z, 꼬리의 z, 흔들려 번지는 길이(m), 있는 정도
  uniform vec4 uNight;                // 눈밭의 하늘: 밤이 된 정도, 오로라, 별, 한낮이 된 정도
  uniform vec4 uRail;                 // 눈밭 저편을 지나가는 열차의 방위와 있는 정도, 별이 돈 각도 (cos, sin)
  const float EDGE = 3.44, WALL = 5.6, ROOF = 3.1, TOP = .805, LONG = ${CAR.toFixed(1)};

  vec3 open(vec3 c) { c = pow(c, vec3(2.2)); return c / (1.012 - c); }
  vec2 pano(vec3 d) { return vec2(atan(d.x, -d.z) * .1591549 + .5, .5 - asin(clamp(d.y, -1., 1.)) * .3183099); }
  vec3 spin(vec3 d, vec2 k) { return vec3(d.x * k.x + d.z * k.y, d.y, d.z * k.x - d.x * k.y); }
  /* 사진을 크게 늘려도 화소가 네모나게 보이지 않도록 둥글게 잇습니다 */
  vec3 silk(sampler2D t, vec2 uv) {
    vec2 size = vec2(textureSize(t, 0)), p = uv * size - .5, i = floor(p), f = p - i, e = 1. - f;
    vec2 a = e * e * e / 6., b = 2. / 3. - .5 * f * f * (2. - f), c = 2. / 3. - .5 * e * e * (1. + f), d = f * f * f / 6., g = a + b, h = c + d;
    vec2 u = (b / g - .5 + i) / size, v = (d / h + 1.5 + i) / size;
    return g.y * (g.x * textureLod(t, u, 0.).rgb + h.x * textureLod(t, vec2(v.x, u.y), 0.).rgb) + h.y * (g.x * textureLod(t, vec2(u.x, v.y), 0.).rgb + h.x * textureLod(t, v, 0.).rgb);
  }
  /* 흐린 그림들. side 0은 승강장, 1은 눈밭 */
  vec2 shelf(vec2 p, float side, float i) { float k = exp2(-i); return (vec2(side * 520. + 4., 512. * (1. - k) + 8. * i + 4.) + p * vec2(512., 256.) * k) / vec2(1040., 512.); }
  vec3 blurry(vec2 p, float side, float b) {
    float i = min(floor(b), 2.);
    return mix(textureLod(uBlurs, shelf(p, side, i), 0.).rgb, textureLod(uBlurs, shelf(p, side, i + 1.), 0.).rgb, clamp(b - i, 0., 1.));
  }
  /* 흐린 정도 b에서 그림이 번진 각도 (라디안) */
  float wide(float b) { return b < 0. ? .035 * exp2(b * 1.6) : .035 * exp2(b * 1.12); }

  /* ---------- 승강장 ---------- */
  /* 바닥, 벽, 천장으로 된 긴 상자. o에서 d로 본 곳까지의 거리 */
  vec2 sides(vec3 o, vec3 d, float wall) { return (vec2(d.x < 0. ? -wall : wall, d.y < 0. ? -1. : ROOF) - o.xy) / (d.xy + vec2(d.x < 0. ? -1e-5 : 1e-5, d.y < 0. ? -1e-5 : 1e-5)); }
  float box(vec3 o, vec3 d) { vec2 q = sides(o, d, WALL); return min(min(q.x, q.y), 70.); }
  /* 번지는 물결이 재는 거리. 상자의 모서리를 둥글려, 멀리 마지막까지 남은 자리도 네모난 창이 아니라 둥글게 닫힙니다 */
  float bubble(vec3 o, vec3 d, float wall) { vec2 q = pow(max(sides(o, d, wall), vec2(1e-3)), vec2(-2.4)); return length(o + d * min(pow(q.x + q.y, -1. / 2.4), 90.)); }
  /* 불은 먼 곳부터 켜져 옵니다. 켜진 등의 빛은 아직 어두운 곳까지 번집니다 */
  float lamps(float z) { float a = abs(z) - uLamp.y; return uLamp.z + (uLamp.x - uLamp.z) * mix(exp(min(a, 0.) * .36) * .3, 1., smoothstep(-1.6, 2.2, a)); }
  /* 지나가는 열차. 옆면은 사진 한 량을 이어 붙인 띠입니다. w만큼 번져 보입니다 */
  vec4 train(vec3 o, vec3 d, float w) {
    float side = d.x < 0. ? -1. : 1.;
    vec4 car = side < 0. ? uCar[0] : uCar[1];
    if (car.w <= 0.) return vec4(0.);
    float t = (side * EDGE - o.x) / (abs(d.x) < 1e-4 ? side * 1e-4 : d.x);
    vec3 p = o + d * t;
    float dy = w * t + .004, dz = w * t * t / EDGE + .02 + car.z * .3;
    float cover = smoothstep(-dy, dy, p.y + 1.03) * smoothstep(dy, -dy, p.y - TOP);
    vec2 ends = vec2(min(car.x, car.y), max(car.x, car.y));
    cover *= smoothstep(-dz, dz, p.z - ends.x) * smoothstep(dz, -dz, p.z - ends.y);
    if (cover <= .001) return vec4(0.);
    float smear = length(vec2(car.z, dz * 1.6));
    float row = min(smear < .35 ? smear / .35 : 1. + log(smear / .35) / 1.22, 3.), i = min(floor(row), 2.);
    float lod = log2(max(dy * 133., 1.));
    vec2 q = vec2((p.z - car.x) / LONG, (clamp((TOP - p.y) / (TOP + 1.), 0., 1.) * 240. + 8.) / 1024.);
    vec3 c = open(mix(textureLod(uTrain, q + vec2(0., i * .25), min(lod, 3.)).rgb, textureLod(uTrain, q + vec2(0., i * .25 + .25), min(lod, 3.)).rgb, row - i));
    c = mix(c, vec3(.25, .235, .21), smoothstep(3., 5.5, lod) * .7);
    return vec4(c, cover * car.w);
  }
  /* 다가오는 앞머리와 전조등 */
  vec3 head(vec3 o, vec3 d, float w, vec3 back) {
    for (int k = 0; k < 2; k++) {
      vec4 car = uCar[k];
      float way = car.x > car.y ? 1. : -1., side = k == 0 ? -1. : 1.;
      if (car.w <= 0. || car.x * way > 0.) continue;
      vec3 a = vec3(side * (EDGE + .34), -.46, car.x) - o, b = vec3(side * (EDGE + 1.4), -.46, car.x) - o;
      float far = length(a), t = (car.x - o.z) / (abs(d.z) < 1e-4 ? 1e-4 : d.z);
      if (t > 0.) {
        vec3 p = o + d * t; float e = w * t + .02;
        vec2 q = vec2(abs(p.x) - EDGE, p.y); q.x *= sign(p.x * side);
        float in_ = smoothstep(-e, e, q.x) * smoothstep(e, -e, q.x - 1.75) * smoothstep(-e, e, q.y + 1.) * smoothstep(e, -e, q.y - TOP);
        float pane = smoothstep(-e, e, q.x - .18) * smoothstep(e, -e, q.x - 1.57) * smoothstep(-e, e, q.y + .12) * smoothstep(e, -e, q.y - .58);
        back = mix(back, mix(vec3(.035, .034, .036), vec3(.10, .115, .12), pane), in_ * car.w);
      }
      float s = .07 / far, g = s * s + w * w;
      vec2 r = vec2(length(d - a / far), length(d - normalize(b))); r *= r;
      vec2 core = exp(-r / g) * s * s / g, haze = .0007 / (r + .0009 + w * w) * exp(-r * 14.);
      back += vec3(1., .92, .78) * car.w * (dot(core, vec2(70.)) + dot(haze, vec2(1.)) * smoothstep(60., 6., far) * 1.7) * smoothstep(0., 2.5, -car.x * way);
    }
    return back;
  }
  vec3 platform(vec3 o, vec3 d, float b, out float far) {
    float t = box(o, d); vec3 p = o + d * t;
    far = uWave.x > 0. && uWave.x < 90. ? bubble(o, d, WALL) : 0.;
    float w = wide(b);
    vec3 q = p;
    if (uWave.x > 0. && uWave.x < 90.) {                       // 가장자리가 지나가는 자리는 물결처럼 일렁입니다
      float k = (far - uWave.x) / uWave.y;
      q.xz *= 1. + uWave.z * exp(-k * k * .6) * sin(k * 2.2);
    }
    vec2 at = pano(normalize(q));
    vec3 c = b <= -2. ? open(silk(uStation, at)) : b < -1. ? open(mix(silk(uStationSoft, at), silk(uStation, at), -1. - b))
      : b < 0. ? open(mix(blurry(at, 0., 0.), silk(uStationSoft, at), -b)) : open(blurry(at, 0., b));
    float lit = b < 2.5 ? lamps(p.z) : mix(lamps(p.z * .5), lamps(6.), .5);
    c = c * (.42 + .58 * smoothstep(.05, 1.3, dot(c, vec3(.3, .5, .2)))) * vec3(.93, 1., 1.05) * lit;      // 바랜 빛깔을 걷어 내고 그늘을 깊게
    if (uCar[0].w + uCar[1].w > 0.) {
      vec4 car = p.x < 0. ? uCar[0] : uCar[1], on = train(o, d, w);
      if (d.y < 0. && p.y < -.99) {                            // 매끈한 바닥에 비친 열차
        vec4 r = train(p, vec3(d.x, -d.y, d.z), w + .09);
        c = mix(c, r.rgb * (.35 + .65 * lit), r.a * (.05 + .55 * pow(1. - min(-d.y, 1.), 5.)));
      }
      c += c * car.w * exp(-abs(p.z - car.x) * .16) * smoothstep(0., 2., -car.x * (car.x > car.y ? 1. : -1.) + 4.) * uLamp.w;     // 전조등이 벽과 바닥을 훑습니다
      if (far > 0.) far = mix(far, bubble(o, d, EDGE), on.a);
      c = mix(c, on.rgb * (.55 + .45 * lit / max(uLamp.x, .01)) * mix(.6, 1., uLamp.x), on.a);
      c = head(o, d, w, c);
    }
    return c;
  }

  /* ---------- 눈밭 ---------- */
  /* 해가 진 뒤의 하늘. 숲이 높은 쪽 지평선에만 붉은 기운이 남아 있습니다 */
  vec3 heaven(vec3 d, float w) {
    float h = max(d.y, 0.), after = .5 + .5 * (-.643 * d.x - .766 * d.z);
    vec3 rim = mix(vec3(.40, .47, .62), vec3(.93, .60, .53), after * after);
    vec3 c = mix(rim, vec3(.30, .39, .60), smoothstep(0., .16 + w, h));
    c = mix(c, vec3(.115, .185, .37), smoothstep(.06, .52 + w, h));
    c = mix(c, vec3(.05, .09, .21), smoothstep(.4, 1., h));
    vec3 n = mix(vec3(.034, .056, .098), vec3(.0095, .019, .046), smoothstep(0., .3 + w, h));
    n = mix(n, vec3(.0030, .0062, .018), smoothstep(.2, .95, h));
    c = mix(c, mix(vec3(.62, .74, .88), vec3(.115, .27, .60), smoothstep(0., .62 + w, pow(h, .7))), uNight.w);
    return mix(c, n, uNight.x);
  }
  const vec3 POLE = vec3(-.6225, .6691, -.4061);              // 별들이 도는 축
  float star(vec3 d) {
    d = d * uRail.z + cross(POLE, d) * uRail.w + POLE * dot(POLE, d) * (1. - uRail.z);
    vec3 a = abs(d); vec2 q; float f;
    if (a.y > max(a.x, a.z)) { q = d.xz / a.y; f = 1.; } else if (a.x > a.z) { q = d.zy / a.x; f = 2. + sign(d.x); } else { q = d.xy / a.z; f = 5. + sign(d.z); }
    q *= 46.; vec2 i = floor(q); float s = 0.;
    for (int k = 0; k < 4; k++) {
      vec2 c = i + vec2(k & 1, k >> 1) - step(fract(q), vec2(.5));
      vec2 r = vec2(dust(c + f * 37.), dust(c * 1.7 + f * 91.)); float m = dust(c * 2.3 + f * 13.);
      vec2 v = q - c - .15 - r * .7;
      s += smoothstep(.55, 1., m) * exp(-dot(v, v) * mix(1500., 620., pow(m, 30.))) * (.22 + 6. * pow(m, 60.));
    }
    return s;
  }
  /* 눈과 숲이 만나는 높이. 사진에서 8도마다 읽었습니다 (라디안) */
  const float FOOT[33] = float[33](-.0310, -.0330, -.0353, -.0323, -.0307, -.0323, -.0337, -.0384, -.0461, -.0522, -.0599, -.0644, -.0705, -.0752, -.0785, -.0752, -.0705, -.0644, -.0583, -.0522, -.0506, -.0500, -.0490, -.0480, -.0475, -.0414, -.0337, -.0276, -.0215, -.0169, -.0154, -.0169, -.0215);
  float foot(float a) {
    float x = clamp(a * 7.1619724 + 17., 1., 30.), i = floor(x), f = x - i; int k = int(i);
    float p = FOOT[k - 1], q = FOOT[k], r = FOOT[k + 1], s = FOOT[k + 2];
    return q + .5 * f * (r - p + f * (2. * p - 5. * q + 4. * r - s + f * (3. * (q - r) + s - p)));
  }
  /* 숲 밑을 지나가는 먼 열차. 창문에 불이 켜져 있고, 소리는 들리지 않습니다 */
  vec3 passing(vec3 d, float w, vec3 back) {
    float a = atan(d.x, -d.z), x = mod(uRail.x - a + .2, 2.0943951) - .2, e = asin(clamp(d.y, -1., 1.)) - foot(a);
    if (x > .4 || e > .06 || e < -.06) return back;
    const float L = .36, H = .0104;
    float s = max(w * .30, .0009), y = e / H, soft = s / H, in_ = smoothstep(-s, s, x) * smoothstep(s, -s, x - L);
    float at = x / L * 5., car = fract(at), one = fract(car * 8.), sx = s / (L / 40.) * .7, who = floor(at) * 8. + floor(car * 8.);
    float pane = smoothstep(.20 - sx, .20 + sx, one) * smoothstep(.80 + sx, .80 - sx, one) * smoothstep(.02, .07, car) * smoothstep(.98, .93, car) * smoothstep(.44 - soft, .44 + soft, y) * smoothstep(.76 + soft, .76 - soft, y);
    vec3 body = mix(mix(vec3(.13, .15, .215), vec3(.34, .38, .46), uNight.w), vec3(.012, .017, .03), uNight.x) * (.8 + .55 * smoothstep(.78, 1., y));
    vec3 c = body + vec3(1.02, .52, .17) * pane * (.62 + .5 * dust(vec2(who, 3.))) * (1. - uNight.w * .85);
    back = mix(back, c, in_ * smoothstep(-s, s, e) * smoothstep(s, -s, e - H) * uRail.y);
    float under = exp(-max(-e, 0.) / .007) * smoothstep(.002, -.004, e) * in_, r = x * x + (e - H * .3) * (e - H * .3);        // 눈 위에 떨어진 창문의 빛과 전조등
    return back + (vec3(1., .66, .36) * under * .09 + vec3(1., .86, .62) * (.6 * exp(-r / 5e-6) + .10 * exp(-r / 1.6e-4))) * uRail.y * (1. - uNight.w * .8);
  }
  vec3 field(vec3 o, vec3 d, float b) {
    o = spin(o, uTurn.zw); d = spin(d, uTurn.zw);
    vec3 q = d.y < -1e-4 ? normalize(o + d * min((-1. - o.y) / d.y, 400.)) : d;
    vec2 at = pano(q);
    vec2 g = b <= -2. ? silk(uSnow, at).rg : b < -1. ? mix(silk(uSnowSoft, at).rg, silk(uSnow, at).rg, -1. - b)
      : b < 0. ? mix(blurry(at, 1., 0.).rg, silk(uSnowSoft, at).rg, -b) : blurry(at, 1., b).rg;
    float w = wide(b), land = open(g.rrr).r, sky = g.g;
    vec3 up = heaven(d, w);
    vec3 c = land * mix(mix(vec3(.60, .72, 1.02), vec3(.90, .94, 1.02), uNight.w), vec3(.034, .054, .105), uNight.x);
    if (uNight.y > 0.) {
      c += land * textureLod(uAurora, vec2(at.x, .4), 6.).rgb * .34 * uNight.y;                                                       // 눈도 오로라의 빛깔로 물듭니다
      if (d.y > -.12) up += textureLod(uAurora, vec2(at.x, max(d.y, 0.) * .98 + .01), clamp(b * 1.4 + 1.4, 0., 6.)).rgb * uNight.y;
    }
    if (b < 0.) c = mix(c, mix(heaven(vec3(d.x, .06, d.z), w) * .9, vec3(.50, .54, .70) * mix(1., .1, uNight.x), .45), (exp(-abs(d.y) * 24.) * .6 + .05) * smoothstep(.10, -.02, d.y));   // 먼 숲은 저녁 안개에 옅어집니다
    if (uRail.y > 0. && b < -.9) c = passing(d, w, c);
    if (uNight.z > 0. && b < -1. && d.y > 0.) up += vec3(.8, .9, 1.1) * star(d) * uNight.z * smoothstep(.02, .22, d.y);
    return b < 0. ? mix(c, up, sky) : c + up * sky;            // 더 흐린 그림의 땅에는 땅이 차지하는 몫이 이미 곱해져 있습니다
  }

  /* o에서 d로 보이는 것. b는 흐린 정도(-2 또렷함, 0 – 2 금속에 비칠 때, 3 천에 닿는 빛) */
  vec3 world(vec3 o, vec3 d, float b) {
    bool whole = uWave.x <= 0. || uWave.x > 90., inside = uWave.x > 90.;
    if (whole && inside == (uWave.w > .5)) return field(o, d, b);
    float far;
    vec3 c = platform(spin(o, uTurn.xy), spin(d, uTurn.xy), b, far);
    if (whole) return c;
    float deep = far * far * .006, e = uWave.y * (.5 + max(b, 0.)) + deep, k = smoothstep(e, -e, far - uWave.x), rim = (far - uWave.x) / (uWave.y + deep * .8);      // 멀수록 두껍게 재야 화면에서 같은 너비로 보입니다
    if (uWave.w < .5) k = 1. - k;
    if (k > 0.) c = mix(c, field(o, d, b), k);
    return c + vec3(.5, .68, 1.) * exp(-rim * rim * 3.) * uWave.z * 1.6 * (b < 2.5 ? 1. : .2);
  }`;

const vertex = /* glsl */`
  uniform mat4 uRay;
  out vec3 vD;
  void main() { vec4 a = uRay * vec4(position.xy, 1., 1.); vD = a.xyz / a.w - cameraPosition; gl_Position = vec4(position.xy, 1., 1.); }`;
const fragment = /* glsl */`
  precision highp float;
  in vec3 vD;
  out vec4 color;
  uniform float uSoft;                // 배경의 초점이 나간 정도 (-2 – 0)
  uniform vec4 uBead;                 // 단추에서 부풀어 나오는 둥근 막: 화면에서의 자리와 반지름 (px), 진하기
  ${FILM}
  ${WORLD}
  void main() {
    if (shut()) { color = vec4(0., 0., 0., 1.); return; }
    vec3 d = normalize(vD);
    float k = 0.;
    if (uBead.w > 0.) {                                        // 막의 가장자리에서는 뒤가 휘어 보입니다
      vec2 v = gl_FragCoord.xy - uBead.xy; float r = length(v), x = (r - uBead.z) / (uBand.w * .055);
      k = exp(-x * x) * uBead.w;
      vec2 n = v / max(r, 1.) * -x * k * .05 * uBand.w;
      d = normalize(vD + dFdx(vD) * n.x + dFdy(vD) * n.y);
    }
    color = vec4(develop(world(cameraPosition / ${EYE.toFixed(1)}, d, uSoft) + vec3(.55, .72, 1.) * k * k * .07), 1.);
  }`;

/* ---------- 오로라 ----------
   하늘의 반을 펴 놓은 작은 그림에 그려 두고, 배경과 금속이 함께 읽습니다. 커튼은 땅에서 수직으로 선 얇은 막이고,
   그 막을 높이마다 잘라 겹칩니다. 노래의 낮은 소리는 커튼을 밝히고, 높은 소리는 결을 흔들며 옆으로 흘러갑니다 */
const curtain = /* glsl */`
  precision highp float;
  in vec2 vAt;
  out vec4 color;
  uniform float uTime;
  uniform vec4 uTrail[32];            // 지난 3초 남짓의 네 음역
  uniform vec3 uHue[3];               // 커튼의 밑, 가운데, 위
  float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  float noise(vec2 p) { vec2 i = floor(p), f = p - i; f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x), mix(hash(i + vec2(0., 1.)), hash(i + 1.), f.x), f.y); }
  vec4 heard(float ago) { float x = clamp(ago * 10., 0., 30.9), i = floor(x); return mix(uTrail[int(i)], uTrail[int(i) + 1], x - i); }
  void main() {
    float yaw = (vAt.x - .5) * 6.2831853, y = max(vAt.y, .004), r = sqrt(max(1. - y * y, 0.));
    vec3 d = vec3(sin(yaw) * r, y, -cos(yaw) * r), sum = vec3(0.);
    float jitter = hash(gl_FragCoord.xy);
    for (int k = 0; k < 40; k++) {
      float u = (float(k) + jitter) / 40., h = 1. + u * u * 1.9 + u * .25;                // 잘라 본 높이
      vec2 p = d.xz * (h / (y + .055)) * .36;
      if (dot(p, p) > 20.) continue;
      vec2 q = p + .34 * vec2(sin(p.y * 1.25 + uTime * .11), sin(p.x * .9 - uTime * .09)) + .16 * vec2(sin(p.y * 2.9 - uTime * .17 + 1.7), sin(p.x * 2.3 + uTime * .13));
      q += (noise(p * 1.7 + uTime * .03) - .5) * .5;
      float lane = q.y * .74 + .18 * sin(q.x * .8 + 2.1), at = fract(lane), id = floor(lane);
      vec4 s = heard(abs(q.x - 1.1 * sin(id * 2.3)) * .62);                               // 가운데서 들린 소리가 커튼을 따라 옆으로 갑니다
      float fold = exp(-abs(at - .5) * mix(15., 8., s.x)) + .25 * exp(-abs(at - .5) * 3.4);
      float ray = .45 + .55 * noise(vec2(q.x * 15. + id * 17., uTime * .35 + id)) * (.7 + .9 * s.z);
      float body = smoothstep(0., .05, u) * exp(-u * mix(4.6, 2.3, s.y));                 // 밑은 또렷하고 위로 갈수록 옅어집니다
      float shine = fold * ray * body * (.16 + 1.25 * s.x + .7 * s.y) * smoothstep(4.2, 1.2, length(p));
      sum += mix(mix(uHue[0], uHue[1], smoothstep(.04, .30, u)), uHue[2], smoothstep(.26, .8, u)) * shine;
    }
    color = vec4(sum * .085 * smoothstep(.0, .07, vAt.y), 1.);
  }`;

export class Aurora {
  constructor() {
    this.map = new T.WebGLRenderTarget(1024, 256, { type: T.HalfFloatType, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter, wrapS: T.RepeatWrapping, wrapT: T.ClampToEdgeWrapping, depthBuffer: false, colorSpace: T.NoColorSpace });
    this.u = { uTime: { value: 0 }, uTrail: { value: Array.from({ length: 32 }, () => new T.Vector4()) }, uHue: { value: [new T.Vector3(0.16, 1, 0.46), new T.Vector3(0.20, 0.62, 0.95), new T.Vector3(0.72, 0.22, 0.85)] } };
    this.scene = new T.Scene();
    this.cam = new T.PerspectiveCamera();
    const m = new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({ glslVersion: '300 es', vertexShader: 'out vec2 vAt; void main() { vAt = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: curtain, uniforms: this.u, depthTest: false, depthWrite: false }));
    m.frustumCulled = false;
    this.scene.add(m);
  }
  /** t초의 모습을 그립니다. trail은 지난 소리 [낮은 소리 … 높은 소리]를 0.1초마다 적은 것 */
  draw(gl, t, trail) {
    this.u.uTime.value = t;
    if (trail) for (let i = 0; i < 32; i++) this.u.uTrail.value[i].fromArray(trail, i * 4);
    const was = gl.getRenderTarget();
    gl.setRenderTarget(this.map); gl.render(this.scene, this.cam); gl.setRenderTarget(was);
  }
}

const plain = (img, more) => Object.assign(new T.Texture(img), { colorSpace: T.NoColorSpace, flipY: false, generateMipmaps: false, minFilter: T.LinearFilter, magFilter: T.LinearFilter, wrapS: T.RepeatWrapping, wrapT: T.ClampToEdgeWrapping, needsUpdate: true }, more);

/** 두 곳의 그림을 받아 뒤를 채우는 판과, 헤드폰이 함께 쓸 값들을 돌려줍니다 */
export async function loadWorld() {
  const names = ['station', 'station-soft', 'snow', 'snow-soft', 'glow', 'train'];
  const [station, stationSoft, snow, snowSoft, glow, train] = await Promise.all(names.map((n) => picture(`assets/airpods-max/${n}.webp`)));
  const aurora = new Aurora();
  const u = {
    uStation: { value: plain(station) }, uStationSoft: { value: plain(stationSoft) }, uSnow: { value: plain(snow) }, uSnowSoft: { value: plain(snowSoft) },
    uBlurs: { value: plain(glow, { wrapS: T.ClampToEdgeWrapping }) }, uTrain: { value: plain(train, { generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter }) }, uAurora: { value: aurora.map.texture },
    uTurn: { value: new T.Vector4(1, 0, 1, 0) }, uLamp: { value: new T.Vector4(1, -9, 0.03, 0.5) }, uWave: { value: new T.Vector4(0, 0.5, 0.1, 1) },
    uCar: { value: [new T.Vector4(0, 0, 0, 0), new T.Vector4(0, 0, 0, 0)] }, uNight: { value: new T.Vector4(0, 0, 0, 0) }, uRail: { value: new T.Vector4(0, 0, 1, 0) },
    uFilm: { value: new T.Vector4(1, 0.3, 0.02, 0) }, uBand: { value: new T.Vector4(0, 1e5, 1, 1) },
  };
  const own = { ...u, uRay: { value: new T.Matrix4() }, uSoft: { value: -2 }, uBead: { value: new T.Vector4(0, 0, 1, 0) } };
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  const wall = new T.Mesh(g, new T.ShaderMaterial({ glslVersion: '300 es', vertexShader: vertex, fragmentShader: fragment, uniforms: own, depthWrite: false }));
  Object.assign(wall, { frustumCulled: false, renderOrder: 5 });      // 헤드폰을 먼저 그리고, 그 뒤에 남은 자리만 채웁니다
  wall.onBeforeRender = (_, __, cam) => own.uRay.value.multiplyMatrices(cam.matrixWorld, cam.projectionMatrixInverse);
  return {
    wall, u, own, aurora,
    /** 승강장과 눈밭을 돌려 놓습니다 (도) */
    turn(station_, snow_) { u.uTurn.value.set(Math.cos(station_ * RAD), Math.sin(station_ * RAD), Math.cos(snow_ * RAD), Math.sin(snow_ * RAD)); },
  };
}
