/* =====================================================================
   MacBook Neo 성능 페이지. 스크롤 한 화면을 1로 셉니다.

     선 → MacBook Neo → iPhone의 칩 → 그 칩이 실린 Neo의 기판 → 웹 서핑 → 사진 편집 → AI → 디스플레이 → 16시간 → 단자 → 네 가지 색
       → 밤이 되고 덮개가 닫혀 다시 선 → neo-morning.html

   3D는 Neo 한 대뿐입니다. 화면에 띄우는 것은 js/neo-screen.js, 바닥의 그림자는 js/sundial.js가 그립니다.
   끝까지 스크롤하면 닫힌 Neo가 다음 페이지의 첫 선과 같은 자리에 눕고, 끝에 닿으면 그 페이지로 넘어갑니다.
   ===================================================================== */
import { Stage, Spring, Watch, RAD, T, clamp, lerp, smooth, smoother, span, reduced } from './stage.js';
import { Family } from './family.js';
import { NeoScreen } from './neo-screen.js';
import { sundial } from './sundial.js';
import { tint } from './site.js';
import { path } from './shots.js';
import { Cross, ahead } from './cross.js';

const $ = (q) => document.querySelector(q);
const all = (q) => [...document.querySelectorAll(q)];
const show = $('#main');
const nav = $('#nav');
const NEXT = $('.finish .btn').href;
const SUN = [9.2, 10.45];                              // 해가 한 바퀴 도는 동안
const DYE = [11.75, 12.75];                            // 네 가지 색을 도는 동안
const FOLD = [13.05, 14.5];                            // 밤이 되고 선으로 눕는 동안
const captions = [
  ['.intro', -1, 0, .21, .55],
  ['.chip--phone', 1.05, 1.25, 1.62, 1.8],
  ['.chip--mac', 1.92, 2.1, 2.42, 2.62],
  ['.chip--spec', 2.85, 3.1, 3.5, 3.72],
  ['.web', 4.0, 4.24, 4.94, 5.12],
  ['.edit', 5.3, 5.52, 6.24, 6.42],
  ['.soft', 6.6, 6.82, 7.54, 7.72],
  ['.display', 8.06, 8.3, 8.62, 8.84],
  ['.battery', 9.08, 9.3, 10.46, 10.68],
  ['.ports', 11, 11.2, 11.42, 11.58],
  ['.finish', 11.72, 11.92, 12.86, 13.06],
  ['.notes', 13.72, 13.98, 99, 100],
].map(([q, ...times]) => [$(q), ...times]);
const light = $('.light');
const silicon = $('.silicon'), boards = { phone: $('.board--phone'), mac: $('.board--mac') };
/* 칩의 한가운데와 그림의 크기 (tools/neo/boards.py). 두 사진은 배율이 같습니다 */
const BOARD = { phone: { x: 481, y: 211, w: 1338, h: 424 }, mac: { x: 1597, y: 262, w: 3875, h: 515 } };
const stage = new Stage($('#stage'));
stage.fine = 1.4;
const cross = new Cross(stage, { come: 1.4, go: .45 });
const scroll = new Spring(scrollY, 210, 29);
const dye = new Spring(0, 60, 15);                     // 몸의 색
const watch = new Watch();
const at = {};
const tan = Math.tan(11 * RAD);
const NAMES = ['시트러스', '블러시', '인디고', '실버'];
const ROOM = [[238, 239, 208], [247, 224, 220], [212, 220, 236], [226, 228, 234]];   // 색마다 물드는 방의 빛
const hours = $('#hours');
let kin, road, opened = Infinity, asked = false, picked = null;

const swatches = all('.swatches button');
swatches.forEach((b, i) => b.addEventListener('click', () => { picked = { colour: i, from: scrollY }; stage.wake(); }));

const ramp = (s, a, b) => smooth(span(s, a, b));
const within = (s, a, b, c, d) => ramp(s, a, b) * (1 - ramp(s, c, d));

/** 선의 자리. 여는 선이 이미 사라졌으면 잠깐 세워서 잽니다 */
function seam(name) {
  const probe = Object.assign(document.createElement('div'), { className: `seam seam--${name} is-out` });
  probe.style.cssText = 'display: block !important; visibility: hidden';
  show.append(probe);
  const [r, s] = [probe.getBoundingClientRect(), stage.host.getBoundingClientRect()];
  probe.remove();
  return { x: (r.left + r.width / 2 - s.left) / stage.w, y: (r.top + r.height / 2 - s.top) / stage.h, w: r.width };
}

/* 카메라의 길. az 옆으로 돈 각도, el 내려다보는 각도, tall 화면의 세로에 담기는 길이의 로그 (m), 보는 곳(tx ty tz)이 놓이는 화면의 자리(cx cy), lid 덮개가 열린 각도 */
function layout() {
  const { w, h, low } = stage;
  const asp = w / h, tall = w <= h;
  Object.assign(at, { w, h, tall, end: show.offsetHeight - h, first: seam('neo'), last: seam('neo-morning') });
  /** 너비 a와 높이 b (m)를 화면의 이만큼에 담습니다 */
  const fit = (a, b, u = tall ? .86 : .47, v = tall ? .46 : .66) => Math.log(Math.max(a / (asp * u), b / v));
  const [left, right] = tall ? [.5, .5] : [.285, .715];
  const cy = tall ? .67 : .53;
  const first = { az: 24, el: 10, tall: fit(tall ? .39 : .34, .24), tx: 0, ty: .08, tz: -.01, cx: right, cy: ((tall ? .66 : .53) * low) / h, lid: 106 };
  // 화면을 보는 세 장면. 숫자는 왼쪽에 크게 서고, Neo는 조금씩 고개를 돌립니다
  const work = { az: 9, el: 7, tall: fit(tall ? .35 : .33, .23, tall ? .88 : .5, tall ? .46 : .64), ty: .088, tz: -.03, cx: tall ? .5 : .7, cy, lid: 103 };
  road = path([
    [0, first],
    [.3, { az: 19 }],
    [1, { az: 6, el: 34, tall: fit(.31, .2, .9, 1.1), cx: .5, cy: .5 }],
    [3.4, { ...work, az: 26, el: 12 }],
    [4.3, work],
    [5, { az: 5 }],
    [5.55, { az: -8, el: 9, cx: tall ? .5 : .685 }],
    [6.3, { az: -6 }],
    [6.85, { az: 12, el: 5, cx: tall ? .5 : .7 }],
    [7.6, { az: 8 }],
    // 화면 가까이. 아래로 화면만 가득 찹니다
    [8.3, { az: -7, el: 6, tall: fit(.29, .19, tall ? 1.5 : .8, tall ? .62 : .92), ty: .118, tz: -.1, cx: .5, cy: tall ? .72 : .82, lid: 104 }],
    [8.62, { az: -4 }],
    [9.3, { az: 24, el: 38, tall: fit(.47, .35, tall ? .94 : .5, tall ? .48 : .7), ty: .03, tz: .02, cx: tall ? .5 : .71, cy: tall ? .7 : .6, lid: 108 }],
    [10.46, { az: 14 }],
    [11.2, { az: -90, el: 5, tall: fit(.215, .1, tall ? .92 : .66, .5), ty: .008, tz: .035, cx: .5, cy: tall ? .62 : .66, lid: 16 }],
    [11.44, { az: -84 }],
    [12, { az: -20, el: 44, tall: fit(.36, .33), ty: .02, tz: 0, cx: left, cy: tall ? .7 : .6, lid: 112 }],
    [12.8, { az: 14, el: 40 }],
  ], first);
  watch.a.length = 0;
}

/** 선이 될 때: 닫힌 앞면을 똑바로 봅니다. 앞모서리가 선의 너비와 같습니다 */
function toLine(o, k, line) {
  if (!k) return o;
  const to = { az: 0, el: 0, tall: Math.log((.2968 * at.h) / line.w), tx: 0, ty: .0066, tz: .1402, cx: line.x, cy: line.y, lid: 0 };
  const out = {};
  for (const key in to) out[key] = lerp(o[key], to[key], k);
  return out;
}

/** iPhone의 기판과 Neo의 기판을 칩의 한가운데에 겹칩니다. 칩은 그대로 있고 둘레의 기판만 바뀝니다 */
function silica(s) {
  const { w, h, tall } = at;
  const dark = within(s, .72, 1.05, 3.55, 3.85);
  silicon.style.opacity = dark.toFixed(3);
  silicon.style.visibility = dark ? '' : 'hidden';
  if (!dark) return 0;
  const near = Math.min((tall ? .92 : .62) * w / BOARD.phone.w, .46 * h / BOARD.phone.h);
  const far = (tall ? 1.7 : .88) * w / BOARD.mac.w;
  const away = smoother(span(s, 2.42, 3.08)), swap = smoother(span(s, 1.62, 2.06));
  const k = Math.exp(lerp(Math.log(near * lerp(.94, 1, ramp(s, .8, 1.6))), Math.log(far), away));
  // 처음에는 iPhone의 기판이, 나중에는 Neo의 기판이 화면 한가운데에 옵니다
  const mid = (b, k) => w / 2 + (b.x - b.w / 2) * k;
  const cx = lerp(mid(BOARD.phone, near), lerp(tall ? w / 2 : .42 * w, tall ? .5 * w : mid(BOARD.mac, far), away), Math.max(swap, away));
  const cy = lerp((tall ? .56 : .6) * h, (tall ? .4 : .385) * h, away);
  for (const [n, o] of [['phone', 1 - swap], ['mac', ramp(s, 1.62, 1.9)]]) {
    const b = BOARD[n];
    boards[n].style.opacity = o.toFixed(3);
    boards[n].style.transform = `translate(${(cx - b.x * k).toFixed(2)}px, ${(cy - b.y * k).toFixed(2)}px) scale(${k.toFixed(5)})`;
  }
  return dark;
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
  const s = at.s = calm ? still(raw / h) : scroll.v / h;
  const open = 1 - smoother(span(cross.in, .1, 1));
  const fold = Math.max(smoother(span(cross.out, 0, .62)), smoother(span(s, ...FOLD)));
  follow(raw, s);
  // 단추로 고른 색은 다시 스크롤할 때까지 남습니다
  if (picked && Math.abs(scrollY - picked.from) > .06 * h) picked = null;
  const step = (a, b) => ramp(s, a, b);
  // 웹은 블러시, 사진은 인디고, AI부터는 실버. 마지막에 네 가지 색을 한 바퀴 돕니다
  dye.to = picked ? picked.colour : s > 11.5 ? 3 - 3 * span(s, ...DYE) : step(3.4, 3.7) + step(5.06, 5.4) + step(6.36, 6.7);
  if (!picked && s > 11.5) dye.to = Math.round(dye.to);
  if (calm || (s < 11.5 && !picked)) dye.jump(dye.to); else dye.step(dt);
  if (!watch.moved([s, open, fold, cross.in, cross.out, dye.v])) return false;

  const { neo, lamp, floor } = kin;
  let o = toLine(road(s), open, at.first);
  o = toLine(o, fold, at.last);
  const far = Math.exp(o.tall) / (2 * tan), [a, e] = [o.az * RAD, o.el * RAD];
  Object.assign(stage.view, {
    tx: o.tx, ty: o.ty, tz: o.tz, near: .05,
    x: o.tx + far * Math.sin(a) * Math.cos(e), y: o.ty + far * Math.sin(e), z: o.tz + far * Math.cos(a) * Math.cos(e),
    sx: (o.cx - .5) * w, sy: (o.cy - .5) * h,
  });
  neo.detail(Math.exp(o.tall) / h);
  if (cross.line) cross.show(cross.out > 0 ? ramp(cross.out, .5, .72) : 1 - ramp(cross.in, .02, .13));
  const dark = silica(s);
  stage.canvas.style.opacity = 1 - Math.max(dark, ramp(cross.out, .66, .92));

  const colour = clamp(dye.v, 0, 3);
  neo.open(Math.max(0, o.lid));
  neo.wear(colour);
  // 밤은 접히는 동안 옵니다. 다음 페이지의 첫 장면이 그 어둠에서 열립니다
  const night = ramp(fold, .1, .85);
  const day = span(s, ...SUN), noon = within(s, 9, 9.3, 10.5, 10.85);
  const turn = lerp(-78, 104, day) * RAD, high = (16 + 40 * Math.sin(Math.PI * day)) * RAD;
  const sun = { x: Math.sin(turn) * Math.cos(high), y: Math.sin(high), z: Math.cos(turn) * Math.cos(high) * .8 + .1, k: .34 * noon * ramp(day, 0, .08) * (1 - ramp(day, .93, 1)) };
  floor.lay((1 - Math.max(open, night)) * (1 - .35 * noon), sun, neo.plate);
  const edge = Math.abs(day - .5) * 2;                  // 아침저녁에는 볕이 노랗습니다
  const [la, le] = [a - 38 * RAD, 46 * RAD];
  lamp.position.set(lerp(Math.sin(la) * Math.cos(le), sun.x, noon), lerp(Math.sin(le), sun.y, noon), lerp(Math.cos(la) * Math.cos(le), sun.z, noon));
  lamp.color.setRGB(1, lerp(1, lerp(.97, .72, edge), noon), lerp(1, lerp(.92, .46, edge), noon));
  lamp.intensity = lerp(.7, 1.9, noon) * (1 - night) * (1 - .6 * open);
  stage.scene.environmentIntensity = lerp(lerp(1, .95, noon), .05, night);
  neo.view.uOn.value = ramp(o.lid, 2, 24);
  neo.glow.value.setRGB(.8, .8, .8).multiplyScalar(.25 * night * ramp(o.lid, 4, 60));
  kin.now = {
    scene: step(3.3, 3.5) + step(5.06, 5.4) + step(6.36, 6.7) + step(7.7, 8.1) + step(8.84, 9.15) - 5 * step(10.7, 11),
    colour, web: smoother(span(s, 3.9, 5.1)), edit: smooth(span(s, 5.5, 6.22)), soft: smooth(span(s, 6.84, 7.44)),
  };

  for (const [node, ...times] of captions) {
    const notes = node.matches('.notes');
    const opacity = within(s, ...times) * (1 - ramp(open, .1, .5)) * (1 - ramp(cross.out, 0, .4)) * (notes ? 1 : 1 - ramp(fold, .02, .2));
    node.style.opacity = opacity.toFixed(3);
    node.inert = opacity < .02;
  }
  const hour = Math.round(16 * day);
  if (at.hour !== hour) hours.textContent = at.hour = calm ? 16 : hour;
  const name = Math.round(colour);
  if (at.name !== name) { at.name = name; swatches.forEach((b, i) => b.setAttribute('aria-pressed', i === name)); $('#colour').textContent = NAMES[name]; }
  const i = Math.floor(colour), room = ROOM[i].map((v, c) => Math.round(lerp(lerp(v, ROOM[Math.min(3, i + 1)][c], colour - i), [255, lerp(247, 214, edge), lerp(232, 172, edge)][c], .7 * noon)));
  light.style.setProperty('--room', `rgb(${room})`);
  light.style.setProperty('--night', night.toFixed(3));
  light.style.setProperty('--even', open.toFixed(3));
  const black = Math.max(dark, night) > .5;
  nav.classList.toggle('is-light', black);
  tint(black ? '#000000' : '');
  return true;
}

// 동작 줄이기에서는 장면마다의 정지 구도로 바로 건너갑니다
function still(s) {
  const c = captions.find(([, , , end, leave]) => s < (end + leave) / 2) ?? captions.at(-1);
  if (c === captions[0]) return 0;
  return c === captions.at(-1) ? 14.6 : /web|edit|soft|battery/.test(c[0].className) ? c[3] : (c[2] + c[3]) / 2;
}

/** 끝에 닿으면 다음 페이지로 넘어갑니다. 뒤로 가기나 새로 고침으로 끝에서 열렸으면 앞 장면으로 물러나 둡니다 */
function follow(raw, s) {
  if (s > 11 && !asked) { asked = true; ahead(NEXT); }
  if (raw < at.end - 4 || cross.way > 0) return;
  if (performance.now() - opened < 900) rewind();
  else if (reduced() || s * at.h > at.end - .03 * at.h) {
    if (reduced()) location.href = NEXT;
    else cross.leave({ dataset: { cross: 'neo-morning' }, href: NEXT });
  }
}
function rewind() {
  scrollTo({ top: 12.6 * at.h, behavior: 'instant' });
  scroll.jump(scrollY);
}
addEventListener('pageshow', (e) => { if (e.persisted && kin) { opened = performance.now(); rewind(); stage.wake(); } });

function fallback(e) {
  if (e instanceof Error) console.error(e);
  stage.onrender = stage.onframe = stage.onresize = null;
  tint('');
  nav.classList.remove('is-light');
  nav.classList.add('nav--flat');
  show.className = 'flat';
  show.querySelectorAll('.seam').forEach((n) => n.remove());
  stage.host.hidden = true;
  for (const [n, b] of Object.entries(boards)) { b.style.cssText = ''; $(`.chip--${n}`).append(b); }      // 기판 사진은 제 글 아래로 옮깁니다
  silicon.remove();
  hours.textContent = 16;
  $('#colour').textContent = NAMES.join(' · ');
  for (const [node] of captions) { node.inert = false; node.style.opacity = ''; }
}

stage.host.addEventListener('stage-lost', fallback, { once: true });
stage.onresize = () => { if (kin) { layout(); cross.measure(); } };
stage.start(async (st) => {
  const family = new Family();
  const [film] = await Promise.all([new NeoScreen().load(), family.load('neo', 'assets/neo'), ...Object.values(boards).map((b) => b.decode().catch(() => {}))]);
  const { neo } = family.of, lamp = new T.DirectionalLight(0xffffff, 0), floor = sundial();
  st.scene.add(family.root, floor, lamp);
  neo.show(film.map);
  kin = { neo, film, lamp, floor, now: {} };
  st.onrender = (gl) => film.draw(gl, kin.now);
  layout();
  scroll.jump(scrollY);
  frame(.001);
}).then(() => {
  cross.start();
  opened = performance.now();
  watch.a.length = 0;
  stage.onframe = frame;
  document.documentElement.dataset.ready = '';
  window.__ready = true;
}).catch(fallback);

const tick = (n = 60, dt = 1 / 60) => { for (let i = 0; i < n; i++) frame(dt); stage.draw(); };
window.__page = { tick, frame, stage, at, scroll, cross, get kin() { return kin; } };
