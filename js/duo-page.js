/* =====================================================================
   Duo 페이지. 흰 방에 접힌 Duo가 서 있습니다.

     선 하나 → 접힌 Duo → 펼치면 바깥 화면의 열기구가 안쪽 화면으로 이어지고 → 열기구가 물러나며 하늘 전체가 드러남
     → 뒤로 누우며 옆면만 남아 선 하나가 됨 → 다가가면 화면이 우주로 바뀌어 있음
     → 양쪽이 일어나는 동안 경첩 둘레의 티타늄이 비치고, 속에서 톱니바퀴가 맞물려 돎

   카메라 쪽 반은 제자리에 서 있고 바깥 화면 쪽 반만 돕니다. 사진은 두 화면에서 같은 자리, 같은 크기로 이어집니다.
   ===================================================================== */
import { T, Stage, Spring, Watch, RAD, clamp, lerp, smooth, smoother, span, track, reduced, picture, texture, asset } from './stage.js';
import { loadDuo } from './duo.js';
import { Table } from './table.js';
import { Hinge } from './hinge.js';
import { Pop } from './pop.js';
import { Cross } from './cross.js';
import { ink, flat } from './site.js';

const $ = (q) => document.querySelector(q);
const show = $('#main');
const stage = new Stage($('#stage'));
const FOV = 22;
const tan = Math.tan((FOV * RAD) / 2);
const FLOOR = -0.0594;                         // Duo의 아래 끝
const LONG = 0.1188;                           // 위에서 아래까지
const HALF = 0.041;                            // 한쪽 반의 한가운데까지
const NEAR = [0.194, 0.31, 0.4842, 0.4842];  // 열기구 몇 개만 보이는 자리
const FULL = [0, 0, 1, 1];
const at = {};
const tr = {};
let duo;
let table;
let hinge;
let pop;                                        // 화면에서 일어서는 풍경. 뒤늦게 받습니다
const nav = $('#nav');
let sky, space;                                 // 화면에 띄울 사진 두 장
const scroll = new Spring(scrollY, 260, 32);
const look = [new Spring(0, 40, 13), new Spring(0, 40, 13)];
const cross = new Cross(stage, { come: 1.7, go: 0.95 });
const words = [$('.open__lead'), $('.s-sky .text'), $('.s-line .text'), $('.s-hinge .text'), $('.s-pop .text')];
const watch = new Watch();

function layout() {
  const H = stage.h;
  const zero = show.getBoundingClientRect().top;
  const W = $('.s-sky').getBoundingClientRect().top - zero;
  const L = $('.s-line').getBoundingClientRect().top - zero;
  const G = $('.s-hinge').getBoundingClientRect().top - zero;
  const P = $('.s-pop').getBoundingClientRect().top - zero;
  const end = show.offsetHeight - H;
  const asp = stage.w / H;
  const n = stage.w <= 760 || asp < 0.8;
  Object.assign(at, { H, W, L, G, P, end });
  cross.measure();
  const fit = (w, fw, h, fh) => Math.max(w / (fw * 2 * tan * asp), h / (fh * 2 * tan));
  at.fit = fit;
  const shut = fit(0.083, n ? 0.62 : 0.4, 0.119, n ? 0.46 : 0.62);
  const open = fit(0.166, n ? 0.9 : 0.62, 0.119, n ? 0.5 : 0.74);
  const full = fit(0.166, n ? 0.92 : 0.58, 0.119, n ? 0.5 : 0.74);
  const line = LONG / 2 + fit(0.1646, n ? 0.88 : 0.8, 1e-6, 1);      // 누우면 앞 가장자리가 그만큼 가까워집니다
  const near = LONG / 2 + fit(0.06, 1, 0.03, 1);
  Object.assign(tr, {
    fold: [[0.2 * H, 1], [1.75 * H, 0, (t) => lerp(t, smooth(t), 0.7)], [G - 0.55 * H, 0], [G + 0.5 * H, 0.42], [G + 1.2 * H, 0.62], [G + 2.1 * H, 0.5], [P - H, 0.24], [P + 0.1 * H, 0]],
    clear: [[G - 0.5 * H, 0], [G + 0.1 * H, 1], [G + 2.15 * H, 1], [G + 2.5 * H, 0]],
    // 보는 곳은 경첩의 앞쪽 끝으로 옮겨 갔다가, 바깥으로 돌아 나와 축을 따라 끝에서 끝까지 훑습니다
    ty: [[L + 1.75 * H, 0], [G - 0.5 * H, -0.0022], [G + 0.5 * H, -0.0012], [P - 0.4 * H, 0], [P + 0.8 * H, 0.033]],
    tz: [[L + 1.75 * H, 0], [G - 0.5 * H, 0.0575], [G + 0.4 * H, 0.0575], [G + 1.2 * H, 0.034], [G + 2.1 * H, -0.03], [P - H, 0]],
    az: [[G + 0.4 * H, 0], [G + 1.2 * H, 84], [G + 2.1 * H, 90], [P - H, 22], [P + 0.6 * H, -16], [P + 3.2 * H, 10]],
    yaw: [[0, n ? -16 : -24], [0.7 * H, n ? -14 : -20], [1.75 * H, 0]],
    d: [[0, shut], [0.2 * H, shut], [1.6 * H, open], [W - 0.6 * H, open], [W, full], [L - 0.75 * H, full], [L, line], [L + 0.5 * H, line], [L + 1.75 * H, near], [G - 0.5 * H, near * 0.6], [G - 0.1 * H, fit(0.02, 1, 0.014, 1)], [G + 0.4 * H, fit(0.02, 1, 0.014, 1)], [G + 1.2 * H, fit(n ? 0.03 : 0.052, 1, 0.024, 1)], [G + 2.1 * H, fit(n ? 0.03 : 0.052, 1, 0.024, 1)], [P - H, fit(0.17, n ? 0.92 : 0.6, 0.12, 0.6)], [P + 0.6 * H, fit(0.17, n ? 0.94 : 0.58, 0.13, n ? 0.5 : 0.78)], [P + 3.2 * H, fit(0.17, n ? 0.98 : 0.74, 0.13, n ? 0.5 : 0.84)]],
    cx: [[0, n ? 0.5 : 0.7], [0.3 * H, n ? 0.5 : 0.7], [1.45 * H, 0.5], [W - 0.6 * H, 0.5], [W, n ? 0.5 : 0.645], [L - 0.75 * H, n ? 0.5 : 0.645], [L - 0.1 * H, 0.5], [P - 0.8 * H, 0.5], [P + 0.3 * H, n ? 0.5 : 0.66], [P + 1.1 * H, n ? 0.5 : 0.66], [P + 2.2 * H, 0.5]],
    cy: [[0, n ? 0.61 : 0.55], [0.3 * H, n ? 0.61 : 0.55], [1.45 * H, n ? 0.45 : 0.5], [W - 0.6 * H, n ? 0.45 : 0.5], [W, n ? 0.38 : 0.5], [L - 0.75 * H, n ? 0.38 : 0.5], [L, 0.4], [L + 0.5 * H, 0.4], [L + 1.75 * H, 0.33], [G - 0.5 * H, 0.42], [G - 0.1 * H, 0.42], [G + 0.4 * H, 0.42], [G + 1.2 * H, 0.5], [G + 2.1 * H, 0.5], [P - H, 0.42], [P + 0.4 * H, n ? 0.46 : 0.54]],
    lift: [[0.75 * H, 0], [1.75 * H, 0.009]],
    lie: [[L - 0.75 * H, 0], [L, 1]],
    el: [[L - 0.75 * H, 5], [L, 0], [L + 0.5 * H, 0], [L + 1.75 * H, 24], [G - 0.5 * H, 5], [G - 0.1 * H, 2], [G + 0.4 * H, 2], [G + 1.2 * H, -66], [G + 2.1 * H, -72], [P - H, 24], [P + 0.6 * H, 21], [P + 3.2 * H, 16]],
    wipe: [[P - 0.75 * H, 0], [P - 0.05 * H, 1]],
    rise: [[P - 0.05 * H, 0], [P + 1.1 * H, 1, (t) => t]],
    fly: [[P + 0.75 * H, 0], [P + 3.3 * H, 1, (t) => t]],
    wide: [[1.7 * H, 0], [W + 0.25 * H, 1, smoother]],
  });
}
const read = (k, s) => track(tr[k], s);

const [M, B] = [new T.Matrix4(), new T.Matrix4()];
const E = new T.Euler(0, 0, 0, 'YXZ');
function frame(dt) {
  const calm = reduced();
  const raw = clamp(scrollY, 0, 1e7);
  scroll.to = raw;
  if (calm || Math.abs(raw - scroll.v) > at.H * 2.5) scroll.jump(raw); else scroll.step(dt);
  const s = scroll.v;
  for (const x of look) x.step(dt);
  if (cross.on && cross.in < 1 && raw > 0.12 * at.H) cross.t += dt * 6;
  cross.step(dt);

  // 선: 누운 Duo의 가장자리. 열릴 때 일어서고, 떠날 때 다시 눕습니다
  const edge = Math.max(1 - smoother(span(cross.in, 0.12, 1)), smoother(span(cross.out, 0, 0.6)));
  const fold = lerp(read('fold', s), 1, edge);
  const lift = lerp(read('lift', s), 0, edge);
  const lie = read('lie', s);
  const yaw = lerp(read('yaw', s) + look[0].v * 3, 0, edge) * RAD;

  // 카메라 쪽 반을 붙잡아 두고, 접힌 만큼 한가운데로 옮깁니다
  const a = fold * Math.PI / 2;
  const clear = read('clear', s);
  const mid = -HALF * (0.5 - 0.5 * Math.cos(fold * Math.PI)) * (1 - lie);
  B.makeRotationFromEuler(E.set((lie > 0 ? -90 * Math.max(lie, edge) : 90 * edge) * RAD, yaw, 0));
  M.makeTranslation(mid, 0, 0).multiply(duo.half(fold * (1 - lie), -1));
  M.premultiply(B);
  M.elements[13] += lift * (1 - lie);
  duo.set(0, M);
  duo.fold(0, fold);
  const wide = read('wide', s);
  const k = Math.exp(lerp(Math.log(NEAR[2]), 0, wide));      // 같은 빠르기로 물러나 보이게 배율로 셈합니다
  const go = (k - NEAR[2]) / (1 - NEAR[2]);
  duo.crop([lerp(NEAR[0], FULL[0], go), lerp(NEAR[1], FULL[1], go), k, k]);
  duo.light(1, smooth(span(fold, 0.42, 0.6)));
  // 선으로 보이는 동안에는 화면이 보이지 않습니다. 그 사이에 사진을 바꿉니다
  const map = space && s > at.L + 0.25 * at.H ? space : sky;
  if (map !== at.map) { duo.inner(map); duo.outer(map); at.map = map; }
  const wipe = pop ? read('wipe', s) : 0;
  const [rise, fly] = pop ? [read('rise', s), read('fly', s)] : [0, 0];
  duo.wipe(wipe);
  duo.glare(lerp(1, 0.22, lie));
  nav.classList.toggle('is-away', s > at.G + 0.4 * at.H && clear > 0.5);   // 경첩을 훑는 동안에는 비켜 줍니다
  duo.clear(clear);
  duo.commit();
  hinge.root.visible = clear > 0;
  if (clear > 0) hinge.set(M, fold, duo.slide(fold));
  if (pop) pop.set(M, fold, rise, fly);
  // 경첩은 M의 원점에 있습니다
  table.set([M.elements[12], M.elements[14]], yaw, yaw - Math.PI + 2 * a, lift, 1 - smooth(span(Math.max(edge, lie), 0, 0.35)));

  const v = stage.view;
  let [d, cx, cy, ty, tz, az] = ['d', 'cx', 'cy', 'ty', 'tz', 'az'].map((q) => read(q, s));
  az *= RAD;
  const el = lerp(read('el', s) + look[1].v * 1.5 * (1 - lie), 0, edge) * RAD;
  if (edge > 0) {
    const { x, y, w } = cross.goal;
    d = lerp(d, at.fit(0.083, w / stage.w, 0, 1) - FLOOR, edge);         // 누우면 윗면이 그만큼 앞으로 나옵니다
    cx = lerp(cx, x / stage.w, edge);
    cy = lerp(cy, (y + Math.max(0, raw - at.end)) / at.H, edge);
    cross.show(cross.out > 0 ? smooth(span(cross.out, 0.5, 0.66)) : 1 - smooth(span(cross.in, 0.02, 0.14)));
  }
  const out = d * Math.cos(el);
  Object.assign(v, { x: out * Math.sin(az), y: ty + d * Math.sin(el), z: tz + out * Math.cos(az), tx: 0, ty, tz, near: clamp(d * 0.1, 0.002, 0.02), fov: FOV, sx: (cx - 0.5) * stage.w, sy: (cy - 0.5) * stage.h - Math.max(0, raw - at.end) });
  // 기기가 지나갈 자리를 글이 먼저 비켜 줍니다
  [0.06, at.L / at.H - 1.02, at.L / at.H + 0.9, at.G / at.H + 0.7, at.P / at.H + 1.15].forEach((from, i) => {
    const o = (1 - smooth(span(raw / at.H, from, from + 0.2))).toFixed(3);
    if (o !== words[i].style.opacity) words[i].style.opacity = o;
  });
  ink(false);
  return watch.moved([v.x, v.y, v.z, clear, wipe, rise, fly, v.sx, v.sy, fold, yaw, lift, k, edge, lie, cross.in, cross.out]);
}

addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse' && !reduced()) { look[0].to = (e.clientX / innerWidth) * 2 - 1; look[1].to = (e.clientY / innerHeight) * 2 - 1; } });

stage.onresize = () => { if (duo) layout(); };
document.fonts.ready.then(() => { if (duo) layout(); });
stage.start(async (s) => {
  const first = picture('assets/duo/balloons.webp');
  duo = await loadDuo(1);
  sky = texture(await first);
  table = new Table(FLOOR);
  hinge = new Hinge();
  s.scene.add(table.mesh, duo.root, hinge.root);
  layout();
  scroll.jump(scrollY);
  frame(0.001);
}).then((s) => {
  cross.start();
  s.onframe = frame;
  document.documentElement.dataset.ready = '';
  window.__ready = true;
  // 두 번째 사진은 첫 장면이 뜬 뒤에 받습니다
  picture('assets/duo/cliffs.webp').then((img) => { const t = texture(img); s.gl.initTexture(t); space = t; watch.a.length = 0; s.wake(); }, () => {});
  Promise.all([picture('assets/duo/world.webp'), fetch(asset('assets/duo/world.bin')).then((r) => { if (!r.ok) throw new Error('world'); return r.arrayBuffer(); })]).then(([img, bin]) => {
    const t = texture(img);
    s.gl.initTexture(t);
    pop = new Pop(t, new Uint8Array(bin));
    s.scene.add(pop.root);
    duo.next(t);
    watch.a.length = 0;
    s.wake();
  }, () => {});
}).catch((e) => { console.error(e); flat(show, 'duo', 1400, 900); });
/** 살펴볼 때: 그리지 않고 시간을 앞으로 돌립니다 */
const tick = (n = 60, h = 1 / 60) => { for (let i = 0; i < n; i++) frame(h); stage.draw(); };
Object.assign(window, { __page: { tick, frame, stage, at, tr, scroll, cross, layout, get duo() { return duo; } } });
