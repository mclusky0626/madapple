/* =====================================================================
   MacBook Air 성능 페이지. 스크롤 한 화면을 1로 셉니다.

     선 → MacBook Air → 닫은 옆모습 1.13cm → M5 → 영상 일곱 컷(6.9배) → 긴 글에 답하기(9.5배) → 13과 15 → 디스플레이 두 대 → 18시간 → 네 가지 색

   성능은 막대 대신 하는 일로 보입니다. 영상은 다듬은 컷의 수로, 답은 M1이 읽는 동안 M5가 써 내려간 글로 배수를 옮깁니다.
   3D는 첫 페이지에 서는 Apple의 모델(js/family.js) 가운데 셋이고, 도형만 assets/mba/에 따로 담았습니다.
   ===================================================================== */
import './product.js';
import { T, Stage, Spring, Watch, RAD, clamp, lerp, smooth, smoother, span, picture, texture, reduced } from './stage.js';
import { Family } from './family.js';
import { loadFrames, CUTS, SHAPE } from './mba-frames.js';
import { loadChat } from './mba-chat.js';
import { tint } from './site.js';
import { path } from './shots.js';
import { Cross } from './cross.js';

const $ = (q) => document.querySelector(q);
const show = $('#main');
const nav = $('#nav');
const VIDEO = 6.9, ANSWER = 9.5;                         // Apple이 공개한 배수
const OUT = [3.72, 4.45, 6.12, 6.6];                     // 컷이 화면에서 나와 있는 동안
const WORK = [4.5, 5.82];                                // M1이 한 컷을 다듬는 동안
const WAIT = [7.24, 8.44];                               // M1이 글을 다 읽을 때까지
const PAIR = [8.9, 9.4, 9.98, 10.3];                     // 15가 곁에 서 있는 동안
const DESK = [10.12, 10.8, 11.62, 11.95];                  // 디스플레이 두 대가 서 있는 동안
const captions = [
  ['.intro', -1, 0, .21, .57],
  ['.thin', .92, 1.16, 1.62, 1.86],
  ['.silicon', 1.95, 2.3, 3.2, 3.62],
  ['.video', 4.12, 4.45, 6.02, 6.25],
  ['.chat', 6.86, 7.12, 8.6, 8.84],
  ['.retina', 9.14, 9.42, 9.86, 10.1],
  ['.desk', 10.55, 10.85, 11.36, 11.6],
  ['.battery', 12.12, 12.4, 12.8, 13.04],
  ['.finish', 13.45, 13.75, 99, 100],
].map(([q, ...times]) => [$(q), ...times]);
/** 화면에 띄우는 것: [이때부터, 그림]. 바뀌는 순간에는 화면이 잠깐 어두워집니다 */
const SHOWS = [[-1, 'wall'], [2.4, 'launch'], [6.72, 'chat'], [8.88, 'lake'], [10.3, 'cliffs'], [11.88, 'night'], [13.2, 'wall']];

/* 네 가지 색. 뒤의 셋은 Apple이 색마다 내놓은 AR 모델의 재질 값이고, 스카이 블루는 이 페이지의 푸른 빛에 맞춰 채도를 낮췄습니다: [알루미늄, 로고, 무광 부품, 안테나, 글쇠 둘레, 이음새] (선형 색) */
const METAL = [14, 15, 17, 23], PARTS = [24, 3, 4, 7, 9];
const TONES = [
  [[.455, .53, .61], [.74, .81, .9], [.448, .53, .605], [.56, .65, .73], [.24, .285, .325], [.11, .13, .152]],
  [[.565, .569, .578], [.594, .594, .594], [.568, .572, .58], [.565, .569, .578], [.387, .39, .396], [.098, .099, .1]],
  [[.625, .583, .522], [.933, .867, .773], [.7, .63, .529], [.7, .63, .529], [.5, .45, .377], [.414, .373, .313]],
  [[.07, .079, .098], [.005, .005, .005], [.016, .019, .023], [.07, .079, .098], [.021, .024, .03], [.015, .018, .025]],
];
const WALLS = ['sky', 'silver', 'starlight', 'midnight'];

const light = $('.light'), marks = [$('.mark--m5'), $('.mark--m1')], says = [$('#m5'), $('#m1')];
const swatches = [...document.querySelectorAll('.swatches button')];
const stage = new Stage($('#stage'));
stage.fine = 1.4;
const cross = new Cross(stage, { come: 1.5, go: 1.1 });
const scroll = new Spring(scrollY, 210, 29);
const coat = new Spring(1, 60, 15.5);                     // 고른 색으로 갈아입은 정도
const watch = new Watch();
const at = {};
const FOV = 22;
const tan = Math.tan((FOV * RAD) / 2);
const THIN = .0113;
const GAIN = .76;                                        // 밝은 바탕에서 스카이 블루가 하얗게 뜨지 않게 가라앉힙니다
let kin, road, chosen = 0, fresh = 0;

const ramp = (s, a, b) => smooth(span(s, a, b));
const within = (s, a, b, c, d) => ramp(s, a, b) * (1 - ramp(s, c, d));
const slow = (s, a, b, c, d) => smoother(span(s, a, b)) * (1 - smoother(span(s, c, d)));

/* 카메라의 길. az 옆으로 돈 각도, el 내려다보는 각도, tall 화면의 세로에 담기는 길이 (m), 보는 곳(tx ty tz)이 놓이는 화면의 자리(cx cy), lid 덮개의 각도 */
function layout() {
  const { w, h, low } = stage;
  const asp = w / h, tall = w <= h;
  Object.assign(at, { w, h, tall, end: show.offsetHeight - h });
  cross.measure();
  if (cross.goal) at.first = { ...cross.goal };
  /** 너비 a가 화면 너비의 p만큼, 높이 b가 화면 높이의 q만큼을 넘지 않게 담습니다 */
  const fit = (a, p, b, q) => Math.log(Math.max(a / (asp * p), b / q));
  const side = tall ? .5 : .69;
  const first = { az: -27, el: 13, tall: fit(.38, tall ? .92 : .455, .25, tall ? .4 : .62), tx: 0, ty: .085, tz: 0, cx: tall ? .5 : .71, cy: ((tall ? .64 : .53) * low) / h, lid: 109.98 };
  const front = { az: 0, el: 9, tall: fit(.3036, tall ? .94 : .62, .21, .66), tx: 0, ty: .105, tz: -.1, cx: .5, cy: .53, lid: 109.98 };
  road = path([
    [0, first],
    [.25, { az: -31 }],
    [1.12, { az: -90, el: 1.6, tall: fit(.2175, tall ? .86 : .56, .0113, .2), ty: .006, tz: .037, cx: .5, cy: tall ? .56 : .62, lid: 0 }],
    [1.62, { az: -86 }],
    [2.3, { az: -40, el: 12, ty: .05, tz: 0, lid: 50 }],
    [3, front],
    [4.2, {}],
    // 컷이 나와 있는 동안에는 카메라가 멈춰 있습니다
    [6.55, {}],
    [7.12, { az: 13, el: 9, tall: fit(.3036, tall ? .92 : .575, .22, tall ? .46 : .8), ty: .1, tz: -.08, cx: tall ? .5 : .685, cy: tall ? .68 : .53 }],
    [8.6, { az: 8 }],
    [9.4, { az: 0, el: 6, tall: fit(.71, tall ? .96 : .8, .25, tall ? .4 : .53), ty: .1, tz: 0, cx: .5, cy: tall ? .62 : .66 }],
    [10, {}],
    [10.9, { el: 7, tall: fit(1.36, tall ? .98 : .86, .5, tall ? .5 : .56), ty: .235, tz: -.2, cy: tall ? .62 : .645 }],
    [11.45, { el: 5.4 }],
    [12.42, { az: 34, el: 17, tall: fit(.38, tall ? .92 : .5, .27, tall ? .44 : .64), ty: .08, tz: -.03, cx: side, cy: tall ? .66 : .53 }],
    [12.8, { az: 28 }],
    [13.7, { az: 152, el: 15, cx: tall ? .5 : .33, lid: 74 }],
    [14.5, { az: 163 }],
  ], first);
  watch.a.length = 0;
}

/** 선일 때: 닫힌 맥북을 똑바로 봅니다. 열릴 때는 앞에서, 떠날 때는 보고 있던 뒤에서 다음 페이지의 선에 맞춥니다 */
function toLine(o, k, g = at.first, back = false) {
  if (!k || !g) return o;
  const to = { az: back ? 180 : 0, el: 0, tall: Math.log((.3036 * at.h) / g.w), tx: 0, ty: THIN / 2, tz: back ? -.07 : .145, cx: g.x / at.w, cy: g.y / at.h, lid: 0 };
  return Object.fromEntries(Object.keys(to).map((key) => [key, lerp(o[key], to[key], k)]));
}

/** 색 하나의 재질 표. js/family.js의 wear가 읽는 차례대로입니다 */
function tone(i, mats) {
  const t = TONES[i];
  return [...METAL, ...PARTS].map((row, k) => {
    const [r, g, b, rough, metal] = mats[row];
    return [row, ...(t ? t[Math.max(0, k - METAL.length + 1)] : [r, g, b]), rough, metal];
  });
}
/** 13이 입은 색을 15에도 입힙니다. 재질의 차례는 서로 달라서 Apple이 준 색이 같은 줄끼리 짝짓습니다 */
function dress(k) {
  const { mba13, mba15, mates } = kin;
  mba13.wear(k);
  mba15.clothes = mba13.clothes.map((c) => c.map(([, ...rest], i) => [mates[i], ...rest]).filter(([row]) => row >= 0));
  mba15.wear(k);
}
/** 어떤 그림이든 화면에 꼭 맞춥니다. Apple의 배경화면은 화면에 맞춰 눌러 둔 그림이라 자르지 않습니다 */
function hang(d, name) {
  const map = name === 'chat' ? kin.chat.map : kin.maps[name === 'wall' ? 'wall-' + WALLS[chosen] : name] || kin.maps['wall-sky'];
  if (d.hanging === map) return;
  d.hanging = map;
  d.show(map, name === 'launch' ? [.468, .5] : [.5, .5]);
  if (name === 'wall' || name === 'chat') d.view.uCut.value.set(0, 0, 1, 1);
}
/** 세 화면이 창처럼 한 장의 사진을 나누어 보입니다 */
function spread(k) {
  const { mba13, sds, maps: { cliffs } } = kin;
  if (!cliffs) return;
  const [W, Y, H] = [1.34, .02, 1.34 * cliffs.image.height / cliffs.image.width];
  for (const d of [mba13, ...sds]) {
    const { o, w, h, v } = d.face;
    const x = d.root.position.x + o[0], top = o[1], tall = h * -v[1];
    const own = d.view.uCut.value;
    if (d === mba13 && k <= 0) continue;
    own.set((x + W / 2) / W, 1 - (top - Y) / H - .28, w / W, tall / H);
  }
}

const [O, U, D, P] = Array.from({ length: 4 }, () => new T.Vector3());
/** 화면의 픽셀 (x, y)에 서는 점. deep은 눈 쪽으로 나온 길이 (m) */
function spot(x, y, deep) {
  const { view, cam } = stage;
  return P.set((x - at.w / 2 - view.sx) * at.unit, (at.h / 2 + view.sy - y) * at.unit, deep - at.far).applyMatrix4(cam.matrixWorld).clone();
}
function film(s) {
  const { frames, mba13: d } = kin;
  const out = span(s, OUT[0], OUT[1]), leave = smoother(span(s, OUT[2], OUT[3]));   // 갈 때는 되돌아가지 않고 위로 떠오르며 스러집니다
  frames.root.visible = out > 0 && leave < 1;
  for (const m of marks) m.style.opacity = 0;
  if (!frames.root.visible) return 0;
  stage.aim();
  const { w, h, tall } = at;
  const { o, v, w: fw, h: fh } = d.face;
  O.fromArray(o); O.z += .001;
  U.set(fw, 0, 0);
  D.set(0, v[1] * fh, v[2] * fh);
  // 일곱 컷이 눈을 둘러싸고 둥글게 섭니다
  const wide = Math.min(w * .124, h * .47 * SHAPE);
  const high = wide / SHAPE, y = h * ((tall ? .5 : .6) - .07 * leave), step = 7 * RAD;
  const R = (wide * 1.055) / step;
  const spots = Array.from({ length: CUTS }, (_, i) => {
    const a = (i - 3) * step;
    const put = (e, q) => spot(w / 2 + R * Math.sin(a) + e * wide * Math.cos(a), y + q * high, (R * (1 - Math.cos(a)) + e * wide * Math.sin(a)) * at.unit);
    const o1 = put(-.5, -.5);
    return [o1, put(.5, -.5).sub(o1), put(-.5, .5).sub(o1)];
  });
  const k = span(s, ...WORK);
  frames.done.value = VIDEO * k;
  frames.lay([O, U, D], spots, out, 1 - leave);
  // 글이 설 자리: 다듬는 자리의 바로 밑
  const seen = ramp(out, .82, 1) * (1 - ramp(leave, 0, .4));
  [VIDEO * k, k].forEach((n, i) => {
    const c = Math.min(CUTS - 1, Math.floor(n)), [a, b, d1] = spots[c];
    const p = a.clone().addScaledVector(b, n - c).add(d1);
    const [x, yy] = stage.project(p.x, p.y, p.z);
    marks[i].style.opacity = seen.toFixed(3);
    marks[i].style.transform = `translate(${x.toFixed(1)}px, ${(yy + h * (i ? .062 : .024)).toFixed(1)}px) translateX(-50%)`;
  });
  return out * (1 - leave);
}

function frame(dt) {
  const { w, h } = stage;
  const raw = clamp(scrollY, 0, at.end);
  const calm = reduced();
  scroll.to = raw;
  if (calm || Math.abs(raw - scroll.v) > 2.5 * h) scroll.jump(raw);
  else scroll.step(dt);
  if (raw > h * .1 && cross.in < 1) cross.settle();
  cross.step(dt);
  if (calm) coat.jump(1); else coat.step(dt);
  const s = at.s = calm ? still(raw / h) : scroll.v / h;
  const open = 1 - smoother(span(cross.in, .08, 1));
  const gone = smoother(span(cross.out, 0, .8));
  if (!watch.moved([s, open, cross.in, cross.out, coat.v, fresh])) return false;
  const { mba13, mba15, sds, chat, floor } = kin;

  const o = gone ? toLine(road(s), gone, cross.goal, true) : toLine(road(s), open);
  const far = at.far = Math.exp(o.tall) / (2 * tan);
  at.unit = Math.exp(o.tall) / h;
  const [a, e] = [o.az * RAD, o.el * RAD];
  Object.assign(stage.view, {
    tx: o.tx, ty: o.ty, tz: o.tz, near: .04,
    x: o.tx + far * Math.sin(a) * Math.cos(e), y: o.ty + far * Math.sin(e), z: o.tz + far * Math.cos(a) * Math.cos(e),
    sx: (o.cx - .5) * w, sy: (o.cy - .5) * h,
  });
  if (cross.line) cross.show(cross.out > 0 ? smooth(span(cross.out, .72, .88)) : 1 - smooth(span(cross.in, .02, .12)));
  stage.canvas.style.opacity = cross.out > .8 ? 1 - ramp(cross.out, .8, .95) : '';

  // 화면에 띄운 것
  const now = SHOWS.findLastIndex(([t]) => s >= t);
  const near = Math.min(...SHOWS.slice(1).map(([t]) => Math.abs(s - t)));
  hang(mba13, SHOWS[now][1]);
  mba13.open(o.lid);
  mba13.view.uOn.value = mba13.awake * (calm ? 1 : smooth(span(near, .01, .1)));
  const wait = lerp(0, ANSWER, span(s, ...WAIT));         // M5가 읽는 데 걸린 시간을 1로 셉니다
  chat.write(span(wait, 1, ANSWER + .4));
  if (now === 2) {
    const [five, one] = [wait >= 1, wait >= ANSWER];
    [[five, five ? '답을 쓰는 중' : '읽는 중'], [one, one ? '이제 첫 마디' : '아직 읽는 중']].forEach(([on, text], i) => {
      if (says[i].textContent !== text) { says[i].textContent = text; says[i].classList.toggle('is-idle', !on); }
    });
  }

  const dark = within(s, 1.95, 2.3, 6.5, 6.95);
  const out = film(s);
  mba13.fade.value = 1 - ramp(out, .12, .5);
  mba13.root.visible = mba13.fade.value > 0;
  mba13.gain.value = lerp(GAIN, .34, dark);
  mba13.glow.value.setRGB(.5, .4, .34).multiplyScalar(dark * mba13.view.uOn.value);

  // 15와 디스플레이 두 대
  const pair = slow(s, ...PAIR), desk = slow(s, ...DESK);
  mba13.root.position.x = -.187 * pair;
  mba15.root.visible = pair > 0;
  mba15.gain.value = GAIN;
  mba15.fade.value = smooth(span(pair, .05, .6));
  mba15.root.position.x = .171 + .34 * (1 - pair);
  mba15.view.uOn.value = smooth(span(pair, .4, .9));
  sds.forEach((d, i) => {
    const g = i ? 1 : -1;
    d.root.visible = desk > 0;
    d.fade.value = d.prop.value = smooth(span(desk, .05, .65));
    d.root.position.set(g * (.338 + .1 * (1 - desk)), 0, -.27);
    d.root.rotation.y = -g * 11 * RAD;
    d.view.uOn.value = smooth(span(desk, .15, .5));
  });
  if (SHOWS[now][1] === 'cliffs') spread(1); else if (desk > 0) spread(0);
  for (const d of [mba13, mba15, ...sds]) if (d.root.visible) d.detail(at.unit / (stage._ratio || 1));

  floor.lay((1 - dark) * (1 - open) * (1 - gone), pair, desk);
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

// 동작 줄이기에서는 장면마다의 정지 구도로 바로 건너갑니다. 배수를 보이는 두 장면은 끝난 모습을 보입니다
function still(s) {
  const scene = captions.find(([, , , end, leave]) => s < (end + leave) / 2) ?? captions.at(-1);
  if (scene[0] === captions[0][0]) return 0;
  if (scene[0].matches('.finish')) return 14.2;
  return scene[0].matches('.video, .chat') ? scene[3] - .1 : (scene[2] + scene[3]) / 2;
}

/** 바닥에 드리운 그림자. 기기마다 네모 하나이고, 가장자리에서 멀어질수록 옅어집니다 */
function shade() {
  const u = { uBox: { value: Array.from({ length: 4 }, () => new T.Vector4()) }, uDark: { value: new T.Vector4() } };
  const m = new T.ShaderMaterial({
    uniforms: u, transparent: true, depthWrite: false,
    vertexShader: 'varying vec2 vP; void main() { vP = vec2(position.x, -position.y); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `varying vec2 vP; uniform vec4 uBox[4], uDark;
      float box(vec2 p, vec2 b, float r) { vec2 q = abs(p) - b; float d = length(max(q, 0.)) + min(max(q.x, q.y), 0.); return exp(-max(d + r, 0.) / r * 1.6); }
      void main() {
        float a = 0.;
        for (int i = 0; i < 4; i++) { vec2 p = vP - uBox[i].xy; a = max(a, uDark[i] * (.4 * box(p, uBox[i].zw, .012) + .16 * box(p, uBox[i].zw, .07))); }
        gl_FragColor = vec4(.07, .1, .15, a);
      }`,
  });
  const mesh = new T.Mesh(new T.PlaneGeometry(4, 3), m);
  mesh.rotation.x = -Math.PI / 2;
  mesh.renderOrder = -2;
  mesh.lay = (day, pair, desk) => {
    const { mba13, mba15, sds } = kin, [a, b, c, d] = u.uBox.value;
    a.set(mba13.root.position.x, .037, .15, .107);
    b.set(mba15.root.position.x, .041, .169, .118);
    c.set(sds[0].root.position.x, -.27, .078, .084);
    d.set(sds[1].root.position.x, -.27, .078, .084);
    u.uDark.value.set(1, pair, desk, desk).multiplyScalar(day);
    mesh.visible = day > 0;
  };
  return mesh;
}

/* ---------- 색 ---------- */
swatches.forEach((b, i) => b.addEventListener('click', () => {
  if (i === chosen) return;
  if (kin) {
    // 갈아입는 도중에 다시 고르면 지금의 색에서 이어 갑니다
    const { mba13: d, tones } = kin;
    const mid = d.clothes[0].map((p, k) => p.map((x, c) => (c ? lerp(x, d.clothes[1][k][c], coat.v) : x)));
    d.clothes = [mid, tones[i], tones[i]];
    coat.jump(0).to = 1;
  }
  chosen = i;
  swatches.forEach((o) => o.setAttribute('aria-pressed', o === b));
  $('#colour').textContent = b.getAttribute('aria-label');
  stage.wake();
}));

function fallback(e) {
  if (e instanceof Error) console.warn(e);
  stage.onframe = stage.onresize = stage.onrender = null;
  nav.classList.remove('is-light', 'is-away');
  nav.classList.add('nav--flat');
  tint('');
  show.className = 'flat';
  show.querySelectorAll('.seam').forEach((n) => n.remove());
  stage.host.hidden = true;
  says[0].closest('dl').remove();
  $('#colour').textContent = swatches.map((b) => b.getAttribute('aria-label')).join(' · ');
  for (const [node] of captions) { node.inert = false; node.style.opacity = ''; }
}

/** 나중에 나오는 그림은 페이지가 열린 다음 차례로 받습니다. 못 받으면 첫 배경화면으로 대신합니다 */
async function rest() {
  const { gl } = stage;
  for (const [name, file] of [['launch', 'mba/launch-1'], ['lake', 'display/lake'], ['canyon', 'display/canyon'], ['cliffs', 'duo/cliffs'], ['night', 'home/night'], ...WALLS.slice(1).map((c) => ['wall-' + c, 'mba/wall-' + c])]) {
    try {
      const map = kin.maps[name] = texture(await picture(`assets/${file}.webp`));
      gl.initTexture(map);
      if (name === 'canyon') kin.mba15.show(map);
      if (name === 'cliffs') for (const d of kin.sds) d.show(map);
      fresh++;
    } catch { /* 첫 배경화면으로 대신합니다 */ }
  }
}

stage.host.addEventListener('stage-lost', fallback, { once: true });
stage.onresize = () => { if (kin) layout(); };
stage.start(async (st) => {
  const family = new Family(), twin = new Family();
  const [wall, frames, chat] = await Promise.all([picture('assets/mba/wall-sky.webp'), loadFrames(), loadChat(), family.load('mba', 'assets/mba')]);
  await twin.load('mba', 'assets/mba');
  const { mba13, mba15, sd } = family.of;
  const right = twin.of.sd;
  for (const n of ['mba13', 'mba15']) twin.of[n].root.removeFromParent();
  const maps = { 'wall-sky': texture(wall) };
  chat.map.colorSpace = T.SRGBColorSpace;
  const tones = TONES.map((_, i) => tone(i, mba13.mats));
  mba13.clothes = [tones[0], tones[0], tones[0]];
  const mates = tones[0].map(([row]) => mba15.mats.findIndex((m) => String(m) === String(mba13.mats[row])));
  const floor = shade();
  st.scene.add(family.root, twin.root, frames.root, floor);
  kin = { mba13, mba15, sds: [sd, right], frames, chat, maps, tones, mates, floor };
  for (const d of [mba13, mba15, sd, right]) d.show(maps['wall-sky']);
  layout();
  scroll.jump(scrollY);
  dress(1);
  frame(.001);
}).then(() => {
  cross.start();
  watch.a.length = 0;
  stage.onframe = (dt) => { dress(Math.min(coat.v, 1)); return frame(dt); };
  rest();
  document.documentElement.dataset.ready = '';
  window.__ready = true;
}).catch(fallback);

const tick = (n = 60, dt = 1 / 60) => { for (let i = 0; i < n; i++) frame(dt); stage.draw(); };
window.__page = { tick, frame, stage, at, scroll, cross, get kin() { return kin; } };
