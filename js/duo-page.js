/* =====================================================================
   Duo 페이지. 흰 방에 접힌 Duo가 서 있습니다.

     선 하나 → 접힌 Duo → 펼치면 바깥 화면의 열기구가 안쪽 화면으로 이어지고 → 열기구가 물러나며 하늘 전체가 드러남
     → 뒤로 누우며 옆면만 남아 선 하나가 됨 → 다가가면 화면이 우주로 바뀌어 있음
     → 양쪽이 일어나는 동안 경첩 둘레의 티타늄이 비치고, 속에서 톱니바퀴가 맞물려 돎
     → 액자, 노트북, 텐트로 자세를 바꾸고 → 방이 어두워져 붉은 시계만 남았다가
     → 빛이 돌아오고 활짝 펼쳐 누우면 → 화면 속 풍경이 일어서고 열기구가 접히는 선을 넘어감 → 처음처럼 닫힘

   카메라 쪽 반은 제자리에 서 있고 바깥 화면 쪽 반만 돕니다. 사진은 두 화면에서 같은 자리, 같은 크기로 이어집니다.
   ===================================================================== */
import { readStory } from './product.js';
import { T, Stage, Spring, Watch, RAD, clamp, lerp, smooth, smoother, span, track, reduced, picture, texture, asset } from './stage.js';
import { loadDuo } from './duo.js';
import { Table } from './table.js';
import { Hinge } from './hinge.js';
import { Pop } from './pop.js';
import { Cross } from './cross.js';
import { Clock } from './duo-clock.js';
import { ink, tint } from './site.js';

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
let clock;
let sky, space, world, stand;                   // 화면에 띄울 사진
const scroll = new Spring(scrollY, 260, 32);
const look = [new Spring(0, 40, 13), new Spring(0, 40, 13)];
const cross = new Cross(stage, { come: 1.7, go: 0.95 });
const closing = $('.s-shut .opening');
const words = [$('.s-open .opening'), $('.s-sky .text'), $('.s-line .text'), $('.s-hinge .text'), $('.s-stand .text'), $('.s-night .text'), $('.s-pop .text')];
const watch = new Watch();

function layout() {
  const H = stage.h;
  const zero = show.getBoundingClientRect().top;
  const W = $('.s-sky').getBoundingClientRect().top - zero;
  const L = $('.s-line').getBoundingClientRect().top - zero;
  const G = $('.s-hinge').getBoundingClientRect().top - zero;
  const [Q, N, P, C] = ['.s-stand', '.s-night', '.s-pop', '.s-shut'].map((q) => $(q).getBoundingClientRect().top - zero);
  const K = P + 0.9 * H;                                             // 텐트가 다 눕고 풍경이 일어서는 때
  const end = show.offsetHeight - H;
  const asp = stage.w / H;
  const n = stage.w <= 760 || asp < 0.8;
  Object.assign(at, { H, W, L, G, Q, N, P, K, C, end });
  cross.measure();
  const fit = (w, fw, h, fh) => Math.max(w / (fw * 2 * tan * asp), h / (fh * 2 * tan));
  at.fit = fit;
  const shut = fit(0.083, n ? 0.62 : 0.4, 0.119, n ? 0.46 : 0.62);
  const open = fit(0.166, n ? 0.9 : 0.62, 0.119, n ? 0.5 : 0.74);
  const full = fit(0.166, n ? 0.92 : 0.58, 0.119, n ? 0.5 : 0.74);
  const line = LONG / 2 + fit(0.1646, n ? 0.88 : 0.8, 1e-6, 1);      // 누우면 앞 가장자리가 그만큼 가까워집니다
  const near = LONG / 2 + fit(0.06, 1, 0.03, 1);
  Object.assign(tr, {
    fold: [[0.2 * H, 1], [1.75 * H, 0, (t) => lerp(t, smooth(t), 0.7)], [G - 0.55 * H, 0], [G + 0.5 * H, 0.42], [G + 1.2 * H, 0.62], [G + 2.1 * H, 0.5], [Q - H, 0.24], [Q - 0.3 * H, 0.2], [Q + 0.6 * H, 0.33], [Q + 1.1 * H, 0.33], [Q + 2 * H, 0.4], [Q + 3.1 * H, 0.4], [N, 0.667], [P - 0.05 * H, 0.667], [K - 0.05 * H, 0], [C + 0.45 * H, 0], [C + 1.45 * H, 1, (t) => lerp(t, smooth(t), 0.7)]],
    clear: [[G - 0.5 * H, 0], [G + 0.1 * H, 1], [G + 2.15 * H, 1], [G + 2.5 * H, 0]],
    // 보는 곳은 경첩의 앞쪽 끝으로 옮겨 갔다가, 바깥으로 돌아 나와 축을 따라 끝에서 끝까지 훑습니다
    ty: [[L + 1.75 * H, 0], [G - 0.5 * H, -0.0022], [G + 0.5 * H, -0.0012], [Q - 0.6 * H, 0], [Q + 1.1 * H, 0], [Q + 2 * H, -0.02], [N, -0.022], [P - 0.05 * H, -0.022], [K - 0.1 * H, 0], [K + 0.8 * H, 0.033], [C - 0.9 * H, 0.033], [C + 0.4 * H, 0]],
    tz: [[L + 1.75 * H, 0], [G - 0.5 * H, 0.0575], [G + 0.4 * H, 0.0575], [G + 1.2 * H, 0.034], [G + 2.1 * H, -0.03], [Q - H, 0]],
    az: [[G + 0.4 * H, 0], [G + 1.2 * H, 84], [G + 2.1 * H, 90], [Q - H, 22], [Q - 0.1 * H, 10], [Q + 0.7 * H, -10], [Q + 1.2 * H, -4], [Q + 2 * H, -26], [Q + 3.1 * H, -14], [N, 24], [P - 0.4 * H, 8], [K - 0.1 * H, 0], [K + 0.6 * H, -16], [K + 3.2 * H, 10], [C - 0.2 * H, 10], [C + 0.7 * H, 0]],
    yaw: [[0, n ? -16 : -24], [0.7 * H, n ? -14 : -20], [1.75 * H, 0], [C + 0.45 * H, 0], [C + 1.45 * H, n ? -16 : -24]],
    d: [[0, shut], [0.2 * H, shut], [1.6 * H, open], [W - 0.6 * H, open], [W, full], [L - 0.75 * H, full], [L, line], [L + 0.5 * H, line], [L + 1.75 * H, near], [G - 0.5 * H, near * 0.6], [G - 0.1 * H, fit(0.02, 1, 0.014, 1)], [G + 0.4 * H, fit(0.02, 1, 0.014, 1)], [G + 1.2 * H, fit(n ? 0.03 : 0.052, 1, 0.024, 1)], [G + 2.1 * H, fit(n ? 0.03 : 0.052, 1, 0.024, 1)], [Q - H, fit(0.17, n ? 0.92 : 0.6, 0.12, 0.6)], [Q + 0.6 * H, fit(0.155, n ? 0.92 : 0.52, 0.119, n ? 0.5 : 0.62)], [Q + 1.1 * H, fit(0.155, n ? 0.92 : 0.52, 0.119, n ? 0.5 : 0.62)], [Q + 2 * H, fit(0.135, n ? 0.92 : 0.5, 0.13, n ? 0.5 : 0.74)], [Q + 3.1 * H, fit(0.135, n ? 0.92 : 0.54, 0.13, n ? 0.5 : 0.8)], [N, fit(0.13, n ? 0.92 : 0.5, 0.1, n ? 0.5 : 0.62)], [P - 0.1 * H, fit(0.13, n ? 0.96 : 0.56, 0.1, n ? 0.5 : 0.7)], [K - 0.1 * H, fit(0.17, n ? 0.92 : 0.56, 0.13, 0.7)], [K + 0.6 * H, fit(0.17, n ? 0.94 : 0.58, 0.13, n ? 0.5 : 0.78)], [K + 3.2 * H, fit(0.17, n ? 0.98 : 0.74, 0.13, n ? 0.5 : 0.84)], [C - 0.4 * H, fit(0.17, n ? 0.98 : 0.74, 0.13, n ? 0.5 : 0.84)], [C + 0.45 * H, full], [C + 1.45 * H, shut]],
    cx: [[0, n ? 0.5 : 0.7], [0.3 * H, n ? 0.5 : 0.7], [1.45 * H, 0.5], [W - 0.6 * H, 0.5], [W, n ? 0.5 : 0.645], [L - 0.75 * H, n ? 0.5 : 0.645], [L - 0.1 * H, 0.5], [Q - 0.8 * H, 0.5], [Q + 0.3 * H, n ? 0.5 : 0.65], [P, n ? 0.5 : 0.65], [K + 0.3 * H, n ? 0.5 : 0.66], [K + 1.1 * H, n ? 0.5 : 0.66], [K + 2.2 * H, 0.5], [C - 0.7 * H, 0.5], [C + 0.1 * H, n ? 0.5 : 0.655], [C + 1.45 * H, n ? 0.5 : 0.7]],
    cy: [[0, n ? 0.61 : 0.55], [0.3 * H, n ? 0.61 : 0.55], [1.45 * H, n ? 0.45 : 0.5], [W - 0.6 * H, n ? 0.45 : 0.5], [W, n ? 0.38 : 0.5], [L - 0.75 * H, n ? 0.38 : 0.5], [L, 0.4], [L + 0.5 * H, 0.4], [L + 1.75 * H, 0.33], [G - 0.5 * H, 0.42], [G + 0.4 * H, 0.42], [G + 1.2 * H, 0.5], [G + 2.1 * H, 0.5], [Q - H, 0.42], [Q + 0.5 * H, n ? 0.4 : 0.52], [P, n ? 0.4 : 0.52], [K + 0.4 * H, n ? 0.46 : 0.54], [C - 0.4 * H, n ? 0.46 : 0.54], [C + 0.5 * H, n ? 0.57 : 0.52], [C + 1.45 * H, n ? 0.65 : 0.55]],
    lift: [[0.75 * H, 0], [1.75 * H, 0.009], [C + 0.45 * H, 0.009], [C + 1.45 * H, 0]],
    lie: [[L - 0.75 * H, 0], [L, 1]],
    el: [[L - 0.75 * H, 5], [L, 0], [L + 0.5 * H, 0], [L + 1.75 * H, 24], [G - 0.5 * H, 5], [G - 0.1 * H, 2], [G + 0.4 * H, 2], [G + 1.2 * H, -66], [G + 2.1 * H, -72], [Q - H, 24], [Q + 0.6 * H, 5], [Q + 1.1 * H, 5], [Q + 2 * H, 21], [Q + 3.1 * H, 18], [N, 7], [P - 0.1 * H, 5], [K - 0.1 * H, 24], [K + 0.6 * H, 21], [K + 3.2 * H, 16], [C - 0.4 * H, 16], [C + 0.5 * H, 5]],
    wipe: [[C - 0.5 * H, 0], [C + 0.05 * H, 1]],
    rise: [[K - 0.05 * H, 0], [K + 1.1 * H, 1, (t) => t], [C - 1.25 * H, 1], [C - 0.4 * H, 0, (t) => t]],
    away: [[C - 1.3 * H, 0], [C - 0.1 * H, 1, (t) => t]],
    // 자세: 0 누움, 1 액자, 2 노트북, 3 텐트, 4 다시 누움, 5 처음처럼 섬
    pose: [[Q - 0.35 * H, 0], [Q + 0.6 * H, 1], [Q + 1.1 * H, 1], [Q + 2 * H, 2], [Q + 3.1 * H, 2], [N, 3], [P - 0.05 * H, 3], [K - 0.05 * H, 4], [C - 0.35 * H, 4], [C + 0.45 * H, 5]],
    turn: [[Q + 1.15 * H, 0], [Q + 1.8 * H, 1]],
    dark: [[N - 0.05 * H, 0], [N + 0.6 * H, 1], [P - 0.6 * H, 1], [P + 0.05 * H, 0]],
    dim: [[P - 0.15 * H, 1], [P + 0.05 * H, 0], [C - 0.1 * H, 0], [C, 1]],
    fly: [[K + 0.75 * H, 0], [K + 3.1 * H, 1, (t) => t]],
    wide: [[1.7 * H, 0], [W + 0.25 * H, 1, smoother], [C + 0.08 * H, 1], [C + 0.5 * H, 0, smoother]],
  });
}
const read = (k, s) => track(tr[k], s);

const [M, B] = [new T.Matrix4(), new T.Matrix4()];
const E = new T.Euler(0, 0, 0, 'YXZ');
const ONE = new T.Vector3(1, 1, 1);
const F0 = new T.Vector3();
const spot = () => ({ p: new T.Vector3(), q: new T.Quaternion() });
const [FROM, TO, X, Y, Z, F] = [spot(), spot(), new T.Vector3(), new T.Vector3(), new T.Vector3(), new T.Matrix4()];
/** 접히는 선이 가로로 놓인 자세. aim은 두 화면 사이의 한가운데가 보는 방향이고, 0이면 앞, 90이면 위입니다 */
function level(out, aim, y, z) {
  const [c, s] = [Math.cos(aim), Math.sin(aim)];
  out.q.setFromRotationMatrix(F.makeBasis(X.set(0, -c, s), Y.set(1, 0, 0), Z.set(0, s, c)));
  out.p.set(0, y, z);
}
/** 카메라 쪽 반을 붙잡아 두고, 접힌 만큼 한가운데로 옮깁니다 */
function hold(fold, lie, edge, yaw) {
  const mid = -HALF * (0.5 - 0.5 * Math.cos(fold * Math.PI)) * (1 - lie);
  B.makeRotationFromEuler(E.set((lie > 0 ? -90 * Math.max(lie, edge) : 90 * edge) * RAD, yaw, 0));
  return M.makeTranslation(mid, 0, 0).multiply(duo.half(fold * (1 - lie), -1)).premultiply(B);
}
/** 자세 k (0–5)에서의 자리 */
function place(k, fold, yaw, out) {
  const a = (fold * Math.PI) / 2;
  if (k === 1) { out.q.identity(); out.p.set(0, 0, -0.022); }
  else if (k === 2) level(out, Math.PI / 2 - a, FLOOR + 0.0053, -0.03);
  else if (k === 3) level(out, -Math.PI / 2, FLOOR + 0.0825 * Math.sin(a), 0);
  else hold(fold, k === 5 ? 0 : 1, 0, yaw).decompose(out.p, out.q, F0);
}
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
  const pose = read('pose', s);
  const lie = pose > 4 ? 5 - pose : read('lie', s);
  const yaw = lerp(read('yaw', s) + look[0].v * 3, 0, edge) * RAD;

  const a = fold * Math.PI / 2;
  const clear = read('clear', s);
  hold(fold, lie, edge, yaw);
  if (pose > 0 && pose < 5) {
    const i = Math.floor(pose);
    const w = pose - i;
    place(i, fold, yaw, FROM);
    if (w > 0) { place(i + 1, fold, yaw, TO); FROM.p.lerp(TO.p, w); FROM.q.slerp(TO.q, w); }
    // 자세를 바꾸는 동안에는 바닥에 끌리지 않게 들어 올립니다
    FROM.p.y += [0.02, 0.045, 0.05, 0.025, 0.01][i] * Math.sin(Math.PI * w);
    M.compose(FROM.p, FROM.q, ONE);
  }
  M.elements[13] += lift * (1 - lie);
  duo.set(0, M);
  duo.fold(0, fold);
  const wide = read('wide', s);
  const k = Math.exp(lerp(Math.log(NEAR[2]), 0, wide));      // 같은 빠르기로 물러나 보이게 배율로 셈합니다
  const go = (k - NEAR[2]) / (1 - NEAR[2]);
  duo.crop([lerp(NEAR[0], FULL[0], go), lerp(NEAR[1], FULL[1], go), k, k]);
  const dim = read('dim', s);
  // 선으로 보이는 동안에는 화면이 보이지 않습니다. 그 사이에 사진을 바꿉니다
  const back = s > at.C + 0.06 * at.H;                         // 닫히기 전에 처음의 열기구로 돌아옵니다
  const last = s > at.N + 0.8 * at.H;                          // 텐트의 안쪽 화면은 보이지 않습니다. 그 사이에 마지막 풍경으로 바꿉니다
  const map = back ? sky : last && world ? world : space && s > at.L + 0.25 * at.H ? space : sky;
  if (map !== at.map) { duo.inner(map); at.map = map; }
  const next = last ? sky : stand;
  if (next && next !== at.next) { duo.next(next); at.next = next; }
  const night = pose > 1.5 && pose < 3.5;
  const face = night ? clock.map : last ? sky : map;
  if (face !== at.face) { duo.outer(face); at.face = face; }
  if (night) { clock.tell(); duo.part.outer.userData.crop.set(0, 0, 1, 1); }
  const wipe = back || !next ? 0 : last ? read('wipe', s) : read('turn', s);
  const [rise, fly, away] = pop ? [read('rise', s), read('fly', s), read('away', s)] : [0, 0, 0];
  duo.wipe(wipe);
  const dark = read('dark', s);
  duo.light(1 - smooth(span(pose, 2.6, 3)) * (1 - smooth(span(pose, 3.2, 3.8))), smooth(span(fold, 0.42, 0.6)) * dim);
  stage.scene.environmentIntensity = lerp(1, 0.035, dark);
  tint(dark > 0 ? `rgb(${[245, 245, 247].map((c, i) => Math.round(lerp(c, [7, 6, 7][i], dark))).join(', ')})` : '', stage.host);
  duo.glare(pose > 0 ? lerp(0.22, 1, span(pose, 4.7, 5)) : lerp(1, 0.22, lie));
  nav.classList.toggle('is-away', s > at.G + 0.4 * at.H && clear > 0.5);   // 경첩을 훑는 동안에는 비켜 줍니다
  duo.clear(clear);
  duo.commit();
  hinge.root.visible = clear > 0;
  if (clear > 0) hinge.set(M, fold, duo.slide(fold));
  if (pop) pop.set(M, fold, rise, fly, away);
  // 바닥의 그늘. 자세마다 바닥에 닿는 모양이 달라, 들려 있는 동안 옅어졌다가 새 모양으로 짙어집니다. 경첩은 M의 원점에 있습니다
  const rest = 1 - smooth(Math.abs(pose - Math.round(pose)) * 2.6);
  const foot = Math.round(pose);
  if (foot === 1) table.set([M.elements[12], M.elements[14]], -a, a - Math.PI, 0, rest);
  else if (foot === 2 || foot === 3) table.lay(M.elements[14] - (foot === 3 ? 0.0825 * Math.cos(a) : 0), (1 - rest) * 0.02, rest * (1 - dark), foot === 3 ? dark * rest * dim : 0);
  else table.set([M.elements[12], M.elements[14]], yaw, yaw - Math.PI + 2 * a, lift, (1 - smooth(span(Math.max(edge, lie), 0, 0.35))) * rest);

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
    stage.canvas.style.opacity = cross.out > 0.66 ? 1 - smooth(span(cross.out, 0.66, 0.9)) : '';   // 카메라 언덕까지 선 속으로 사라집니다
  }
  const out = d * Math.cos(el);
  Object.assign(v, { x: out * Math.sin(az), y: ty + d * Math.sin(el), z: tz + out * Math.cos(az), tx: 0, ty, tz, near: clamp(d * 0.1, 0.002, 0.02), fov: FOV, sx: (cx - 0.5) * stage.w, sy: (cy - 0.5) * stage.h - Math.max(0, raw - at.end) });
  // 기기가 지나갈 자리를 글이 먼저 비켜 줍니다
  [0.24, at.L / at.H - 1.02, at.L / at.H + 0.9, at.G / at.H + 0.7, at.Q / at.H + 2.7, at.P / at.H - 0.75, at.K / at.H + 1.15].forEach((from, i) => {
    // 어두운 방의 흰 글은 방이 어두워지는 만큼 나타납니다
    const o = ((1 - smooth(span(raw / at.H, from, from + 0.2))) * (i === 5 ? smooth(span(dark, 0.45, 0.95)) : 1)).toFixed(3);
    if (o !== words[i].style.opacity) words[i].style.opacity = o;
  });
  const endCopy = smooth(span((s - at.C) / at.H, 0.9, 1.38));
  if (endCopy !== at.endCopy) {
    at.endCopy = endCopy;
    closing.style.opacity = endCopy;
    closing.inert = endCopy < 0.05;
  }
  ink(dark > 0.5);
  return watch.moved([v.x, v.y, v.z, clear, wipe, rise, fly, away, pose, dark, dim, night ? clock.minute : 0, v.sx, v.sy, fold, yaw, lift, k, edge, lie, cross.in, cross.out]);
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
  clock = new Clock();
  words[5].classList.add('is-night');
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
  picture('assets/duo/stand.webp').then((img) => { const t = texture(img); s.gl.initTexture(t); stand = t; watch.a.length = 0; s.wake(); }, () => {});
  Promise.all([picture('assets/duo/world.webp'), fetch(asset('assets/duo/world.bin')).then((r) => { if (!r.ok) throw new Error('world'); return r.arrayBuffer(); })]).then(([img, bin]) => {
    const t = texture(img);
    s.gl.initTexture(t);
    pop = new Pop(t, new Uint8Array(bin));
    s.scene.add(pop.root);
    world = t;
    watch.a.length = 0;
    s.wake();
  }, () => {});
}).catch((e) => { console.warn(e); readStory('duo', 1400, 900); });
/** 살펴볼 때: 그리지 않고 시간을 앞으로 돌립니다 */
const tick = (n = 60, h = 1 / 60) => { for (let i = 0; i < n; i++) frame(h); stage.draw(); };
Object.assign(window, { __page: { tick, frame, stage, at, tr, scroll, cross, layout, get duo() { return duo; } } });
