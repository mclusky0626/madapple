/* =====================================================================
   커피 99잔. 표에 적은 커피 한 잔이 유리 블록 하나가 되어 화면에서 솟고, 그래프로 날아가 요일마다 쌓입니다.
   금요일이 5에서 99로 바뀌면 블록 아흔네 개가 막대를 감고 올라가 iPad 위로 2m짜리 탑을 세우고, 카메라가 그 꼭대기까지 따라 오릅니다.

     const cups = new Cups(set, digits, sheet);      sheet: 표 그림 (assets/screens/sheet.webp). 유리 너머로 비칩니다
     set.pad.add(cups.group);
     cups.set(u, flat);                              u: 장면이 시작된 뒤 지난 때 (화면 높이). 모든 것이 u에서만 나옵니다. flat: 블록이 화면 속 막대로 납작해진 정도
     cups.dive(u), cups.view(u)                      카메라가 자리를 떠난 정도와, 그때의 카메라 (화면 기준)
     cups.night(u)                                   방의 불이 꺼진 정도
     cups.fill(u), cups.big(u), cups.typed(u)        표에 적힌 칸의 수, 금요일이 99가 되었는지, 눌린 글쇠

   한 잔의 높이는 화면에 그려진 눈금 그대로 20.1mm입니다. 그래서 99잔은 1.99m가 됩니다.
   ===================================================================== */
import { T, RAD, clamp, lerp, smooth, smoother, span, course } from './stage.js';
import { PAD, PT, BODY } from './tablet.js';
import { CUPS, FRI } from './screen.js';

export const END = 4.75;                          // 카메라가 제자리로 돌아온 때
const PX = PAD.w / PT.w;
const BASE = PAD.y - 902 * PX;                    // 그래프의 바닥
const ONE = 105 * PX;                             // 한 잔의 높이
const HALF = [32.85 * PX, ONE / 2, 0.00675];      // 블록 하나의 절반 크기
const R = 0.0014;                                 // 모서리의 둥근 반지름
const LAST = FRI.big;
const FIVE = CUPS[FRI.row];
const MAX = 6;                                    // 그래프에 그려진 가장 높은 눈금
const col = (i) => PAD.x + (536 + 109.43 * (i + 0.5)) * PX;
const TX = col(FRI.row);                          // 탑이 선 자리
const TZ = HALF[2] + 0.0003;
const typed = (i) => 0.62 + 0.11 * i;             // 칸에 수를 적는 때
const NINE = [1.98, 2.04];                        // 9를 두 번 누르는 때
const RISE = [2.15, 3.35];                        // 금요일이 5에서 99로 자라는 동안
const MARKS = Array.from({ length: LAST }, (_, i) => i + 1).filter((v) => v > MAX);   // iPad 밖까지 이어 그은 눈금

const rand = (n) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
const count = (u) => { const t = span(u, ...RISE); return lerp(FIVE, LAST, lerp(t, smoother(t), 0.75)); };
const top = (u) => BASE + count(u) * ONE;
/** 금요일의 j번째 잔이 자리에 놓이는 때 */
function when(j) {
  let [a, b] = RISE;
  for (let i = 0; i < 24; i++) { const m = (a + b) / 2; if (count(m) < j + 0.8) a = m; else b = m; }
  return b;
}

/* 카메라의 길. 금요일 막대를 축으로 한 원기둥 자리입니다:
   [때, 축을 도는 각도, 축에서 떨어진 거리 (m), 높이 (m, 화면 한가운데가 0), 탑의 꼭대기를 따라가는지, 축에서 고개를 돌린 각도, 고개를 든 각도, 기울기, 화각] */
const PATH = [
  [0.28, -32, 0.62, -0.03, 0, 6, 0, 0, 30],
  [0.72, -40, 0.205, -0.114, 0, 49, 18, -4, 58],
  [1.1, -39, 0.17, -0.062, 0, 40, 20, 3, 58],
  [1.45, -42, 0.13, -0.088, 0, 22, 30, 7, 62],
  [1.85, -14, 0.095, -0.1, 0, 8, 44, -4, 68],
  [2.15, -16, 0.105, -0.13, 1, 0, 46, 2, 70],
  [2.5, -48, 0.12, -0.15, 1, 0, 45, 9, 72],
  [3.0, 40, 0.125, -0.14, 1, 0, 41, -11, 72],
  [3.35, 9, 0.125, 0.026, 1, 0, -4, 0, 62],
  [3.62, 2, 0.04, 0.105, 1, 0, -74, 0, 70],
  [3.85, 0, -0.058, 0.092, 1, 0, -106, 0, 72],
  [4.04, 0, -0.05, 0.08, 1, 0, -105, 3, 74],
  [4.17, -2, 0.1, 0.02, 1, 0, -86, 5, 72],
  [4.35, -8, 0.5, -0.9, 1, 0, -58, 5, 50],
  [END, -28, 1.2, -2.04, 1, 3, 2, 0, 24],
];

/* 모서리가 둥근 상자. 크기가 바뀌어도 모서리 반지름은 그대로이도록, 모서리 방향과 곡면을 따로 적어 둡니다 */
function box(seg) {
  const n = seg * 2 + 1;
  const g = new T.BoxGeometry(1, 1, 1, n, n, n);
  const p = g.attributes.position;
  const side = new Float32Array(p.count * 3);
  const v = new T.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    side.set([Math.sign(v.x), Math.sign(v.y), Math.sign(v.z)], i * 3);
    for (const k of ['x', 'y', 'z']) v[k] -= Math.sign(v[k]) * (0.5 / n);
    v.normalize();
    g.attributes.normal.setXYZ(i, v.x, v.y, v.z);
  }
  g.setAttribute('position', new T.BufferAttribute(side, 3));
  g.deleteAttribute('uv');
  return g;
}
const vec = (a) => `vec${a.length}(${a.map((v) => v.toFixed(6)).join()})`;

/* 블록 둘레의 방. 자리와 방향은 모두 화면 기준입니다 */
const ROOM = `
  uniform sampler2D uSheet; uniform float uNight, uGain;
  const vec3 UP = vec3(0., .8660, .5), OUT = vec3(0., -.5, .8660), DESK = vec3(0., -.1603, .0603);
  vec3 room(vec3 at, vec3 d) {
    float h = dot(d, UP);
    float lamp = smoothstep(.7, .9, h) * 1.3 + smoothstep(.13, .05, abs(d.x + .58 - .2 * d.y)) * smoothstep(-.1, .25, h) * 1.7 + smoothstep(.09, .04, abs(d.x - .66)) * smoothstep(-.05, .3, h) * 1.4;
    vec3 day = mix(vec3(.5, .51, .54), vec3(.9, .9, .92), smoothstep(-.55, .2, h)) + lamp, late = vec3(.002, .008, .005) + lamp * vec3(.05, .13, .08);
    if (h < -.02) { // 자판
      vec3 q = at + d * (dot(DESK - at, UP) / h); vec2 k = vec2(q.x, dot(q - DESK, OUT));
      float on = (1. - smoothstep(.13, .14, abs(k.x))) * (1. - smoothstep(.1, .108, abs(k.y - .01)));
      day = mix(day, vec3(.16, .17, .18), on); late = mix(late, vec3(.01, .03, .02), on);
    }
    return mix(day, late, uNight) + vec3(.02, .5, .2) * uNight * (1. - uNight) * 2.;
  }
  /* 겉면에 비치는 조명. 유리 겉은 조금만 비추므로 방보다 훨씬 밝게 둡니다 */
  vec3 gloss(vec3 r) {
    float h = dot(r, UP), a = smoothstep(.13, .1, abs(r.x + .5 - .35 * r.y)) * smoothstep(-.35, .1, h) + .6 * smoothstep(.07, .05, abs(r.x - .72)) * smoothstep(-.2, .2, h) + .8 * smoothstep(.8, .86, h);
    return mix(vec3(a * 5.), vec3(.35, 1., .6) * a * 1.4, uNight);
  }
  /* at에서 d로 나아간 빛이 닿는 곳: iPad의 화면이나 방 */
  vec3 seen(vec3 at, vec3 d, float lod) {
    vec3 c = room(at, d);
    if (d.z < -.001) {
      vec2 q = at.xy - d.xy / d.z * at.z, p = vec2(q.x - (${PAD.x}), ${PAD.y} - q.y) / ${PX.toFixed(9)};
      vec2 e = abs(q) - vec2(${(BODY.w / 2).toFixed(5)}, ${(BODY.h / 2).toFixed(5)}), s = abs(p - vec2(688., 516.)) - vec2(688., 516.);
      c = mix(vec3(.03), c, smoothstep(-.0004, .0004, max(e.x, e.y)));
      c = mix(textureLod(uSheet, p / vec2(1376., 1032.), lod).rgb * uGain, c, smoothstep(-1., 1., max(s.x, s.y)));
    }
    return c;
  }`;
const TURN = 'vec3 turn(vec4 q, vec3 v) { return v + 2. * cross(q.xyz, cross(q.xyz, v) + q.w * v); }';

const [P, A] = [new T.Vector3(), new T.Vector3()];
const [Q, QA] = [new T.Quaternion(), new T.Quaternion()];
const E = new T.Euler(0, 0, 0, 'YXZ');
const M = new T.Matrix4();
const ONES = new T.Vector3(1, 1, 1);

export class Cups {
  constructor(set, digits, sheet) {
    this.tablet = set;
    this.digits = digits;
    this.group = new T.Group();
    this.list = [];
    CUPS.forEach((n, i) => {
      for (let j = 0; j < n; j++) this.list.push({ i, j, from: typed(i) + 0.03 + j * 0.036, long: 0.46 + 0.02 * i, cell: [PAD.x + 344.8 * PX, PAD.y - (322.6 + 47.07 * i) * PX] });
    });
    for (let j = FIVE; j < LAST; j++) { // 9를 두 번 누른 다음에야 솟기 시작합니다
      const [due, from] = [when(j), NINE[1] + 0.004 * (j - FIVE)];
      const long = Math.min(due - from, 0.3 + 0.2 * (j / LAST));
      this.list.push({ i: FRI.row, j, from: due - long, long });
    }
    this.list.forEach((b, n) => {
      b.seed = [rand(n), rand(n + 0.31), rand(n + 0.63), rand(n + 0.87)];
      b.axis = new T.Vector3(rand(n + 0.1) - 0.5, rand(n + 0.2) - 0.5, rand(n + 0.4) - 0.5).normalize();
      b.home = [col(b.i), BASE + (b.j + 0.5) * ONE, TZ];
    });
    const n = this.list.length;
    const slot = (size) => { const a = new T.InstancedBufferAttribute(new Float32Array(n * size), size); a.setUsage(T.DynamicDrawUsage); return a; };
    Object.assign(this, { iP: slot(4), iQ: slot(4), iT: slot(2) });
    const u = this.u = { uSheet: { value: sheet }, uNight: { value: 0 }, uGain: { value: 1 }, uEye: { value: new T.Vector3() }, uFlat: { value: 0 } };
    const make = (geo, mat, order) => {
      const g = new T.InstancedBufferGeometry();
      g.index = geo.index;
      for (const [k, a] of Object.entries(geo.attributes)) g.setAttribute(k, a);
      g.setAttribute('iP', this.iP);
      g.setAttribute('iQ', this.iQ);
      g.setAttribute('iT', this.iT);
      const m = new T.Mesh(g, mat);
      m.frustumCulled = false;
      m.renderOrder = order;
      return m;
    };
    this.mesh = make(box(2), new T.ShaderMaterial({
      uniforms: u, blending: T.NoBlending,
      vertexShader: `attribute vec4 iP, iQ; attribute vec2 iT; uniform vec3 uEye; uniform float uFlat;
        varying vec3 vAt, vN, vEye; flat varying vec4 vP, vQ; flat varying vec3 vHalf; flat varying vec2 vT; ${TURN}
        void main() {
          vec3 h = ${vec(HALF)}; h.z *= mix(1., .02, uFlat); float r = min(${R}, h.z);
          vHalf = h; vAt = position * max(h - vec3(${R}, ${R}, r), 0.) + normal * vec3(${R}, ${R}, r);
          vN = normal; vP = iP; vQ = iQ; vT = iT;
          vec3 at = iP.xyz + turn(iQ, vAt * iP.w); at.z -= uFlat * ${(HALF[2] * 0.98).toFixed(6)};
          vEye = turn(vec4(-iQ.xyz, iQ.w), uEye - iP.xyz) / iP.w;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(at, 1.);
        }`,
      fragmentShader: `uniform vec3 uEye; uniform float uFlat;
        varying vec3 vAt, vN, vEye; flat varying vec4 vP, vQ; flat varying vec3 vHalf; flat varying vec2 vT; ${TURN} ${ROOM}
        void main() {
          vec3 v = normalize(vEye - vAt), n = normalize(vN), p = vAt, d = refract(-v, n, .66);
          float wide = fwidth(vAt.x) + fwidth(vAt.y) + fwidth(vAt.z), lod = max(0., log2(wide * vP.w / ${(PX / 2).toFixed(9)}) - 1.), path = 0.;
          vec3 o = vec3(0.), neon = vec3(0.);
          for (int i = 0; i < 4; i++) { // 유리 속을 나아가다 벽에 비스듬히 닿으면 거울처럼 되돌아갑니다
            vec3 t3 = (sign(d) * vHalf - p) / (d + step(abs(d), vec3(1e-5)) * 1e-5); float t = max(min(min(t3.x, t3.y), t3.z), 0.);
            // 밤에는 유리 한가운데에 빛의 심이 섭니다. 되돌아간 빛마다 한 번씩 더 보입니다
            vec2 q = (p.xz + d.xz * clamp(-dot(p.xz, d.xz) / max(dot(d.xz, d.xz), 1e-6), 0., t)) * 1000.; float r2 = dot(q, q);
            neon += (vec3(1.5, 2.1, 1.6) * exp(-r2 / 1.1) + vec3(.03, .62, .17) * exp(-r2 / 16.)) * exp(-vec3(.16, .02, .1) * (path + t * .5) * 1000.);
            p += d * t; path += t;
            vec3 m = step(t3, vec3(t + 1e-7)) * sign(d) + .55 * sign(p) * smoothstep(vHalf - ${(R * 1.3).toFixed(5)}, vHalf, abs(p)); m = normalize(m);
            o = refract(d, -m, 1.5);
            if (dot(o, o) > 0.) break;
            o = d; d = reflect(d, -m);
          }
          vec3 at = vP.xyz + turn(vQ, p * vP.w);
          vec3 back = seen(at + vec3(0., 0., .0002), turn(vQ, normalize(o)), lod);
          float mm = path * vP.w * 1000.;
          vec3 c = back * exp(-vec3(.235, .024, .135) * mm);                          // 초록 유리가 빨강과 파랑을 삼킵니다
          c = mix(c, c * vec3(.35, .62, .4), .75 * smoothstep(.9, -.9, vAt.y / vHalf.y) * (1. - uNight)) + vec3(.0, .16, .035) * (1. - exp(-mm * .05)) * (1. - uNight);   // 밑으로 갈수록 짙어집니다
          c += (neon * vT.y + vec3(.003, .1, .026) * (1. - exp(-mm * .06))) * uNight;
          float f = .04 + .96 * pow(1. - clamp(dot(n, v), 0., 1.), 5.);
          vec3 r = turn(vQ, reflect(-v, n));
          c = mix(c, room(at, r) + gloss(r), f);
          c += vec3(.35, 1., .5) * vT.x * (.25 + f);
          c = mix(c, vec3(.03, .5, .11), smoothstep(.12, .5, wide / ${ONE.toFixed(5)}) * .7 * (1. - uNight));
          c = mix(c, mix(vec3(.004, .47, .07), vec3(.028, .65, .137), vAt.y / vHalf.y * .5 + .5), uFlat);
          gl_FragColor = vec4(c, 1.);
          #include <colorspace_fragment>
        }`,
    }), 3);
    // 화면에 드리운 초록 그늘
    this.shade = make(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({
      uniforms: u, transparent: true, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor,
      vertexShader: `attribute vec4 iP, iQ; uniform float uFlat; varying vec2 vP; flat varying vec4 vBox;
        void main() {
          float up = max(iP.z, 0.) * (1. - uFlat), s = .0012 + up * .42, w = min(1., 2. * (1. - abs(iQ.w)));
          vec2 h = mix(${vec(HALF.slice(0, 2))}, vec2(${((HALF[0] + HALF[1]) / 2).toFixed(6)}), w) * iP.w, c = iP.xy + vec2(.62, -.34) * up;
          vP = position.xy * (h + s); vBox = vec4(h, s, .5 * smoothstep(-.004, .004, iP.z) / (1. + up * 45.) * (1. - uFlat));
          vec2 p = clamp(c + vP, vec2(${PAD.x}, ${(PAD.y - PAD.h).toFixed(5)}), vec2(${-PAD.x}, ${PAD.y})); vP = p - c;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, .00016, 1.);
        }`,
      fragmentShader: `varying vec2 vP; flat varying vec4 vBox;
        float soft(float x, float h, float s) { return smoothstep(-h - s, -h + s, x) * (1. - smoothstep(h - s, h + s, x)); }
        void main() { float a = soft(vP.x, vBox.x, vBox.z) * soft(vP.y, vBox.y, vBox.z) * vBox.w; gl_FragColor = vec4(vec3(.04, .42, .16) * a, a); }`,
    }), 2);
    const lines = new T.InstancedMesh(new T.BoxGeometry(1, 1, 1), new T.ShaderMaterial({
      uniforms: u,
      vertexShader: 'void main() { gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.); }',
      fragmentShader: `uniform float uNight; void main() { gl_FragColor = vec4(mix(vec3(.55), vec3(.16, .5, .27), uNight), 1.);\n#include <colorspace_fragment>\n}`,
    }), MARKS.length);
    lines.frustumCulled = false;
    lines.instanceMatrix.setUsage(T.DynamicDrawUsage);
    this.lines = lines;
    // 탑 둘레의 공기에 번진 빛. 늘 카메라를 보고 섭니다
    this.span = { value: new T.Vector2() };
    const air = new T.Mesh(new T.PlaneGeometry(2, 1, 1, 40), new T.ShaderMaterial({
      uniforms: { ...u, uSpan: this.span }, transparent: true, depthWrite: false, side: T.DoubleSide,
      blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor,
      vertexShader: `uniform vec3 uEye; uniform vec2 uSpan; varying vec2 vP; varying float vSide;
        void main() {
          float y = mix(uSpan.x, uSpan.y, position.y + .5); vec3 c = vec3(${TX.toFixed(6)}, y, ${TZ}), side = cross(vec3(0., 1., 0.), uEye - c); side = normalize(side + vec3(1e-4, 0., 0.)); vSide = 1. - smoothstep(.72, .96, abs(normalize(uEye - c).y));   // 탑을 따라 내려다볼 때는 가늘게 보입니다
          vP = vec2(position.x * .3, y); gl_Position = projectionMatrix * modelViewMatrix * vec4(c + side * vP.x, 1.);
        }`,
      fragmentShader: `uniform float uNight; uniform vec2 uSpan; varying vec2 vP; varying float vSide;
        void main() {
          float x = abs(vP.x), a = exp(-x / .016) * .34 + (exp(-x / .075) * .1 - .0018) * vSide; a *= smoothstep(0., .08, vP.y - uSpan.x) * smoothstep(0., .1, uSpan.y - vP.y) * uNight;
          float grain = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) - .5;
          gl_FragColor = vec4(pow(max(vec3(.012, .62, .17) * a, 0.), vec3(.4545)) * .8 + grain / 255., 0.);
        }`,
    }));
    air.frustumCulled = false;
    air.renderOrder = 4;
    this.air = air;
    this.group.add(this.shade, this.mesh, lines, digits.mesh, air);
    this.group.visible = false;
  }

  fill(u) { let n = 0; while (n < CUPS.length && u >= typed(n)) n++; return n; }
  big(u) { return +(u >= NINE[1]); }
  /** 지금 눌린 글쇠. 없으면 null */
  typed(u) {
    for (let i = 0; i < CUPS.length; i++) if (Math.abs(u - typed(i)) < 0.032) return `Digit${CUPS[i]}`;
    return NINE.some((t) => Math.abs(u - t) < 0.02) ? 'Digit9' : null;
  }
  dive(u) { return smoother(span(u, 0.28, 0.72)) * (1 - smoother(span(u, 4.3, END))); }
  night(u) { return smooth(span(u, 2.2, 2.85)) * (1 - smooth(span(u, 4.0, 4.5))); }
  /** 자리 at, 방향 q (화면 기준), 초점 거리 far, 화각 fov */
  view(u) {
    const [turn, r, y, w, look, pitch, roll, fov] = course(PATH, u);
    P.set(TX + r * Math.sin(turn * RAD), y + w * top(u) + (1 - w) * 0, TZ + r * Math.cos(turn * RAD));
    Q.setFromEuler(E.set(pitch * RAD, (turn + look) * RAD, roll * RAD));
    return { at: P, q: Q, far: Math.max(0.05, Math.abs(r)), fov };
  }

  /** 블록 하나의 자리와 방향을 P, Q에 적고 크기를 돌려줍니다. 아직 화면 밑에 있으면 0 */
  place(b, u) {
    const t = span(u, b.from, b.from + b.long);
    if (t <= 0 || (this.calm && t < 0.5)) return 0;
    const [hx, hy, hz] = b.home;
    if (t >= 1 || this.calm) { P.set(hx, hy, hz); Q.identity(); return 1; }
    const [r1, r2, r3, r4] = b.seed;
    if (b.cell) { // 표의 칸에서 솟아 한 바퀴 구르며 그래프로
      const go = smoother(span(t, 0.12, 1));
      const up = Math.sin(Math.PI * go);
      P.set(lerp(b.cell[0], hx, go), lerp(b.cell[1], hy, go) + up * (0.012 + 0.03 * r2), lerp(-0.008, hz, smooth(span(t, 0, 0.3))) + up * (0.03 + 0.035 * r1));
      Q.setFromAxisAngle(b.axis, 2 * Math.PI * (1 - go) * (r3 < 0.5 ? 1 : -1));
      return lerp(0.4, 1, smooth(span(t, 0.05, 0.6)));
    }
    // 금요일 막대를 감고 올라가 꼭대기에 내려앉습니다
    const y0 = BASE - 0.004 + 0.05 * r2;
    const snap = span(t, 0.76, 1) ** 2.2;
    const y = lerp(y0, hy + 0.024 * (1 - snap), 1 - (1 - Math.min(1, t / 0.94)) ** 1.8);
    const wide = (r1 > 0.86 ? 0.105 : 0.03 + 0.036 * r1) * smooth(span(t, 0, 0.3)) * (1 - snap);
    const a = r3 * Math.PI * 2 + (1 - t) * Math.PI * (2.2 + 1.6 * r4);
    const x = TX + (r4 - 0.5) * 0.07 * (1 - smooth(span(t, 0, 0.35))) + wide * Math.sin(a);
    const z = hz + wide * Math.cos(a);
    const front = 1 - smooth(span(y, 0.09, 0.16));                                // iPad 앞에서는 화면을 뚫지 않습니다
    P.set(x, y, lerp(-0.008, lerp(z, hz + Math.abs(z - hz) + 0.003, front), smooth(span(t, 0, 0.12))));
    Q.setFromAxisAngle(b.axis, 2.4 * Math.PI * (1 - smooth(span(t, 0, 0.97))) * (r3 < 0.5 ? 1 : -1));
    return lerp(0.5, 1, smooth(span(t, 0, 0.3)));
  }

  set(u, flat = 0) {
    this.group.visible = u > typed(0);
    if (!this.group.visible) return;
    const [iP, iQ, iT] = [this.iP.array, this.iQ.array, this.iT.array];
    const gone = span(u, END + 0.1, END + 0.45);
    const off = gone > 0 ? 1.3 * gone ** 2.4 : 0;                                 // 마지막에는 눈금 밖으로 나간 만큼이 통째로 떠나갑니다
    const night = this.u.uNight.value = this.night(u);
    this.digits.u.uNight.value = night;
    this.u.uFlat.value = flat;
    const tall = CUPS.map(() => 0);
    this.list.forEach((b, n) => {
      const size = this.place(b, u);
      const end = b.from + b.long;
      if (b.i === FRI.row && b.j >= MAX) P.y += off;
      tall[b.i] += smooth(span(u, end - 0.07, end - 0.01));
      P.toArray(iP, n * 4);
      iP[n * 4 + 3] = size;
      Q.toArray(iQ, n * 4);
      iT[n * 2] = u > end ? Math.exp(-(u - end) / 0.05) * 0.8 * night : 0;
      iT[n * 2 + 1] = size ? 0.45 + 0.75 * smooth(0.5 + 0.5 * Math.sin(P.y * 9 - u * 26)) : 0;
    });
    this.iP.needsUpdate = this.iQ.needsUpdate = this.iT.needsUpdate = true;

    // 막대 위의 숫자
    const { digits } = this;
    digits.begin();
    CUPS.forEach((_, i) => {
      if (i === FRI.row && u > RISE[0]) return;
      const v = tall[i];
      if (v < 0.02) return;
      const s = 0.0115 * Math.min(1, v) * (1 - flat);
      digits.write(Math.max(1, v), M.compose(A.set(col(i), BASE + v * ONE + 0.0035 + s * 0.38 + (i === FRI.row ? off : 0), TZ), QA.identity(), ONES), s);
    });
    if (u > RISE[0]) {
      const c = count(u);
      const s = lerp(0.0115, 0.04, smooth(span(c, FIVE, 34)));
      const back = smooth(span(u, 3.42, 3.72)) * (1 - smooth(span(u, 4.08, 4.32)));       // 카메라가 위로 넘어가면 숫자도 탑 위에 눕습니다
      const y = top(u) + off + lerp(0.006 + s * 0.38, s * 0.09 + 0.001, back) + 0.012 * smooth(span(u, 2.2, 2.4)) * (1 - smooth(span(u, 3.3, 3.42)));
      QA.setFromEuler(E.set(-90 * back * RAD, course(PATH, u)[0] * 0.8 * RAD * this.dive(u), 0));
      digits.write(c, M.compose(A.set(TX, y, TZ + back * s * 0.42), QA, ONES), s);
      if (gone > 0) digits.write(LAST, M.compose(A.set(TX, BASE + MAX * ONE + 0.0079, TZ), QA.identity(), ONES), 0.0115 * smooth(span(gone, 0.3, 0.9)) * (1 - flat));
    }
    this.span.value.set(BASE, top(u) + off + 0.12);
    this.air.visible = night > 0;
    // 눈금: 탑이 지나가는 대로 양옆으로 그어집니다
    const c = count(u);
    const kept = 1 - smooth(span(u, END - 0.05, END + 0.1));
    MARKS.forEach((v, i) => {
      const ten = v % 10 === 0;
      const k = smooth(span(c, v - 0.5, v + (ten ? 7 : 2))) * kept;
      const x0 = PAD.x + 536 * PX;
      const [l, r] = ten ? [lerp(TX, x0, k), lerp(TX, PAD.x + 1302 * PX, k)] : [x0, x0 + (v % 5 ? 0.005 : 0.009) * k];
      const y = BASE + v * ONE;
      const thick = k > 0 && y > BODY.h / 2 ? (ten ? 0.0005 : 0.0003) : 0;
      this.lines.setMatrixAt(i, M.compose(A.set((l + r) / 2, y, 0), QA.identity(), P.set(Math.max(1e-6, r - l), thick, thick)));
      if (ten && k > 0) digits.write(v, M.compose(A.set(l - 0.005, y, 0), QA.identity(), ONES), 0.013 * k, { ink: 1, align: 1 });
    });
    this.lines.instanceMatrix.needsUpdate = true;
    digits.end();
  }
  /** 그리기 직전에. 카메라의 자리를 화면 기준으로 옮겨 둡니다 */
  look(cam) { this.u.uEye.value.copy(cam.position).applyMatrix4(M.copy(this.tablet.pad.matrixWorld).invert()); }
}
