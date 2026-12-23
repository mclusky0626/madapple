/* =====================================================================
   소리가 보이는 바닥.

   가만히 있을 때는 이음매 없는 스튜디오 바닥이지만 실은 네모 기둥이 빽빽하게 서 있습니다.
   기둥마다의 높이와 빠르기는 작은 그림 한 장에 담아 GPU에서 셈하고,
   그늘과 그림자도 기둥 단위의 그림으로 한 번에 구한 뒤 기둥을 세울 때 읽어 씁니다.
   그래서 기둥이 4만 개여도 셈은 가로세로 200칸짜리 그림 몇 장으로 끝납니다.
   ===================================================================== */
import { T } from './stage.js';
import { LIGHT } from './pods.js';
import { town } from './town.js';

const WAVES = 6;
const HORNS = 4;
const SAY = 8;

/** 화면 가득한 세모 하나로 그림을 그리는 도구 */
export class Pass {
  constructor(fragmentShader, uniforms, extra) {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    this.material = new T.ShaderMaterial({ glslVersion: '300 es', vertexShader: 'void main() { gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader, uniforms, depthTest: false, depthWrite: false, blending: T.NoBlending, ...extra });
    this.scene = new T.Scene();
    const m = new T.Mesh(g, this.material);
    m.frustumCulled = false;
    this.scene.add(m);
    this.cam = new T.PerspectiveCamera();
  }
  run(gl, target) {
    const back = gl.getRenderTarget();
    gl.setRenderTarget(target);
    gl.render(this.scene, this.cam);
    gl.setRenderTarget(back);
  }
}

const GRID = (n) => /* glsl */`
  #define N ${n}
  uniform float uPitch;
  vec2 spot(ivec2 c) { vec2 p = (vec2(c) - .5 * float(N - 1)) * uPitch; return vec2(p.x, -p.y); }`;

/* ---------- 높이: 기둥마다 스프링 하나 ----------
   r 스프링의 높이, g 빠르기, b 스프링을 거치지 않는 물결, a 도시가 서 있는 정도 */
const MOVE = (n) => /* glsl */`
  precision highp float;
  out vec4 color;
  ${GRID(n)}
  uniform sampler2D uPast, uTown, uHistory, uWords, uCoverA, uCoverB;
  uniform float uDt, uTime, uRise, uHush, uDin, uSong, uRelief, uCoverSize, uTurn;
  uniform vec3 uHeart;
  uniform vec4 uRipple[${WAVES}];
  uniform vec4 uHorn[${HORNS}];
  uniform float uSay[${SAY}];
  uniform vec4 uWordBox;       // 글자판의 가운데와 크기
  float grey(sampler2D t, vec2 uv) { return dot(textureLod(t, uv, 2.6).rgb, vec3(.3, .55, .15)); }
  void main() {
    ivec2 c = ivec2(gl_FragCoord.xy);
    vec2 p = spot(c);
    vec4 s = texelFetch(uPast, c, 0), t = texelFetch(uTown, c, 0);
    float r = length(p), want = 0., k = 90., d = 15., wave = 0.;

    // 도시
    float gone = uHush > 0. ? smoothstep(-.6, .6, uHush - length(vec3(p.x, 0., p.y) - uHeart)) : 0.;
    float up = smoothstep(0., 1., uRise * 1.75 - t.a * .75) * (1. - gone);
    if (uRise > 0.) {
      want += t.r * up;
      if (t.b < .5) want += up * uDin * t.r * .012 * sin(uTime * (31. + t.g * 37.) + t.g * 90.);
      k = mix(58., 230., gone);
      d = mix(12., 19., gone);
      float e = length(vec3(p.x, 0., p.y) - uHeart) - uHush;       // 고요가 지나가는 앞자락이 바닥을 살짝 밀어 올립니다
      if (uHush > 0.) wave += 1.1 * exp(-e * e * .16) * exp(-r * .012);
    }
    for (int i = 0; i < ${HORNS}; i++) if (uHorn[i].w > 0.) {
      float q = length(p - uHorn[i].xy) - uHorn[i].z * 34.;
      wave += uHorn[i].w * .5 * exp(-q * q * .3) * exp(-uHorn[i].z * 2.4) * up;
    }

    // 뚜껑이 닫히고 열리는 소리: 한 번 치고 퍼지는 물결
    for (int i = 0; i < ${WAVES}; i++) if (uRipple[i].w > 0.) {
      float l = length(p - uRipple[i].xy), q = l - uRipple[i].z * 52.;
      wave += uRipple[i].w * cos(q * 1.15) * exp(-q * q * .1) * exp(-l * .046) * smoothstep(1.2, 5., l) * exp(-uRipple[i].z * .7);
    }

    // 노래: 가운데서 난 소리가 시간의 순서대로 밖으로 번집니다. 바깥일수록 조금 전에 들은 소리입니다
    if (uSong > 0.) {
      vec4 e = textureLod(uHistory, vec2(min(r / 62., .995), .5), 0.);
      float fall = smoothstep(1., 9., r) * exp(-max(0., r - 20.) * .03);
      wave += uSong * fall * (2.7 * e.r * e.r + 1.25 * e.g + .5 * e.b * (.6 + .4 * sin(r * 1.7)));
      if (uRelief > 0.) {
        vec2 uv = p / uCoverSize * vec2(1., 1.) + .5;
        vec2 o = max(abs(uv - .5) - .5, 0.);
        float m = exp(-dot(o, o) * 90.);
        float g = mix(grey(uCoverA, uv), grey(uCoverB, uv), smoothstep(-.12, .12, uTurn * 1.5 - .1 - length(uv - .5)));
        want += uRelief * m * g * (1.1 + 1.1 * e.g);
      }
      k = 130.; d = 21.;
    }

    // 목소리: 글자가 소리 나는 만큼 솟습니다
    vec2 q = (p - uWordBox.xy) / uWordBox.zw + .5;
    if (q.x > 0. && q.x < 1. && q.y > 0. && q.y < 1.) {
      vec4 w = textureLod(uWords, vec2(q.x, 1. - q.y), 0.);
      int who = int(w.g * 255. / 16. + .5);
      float say = who < ${SAY} ? uSay[who] : 0.;
      want += w.r * say;
      if (w.r > .02) { k = 210.; d = 21.; }
    }

    vec2 x = s.rg;
    float h = uDt / 4.;
    for (int i = 0; i < 4; i++) { x.y += ((want - x.x) * k - x.y * d) * h; x.x += x.y * h; }
    color = vec4(max(x.x, -.5), x.y, wave, mix(s.a, up, 1. - exp(-uDt * 9.)));
  }`;

/* ---------- 빛: 기둥마다 하늘이 얼마나 열렸는지(r), 그림자가 어느 높이까지 차 있는지(g) ---------- */
const LITE = (n) => /* glsl */`
  precision highp float;
  out vec4 color;
  ${GRID(n)}
  uniform sampler2D uState;
  uniform vec3 uSun;
  float high(ivec2 c) { vec4 s = texelFetch(uState, clamp(c, ivec2(0), ivec2(N - 1)), 0); return s.r + s.b; }
  void main() {
    ivec2 c = ivec2(gl_FragCoord.xy);
    float h = high(c), shut = 0.;
    for (int a = 0; a < 8; a++) {
      ivec2 dir = ivec2(a == 0 || a == 1 || a == 7 ? 1 : a > 2 && a < 6 ? -1 : 0, a > 0 && a < 4 ? 1 : a > 4 ? -1 : 0);
      float len = (a & 1) == 1 ? 1.4142 : 1., top = 0.;
      for (int i = 1; i < 7; i++) {
        int k = i < 4 ? i : i == 4 ? 5 : i == 5 ? 8 : 12;
        top = max(top, (high(c + dir * k) - h) / ((float(k) - .25) * len * uPitch));
      }
      shut += top * top / (1. + top * top);
    }
    vec2 go = normalize(uSun.xz) * vec2(1., -1.);
    float fall = uSun.y / length(uSun.xz) * uPitch, full = -4.;
    for (int i = 1; i < 30; i++) full = max(full, high(c + ivec2(round(go * float(i)))) - float(i) * fall);
    color = vec4(1. - shut / 8., full, h, 1.);
  }`;

/* ---------- 기둥 ---------- */
/* 고요는 이어버드에서 번지는 흰 방울입니다. 시선이 그 속을 길게 지날수록 바깥이 흐려집니다 */
const HUSH = /* glsl */`
  float through(vec3 o, vec3 d, float far) {
    if (uHush <= 0.) return 0.;
    vec3 c = o - uHeart;
    float b = dot(c, d), q = b * b - dot(c, c) + uHush * uHush;
    if (q <= 0.) return 0.;
    q = sqrt(q);
    return max(0., min(far, q - b) - max(0., -b - q));
  }
  float milk(float l) { return 1. - exp(-l * .055 - l * l * .0016); }`;

/* 뒤에서 비추는 둥근 빛. 줄어들면 그 바깥부터 방이 어두워집니다 (화면의 화소로 자리, 반지름, 켜짐) */
const SPOT = /* glsl */`
  uniform vec4 uSpot;
  float spotted() { return uSpot.w > 0. ? 1. - smoothstep(uSpot.z * .4, uSpot.z, distance(gl_FragCoord.xy, uSpot.xy)) : 1.; }`;

const NIGHT = /* glsl */`
  float rnd(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  /* 불 켜진 창. u는 벽을 따라, v는 위로 (창 하나가 1) */
  vec3 windows(vec2 q, float id, float late) {
    vec2 px = fwidth(q), i = floor(q), f = fract(q);
    float far = smoothstep(.35, 1., max(px.x, px.y));
    float style = fract(id * 17.3), busy = mix(.2, .62, fract(id * 7.7));
    float row = rnd(vec2(i.y, id * 91.)), lit = step(1. - busy, rnd(i + id * 57.)) * .85 + step(.93, row) * .5;
    vec2 e = style > .6 ? vec2(.04, .3) : vec2(.18, .24);          // 통유리 건물과 창이 난 건물
    vec2 g = smoothstep(e - px, e + px, f) * smoothstep(e - px, e + px, 1. - f);
    float level = .35 + .9 * rnd(i.yx + id * 13.);
    float on = mix(g.x * g.y * lit * level, busy * .32, far);
    float tone = fract(id * 29.7);
    vec3 warm = tone < .55 ? vec3(1., .66, .34) : tone < .85 ? vec3(1., .87, .7) : vec3(.6, .8, 1.);
    return warm * on * late;
  }
  /* 큰길의 불빛. x는 길을 따라, y는 길을 가로질러 (칸 단위) */
  vec3 cars(float x, float y, float id, float time, float px) {
    float way = y > 0. ? 1. : -1.;
    vec3 c = vec3(0.);
    float lane = abs(abs(y) - .75);
    for (int k = 0; k < 2; k++) {
      float gap = k == 0 ? 6.5 : 9.7, v = k == 0 ? 5.2 : 3.4;
      float a = x * way / gap - time * v / gap + float(k) * .37 + id;
      float i = floor(a), f = fract(a) - .5;
      if (rnd(vec2(i, id * 31. + float(k))) < .34) continue;
      float side = exp(-lane * lane * 14.);
      float head = exp(-pow(max(0., f - .02) * gap * .8, 2.) * .6) * step(.0, f), tail = exp(-pow(max(0., -f - .02) * gap, 2.) * 2.4) * step(f, 0.);
      c += side * (vec3(1., .93, .8) * head * .9 + vec3(1., .07, .03) * tail * 1.1);
    }
    return c;
  }`;

export const SKY = /* glsl */`
  uniform vec3 uDusk, uDeep;
  uniform float uGlint;
  float grain(vec2 p) { p = fract(p * vec2(233.34, 851.73)); p += dot(p, p + 23.45); return fract(p.x * p.y); }
  /* 바닥 너머까지 이어지는 밤. 멀리 선 건물의 윤곽과 불빛은 방향만으로 셈합니다 */
  vec3 night(vec3 d, float blur) {
    float e = d.y;
    vec3 c = mix(uDusk, uDeep, smoothstep(-.05, .5, e));
    c += uDusk * 1.5 * exp(-max(e, 0.) * 13.);
    float a = atan(d.x, -d.z) / 6.28318;
    for (int k = 0; k < 2; k++) {
      float count = k == 0 ? 170. : 110., x = a * count, i = floor(x), f = fract(x);
      float t = .012 + (k == 0 ? .05 : .085) * pow(grain(vec2(i, float(k) + 3.)), 2.2);
      float in1 = smoothstep(.02 + blur, -blur, e - t) ;
      vec3 wall = mix(uDusk * .5, uDeep, .55 + .25 * float(k));
      vec2 q = vec2(f * 5., e * 360.), w = floor(q), g = fract(q) - .5;
      float on = step(.62, grain(w + i * 7.1)) * smoothstep(.45, .1, max(abs(g.x), abs(g.y)));
      c = mix(c, wall + vec3(1., .72, .42) * on * uGlint * (1. - blur * 6.) * step(0., e), in1 * (k == 0 ? .75 : .95));
    }
    return c;
  }`;

const pinVertex = (n) => /* glsl */`
  ${GRID(n)}
  uniform sampler2D uState, uTown;
  flat out ivec2 vCell;
  flat out vec4 vNear, vPlan;
  flat out vec3 vDir;
  flat out vec2 vHigh;
  out vec3 vW;
  out vec2 vIn;
  float high(ivec2 c) { vec4 s = texelFetch(uState, clamp(c, ivec2(0), ivec2(N - 1)), 0); return s.r + s.b; }
  void main() {
    ivec2 c = ivec2(gl_InstanceID % N, gl_InstanceID / N);
    vec2 p = spot(c);
    vec4 s = texelFetch(uState, c, 0);
    float h = s.r + s.b;
    vNear = vec4(high(c + ivec2(-1, 0)), high(c + ivec2(1, 0)), high(c + ivec2(0, 1)), high(c + ivec2(0, -1)));   // -x, +x, -z, +z
    float next = normal.x < -.5 ? vNear.x : normal.x > .5 ? vNear.y : normal.z < -.5 ? vNear.z : normal.z > .5 ? vNear.w : h;
    vCell = c;
    vDir = normal;
    vHigh = vec2(h, s.a);
    vPlan = texelFetch(uTown, c, 0);
    vIn = position.xz;
    vW = vec3(p.x + position.x * uPitch * 1.002, position.y > .5 ? h : min(next, h), p.y + position.z * uPitch * 1.002);
    gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.);
  }`;

const pinFragment = (n) => /* glsl */`
  precision highp float;
  ${GRID(n)}
  flat in ivec2 vCell;
  flat in vec4 vNear, vPlan;
  flat in vec3 vDir;
  flat in vec2 vHigh;
  in vec3 vW;
  in vec2 vIn;
  out vec4 color;
  uniform sampler2D uLit, uCoverA, uCoverB;
  uniform vec3 uSun, uPaper, uPaperInk, uHeart;
  uniform vec4 uCast[8];         // 떠 있는 덩어리 (자리, 반지름)
  uniform vec4 uCase;            // 케이스의 자리(x, z), 바닥에서 뜬 높이, 있는지
  uniform vec4 uHorn[${HORNS}];
  uniform vec3 uHue[${HORNS}];
  uniform float uNight, uHush, uTime, uTint, uCoverSize, uTurn, uAmbient, uFar, uGlowUp, uGloss, uClearTo, uLamp;
  ${LIGHT}
  ${SKY}
  ${HUSH}
  ${SPOT}
  ${NIGHT}

  /* 바닥에 선 케이스: 위에서 보면 알약 모양이고, 밑면은 둥글어 가운데만 바닥에 닿습니다 */
  float pill(vec2 p) { p -= uCase.xy; return length(vec2(max(abs(p.x) - 2.01, 0.), p.y)) - 1.09; }
  float inset(float y) { float u = max(.95 - y, 0.); return .95 - sqrt(max(.9025 - u * u, 0.)); }

  vec3 paint(vec2 p, out float much) {
    vec2 uv = p / uCoverSize + .5, o = max(abs(uv - .5) - .5, 0.);
    float out1 = length(o), lod = 2.6 + min(out1 * 30., 3.5);
    float t = smoothstep(-.1, .1, uTurn * 1.5 - .1 - length(uv - .5));
    much = uTint * exp(-out1 * 7.);
    return mix(textureLod(uCoverA, uv, lod).rgb, textureLod(uCoverB, uv, lod).rgb, t);
  }

  void main() {
    vec3 V = cameraPosition - vW;
    float far = length(V);
    V /= far;
    vec2 p = vW.xz, in1 = clamp(vIn, -.5, .5);      // 가장자리의 점은 칸 밖까지 넘겨 재므로 안으로 되돌립니다
    bool top = vDir.y > .5;
    vec2 at = vec2(vW.x, -vW.z) / (float(N) * uPitch) + .5;
    vec4 soft = texture(uLit, at);
    float px = fwidth(vIn.x + vIn.y);
    vec3 n = vDir;
    float vis, sun;
    if (top) {
      vis = soft.r;
      // 옆 기둥이 만드는 그늘: 끝없는 벽 옆에서 잃는 하늘의 몫
      vec4 x = vec4(.5 + in1.x, .5 - in1.x, .5 + in1.y, .5 - in1.y) * uPitch + .02;
      vec4 g = max(vNear - vHigh.x, 0.);
      vec4 lost = .5 * (1. - x / sqrt(x * x + g * g));
      vis *= mix(1., (1. - lost.x) * (1. - lost.y) * (1. - lost.z) * (1. - lost.w), .8);
      sun = smoothstep(-.09, .09, vW.y - soft.g + .1);
      // 모서리를 둥글린 것처럼 보이게: 옆이 낮으면 가장자리가 그쪽으로 기웁니다
      vec4 low = clamp((vHigh.x - vNear) * 9., 0., 1.);
      vec4 e = smoothstep(vec4(.1 + px), vec4(0.), vec4(.5 + in1.x, .5 - in1.x, .5 + in1.y, .5 - in1.y)) * low;
      vec2 slope = clamp(vec2(vNear.y - vNear.x, vNear.w - vNear.z) / (4. * uPitch), -.5, .5) * step(vPlan.r * vHigh.y, .4);
      n = normalize(vec3((e.y - e.x) * .8 - slope.x * .8, 1., (e.w - e.z) * .8 - slope.y * .8));
    } else {
      ivec2 f = clamp(vCell + ivec2(int(vDir.x), -int(vDir.z)), ivec2(0), ivec2(N - 1));
      vec4 front = texelFetch(uLit, f, 0);
      float rise = max(vW.y - front.b, 0.);
      vis = mix(front.r, 1., smoothstep(0., 3.4, rise)) * (1. - .42 * exp(-rise * 3.4));
      sun = smoothstep(-.08, .08, vW.y - front.g);
    }

    // 떠 있는 것들의 그림자
    float lost = 0., shade = 1.;
    for (int i = 0; i < 8; i++) if (uCast[i].w > 0.) {
      vec3 d = uCast[i].xyz - vW; float l = length(d), r = uCast[i].w;
      lost += min(r * r / (l * l), 1.) * max(0., dot(n, d) / l) * .9;
      float b = dot(d, uSun), m = sqrt(max(dot(d, d) - b * b, 0.));       // 해를 향한 선이 공을 얼마나 비껴가는지
      shade *= 1. - .85 * step(0., b) * smoothstep(r + .1 + b * .16, max(r - .1 - b * .16, 0.), m) * min(1., r * r / (b * b * .0256 + r * r * .5));
    }
    if (uCase.w > 0.) {
      float s = pill(p), lift = uCase.z;
      float near1 = s > 0. ? .5 * (1. - s / sqrt(s * s + 7.)) / (1. + s * .14) : mix(.5, .97, pow(clamp(-s / .9, 0., 1.), .7));
      lost += uCase.w * near1 * exp(-lift * .5);
      vec2 back = uSun.xz / uSun.y;
      float dark = 0.;
      for (int i = 0; i < 9; i++) {
        float h = 4.45 * float(i) / 8., y = lift + h, w = .07 + y * .15;
        float r = max(inset(h), inset(4.45 - h));
        dark = max(dark, smoothstep(w, -w, pill(p + back * y) + r) * (1. - y * .035));
      }
      shade *= 1. - dark * uCase.w * .82;
    }
    vis *= clamp(1. - lost, 0., 1.);
    sun *= shade;

    float edge1 = uHush > 0. ? distance(vW, uHeart) - uHush : 1e3;
    float quiet = smoothstep(.25, -.25, edge1);
    float dark = uNight * (1. - quiet);
    vec3 c = vec3(0.);
    if (dark < 1.) {
      float much;
      vec3 hue = paint(spot(vCell), much);
      vec3 base = mix(uPaper, hue, much);
      float key = max(dot(n, uSun), 0.) / uSun.y, sky = .5 + .5 * n.y;
      vec3 day = base * (uAmbient * sky * vis + (1. - uAmbient) * key * sun);
      if (!top) day += base * .16 * vis;
      day *= uLamp;
      day += base * much * uGlowUp * (top ? .55 : .2);                                   // 노래의 색은 스스로도 조금 빛납니다
      if (uGloss > 0.) {
        float f = pow(1. - max(dot(n, V), 0.), 5.);
        day += (studio(reflect(-V, n), .32) - uPaper * uLamp) * (.02 + .3 * f) * uGloss * vis;
      }
      day = mix(day, .95 + .05 * (1. - exp(-(day - .95) / .05)), step(.95, day));
      c += (1. - dark) * spotted() * mix(day * 12.92, 1.055 * pow(max(day, vec3(0.)), vec3(1. / 2.4)) - .055, step(.0031308, day));
    }
    if (dark > 0.) {
      float road = vPlan.b, up = vHigh.y;
      vec3 gl = vec3(0.);
      vec3 base = vec3(.011, .012, .017);
      if (top && road > .5 && road < 4.) {                                               // 길
        float across = vPlan.g * 8., x, y;
        if (road < 2.) { x = p.x; y = across - in1.y; } else { x = p.y; y = across + in1.x; }
        x /= uPitch;
        bool big = fract(road) > .2;
        if (road < 3.) gl += cars(x, big ? y : y * 1.4, floor((road < 2. ? float(vCell.y) - across : float(vCell.x) - across) + .5) * .13, uTime, px) * (big ? 1.5 : .8);
        base = vec3(.014, .015, .02);
        gl += night(reflect(-V, vec3(0., 1., 0.)), .12) * .3 * up;                       // 젖은 듯 하늘이 비칩니다
        gl += vec3(1., .56, .24) * .05;
      } else if (top) {                                                                  // 지붕과 보도
        vec4 drop = clamp(vHigh.x - vNear, 0., 1.);
        float edge = max(max(drop.x, drop.y), max(drop.z, drop.w));
        base *= .7 + .8 * rnd(vec2(vPlan.g, .3));
        if (road > 3.5) gl += vec3(1., .66, .36) * .06 * (.5 + rnd(vec2(vCell)));
        if (vPlan.r > 7.5 && edge < .01) gl += vec3(1., .03, .02) * (.5 + .5 * sin(uTime * 2.6 + vPlan.g * 60.)) * smoothstep(.28, .05, length(in1)) * 1.4;
        gl += night(vec3(0., .4, -1.), .2) * .05;
      } else {                                                                           // 벽
        float u = (abs(vDir.x) > .5 ? p.y : p.x) / .26, v = vW.y / .3;
        gl += windows(vec2(u, v), vPlan.g + .01, up) * .95;
        float shop = smoothstep(.55, .1, vW.y) * step(.35, rnd(vec2(floor(u * .33), vPlan.g)));    // 1층 가게
        gl += mix(vec3(1., .78, .5), vec3(.75, .9, 1.), rnd(vec2(vPlan.g, 9.))) * shop * .55;
        // 세로 간판: 위아래로 칸을 나눠 글자가 든 것처럼
        float side = vDir.x != 0. ? in1.y : in1.x, tall = (vW.y / vPlan.r - .3) / .42;
        float sign1 = step(.8, rnd(vec2(vPlan.g, 4.))) * step(.5, rnd(vec2(vCell))) * step(0., tall) * step(tall, 1.) * smoothstep(.36, .3, abs(side));
        float cell = fract(vW.y / .52), ink = step(.3, rnd(floor(vec2(side * 9., vW.y / .075)) + vPlan.g)) * smoothstep(.24, .2, abs(side)) * step(.14, cell) * step(cell, .86);
        float h = rnd(vec2(vPlan.g, 6.));
        vec3 tube = h < .33 ? vec3(1., .1, .18) : h < .66 ? vec3(.12, .7, 1.) : vec3(1., .62, .2);
        gl += sign1 * mix(tube * .5, vec3(1., .96, .9), ink * smoothstep(.12, .03, px)) * .6;
        base *= .5 + .5 * max(dot(n, normalize(vec3(-.4, .5, .6))), 0.);
      }
      gl += vec3(1., .5, .2) * exp(-max(vW.y, 0.) * .8) * .075 * up * vis;               // 길에서 올라오는 불빛
      for (int i = 0; i < ${HORNS}; i++) if (uHorn[i].w > 0.) {                          // 소리가 난 자리에서 빛의 고리가 퍼집니다
        float l = length(p - uHorn[i].xy), q = l - uHorn[i].z * 34.;
        gl += uHue[i] * uHorn[i].w * exp(-uHorn[i].z * 2.6) * (exp(-q * q * .5) * .9 + exp(-l * l * .06) * .5) * (top ? 1. : .5);
      }
      vec3 k = base * (.35 + .65 * vis) + gl * uGlint;
      k = mix(k, uDusk * 1.2, 1. - exp(-max(far - uClearTo, 0.) * .014));
      if (edge1 < 9.) k += vec3(.92, .96, 1.) * (exp(-max(edge1, 0.) * .55) * .34 + exp(-edge1 * edge1 * 2.4) * .8);   // 밀려오는 고요의 빛
      c += dark * film(k);
    }
    // 바닥의 끝은 낮에는 종이로, 밤에는 하늘로 녹아듭니다
    float a = smoothstep(uFar, uFar * .72, length(p));
    float white = uNight > 0. ? milk(through(cameraPosition, -V, far)) : 0.;
    if (a < 1. && uNight > 0.) { c = mix(film(night(-V, 0.)), c, a); a = 1.; }
    else if (a < 1. && uSpot.w > 0.) { c = mix(uPaperInk * spotted(), c, a); a = 1.; }
    c = mix(c, uPaperInk, white);
    c += (rnd(gl_FragCoord.xy * .013 + .7) - .5) / 255.;
    color = vec4(c, 1.) * a;
  }`;

/* 바닥 너머. 밤에는 하늘이고, 고요가 번지면 흰빛에 잠깁니다. 낮에는 둥근 빛이 비추는 벽입니다 */
const skyFragment = /* glsl */`
  precision highp float;
  in vec3 vD;
  out vec4 color;
  uniform float uNight, uHush;
  uniform vec3 uHeart, uPaperInk;
  ${LIGHT}
  ${SKY}
  ${HUSH}
  ${SPOT}
  void main() {
    vec3 d = normalize(vD);
    vec3 c = uNight > 0. ? mix(film(night(d, 0.)), uPaperInk, milk(through(cameraPosition, d, 1e4))) : uPaperInk * spotted();
    c += (grain(gl_FragCoord.xy * .013 + .7) - .5) / 255.;
    color = vec4(c, 1.);
  }`;

const PATCH = (n) => /* glsl */`
  precision highp float;
  out vec4 color;
  ${GRID(n)}
  uniform sampler2D uState, uLit, uTown, uCoverA, uCoverB;
  uniform vec3 uPaper;
  uniform float uNight, uHush, uTint, uCoverSize, uTurn, uGlint, uTime, uLamp, uGlowUp;
  uniform vec3 uHeart;
  float rnd(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  void main() {
    ivec2 c = ivec2(gl_FragCoord.xy * float(N) / 128.);
    vec2 p = spot(c);
    vec4 l = texelFetch(uLit, c, 0), t = texelFetch(uTown, c, 0), s = texelFetch(uState, c, 0);
    vec2 uv = p / uCoverSize + .5, o = max(abs(uv - .5) - .5, 0.);
    vec3 hue = mix(textureLod(uCoverA, uv, 3.5).rgb, textureLod(uCoverB, uv, 3.5).rgb, smoothstep(-.1, .1, uTurn * 1.5 - .1 - length(uv - .5)));
    float much = uTint * exp(-length(o) * 7.);
    vec3 day = mix(uPaper, hue, much) * (.35 + .65 * l.r) * uLamp + hue * much * uGlowUp * .55;
    float road = t.b;
    vec3 dark = road > .5 && road < 4. ? vec3(1., .74, .5) * (fract(road) > .2 ? .55 : .22) * (.6 + .6 * rnd(vec2(c) + floor(uTime * 3.))) : vec3(1., .75, .5) * .1 * rnd(vec2(c.x, t.g));
    float quiet = uHush > 0. ? smoothstep(-.6, .6, uHush - length(vec3(p.x, 0., p.y) - uHeart)) : 0.;
    float k = uNight * (1. - quiet);
    color = vec4(mix(day, dark * uGlint * s.a + .004, k), 1.);
  }`;

const blank = (r, g, b, srgb) => { const t = new T.DataTexture(new Uint8Array([r, g, b, 255]), 1, 1); if (srgb) t.colorSpace = T.SRGBColorSpace; t.needsUpdate = true; return t; };

export class Pins {
  constructor(gl, rig, { n = 200, pitch = 0.5 } = {}) {
    this.gl = gl;
    this.n = n;
    this.pitch = pitch;
    const float = gl.extensions.has('EXT_color_buffer_float') ? T.FloatType : T.HalfFloatType;
    const rt = (type, filter, size = n, more) => new T.WebGLRenderTarget(size, size, { type, minFilter: filter, magFilter: filter, depthBuffer: false, generateMipmaps: false, ...more });
    this.state = [rt(float, T.NearestFilter), rt(float, T.NearestFilter)];
    this.lite = rt(T.HalfFloatType, T.LinearFilter);
    this.patch = rt(T.HalfFloatType, T.LinearFilter, 128, { minFilter: T.LinearMipmapLinearFilter, generateMipmaps: true });
    const plan = new T.DataTexture(town(n), n, n, T.RGBAFormat, T.FloatType);
    plan.minFilter = plan.magFilter = T.NearestFilter;
    plan.needsUpdate = true;
    /* 노래의 지난 1초 남짓: 네 음역의 세기 */
    this.trail = new Float32Array(128 * 4);
    this.history = new T.DataTexture(this.trail, 128, 1, T.RGBAFormat, T.FloatType);
    this.history.minFilter = this.history.magFilter = gl.extensions.has('OES_texture_float_linear') ? T.LinearFilter : T.NearestFilter;
    const list = (k, f) => Array.from({ length: k }, f);
    const zero = () => new T.Vector4(0, 0, 0, 0);
    const u = this.u = {
      uPitch: { value: pitch }, uTown: { value: plan }, uState: { value: null }, uLit: { value: this.lite.texture }, uPast: { value: null },
      uDt: { value: 0.016 }, uTime: { value: 0 }, uRise: { value: 0 }, uHush: { value: 0 }, uDin: { value: 0 }, uSong: { value: 0 }, uRelief: { value: 0 },
      uHeart: { value: new T.Vector3(0, 8, 0) }, uRipple: { value: list(WAVES, zero) }, uHorn: { value: list(HORNS, zero) }, uHue: { value: list(HORNS, () => new T.Vector3(1, 0.5, 0.2)) },
      uSay: { value: list(SAY, () => 0) }, uWords: { value: blank(0, 0, 0) }, uWordBox: { value: new T.Vector4(0, 0, 1, 1) }, uHistory: { value: this.history },
      uCoverA: { value: blank(245, 245, 247, true) }, uCoverB: { value: blank(245, 245, 247, true) }, uCoverSize: { value: 48 }, uTurn: { value: 0 }, uTint: { value: 0 }, uGlowUp: { value: 0.3 },
      uSun: { value: new T.Vector3(-0.42, 0.78, 0.36).normalize() }, uPaper: { value: new T.Color('#f5f5f7') }, uAmbient: { value: 0.62 }, uNight: { value: 0 }, uFar: { value: n * pitch * 0.5 }, uGloss: { value: 0 }, uLamp: { value: 1 }, uSpot: { value: zero() }, // 방의 밝기
      uCase: { value: zero() }, uCast: { value: list(8, zero) }, uPaperInk: { value: new T.Vector3(245 / 255, 245 / 255, 247 / 255) }, uClearTo: { value: 26 },
      uDusk: { value: new T.Color(0.05, 0.038, 0.062) }, uDeep: { value: new T.Color(0.005, 0.007, 0.018) }, uGlint: { value: 1 },
      ...rig.uniforms,
    };
    this.move = new Pass(MOVE(n), u);
    this.light = new Pass(LITE(n), u);
    this.map = new Pass(PATCH(n), u);

    const g = new T.InstancedBufferGeometry();
    const [P, N, I] = [[], [], []];
    const face = (nx, ny, nz, pts) => { const at = P.length / 3; for (const q of pts) { P.push(...q); N.push(nx, ny, nz); } I.push(at, at + 1, at + 2, at, at + 2, at + 3); };
    const [a, b] = [-0.5, 0.5];
    face(0, 1, 0, [[a, 1, b], [b, 1, b], [b, 1, a], [a, 1, a]]);
    face(0, 0, 1, [[a, 0, b], [b, 0, b], [b, 1, b], [a, 1, b]]);
    face(-1, 0, 0, [[a, 0, a], [a, 0, b], [a, 1, b], [a, 1, a]]);
    face(1, 0, 0, [[b, 0, b], [b, 0, a], [b, 1, a], [b, 1, b]]);
    face(0, 0, -1, [[b, 0, a], [a, 0, a], [a, 1, a], [b, 1, a]]);
    g.setAttribute('position', new T.Float32BufferAttribute(P, 3));
    g.setAttribute('normal', new T.Float32BufferAttribute(N, 3));
    g.setIndex(I);
    g.instanceCount = n * n;
    this.mesh = new T.Mesh(g, new T.ShaderMaterial({ glslVersion: '300 es', vertexShader: pinVertex(n), fragmentShader: pinFragment(n), uniforms: u, blending: T.NoBlending }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 1;

    const s = new T.BufferGeometry();
    s.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    this.sky = new T.Mesh(s, new T.ShaderMaterial({
      glslVersion: '300 es',
      vertexShader: 'out vec3 vD; void main() { vec4 a = inverse(projectionMatrix) * vec4(position.xy, 1., 1.); vD = mat3(inverse(viewMatrix)) * (a.xyz / a.w); gl_Position = vec4(position.xy, .999999, 1.); }',
      fragmentShader: skyFragment, uniforms: u, depthWrite: false, blending: T.NoBlending,
    }));
    this.sky.frustumCulled = false;
    this.sky.renderOrder = 2;
    this.sky.visible = false;
    this.next = 0;
    this.clear();
  }

  clear() {
    const { gl } = this;
    const back = gl.getRenderTarget();
    for (const t of this.state) { gl.setRenderTarget(t); gl.clear(); }
    gl.setRenderTarget(back);
    this.u.uState.value = this.state[0].texture;
    this.flip = 0;
  }

  /** 바닥을 한 번 칩니다: 자리(x, z)와 세기(cm) */
  knock(x, z, power) {
    this.u.uRipple.value[this.next].set(x, z, 0, power);
    this.next = (this.next + 1) % WAVES;
  }

  /** dt초만큼 흘러가게 하고 그늘을 다시 구합니다 */
  step(dt) {
    const { u, gl } = this;
    u.uDt.value = dt;
    u.uTime.value += dt;
    for (const r of u.uRipple.value) if (r.w > 0) { r.z += dt; if (r.z > 2.6) r.w = 0; }
    const [from, to] = [this.state[this.flip], this.state[1 - this.flip]];
    u.uPast.value = from.texture;
    this.move.run(gl, to);
    this.flip = 1 - this.flip;
    u.uState.value = to.texture;
    this.light.run(gl, this.lite);
    this.map.run(gl, this.patch);
    this.sky.visible = u.uNight.value > 0 || u.uSpot.value.w > 0;
  }
}
