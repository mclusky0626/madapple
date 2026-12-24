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
const SAY = 12;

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
  /* 빛깔이 얼마나 짙은지. 옅은 표지에서는 짙은 곳만 솟고 빛납니다 */
  float rich(vec3 c) { float a = max(c.r, max(c.g, c.b)); return (a - min(c.r, min(c.g, c.b))) / (a + .04); }
  vec3 shown(vec3 c, float vivid) { return c * mix(1., .16 + 1.9 * smoothstep(.12, .75, rich(c)), vivid); }
  vec2 spot(ivec2 c) { vec2 p = (vec2(c) - .5 * float(N - 1)) * uPitch; return vec2(p.x, -p.y); }`;

/* ---------- 높이: 기둥마다 스프링 하나 ----------
   r 스프링의 높이, g 빠르기, b 스프링을 거치지 않는 물결, a 도시가 서 있는 정도 */
const MOVE = (n) => /* glsl */`
  precision highp float;
  out vec4 color;
  ${GRID(n)}
  uniform sampler2D uPast, uTown, uHistory, uWords, uCoverA, uCoverB;
  uniform float uDt, uTime, uRise, uHush, uSong, uRelief, uCoverSize, uTurn, uMould;
  uniform vec3 uHeart;
  uniform vec4 uRipple[${WAVES}];
  uniform vec4 uHorn[${HORNS}];
  uniform float uSay[${SAY}];
  uniform vec4 uWordBox;       // 글자판의 가운데와 크기
  uniform vec2 uVivid;
  float grey(sampler2D t, vec2 uv, float vivid) { vec3 c = textureLod(t, uv, 2.4).rgb; return mix(dot(c, vec3(.3, .55, .15)), rich(c) * 1.5, vivid); }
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
        float g = mix(grey(uCoverA, uv, uVivid.x), grey(uCoverB, uv, uVivid.y), smoothstep(-.12, .12, uTurn * 1.5 - .1 - length(uv - .5)));
        want += uRelief * m * g * (1.1 + 1.1 * e.g);
      }
      k = 130.; d = 21.;
    }

    // 목소리: 활자가 소리 나는 만큼 솟습니다
    vec2 q = (p - uWordBox.xy) / uWordBox.zw + .5;
    if (q.x > 0. && q.x < 1. && q.y > 0. && q.y < 1.) {
      vec4 w = textureLod(uWords, q, 0.);
      int who = int(w.g * 255. / 16. + .5);
      float say = who < ${SAY} ? uSay[who] : 0.;
      want += w.r * say;
      if (w.r > .02) { k = 210.; d = 21.; }
    }

    // 케이스를 빚습니다: 바닥이 케이스만 한 덩어리로 솟습니다
    float deep = 1.09 - length(vec2(max(abs(p.x) - 2.01, 0.), p.y));
    if (deep > -.36) {
      float u = max(.95 - max(deep, .3), 0.);
      want += uMould * (4.95 - .95 + sqrt(.9025 - u * u));
      k = 120.; d = 16.5;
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
export const HUSH = /* glsl */`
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

export const RND = /* glsl */`
  float rnd(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }`;

/* 도시의 안개. 골목 바닥에 짙게 깔리고 위로 갈수록 걷힙니다. 아래의 불빛을 머금어 낮은 곳이 더 밝습니다 */
export const MIST = /* glsl */`
  uniform float uClearTo;
  float cloud(vec2 p) { vec2 i = floor(p), f = fract(p); f *= f * (3. - 2. * f); return mix(mix(rnd(i), rnd(i + vec2(1., 0.)), f.x), mix(rnd(i + vec2(0., 1.)), rnd(i + 1.), f.x), f.y); }
  vec3 mist(vec3 c, vec3 o, vec3 p, float far, float time) {
    float a = max(min(o.y, p.y), 0.), b = max(o.y, p.y), up = max(b - a, .05);
    float run = (exp(-a * .34) - exp(-b * .34)) / (.34 * up);                             // 시선이 지나온 안개의 평균
    float swirl = cloud(p.xz * .13 + vec2(time * .06, p.y * .1)) * .65 + cloud(p.xz * .31 - time * .05) * .35;
    float thick = far * run * .042 * (.3 + 1.3 * swirl) + max(far - uClearTo, 0.) * .013;
    vec3 air = uDusk * vec3(1.3, 1.5, 1.6) + vec3(.012, .032, .075) * exp(-max(p.y, 0.) * .2) * (.4 + swirl);
    return mix(c, air * uGlint, 1. - exp(-thick));
  }`;

const NIGHT = /* glsl */`
  /* 길 위의 차. x는 길을 따라, y는 길을 가로질러 (칸 단위). 멀리서는 빛줄기, 가까이서는 등이 둘씩 켜진 차입니다. a는 차체 */
  vec4 cars(float x, float y, float id, float time, float px, bool big) {
    float way = y > 0. ? 1. : -1., fine = smoothstep(.15, .06, px);
    vec4 c = vec4(0.);
    for (int k = 0; k < 2; k++) {
      if (k > 0 && !big) break;
      float gap = k == 0 ? 5.2 : 7.1, v = k == 0 ? 5.2 : 3.4;
      float a = x * way / gap - time * v / gap + float(k) * .37 + id, i = floor(a), f = (fract(a) - .5) * gap;
      float who = rnd(vec2(i, id * 31. + float(k)));
      if (who < .3) continue;
      float s = abs(y) - (big ? (k == 0 ? .52 : 1.44) : .46);
      float side = exp(-s * s * 14.), go = max(f, 0.), back = max(-f, 0.);
      vec3 streak = side * (vec3(1., .93, .8) * exp(-go * go * .6) * step(0., f) * .9 + vec3(1., .07, .03) * exp(-back * back * 2.4) * step(f, 0.) * 1.1);
      float len = who > .92 ? .72 : .36, w = who > .92 ? .21 : .17, ahead = f - len, on1 = max(ahead, 0.);                                             // 가끔은 버스
      vec2 lamp = vec2(abs(s) - w + .07, ahead), tail = vec2(abs(s) - w + .06, f + len);
      float body = smoothstep(px, -px, max(abs(f) - len, abs(s) - w));
      vec3 near = vec3(1., .95, .86) * (exp(-dot(lamp, lamp) * 260.) * 5. + (1. - exp(-on1 * 7.)) * exp(-on1 * 1.1) * smoothstep(gap * .5, gap * .5 - 1.2, f) * exp(-s * s * 15. / (1. + on1 * .8)) * smoothstep(.02, .2, abs(y)) * .42)
                + vec3(1., .05, .025) * (exp(-dot(tail, tail) * 300.) * 4. + exp(-dot(tail, tail) * 9.) * .22 * step(f, -len + .05));
      near += body * vec3(.055, .06, .075) * (.35 + smoothstep(.02, 0., abs(abs(f + .05) - len * .52) - .05)) * step(abs(s), w - .03);     // 차창에 비친 하늘
      c.rgb += mix(streak, near, fine);
      c.a = max(c.a, body * fine);
    }
    return c;
  }
  /* 길 바닥에 그린 줄. far는 네거리까지의 칸 수 */
  float lines(float x, float y, float far, float px, bool big) {
    float w = max(px, .02), half1 = big ? 2. : 1.;
    #define LINE(d, t) (smoothstep(w, 0., abs(d) - t))
    if (far > .5 && far < 1.5) return smoothstep(-w, w, abs(fract(y * 1.5) - .5) - .24) * step(abs(y), half1 - .08) * .8;                 // 횡단보도
    float c = max(LINE(abs(y) - .05, .012), LINE(abs(y) - half1 + .1, .014) * .7);
    if (big) c = max(c, LINE(abs(y) - .98, .016) * step(.45, fract(x / 1.7)));
    return c * smoothstep(.3, .1, px);
  }`;

/* 노래가 흐를 때의 공기. 바닥에서 올라온 빛이 지평선 가까이에 엷게 고입니다 */
const MOOD = /* glsl */`
  uniform vec4 uMood;
  vec3 encode(vec3 c) { return mix(c * 12.92, 1.055 * pow(max(c, vec3(0.)), vec3(1. / 2.4)) - .055, step(.0031308, c)); }
  vec3 air(float e) { return uPaper * uLamp + uMood.rgb * uMood.w * (exp(-max(e, 0.) * 26.) + .12 * exp(-max(e, 0.) * 3.)); }
  float veil() { return smoothstep(0., .45, uMood.w); }`;

export const SKY = /* glsl */`
  uniform vec3 uDusk, uDeep;
  uniform float uGlint;
  float grain(vec2 p) { p = fract(p * vec2(233.34, 851.73)); p += dot(p, p + 23.45); return fract(p.x * p.y); }
  /* 흐린 표면에 비친 밤. 윤곽 없이 하늘빛과 지평선의 빛띠만 남습니다 */
  vec3 dim(vec3 d) { float e = max(d.y, 0.); return (mix(uDusk, uDeep, 1. - exp(-e * 5.5)) + uDusk * vec3(1.1, 1.5, 1.9) * exp(-e * 14.) + vec3(.02, .05, .11) * exp(-d.y * d.y * 60.)) * uGlint; }
  /* 바닥 너머까지 이어지는 밤. 멀리 선 건물의 윤곽과 불빛은 방향만으로 셈합니다 */
  vec3 night(vec3 d, float blur) {
    float e = d.y;
    vec3 c = mix(uDusk, uDeep, 1. - exp(-max(e, 0.) * 5.5));
    c += uDusk * vec3(1.1, 1.5, 1.9) * exp(-max(e, 0.) * 14.);
    float a = atan(d.x, -d.z) / 6.28318;
    for (int k = 0; k < 2; k++) {
      float count = k == 0 ? 290. : 190., x = a * count, i = floor(x), f = fract(x);
      float t = .012 + (k == 0 ? .05 : .085) * pow(grain(vec2(i, float(k) + 3.)), 2.2);
      if (grain(vec2(i, 9.)) > .93) t = mix(t, t * 2.4 + .03, smoothstep(.13, .06, abs(f - .5)));       // 첨탑
      float in1 = smoothstep(.02 + blur, -blur, e - t) ;
      vec3 wall = mix(uDusk * 1.5, uDeep, .3 + .3 * float(k));
      vec2 q = vec2(f * 3., e * 520.), w = floor(q), g = fract(q) - .5;
      float on = step(.7, grain(w + i * 7.1)) * smoothstep(.5, .1, abs(g.y));
      c = mix(c, wall + mix(vec3(.03, .2, .6), vec3(.6, .75, .95), grain(w.yx + i)) * .55 * on * (1. - blur * 6.) * step(0., e), in1 * (k == 0 ? .7 : .9));
    }
    if (e < .012) {                                      // 지평선 아래로 이어지는 불빛들. 멀수록 촘촘하고, 발밑으로는 안개에 잠깁니다
      c = mix(c, uDusk * vec3(1.3, 1.5, 1.6) + vec3(.004, .012, .03), smoothstep(.012, -.03, e));
      float y = log(1. + (.012 - e) * 120.) * 26., row = floor(y);
      vec2 q = vec2(a * 5200. / (1. + row * .09) + grain(vec2(row, 5.)) * 9., y), w = floor(q), g = fract(q) - .5;
      float on = step(.66, grain(w + 3.7)) * smoothstep(.45, .1, length(g * vec2(1.1, 1.7)));
      c += mix(vec3(.1, .34, .85), vec3(.7, .84, 1.), step(.5, grain(w.yx + 1.3))) * on * .34 * (1. - blur * 6.) * smoothstep(-.13, -.015, e);
    }
    return c * uGlint;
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
  uniform sampler2D uLit, uCoverA, uCoverB, uMass;
  uniform vec3 uSun, uPaper, uPaperInk, uHeart;
  uniform vec4 uCast[8];         // 떠 있는 덩어리 (자리, 반지름)
  uniform vec4 uCase;            // 케이스의 자리(x, z), 바닥에서 뜬 높이, 있는지
  uniform vec4 uHorn[${HORNS}];
  uniform vec3 uHue[${HORNS}];
  uniform float uNight, uHush, uTime, uTint, uCoverSize, uTurn, uAmbient, uFar, uGlowUp, uGloss, uLamp, uRise, uEven1;
  uniform vec2 uVivid;
  uniform sampler2D uWords;
  uniform vec4 uWordBox, uInk;   // 활자의 자리와, 솟은 활자에 묻는 먹
  uniform float uSay[${SAY}];
  ${RND}
  ${LIGHT}
  ${SKY}
  ${HUSH}
  ${MIST}
  ${SPOT}
  ${MOOD}
  ${NIGHT}

  /* 바닥에 선 케이스: 위에서 보면 알약 모양이고, 밑면은 둥글어 가운데만 바닥에 닿습니다 */
  float pill(vec2 p) { p -= uCase.xy; return length(vec2(max(abs(p.x) - 2.01, 0.), p.y)) - 1.09; }
  float inset(float y) { float u = max(.95 - y, 0.); return .95 - sqrt(max(.9025 - u * u, 0.)); }

  vec3 paint(vec2 p, out float much) {
    vec2 uv = p / uCoverSize + .5, o = max(abs(uv - .5) - .5, 0.);
    float out1 = length(o), lod = 2.4 + min(out1 * 30., 3.6);
    float t = smoothstep(-.1, .1, uTurn * 1.5 - .1 - length(uv - .5));
    much = uTint * exp(-out1 * 7.);
    return mix(shown(textureLod(uCoverA, uv, lod).rgb, uVivid.x), shown(textureLod(uCoverB, uv, lod).rgb, uVivid.y), t);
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
      vec3 hue = paint(mix(spot(vCell), p, uEven1), much);      // 케이스가 설 때는 칸 없이 매끈한 그림이 됩니다
      vec3 base = mix(uPaper, hue, much);
      float ink = 0.;
      if (uInk.w > 0.) {
        vec2 q = (spot(vCell) - uWordBox.xy) / uWordBox.zw + .5;
        if (q.x > 0. && q.x < 1. && q.y > 0. && q.y < 1.) {
          vec4 w = textureLod(uWords, q, 0.);
          ink = w.r * smoothstep(0., uInk.w * .5, uSay[int(w.g * 255. / 16. + .5)]) * smoothstep(.1, 1.2, vHigh.x);
        }
        base = mix(base, uInk.rgb, ink);
        much *= 1. - ink;
      }
      float key = max(dot(n, uSun), 0.) / uSun.y, sky = .5 + .5 * n.y;
      vec3 day = base * (uAmbient * sky * vis + (1. - uAmbient) * key * sun);
      if (!top) day += base * .16 * vis;
      day *= uLamp;
      day += hue * much * uGlowUp * (top ? .55 : .2);                                   // 노래의 색은 스스로도 조금 빛납니다
      float shiny = max(uGloss, ink);
      if (shiny > 0.) {
        float f = pow(1. - max(dot(n, V), 0.), 5.);
        day += (studio(reflect(-V, n), mix(.32, .12, ink)) - uPaper * uLamp * (1. - ink)) * (.02 + .3 * f) * shiny * vis;
      }
      if (uMood.w > 0.) day = mix(day, air(0.), (1. - exp(-max(far - 10., 0.) * .016)) * pow(1. - abs(V.y), 3.) * uMood.w);   // 낮게 볼수록 멀리는 그 빛이 섞인 공기에 잠깁니다
      day = mix(day, .95 + .05 * (1. - exp(-(day - .95) / .05)), step(.95, day));
      c += (1. - dark) * spotted() * encode(day);
    }
    if (dark > 0.) {
      float road = vPlan.b, up = vHigh.y;
      vec4 mass = texture(uMass, at);                                                     // 둘레의 건물이 하늘을 얼마나 가리는지
      float open = mix(1., .3, smoothstep(.02, .3, mass.a));
      vis *= mix(1., .25, smoothstep(.01, .12, mass.g));
      vec3 gl = vec3(0.);
      vec3 base = vec3(.007, .0075, .011) * uGlint;
      if (top && road > .5 && road < 4.) {                                               // 길
        float across = vPlan.g * 8., x, y;
        if (road < 2.) { x = p.x; y = across - in1.y; } else { x = p.y; y = across + in1.x; }
        x /= uPitch;
        bool big = fract(road) > .2;
        float along = road < 2. ? p.x / uPitch : p.y / uPitch, post = .5 + .5 * cos(along * 1.2566);                                // 가로등은 다섯 칸마다
        base = vec3(.009, .0095, .012) * uGlint;
        gl += dim(reflect(-V, vec3(0., 1., 0.))) * .5 * open * up;                // 젖은 듯 하늘이 비칩니다
        gl += vec3(.3, .52, 1.) * .02;
        float redden = (abs(p.x) - 2.28);
        gl += vec3(1., .03, .025) * .05 / (1. + redden * redden * 1.6) * uRise;            // 큰길 양쪽에 걸린 붉은 빛줄기
        if (road > 2.9) gl += vec3(.5, .7, 1.) * .012;
        else {
          float off = abs(y) - (big ? 1.9 : .95);
          gl += vec3(.62, .8, 1.) * (.022 + lines(x, y, vPlan.a * 1000., px, big) * .2) * (.5 + 2.6 * post * post * post * exp(-off * off * .8));
          vec4 car = cars(x, y, floor((road < 2. ? float(vCell.y) - across : float(vCell.x) - across) + .5) * .13, uTime, px, big);
          gl = gl * (1. - car.a) + car.rgb * (big ? 2.1 : 1.3);
          base *= 1. - car.a;
        }
      } else {                                                                           // 보도와 건물 사이의 땅
        base *= .8 + .5 * rnd(vec2(vCell));
        vec2 slab = abs(fract(p * 9.) - .5);
        base *= mix(1., .75, smoothstep(.42, .48, max(slab.x, slab.y)) * smoothstep(.12, .04, px));
        vec2 post = vec2(abs(p.x) - 1.3, (fract(p.y / 1.15) - .5) * 1.15);                 // 큰길 곁에 줄지어 선 등
        float line = step(abs(p.x), 2.5), q = dot(post, post);
        gl += vec3(.62, .82, 1.) * line * (exp(-q * 900.) * 1.6 + exp(-q * 14.) * .2) * uRise;
        gl += vec3(.4, .62, 1.) * (.012 + .08 * mass.b) * vis;
        gl += dim(reflect(-V, vec3(0., 1., 0.))) * .16 * open * up;
        float redden = abs(p.x) - 2.28;
        gl += vec3(1., .03, .025) * .05 / (1. + redden * redden * 1.6) * uRise;
      }
      for (int i = 0; i < ${HORNS}; i++) if (uHorn[i].w > 0.) {                          // 소리가 난 자리에서 빛의 고리가 퍼집니다
        vec3 to = vec3(uHorn[i].x, .5, uHorn[i].y) - vW;
        float l = length(to), q = l - uHorn[i].z * 34., face = max(dot(n, to) / l, 0.);
        float spill = uHorn[i].w * exp(-uHorn[i].z * 2.6) * exp(-max(vW.y, 0.) * .32);
        gl += uHue[i] * spill * (exp(-q * q * 1.6) * (top ? .85 : .5 * face + .12) + face * 2.2 / (1. + l * l * .5));
      }
      vec3 k = mist(base * (.35 + .65 * vis) + gl * uGlint, cameraPosition, vW, far, uTime);
      if (edge1 < 9.) k += vec3(.92, .96, 1.) * (exp(-max(edge1, 0.) * .55) * .34 + exp(-edge1 * edge1 * 2.4) * .8);   // 밀려오는 고요의 빛
      c += dark * film(k);
    }
    // 바닥의 끝은 낮에는 종이로, 밤에는 하늘로 녹아듭니다
    float a = smoothstep(uFar, uFar * .72, length(p));
    float white = uNight > 0. ? milk(through(cameraPosition, -V, far)) : 0.;
    if (a < 1. && uNight > 0.) { c = mix(film(night(-V, 0.)), c, a); a = 1.; }
    else if (a < 1. && uSpot.w > 0.) { c = mix(uPaperInk * spotted(), c, a); a = 1.; }
    else if (a < 1. && uMood.w > 0.) { c = mix(encode(air(-V.y)), c, a); a = mix(a, 1., veil()); }
    c = mix(c, uPaperInk, white);
    c += (rnd(gl_FragCoord.xy * .013 + .7) - .5) / 255.;
    color = vec4(c, 1.) * a;
  }`;

/* 바닥 너머. 밤에는 하늘이고, 고요가 번지면 흰빛에 잠깁니다. 낮에는 둥근 빛이 비추는 벽입니다 */
const skyFragment = /* glsl */`
  precision highp float;
  in vec3 vD;
  out vec4 color;
  uniform float uNight, uHush, uLamp;
  uniform vec3 uHeart, uPaperInk, uPaper;
  ${LIGHT}
  ${SKY}
  ${HUSH}
  ${SPOT}
  ${MOOD}
  void main() {
    vec3 d = normalize(vD);
    vec3 c = uNight > 0. ? mix(film(night(d, 0.)), uPaperInk, milk(through(cameraPosition, d, 1e4))) : uMood.w > 0. ? encode(air(d.y)) : uPaperInk * spotted();
    c += (grain(gl_FragCoord.xy * .013 + .7) - .5) / 255.;
    color = vec4(c, 1.) * (uNight > 0. || uSpot.w > 0. ? 1. : veil());
  }`;

const PATCH = (n) => /* glsl */`
  precision highp float;
  out vec4 color;
  ${GRID(n)}
  uniform sampler2D uState, uLit, uTown, uCoverA, uCoverB;
  uniform vec3 uPaper;
  uniform float uNight, uHush, uTint, uCoverSize, uTurn, uGlint, uTime, uLamp, uGlowUp;
  uniform vec2 uVivid;
  uniform vec3 uHeart;
  float rnd(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  void main() {
    ivec2 c = ivec2(gl_FragCoord.xy * float(N) / 128.);
    vec2 p = spot(c);
    vec4 l = texelFetch(uLit, c, 0), t = texelFetch(uTown, c, 0), s = texelFetch(uState, c, 0);
    vec2 uv = p / uCoverSize + .5, o = max(abs(uv - .5) - .5, 0.);
    vec3 hue = mix(shown(textureLod(uCoverA, uv, 3.3).rgb, uVivid.x), shown(textureLod(uCoverB, uv, 3.3).rgb, uVivid.y), smoothstep(-.1, .1, uTurn * 1.5 - .1 - length(uv - .5)));
    float much = uTint * exp(-length(o) * 7.);
    vec3 day = mix(uPaper, hue, much) * (.35 + .65 * l.r) * uLamp + hue * much * uGlowUp * .55;
    float road = t.b;
    vec3 dark = road > .5 && road < 4. ? vec3(.5, .7, 1.) * (fract(road) > .2 ? .5 : .24) * (.6 + .6 * rnd(vec2(c) + floor(uTime * 3.))) : vec3(.3, .52, 1.) * .12 * rnd(vec2(c));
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
    this.plan = town(n, pitch);
    const plan = new T.DataTexture(this.plan.map, n, n, T.RGBAFormat, T.FloatType);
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
      uDt: { value: 0.016 }, uTime: { value: 0 }, uRise: { value: 0 }, uHush: { value: 0 }, uDin: { value: 0 }, uSong: { value: 0 }, uRelief: { value: 0 }, uEven1: { value: 0 }, uMould: { value: 0 },
      uHeart: { value: new T.Vector3(0, 8, 0) }, uRipple: { value: list(WAVES, zero) }, uHorn: { value: list(HORNS, zero) }, uHue: { value: list(HORNS, () => new T.Vector3(1, 0.5, 0.2)) },
      uSay: { value: list(SAY, () => 0) }, uWords: { value: blank(0, 0, 0) }, uWordBox: { value: new T.Vector4(0, 0, 1, 1) }, uInk: { value: zero() }, uHistory: { value: this.history },
      uCoverA: { value: blank(245, 245, 247, true) }, uCoverB: { value: blank(245, 245, 247, true) }, uCoverSize: { value: 48 }, uTurn: { value: 0 }, uVivid: { value: new T.Vector2(0, 0) }, uTint: { value: 0 }, uGlowUp: { value: 0.3 },
      uSun: { value: new T.Vector3(-0.42, 0.78, 0.36).normalize() }, uPaper: { value: new T.Color('#f5f5f7') }, uAmbient: { value: 0.62 }, uNight: { value: 0 }, uFar: { value: n * pitch * 0.5 }, uGloss: { value: 0 }, uLamp: { value: 1 }, uSpot: { value: zero() }, uMood: { value: zero() }, // 방의 밝기, 둥근 빛, 노래의 공기
      uCase: { value: zero() }, uCast: { value: list(8, zero) }, uPaperInk: { value: new T.Vector3(245 / 255, 245 / 255, 247 / 255) }, uClearTo: { value: 28 }, uMass: { value: blank(0, 0, 0) }, uSpan: { value: n * pitch }, // 도시를 위에서 본 그림과 그 너비
      uDusk: { value: new T.Color(0.0135, 0.022, 0.042) }, uDeep: { value: new T.Color(0.0016, 0.0026, 0.0075) }, uGlint: { value: 1 },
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

  /** 솟을 글을 새깁니다. 기둥 하나가 점 하나이고, 음절마다 번호가 붙습니다. 음절의 자리를 돌려줍니다
      size는 글자 하나가 차지하는 기둥의 수, z는 글의 가운데 */
  type(rows, { size = 18, line = 21, z = 0, font = 'sans-serif', weight = 800 } = {}) {
    const big = 8;                                      // 여덟 배로 그려 줄이면 가장자리가 고릅니다
    const wide = (t) => [...t].reduce((x, c) => x + (c === '.' ? 0.36 : 1) * size, 0);
    const w = 2 * Math.ceil(Math.max(...rows.map(wide)) / 2);
    const h = 2 * Math.ceil((rows.length * line) / 2);
    const make = (a, b) => { const c = Object.assign(document.createElement('canvas'), { width: a, height: b }); return [c, c.getContext('2d', { willReadFrequently: true })]; };
    const [paper, g] = make(w * big, h * big);
    Object.assign(g, { fillStyle: '#fff', textAlign: 'center', textBaseline: 'middle', font: `${weight} ${size * big * 1.06}px ${font}` });
    const who = new Uint8Array(w * h);
    const spots = [];
    rows.forEach((t, r) => {
      let x = 0;
      for (const c of t) {
        const dot = c === '.';
        const step = (dot ? 0.36 : 1) * size;
        if (!dot) spots.push([(x + step / 2 - w / 2) * this.pitch, z + ((r + 0.5) * line - h / 2) * this.pitch]);
        g.fillText(c, (x + step / 2 - (dot ? size * 0.05 : 0)) * big, (r + 0.5) * line * big);
        for (let j = r * line; j < (r + 1) * line; j++) for (let i = Math.floor(x); i < x + step && i < w; i++) who[j * w + i] = spots.length - 1;
        x += step;
      }
    });
    const [small, k] = make(w, h);
    k.imageSmoothingQuality = 'high';
    k.drawImage(paper, 0, 0, w, h);
    const px = k.getImageData(0, 0, w, h).data;
    const out = new Uint8Array(w * h * 4);
    for (let i = 0; i < w * h; i++) { out[i * 4] = px[i * 4 + 3] > 122 ? 255 : 0; out[i * 4 + 1] = who[i] * 16; }
    const t = new T.DataTexture(out, w, h);
    t.minFilter = t.magFilter = T.NearestFilter;
    t.needsUpdate = true;
    this.u.uWords.value.dispose();
    this.u.uWords.value = t;
    this.u.uWordBox.value.set(0, z, w * this.pitch, h * this.pitch);
    return spots;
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
    this.sky.visible = u.uNight.value > 0 || u.uSpot.value.w > 0 || u.uMood.value.w > 0;
  }
}
