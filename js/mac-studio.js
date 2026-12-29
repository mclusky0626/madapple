/* =====================================================================
   Mac Studio 성능 페이지. 스크롤 한 화면을 1로 셉니다.

     선 → Mac Studio → 디스플레이 아래의 19.7cm → M5 Max 둘이 M5 Ultra 하나로 → 8K 영상 33개 → 여덟 장을 그리는 여덟 화면(8.2배) → 한 장으로 이어진 여덟 화면 → 포트 → 두 가지 칩

   3D는 첫 페이지에 서는 Apple의 모델(js/family.js) 가운데 Mac Studio와 Studio Display이고, 도형만 assets/studio/에 따로 담았습니다.
   ===================================================================== */
import './product.js';
import { T, Stage, Spring, Watch, RAD, clamp, lerp, smooth, smoother, span, picture, texture, reduced } from './stage.js';
import { Family } from './family.js';
import { Wall, COUNT } from './mac-studio-wall.js';
import { tint } from './site.js';
import { path } from './shots.js';
import { Cross } from './cross.js';

const $ = (q) => document.querySelector(q);
const show = $('#main');
const nav = $('#nav');
const FASTER = 8.2;                                      // Apple이 공개한 배수
const DESK = [.7, 1.12, 1.7, 1.98];                      // 디스플레이가 상자 위에 와 있는 동안
const FUSE = [2.42, 2.78];                               // 칩 두 개가 맞붙을 때까지
const OUT = [3.86, 5.1, 5.75, 6.15];                     // 영상이 나와 있는 동안
const EIGHT = [6.1, 6.62, 9.5, 9.86];                  // 디스플레이 여덟 대가 서 있는 동안
const DRAW = [6.86, 8.2];                                // M1 Ultra가 한 장을 그리는 동안
const JOIN = [8.42, 8.86];                               // 여덟 장이 한 장으로 이어질 때까지
const captions = [
  ['.intro', -1, 0, .21, .57],
  ['.size', .86, 1.12, 1.55, 1.78],
  ['.silicon', 1.95, 2.25, 3.42, 3.8],
  ['.streams', 4.1, 4.4, 5.62, 5.85],
  ['.image', 6.56, 6.84, 8.24, 8.44],
  ['.eight', 8.72, 9, 9.5, 9.74],
  ['.ports', 10.42, 10.7, 11.46, 11.7],
  ['.finish', 12.2, 12.5, 99, 100],
].map(([q, ...times]) => [$(q), ...times]);
const COLS = 4, PITCH = .64, RISE = .375, BEND = 12 * RAD, ARC = PITCH / BEND;   // 디스플레이 벽: 칸 사이, 줄 사이 (m), 한 칸마다 돌아선 각도
const BACK = -.2;                                        // 벽이 상자 뒤로 물러난 거리

const light = $('.light'), chips = $('.chips'), [maxA, maxB, ultra] = chips.children;
const pace = $('.pace'), five = $('#five'), one = $('#one'), count = $('#count');
const picks = [...document.querySelectorAll('.picks button')];
const stage = new Stage($('#stage'));
stage.fine = 1.4;
stage.cam.far = 40;                                     // 세로로 긴 화면에서는 여덟 대를 담으려고 멀리 물러납니다
const cross = new Cross(stage, { come: 1.4, go: 1.1 });
const scroll = new Spring(scrollY, 210, 29);
const swap = new Spring(1, 60, 15.5);                    // 고른 칩의 사진으로 바뀐 정도
const watch = new Watch();
const at = {};
const FOV = 22;
const tan = Math.tan((FOV * RAD) / 2);
const GAIN = .8;
let kin, road, spots = [], fresh = 0;

const ramp = (s, a, b) => smooth(span(s, a, b));
const within = (s, a, b, c, d) => ramp(s, a, b) * (1 - ramp(s, c, d));
const slow = (s, a, b, c, d) => smoother(span(s, a, b)) * (1 - smoother(span(s, c, d)));

/* 카메라의 길. az 옆으로 돈 각도, el 내려다보는 각도, tall 화면의 세로에 담기는 길이 (m), 보는 곳(tx ty tz)이 놓이는 화면의 자리(cx cy) */
function layout() {
  const { w, h, low } = stage;
  const asp = w / h, tall = w <= h;
  Object.assign(at, { w, h, tall, end: show.offsetHeight - h });
  cross.measure();
  if (cross.goal) at.first = { ...cross.goal };
  /** 너비 a가 화면 너비의 p만큼, 높이 b가 화면 높이의 q만큼을 넘지 않게 담습니다 */
  const fit = (a, p, b, q) => Math.log(Math.max(a / (asp * p), b / q));
  const first = { az: -32, el: 17, tall: fit(.262, tall ? .8 : .42, .16, tall ? .36 : .56), tx: 0, ty: .046, tz: 0, cx: tall ? .5 : .72, cy: ((tall ? .64 : .53) * low) / h };
  const box = { az: 0, el: 9, tall: fit(1.5, tall ? 1.5 : .96, .9, tall ? .7 : .98), tx: 0, ty: .047, tz: 0, cx: .5, cy: tall ? .84 : .885 };
  const wall = { az: 0, el: 4, tall: fit(2.62, tall ? 1 : .9, .87, .53), tx: 0, ty: .42, tz: BACK, cx: .5, cy: tall ? .58 : .6 };
  road = path([
    [0, first],
    [.25, { az: -37 }],
    [1.12, { az: -9, el: 6, tall: fit(.64, tall ? .94 : .56, .48, tall ? .5 : .55), tx: .19, ty: .22, cx: .5, cy: tall ? .63 : .675 }],
    [1.62, { az: 9 }],
    [2.3, { az: 0 }],
    [3.3, box],
    [5.75, {}],
    [6.5, wall],
    [8.3, {}],
    [8.9, { el: 3.4 }],
    [9.6, { el: 4 }],
    [10.55, { az: 197, el: 7, tall: fit(.2, tall ? .84 : .44, .1, .42), ty: .047, tz: 0, cy: tall ? .62 : .64 }],
    [11.45, { az: 166 }],
    [12.5, { az: 28, el: 12, tall: fit(.7, tall ? .94 : .5, .5, tall ? .4 : .66), tx: .17, ty: .23, tz: -.03, cx: tall ? .5 : .71, cy: tall ? .8 : .53 }],
    [13.2, { az: 20 }],
  ], first);
  // 영상이 설 자리. 숫자와 설명이 놓일 가운데를 비워 두고, 상자 바로 위는 하나만 비웁니다
  const pitch = tall ? w * .3 : Math.min(w * .117, h * .222), step = 4.6 * RAD, R = pitch / step, rows = [[9, 0], [8, 2], [9, 3], [8, 4], [9, 1]];
  const high = pitch * .6;
  const cells = rows.flatMap(([n, gap], r) => Array.from({ length: n }, (_, i) => [i - (n - 1) / 2, r]).filter(([x]) => Math.abs(x) >= gap / 2));
  cells.sort((a, b) => Math.hypot(a[0], (a[1] - 3) * .7) - Math.hypot(b[0], (b[1] - 3) * .7));
  at.cells = cells.map(([x, r]) => ({ a: x * step, y: h * (tall ? .44 : .425) + (r - 2) * high, wide: pitch * .945, R }));
  watch.a.length = 0;
}

/** 선일 때: 납작하게 눌린 상자를 똑바로 앞에서 봅니다 */
function toLine(o, k, g = at.first) {
  if (!k || !g) return o;
  const to = { az: 0, el: 0, tall: Math.log((.1964 * at.h) / g.w), tx: 0, ty: 0, tz: .098, cx: g.x / at.w, cy: g.y / at.h };
  return Object.fromEntries(Object.keys(to).map((key) => [key, lerp(o[key], to[key], k)]));
}
/** 떠날 때: 디스플레이의 화면 한 줄이 다음 페이지의 선이 됩니다 */
function away(o, k, g = cross.goal) {
  if (!k || !g) return o;
  const to = { az: 0, el: 0, tall: Math.log((.59517 * at.h) / g.w), tx: .19, ty: .2976, tz: .027, cx: g.x / at.w, cy: g.y / at.h };
  return Object.fromEntries(Object.keys(to).map((key) => [key, lerp(o[key], to[key], k)]));
}

/* ---------- 디스플레이에 띄운 사진 ----------
   화면 바로 앞에 붙인 판이 빛만 더합니다. 유리에 비치는 방은 밑의 화면(js/family.js의 pane)이 그대로 그립니다.
   uDone은 그림을 그린 정도(0 잡음 – 1 다 그림), uCell과 uNext는 사진의 번호, uJoin은 여덟 화면이 나누어 보이는 한 장으로 넘어간 정도입니다 */
const shared = { uPhotos: { value: null }, uDawn: { value: null }, uJoin: { value: 0 } };
function film(d, cut) {
  const u = { ...shared, uFade: d.fade, uOn: { value: 1 }, uDone: { value: 1 }, uCell: { value: 0 }, uNext: { value: 0 }, uMix: { value: 0 }, uCut: { value: cut } };
  const { o, w, h } = d.face;
  const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.ShaderMaterial({
    uniforms: u, transparent: true, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneFactor,
    vertexShader: 'varying vec2 vP; void main() { vP = vec2(uv.x, 1. - uv.y); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `
      varying vec2 vP; uniform sampler2D uPhotos, uDawn; uniform float uJoin, uFade, uOn, uDone, uCell, uNext, uMix; uniform vec4 uCut;
      vec3 photo(float n, float lod) {
        float rim = exp2(lod) * .5;                         // 흐리게 읽을 때 이웃한 사진이 번져 들지 않게 안쪽으로 물립니다
        vec2 size = vec2(1120., 630.), p = clamp(vP * size, vec2(rim), size - rim) / size;
        return textureLod(uPhotos, (vec2(mod(n, 4.), floor(n / 4.)) + p) / vec2(4., 2.), lod).rgb;
      }
      float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
      void main() {
        vec3 c;
        if (uDone >= 1.) c = texture2D(uPhotos, (vec2(mod(uCell, 4.), floor(uCell / 4.)) + clamp(vP, .001, .999)) / vec2(4., 2.)).rgb;
        else {
          float left = 1. - uDone;
          vec2 g = floor(vP * vec2(256., 144.));
          vec3 n = vec3(hash(g + 3.), hash(g + 71.), hash(g + 137.));
          n = mix(vec3(dot(n, vec3(.333))), n, .55) * .5;
          c = mix(photo(uCell, left * 7.5), n, smoothstep(.0, 1., left * left * 1.05)) * (.1 + .9 * smoothstep(0., .07, uDone));   // 차례가 오기 전에는 어둡게 기다립니다
        }
        if (uMix > 0.) c = mix(c, photo(uNext, 0.), uMix);
        if (uJoin > 0.) {
          // 빛이 왼쪽에서 오른쪽으로 지나가며 한 장으로 바뀝니다
          float k = smoothstep(0., .22, uJoin * 1.22 - (uCut.x + vP.x * uCut.z));
          c = mix(c, texture2D(uDawn, uCut.xy + vP * uCut.zw).rgb, k);
        }
        gl_FragColor = vec4(c * uOn * uFade, 0.);              // 비치는 정도는 밑의 화면이 정합니다. 여기서 더하면 옅어지는 동안 까만 판으로 남습니다
      }`,
  }));
  m.position.set(o[0] + w / 2, o[1] - h / 2, o[2] + .0008);
  m.renderOrder = 1;
  d.body.add(m);
  d.film = u;
  d.view.uOn.value = 0;
  return d;
}

const [P, FROM] = [new T.Vector3(), new T.Vector3()];
/** 화면의 픽셀 (x, y)에 서는 점. deep은 눈 쪽으로 나온 길이 (m) */
function spot(x, y, deep) {
  const { view, cam } = stage;
  return P.set((x - at.w / 2 - view.sx) * at.unit, (at.h / 2 + view.sy - y) * at.unit, deep - at.far).applyMatrix4(cam.matrixWorld).clone();
}
function streams(s) {
  const { wall } = kin;
  const out = span(s, OUT[0], OUT[1]), leave = smoother(span(s, OUT[2], OUT[3]));     // 갈 때는 되돌아가지 않고 눈 앞으로 다가오며 스러집니다
  wall.play(s > 3.3 && s < OUT[3]);
  const n = String(Math.max(1, wall.count(out)));
  if (count.textContent !== n) count.textContent = n;
  if (!out || leave >= 1) { wall.root.visible = false; return; }
  stage.aim();
  const { w, cells, unit } = at, wide = cells[0].wide, high = (wide * 9) / 16;
  FROM.set(0, .1, 0);
  // 화면에서 k배로 커진 만큼 다가온 것으로 봅니다
  const zoom = 1 + .22 * leave;
  spots = cells.map(({ a, y, R }) => {
    const put = (e, q) => spot(w / 2 + (R * Math.sin(a) + e * wide * Math.cos(a)) * zoom, at.h * .425 + (y - at.h * .425 + q * high) * zoom, (R * (1 - Math.cos(a)) + e * wide * Math.sin(a)) * unit * .8);
    const o = put(-.5, -.5);
    return [o, put(.5, -.5).sub(o), put(-.5, .5).sub(o)];
  });
  wall.lay(FROM, spots, out, 1 - leave, w * .2 * unit);
}

/** 디스플레이 하나를 벽의 제자리에. n은 왼쪽 위부터 센 번호, up은 벽이 나타난 정도 */
function hang(d, n, k) {
  const [c, r] = [n % COLS, Math.floor(n / COLS)], a = (c - (COLS - 1) / 2) * BEND;
  const come = smooth(clamp(k * 1.7 - .7 * Math.abs(c - 1.5) / 1.5 * .9));
  d.root.position.set(ARC * Math.sin(a), (r ? 0 : RISE) - .05 * (1 - come) * (r ? 0 : 1), BACK + ARC * (1 - Math.cos(a)) - .25 * (1 - come));
  d.root.rotation.y = -a;
  d.fade.value = come;
  d.prop.value = r ? come : 0;
  for (const key of ['stand', 'glass:stand']) if (d.part[key]) d.part[key].visible = !!r;    // 윗줄은 벽에 거는 VESA 마운트 모델이라 스탠드가 없습니다
  d.root.visible = come > 0;
}

const NTH = ['첫', '두', '세', '네', '다섯', '여섯', '일곱', '여덟'];
function frame(dt) {
  const { w, h } = stage;
  const raw = clamp(scrollY, 0, at.end);
  const calm = reduced();
  scroll.to = raw;
  if (calm || Math.abs(raw - scroll.v) > 2.5 * h) scroll.jump(raw);
  else scroll.step(dt);
  if (raw > h * .1 && cross.in < 1) cross.settle();
  cross.step(dt);
  if (calm) swap.jump(1); else swap.step(dt);
  const s = at.s = calm ? still(raw / h) : scroll.v / h;
  const open = 1 - smoother(span(cross.in, .06, 1));
  const gone = smoother(span(cross.out, 0, .8));
  const rolled = kin.wall.look();
  if (!watch.moved([s, open, cross.in, cross.out, swap.v, fresh]) && !rolled) return false;
  const { box, sds, floor } = kin;

  const o = gone ? away(road(s), gone) : toLine(road(s), open);
  const far = at.far = Math.exp(o.tall) / (2 * tan);
  at.unit = Math.exp(o.tall) / h;
  const [a, e] = [o.az * RAD, o.el * RAD];
  Object.assign(stage.view, {
    tx: o.tx, ty: o.ty, tz: o.tz, near: .08,
    x: o.tx + far * Math.sin(a) * Math.cos(e), y: o.ty + far * Math.sin(e), z: o.tz + far * Math.cos(a) * Math.cos(e),
    sx: (o.cx - .5) * w, sy: (o.cy - .5) * h,
  });
  if (cross.line) cross.show(cross.out > 0 ? smooth(span(cross.out, .72, .88)) : 1 - smooth(span(cross.in, .02, .14)));
  stage.canvas.style.opacity = cross.out > .8 ? 1 - ramp(cross.out, .8, .95) : '';

  const dark = ramp(s, 1.95, 2.25) * (1 - ramp(s, JOIN[0], JOIN[1] + .1));
  box.root.scale.y = lerp(1, .02, open);
  box.gain.value = lerp(GAIN, .3, dark);
  box.fade.value = (1 - ramp(gone, .1, .5)) * (1 - within(s, 1.95, 2.2, 3.4, 3.8));
  box.root.visible = box.fade.value > 0;

  // 칩 두 개가 맞붙어 하나가 됩니다
  const fuse = smoother(span(s, ...FUSE)), one_ = smooth(span(s, FUSE[1] - .04, FUSE[1] + .14));
  const gap = lerp(at.tall ? 53 : 56, 50, fuse);
  maxA.style.transform = `translateX(${-gap}%)`;
  maxB.style.transform = `translateX(${gap}%)`;
  maxA.style.opacity = maxB.style.opacity = 1 - one_;
  ultra.style.opacity = one_;
  ultra.style.transform = `scale(${lerp(1.06, 1.5, smoother(span(s, FUSE[1] - .04, FUSE[1] + .4))).toFixed(4)})`;
  chips.style.setProperty('--flash', within(s, FUSE[0] + .2, FUSE[1], FUSE[1] + .1, FUSE[1] + .6).toFixed(3));

  streams(s);

  // 디스플레이: 처음과 끝에는 한 대, 가운데에서는 여덟 대
  const eight = slow(s, ...EIGHT), desk = slow(s, ...DESK), last = smoother(span(s, 11.7, 12.3));
  const lead = desk + last;
  sds.forEach((d, i) => hang(d, i, eight));
  const [first] = sds;
  if (lead > 0) {
    first.root.visible = true;
    first.fade.value = first.prop.value = smooth(clamp(lead * 1.3)) * (1 - ramp(gone, .75, 1));
    if (gone) first.prop.value *= 1 - ramp(gone, .1, .5);
    first.root.position.set(.19, .035 * (1 - lead), -.012);
    first.root.rotation.y = 0;
    const thin = lerp(1, .03, ramp(gone, .45, .95));
    first.root.scale.y = thin;
    first.root.position.y += .2976 * (1 - thin);
    for (const key of ['stand', 'glass:stand']) if (first.part[key]) first.part[key].visible = true;
  } else first.root.scale.y = 1;
  const drawn = FASTER * span(s, ...DRAW);
  shared.uJoin.value = calm ? +(s > JOIN[0]) : span(s, ...JOIN);
  sds.forEach((d, i) => {
    const f = d.film;
    f.uCell.value = i;
    f.uDone.value = clamp(drawn - i);
    f.uMix.value = 0;
    f.uOn.value = smooth(span(eight, .05, .4));
    d.gain.value = lerp(.76, .3, dark);
  });
  if (lead > 0) {
    const f = first.film;
    shared.uJoin.value = 0;
    f.uDone.value = 1;
    f.uOn.value = smooth(span(lead, .02, .3));
    f.uCell.value = desk ? 3 : at.was;
    f.uNext.value = at.now;
    f.uMix.value = desk ? 0 : clamp(swap.v);
  }
  const px = at.unit / (stage._ratio || 1);
  if (box.root.visible) box.detail(px);
  for (const d of sds) d.detail(px);

  pace.style.opacity = within(s, 6.66, 6.9, 8.26, 8.44).toFixed(3);
  const texts = [drawn >= 8 ? '여덟 장 완성' : `${NTH[Math.floor(drawn)]} 장째`, drawn >= FASTER ? '한 장 완성' : '첫 장째'];
  [five, one].forEach((n, i) => { if (n.textContent !== texts[i]) n.textContent = texts[i]; });

  floor.lay((1 - dark) * (1 - open) * (1 - ramp(gone, 0, .4)), lead, sds.slice(COLS).map((d) => (lead ? 0 : d.fade.value ** 2)));
  for (const [node, ...times] of captions) {
    const opacity = within(s, ...times) * (1 - smooth(span(open, 0, .3))) * (1 - smooth(gone * 3));
    node.style.opacity = opacity.toFixed(3);
    node.inert = opacity < .02;
  }
  nav.classList.toggle('is-light', dark > .5);
  tint(dark > .5 ? '#000' : '');
  light.style.setProperty('--night', dark.toFixed(3));
  light.style.setProperty('--even', open.toFixed(3));
  return true;
}

// 동작 줄이기에서는 장면마다의 정지 구도로 바로 건너갑니다. 수를 세는 장면은 끝난 모습을 보입니다
function still(s) {
  const scene = captions.find(([, , , end, leave]) => s < (end + leave) / 2) ?? captions.at(-1);
  if (scene[0] === captions[0][0]) return 0;
  if (scene[0].matches('.finish')) return 13;
  return scene[0].matches('.streams, .image, .silicon') ? scene[3] - .03 : (scene[2] + scene[3]) / 2;
}

/** 바닥에 드리운 그림자. 기기마다 네모 하나이고, 가장자리에서 멀어질수록 옅어집니다 */
function shade() {
  const u = { uBox: { value: Array.from({ length: 6 }, () => new T.Vector4()) }, uDark: { value: new Float32Array(6) } };
  const m = new T.ShaderMaterial({
    uniforms: u, transparent: true, depthWrite: false,
    vertexShader: 'varying vec2 vP; void main() { vP = vec2(position.x, -position.y); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `varying vec2 vP; uniform vec4 uBox[6]; uniform float uDark[6];
      float box(vec2 p, vec2 b, float r) { vec2 q = abs(p) - b; float d = length(max(q, 0.)) + min(max(q.x, q.y), 0.); return exp(-max(d + r, 0.) / r * 1.6); }
      void main() {
        float a = 0.;
        for (int i = 0; i < 6; i++) { vec2 p = vP - uBox[i].xy; a = max(a, uDark[i] * (.42 * box(p, uBox[i].zw, .014) + .17 * box(p, uBox[i].zw, .08))); }
        gl_FragColor = vec4(.08, .085, .15, a);
      }`,
  });
  const mesh = new T.Mesh(new T.PlaneGeometry(5, 3), m);
  mesh.rotation.x = -Math.PI / 2;
  mesh.renderOrder = -2;
  const { value: b } = u.uBox;
  b[0].set(0, 0, .088, .088);
  b[1].set(.19, -.012, .076, .084);
  for (let i = 0; i < 4; i++) { const t = (i - 1.5) * BEND; b[i + 2].set(ARC * Math.sin(t), BACK + ARC * (1 - Math.cos(t)), .076, .084); }
  mesh.lay = (day, desk, wall) => {
    u.uDark.value.set([day, day * desk, ...wall.map((k) => day * k)]);
    mesh.visible = day > 0;
  };
  return mesh;
}

/* ---------- 칩 고르기 ---------- */
const SPECS = [['18코어', '최대 40코어', '최대 128GB', '2.7kg'], ['최대 36코어', '최대 80코어', '최대 512GB', '3.6kg']];
const SHOTS = [6, 0];                                    // 칩마다 디스플레이에 띄울 사진의 번호
[at.was, at.now] = [SHOTS[1], SHOTS[1]];
picks.forEach((b, i) => b.addEventListener('click', () => {
  if (b.getAttribute('aria-pressed') === 'true') return;
  picks.forEach((o) => o.setAttribute('aria-pressed', o === b));
  document.querySelectorAll('.spec dd').forEach((n, k) => { n.textContent = SPECS[i][k]; });
  [at.was, at.now] = [at.now, SHOTS[i]];
  swap.jump(0).to = 1;
  stage.wake();
}));

function fallback(e) {
  if (e instanceof Error) console.warn(e);
  stage.onframe = stage.onresize = stage.onrender = null;
  kin?.wall.play(false);
  nav.classList.remove('is-light', 'is-away');
  nav.classList.add('nav--flat');
  tint('');
  show.className = 'flat';
  show.querySelectorAll('.seam').forEach((n) => n.remove());
  stage.host.hidden = true;
  count.textContent = COUNT;
  for (const n of [maxA, maxB, ultra]) n.style.cssText = '';
  for (const [node] of captions) { node.inert = false; node.style.opacity = ''; }
}

/** 나중에 나오는 큰 그림은 페이지가 열린 다음 받습니다 */
async function rest() {
  const { wall } = kin;
  await Promise.all([
    wall.load().then(() => { stage.gl.initTexture(wall.still); fresh++; }),
    picture('assets/studio/dawn.webp').then((img) => { stage.gl.initTexture(shared.uDawn.value = texture(img, false)); fresh++; }),
  ].map((job) => job.catch(() => {})));                 // 못 받으면 그 자리만 비어 있습니다
}

stage.host.addEventListener('stage-lost', fallback, { once: true });
stage.onresize = () => { if (kin) layout(); };
stage.start(async (st) => {
  const family = new Family(), wall = new Wall();
  const [photos] = await Promise.all([picture('assets/studio/photos.webp'), family.load('studio', 'assets/studio')]);
  const { macstudio: box, sd } = family.of;
  const sds = Array.from({ length: 8 }, (_, i) => (i ? family.twin('sd') : sd));
  const W = PITCH * (COLS - 1) + sd.face.w, H = RISE + sd.face.h;
  sds.forEach((d, i) => film(d, new T.Vector4((i % COLS) * PITCH / W, Math.floor(i / COLS) * RISE / H, sd.face.w / W, sd.face.h / H)));
  shared.uPhotos.value = texture(photos, false);
  const floor = shade();
  st.scene.add(family.root, ...sds.slice(1).map((d) => d.root), wall.root, floor);
  kin = { box, sds, wall, floor };
  layout();
  scroll.jump(scrollY);
  frame(.001);
}).then(() => {
  cross.start();
  watch.a.length = 0;
  stage.onframe = frame;
  rest();
  document.documentElement.dataset.ready = '';
  window.__ready = true;
}).catch(fallback);

const tick = (n = 60, dt = 1 / 60) => { for (let i = 0; i < n; i++) frame(dt); stage.draw(); };
window.__page = { tick, frame, stage, at, scroll, cross, get kin() { return kin; } };
