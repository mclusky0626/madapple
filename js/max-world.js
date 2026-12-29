/* =====================================================================
   헤드폰이 떠 있는 두 곳. 지하철 승강장과, 노이즈 캔슬링을 켜면 그 자리에 펼쳐지는 눈밭입니다.

   둘 다 360도 사진 한 장씩입니다(tools/airpods-max/places.py). 뒤에 보이는 풍경과 헤드폰에 비치는 풍경이
   같은 식 world() 하나를 부르므로, 열차가 지나가거나 고요가 번지면 금속에 비친 것도 함께 달라집니다.

   길이는 눈높이를 1로 셉니다(약 1.6m). 원점은 헤드폰의 한가운데이고 바닥은 y = -1입니다.
   선로는 z축을 따라 뻗고, 선로 쪽 승강장의 끝은 x = ±3.44입니다.
   ===================================================================== */
import { T, picture, RAD } from './stage.js';

export const EYE = 160;             // 눈높이 (cm). 헤드폰의 좌표는 cm입니다
export const CAR = 13.3;            // 열차 한 량의 길이
export const LEVEL = { sharp: -2, soft: -1, gloss: 0, metal: 2, cloth: 3 };   // 흐린 정도

/* 카메라와 헤드폰이 함께 쓰는 필름. 밝은 곳은 천천히 희어지고, 네 귀퉁이는 조금 어둡습니다 */
export const FILM = /* glsl */`
  uniform vec4 uFilm;                 // 밝기, 귀퉁이의 어두움, 알갱이, 알갱이가 바뀌는 때
  uniform vec2 uSize;                 // 캔버스의 크기 (px)
  float dust(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  vec3 develop(vec3 c) {
    vec2 at = gl_FragCoord.xy / uSize - .5;
    c *= uFilm.x * (1. - uFilm.y * smoothstep(.08, .62, dot(at, at) * 1.25));
    c = clamp(c * (2.51 * c + .03) / (c * (2.43 * c + .59) + .14), 0., 1.);
    c = mix(c * 12.92, 1.055 * pow(max(c, vec3(1e-5)), vec3(1. / 2.4)) - .055, step(.0031308, c));
    float g = dust(gl_FragCoord.xy + uFilm.w) + dust(gl_FragCoord.xy * 1.37 + 71.7 + uFilm.w) - 1.;
    return c + g * (.0045 + uFilm.z * (1. - c) * smoothstep(0., .25, c));
  }`;

export const WORLD = /* glsl */`
  uniform sampler2D uStation, uStationSoft, uSnow, uSnowSoft, uBlurs, uTrain, uAurora;
  uniform vec4 uTurn;                 // 승강장과 눈밭을 돌려 놓은 각도 (cos, sin, cos, sin)
  uniform vec4 uLamp;                 // 승강장의 불: 켜진 곳의 밝기, 불이 켜져 오는 자리, 꺼진 곳의 밝기, 열차가 비추는 정도
  uniform vec3 uWave;                 // 고요가 번진 거리, 가장자리의 두께, 가장자리가 휘는 정도
  uniform vec4 uCar[2];               // 왼쪽과 오른쪽 선로의 열차: 앞머리의 z, 꼬리의 z, 흔들려 번지는 길이(m), 있는 정도
  uniform vec4 uNight;                // 눈밭의 밤: 밤이 된 정도, 오로라, 별, 눈의 밝기
  const float EDGE = ${3.44}, WALL = 5.6, ROOF = 3.1, TOP = .805, LONG = ${CAR.toFixed(1)};

  vec3 open(vec3 c) { c = pow(c, vec3(2.2)); return c / (1.012 - c); }
  /* 사진을 크게 늘려도 화소가 네모나게 보이지 않도록 둥글게 잇습니다 */
  vec3 silk(sampler2D t, vec2 uv) {
    vec2 size = vec2(textureSize(t, 0)), p = uv * size - .5, i = floor(p), f = p - i, e = 1. - f;
    vec2 a = e * e * e / 6., b = 2. / 3. - .5 * f * f * (2. - f), c = 2. / 3. - .5 * e * e * (1. + f), d = f * f * f / 6., g = a + b, h = c + d;
    vec2 u = (b / g - .5 + i) / size, v = (d / h + 1.5 + i) / size;
    return g.y * (g.x * textureLod(t, u, 0.).rgb + h.x * textureLod(t, vec2(v.x, u.y), 0.).rgb) + h.y * (g.x * textureLod(t, vec2(u.x, v.y), 0.).rgb + h.x * textureLod(t, v, 0.).rgb);
  }
  vec2 pano(vec3 d) { return vec2(atan(d.x, -d.z) * .1591549 + .5, .5 - asin(clamp(d.y, -1., 1.)) * .3183099); }
  vec3 spin(vec3 d, vec2 k) { return vec3(d.x * k.x + d.z * k.y, d.y, d.z * k.x - d.x * k.y); }
  /* 흐린 그림들. side 0은 승강장, 1은 눈밭 */
  vec2 shelf(vec2 p, float side, float i) { float k = exp2(-i); return (vec2(side * 520. + 4., 512. * (1. - k) + 8. * i + 4.) + p * vec2(512., 256.) * k) / vec2(1040., 512.); }
  vec3 blurry(vec2 p, float side, float b) {
    float i = min(floor(b), 2.);
    return mix(textureLod(uBlurs, shelf(p, side, i), 0.).rgb, textureLod(uBlurs, shelf(p, side, i + 1.), 0.).rgb, clamp(b - i, 0., 1.));
  }
  /* 흐린 정도 b의 번진 각도 (라디안) */
  float wide(float b) { return b < 0. ? .035 * exp2(b * 1.6) : .035 * exp2(b * 1.12); }

  /* ---------- 승강장 ---------- */
  /* 바닥, 벽, 천장으로 된 긴 상자. o에서 d로 본 곳까지의 거리 */
  float box(vec3 o, vec3 d) {
    vec2 q = (vec2(d.x < 0. ? -WALL : WALL, d.y < 0. ? -1. : ROOF) - o.xy) / (d.xy + vec2(d.x < 0. ? -1e-5 : 1e-5, d.y < 0. ? -1e-5 : 1e-5));
    return min(min(q.x, q.y), 70.);
  }
  /* 등은 한 칸씩 차례로 켜집니다. 켜진 칸의 빛은 옆 칸까지 번집니다 */
  float lamps(float z) {
    float a = abs(z) / 3.2 - .5, i = floor(a), f = smoothstep(.1, .9, a - i);
    vec2 on = smoothstep(uLamp.y - .4, uLamp.y + .4, vec2(i, i + 1.) * 3.2 + 1.6);
    return mix(uLamp.z, uLamp.x, mix(on.x, on.y, f));
  }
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
      float s = .075 / far, g = s * s + w * w;
      vec2 r = vec2(length(d - a / far), length(d - normalize(b))); r *= r;
      vec2 core = exp(-r / g) * s * s / g, haze = .0011 / (r + .0016 + w * w) * exp(-r * 9.);
      back += vec3(1., .93, .8) * car.w * (dot(core, vec2(90.)) + dot(haze, vec2(1.)) * smoothstep(60., 6., far) * 2.4) * smoothstep(0., 2.5, -car.x * way);
    }
    return back;
  }
  vec3 platform(vec3 o, vec3 d, float b, out float far) {
    float t = box(o, d); vec3 p = o + d * t;
    far = length(p);
    float w = wide(b);
    vec3 q = p;
    if (uWave.x > 0.) {                                        // 고요의 가장자리가 지나가는 자리는 물결처럼 일렁입니다
      float k = (far - uWave.x) / uWave.y;
      q *= 1.; q.xz *= 1. + uWave.z * exp(-k * k * .6) * sin(k * 2.2);
    }
    vec2 at = pano(normalize(q));
    vec3 c = b <= -2. ? open(silk(uStation, at)) : b < -1. ? open(mix(textureLod(uStationSoft, at, 0.).rgb, silk(uStation, at), -1. - b))
      : b < 0. ? open(mix(blurry(at, 0., 0.), textureLod(uStationSoft, at, 0.).rgb, -b)) : open(blurry(at, 0., b));
    float lit = b < 2.5 ? lamps(p.z) : mix(lamps(p.z * .5), lamps(6.), .5);
    c = c * (.42 + .58 * smoothstep(.05, 1.3, dot(c, vec3(.3, .5, .2)))) * vec3(.93, 1., 1.05) * lit;      // 바랜 빛깔을 걷어 내고 그늘을 깊게
    if (uCar[0].w + uCar[1].w > 0.) {
      /* 창에서 새어 나온 빛과 전조등이 바닥과 벽을 비춥니다 */
      vec4 car = p.x < 0. ? uCar[0] : uCar[1];
      vec4 on = train(o, d, w);
      if (d.y < 0. && p.y < -.99) {                            // 매끈한 바닥에 비친 열차
        vec3 m = vec3(d.x, -d.y, d.z); float f = .05 + .55 * pow(1. - min(-d.y, 1.), 5.);
        vec4 r = train(p, m, w + .09);
        c = mix(c, r.rgb * (.35 + .65 * lit), r.a * f);
      }
      float near = car.w * exp(-abs(p.z - car.x) * .16) * smoothstep(0., 2., -car.x * (car.x > car.y ? 1. : -1.) + 4.);
      c += c * near * uLamp.w;
      if (on.a > 0.) { float ty = ((p.x < 0. ? -EDGE : EDGE) - o.x) / d.x; far = mix(far, length(o + d * ty), step(.5, on.a)); }
      c = mix(c, on.rgb * (.55 + .45 * lit / max(uLamp.x, .01)) * mix(.6, 1., uLamp.x), on.a);
      c = head(o, d, w, c);
    }
    return c;
  }

  /* ---------- 눈밭 ---------- */
  /* 해가 진 뒤의 하늘. 지평선 가까이에만 붉은 기운이 남아 있고, 밤이 되면 별이 뜹니다 */
  vec3 heaven(vec3 d, float w) {
    float h = max(d.y, 0.), after = .5 + .5 * d.x * .35 - .5 * d.z * .93;
    vec3 rim = mix(vec3(.40, .47, .62), vec3(.93, .60, .53), after * after);
    vec3 c = mix(rim, vec3(.30, .39, .60), smoothstep(0., .16 + w, h));
    c = mix(c, vec3(.115, .185, .37), smoothstep(.06, .52 + w, h));
    c = mix(c, vec3(.05, .09, .21), smoothstep(.4, 1., h));
    vec3 n = mix(vec3(.030, .050, .085), vec3(.0085, .017, .040), smoothstep(0., .3 + w, h));
    n = mix(n, vec3(.0028, .0055, .016), smoothstep(.2, .95, h));
    return mix(c, n, uNight.x);
  }
  float star(vec3 d) {
    vec3 a = abs(d); vec2 q; float f;
    if (a.y > max(a.x, a.z)) { q = d.xz / a.y; f = 1.; } else if (a.x > a.z) { q = d.zy / a.x; f = 2. + sign(d.x); } else { q = d.xy / a.z; f = 5. + sign(d.z); }
    q *= 46.; vec2 i = floor(q); float s = 0.;
    for (int k = 0; k < 4; k++) {
      vec2 c = i + vec2(k & 1, k >> 1) - step(fract(q), vec2(.5));
      vec2 r = vec2(dust(c + f * 37.), dust(c * 1.7 + f * 91.)); float m = dust(c * 2.3 + f * 13.);
      vec2 v = q - c - .15 - r * .7;
      s += smoothstep(.62, 1., m) * exp(-dot(v, v) * mix(620., 210., m * m)) * (.25 + 5. * pow(m, 24.));
    }
    return s;
  }
  vec3 field(vec3 o, vec3 d, float b) {
    vec3 q = d;
    if (d.y < -1e-4) { vec3 p = o + d * min((-1. - o.y) / d.y, 400.); q = normalize(p); }
    vec2 at = pano(spin(q, uTurn.zw));
    vec2 g = b <= -2. ? silk(uSnow, at).rg : b < -1. ? mix(textureLod(uSnowSoft, at, 0.).rg, silk(uSnow, at).rg, -1. - b)
      : b < 0. ? mix(blurry(at, 1., 0.).rg, textureLod(uSnowSoft, at, 0.).rg, -b) : blurry(at, 1., b).rg;
    float w = wide(b), land = open(g.rrr).r, sky = g.g;
    vec3 up = heaven(d, w);
    vec3 c = land * mix(vec3(.60, .72, 1.02), vec3(.030, .047, .092), uNight.x) * uNight.w;
    if (uNight.y > 0.) c += land * textureLod(uAurora, vec2(.5, .06), 0.).rgb * .3 * uNight.y;             // 눈은 오로라의 빛깔로 물듭니다
    float haze = exp(-abs(d.y) * 26.) * .62 + .06;             // 먼 숲은 저녁 안개에 옅어집니다
    if (b < 0.) c = mix(c, heaven(vec3(d.x, .02, d.z), w) * .82, haze * smoothstep(.10, -.02, d.y) );
    if (uNight.y > 0. && d.y > -.1) up += textureLod(uAurora, pano(d), max(b + 1., 0.)).rgb * uNight.y;
    if (uNight.z > 0. && b < -1. && d.y > 0.) up += vec3(.8, .9, 1.1) * star(d) * uNight.z * smoothstep(.02, .22, d.y);
    return b < 0. ? mix(c, up, sky) : c + up * sky;            // 더 흐린 그림의 땅에는 땅이 차지하는 몫이 이미 곱해져 있습니다
  }

  /* o에서 d로 보이는 것. b는 흐린 정도(-2 또렷함 – 3 천에 닿는 빛) */
  vec3 world(vec3 o, vec3 d, float b) {
    if (uWave.x > 90.) return field(o, d, b);
    float far;
    vec3 c = platform(spin(o, uTurn.xy), spin(d, uTurn.xy), b, far);
    if (uWave.x <= 0.) return c;
    float e = uWave.y * (.5 + max(b, 0.)), k = smoothstep(e, -e, far - uWave.x);
    if (k > 0.) c = mix(c, field(o, d, b), k);
    float rim = (far - uWave.x) / uWave.y;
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
    vec3 d = normalize(vD);
    float k = 0.;
    if (uBead.w > 0.) {                                        // 막의 가장자리에서는 뒤가 휘어 보입니다
      vec2 v = gl_FragCoord.xy - uBead.xy; float r = length(v);
      float x = (r - uBead.z) / (uSize.y * .035);
      k = exp(-x * x) * uBead.w;
      vec2 n = v / max(r, 1.) * k * .05;
      d = normalize(d + dFdx(vD) * n.x * uSize.y * .9 + dFdy(vD) * n.y * uSize.y * .9);
    }
    vec3 c = world(cameraPosition / ${EYE.toFixed(1)}, d, uSoft) + vec3(.55, .72, 1.) * k * .10;
    color = vec4(develop(c), 1.);
  }`;

const plain = (img, more) => Object.assign(new T.Texture(img), { colorSpace: T.NoColorSpace, flipY: false, generateMipmaps: false, minFilter: T.LinearFilter, magFilter: T.LinearFilter, wrapS: T.RepeatWrapping, wrapT: T.ClampToEdgeWrapping, needsUpdate: true }, more);

/** 두 곳의 그림을 받아 뒤를 채우는 판과, 헤드폰이 함께 쓸 값들을 돌려줍니다 */
export async function loadWorld() {
  const names = ['station', 'station-soft', 'snow', 'snow-soft', 'glow', 'train'];
  const [station, stationSoft, snow, snowSoft, glow, train] = await Promise.all(names.map((n) => picture(`assets/airpods-max/${n}.webp`)));
  const blank = Object.assign(new T.DataTexture(new Uint8Array(4), 1, 1), { needsUpdate: true });
  const u = {
    uStation: { value: plain(station) }, uStationSoft: { value: plain(stationSoft) }, uSnow: { value: plain(snow) }, uSnowSoft: { value: plain(snowSoft) },
    uBlurs: { value: plain(glow, { wrapS: T.ClampToEdgeWrapping }) }, uTrain: { value: plain(train, { generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter }) }, uAurora: { value: blank },
    uTurn: { value: new T.Vector4(1, 0, 1, 0) }, uLamp: { value: new T.Vector4(1, -9, 0.03, 0.5) }, uWave: { value: new T.Vector3(0, 0.5, 0.1) },
    uCar: { value: [new T.Vector4(0, 0, 0, 0), new T.Vector4(0, 0, 0, 0)] }, uNight: { value: new T.Vector4(0, 0, 0, 1) },
    uFilm: { value: new T.Vector4(1, 0.3, 0.02, 0) }, uSize: { value: new T.Vector2(1, 1) },
  };
  const own = { ...u, uRay: { value: new T.Matrix4() }, uSoft: { value: LEVEL.sharp }, uBead: { value: new T.Vector4(0, 0, 1, 0) } };
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  const wall = new T.Mesh(g, new T.ShaderMaterial({ glslVersion: '300 es', vertexShader: vertex, fragmentShader: fragment, uniforms: own, depthWrite: false }));
  Object.assign(wall, { frustumCulled: false, renderOrder: 5 });      // 헤드폰을 먼저 그리고, 그 뒤에 남은 자리만 채웁니다
  wall.onBeforeRender = (_, __, cam) => own.uRay.value.multiplyMatrices(cam.matrixWorld, cam.projectionMatrixInverse);
  return {
    wall, u, own,
    /** 승강장과 눈밭을 돌려 놓습니다 (도) */
    turn(station, snow) { u.uTurn.value.set(Math.cos(station * RAD), Math.sin(station * RAD), Math.cos(snow * RAD), Math.sin(snow * RAD)); },
  };
}
