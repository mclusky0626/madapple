/* =====================================================================
   iMac 페이지.

     일곱 색 한 줄 → 뒷면을 보인 일곱 대 → 차례로 돌아서며 화면이 켜짐 → 가운데 화면 속으로 → 풍경 일곱 곳을 지나 흰 방 → 옆모습 11.5mm
       → 돌 때마다 갈아입는 색 → 불을 끄면 화면만 → 다음 페이지의 조명 한 줄

   카메라는 앞으로 갈 뿐이고, 방이 바뀌는 순간은 js/worlds.js가 고릅니다. 모든 자리는 스크롤에서만 나옵니다.
   ===================================================================== */
import { T, Stage, Spring, Watch, RAD, clamp, lerp, smooth, smoother, span, track, course, picture, texture, reduced } from './stage.js';
import { loadImac, COLORS, EYE, WIDE } from './imac.js';
import { Worlds, LAST } from './worlds.js';
import { Cross } from './cross.js';
import { ink, tint, flat } from './site.js';

const $ = (q) => document.querySelector(q);
const show = $('#main');
const stage = new Stage($('#stage'));
const FOV = 22;
stage.cam.far = 40;                                        // 좁은 화면에서는 일곱 대를 멀리서 봅니다
const tan = Math.tan((FOV * RAD) / 2);
const ROW = ['blue', 'purple', 'pink', 'silver', 'orange', 'yellow', 'green'].map((c) => COLORS.indexOf(c));   // 첫 장면에 선 차례 (왼쪽부터)
const GAP = 0.6;                                           // 한 줄로 누웠을 때 iMac과 iMac 사이 (m)
const EDGE = 82;                                           // 화면이 8도 누워 있어, 이 높이에서 내려다보면 옆날만 보입니다
const TURNS = ['silver', 'pink', 'orange', 'yellow', 'green', 'blue'];   // 흰 방에서 한 바퀴마다 갈아입는 색
const DARK_SKY = [false, false, false, true, true, true, true, true, false];   // 방마다 위쪽 막대의 글자를 희게 할지
const at = {};
const tr = {};
let worlds;
let kit;
let loaded = 0;
const read = (k, s) => track(tr[k], s);
const scroll = new Spring(scrollY, 260, 32);
const look = new Spring(0, 40, 13);
const spin = new Spring(0, 60, 12);
const cross = new Cross(stage, { come: 2.4, go: 1.1 });
const watch = new Watch();
const says = [...document.querySelectorAll('.s-dive .text')];

function layout() {
  const H = stage.h;
  const zero = show.getBoundingClientRect().top;
  const [D, N, C, E] = ['.s-dive', '.s-thin', '.s-turn', '.s-end'].map((q) => $(q).getBoundingClientRect().top - zero);
  Object.assign(at, { H, D, N, C, E, end: show.offsetHeight - H });
  const asp = stage.w / H;
  const n = at.narrow = stage.w <= 760 || asp < 0.8;
  cross.measure();
  const fit = at.fit = (w, fw, h = 0, fh = 1) => Math.max(w / (fw * 2 * tan * asp), h / (fh * 2 * tan));
  at.white = fit(WIDE, n ? 0.84 : 0.5, 0.46, n ? 0.4 : 0.6);
  const stay = n ? fit(WIDE, 0.86) : 2.3;
  worlds.lay(n ? 0 : 0.2, asp, n ? stay : 0, at.white);
  const { org, glassZ: g } = worlds;
  at.hold = Array.from({ length: LAST + 1 }, (_, k) => (k ? D + (0.15 + (k - 1) * 1.42) * H : 2.2 * H));
  at.all = fit(2.52 + WIDE, n ? 1.25 : 0.99) - 0.4;        // 일곱 대가 다 담기는 거리
  // 카메라의 길: 때, 깊이, 가로
  const path = [[2.05 * H, org[0].z + g + Math.min(at.all, 2.9), org[0].x], [2.45 * H, org[0].z + g + 2.0, org[0].x]];
  for (let k = 1; k < LAST; k++) {
    const x = org[k - 1].x;
    path.push([at.hold[k] - 0.3 * H, org[k].z + g + stay + 0.13, x], [at.hold[k] + 0.3 * H, org[k].z + g + stay - 0.13, x], [at.hold[k] + 0.86 * H, org[k].z + g + 0.78, org[k].x]);
  }
  path.push([N - 0.35 * H, org[LAST].z + g + at.white, org[LAST].x], [N, org[LAST].z + g + at.white, org[LAST].x]);
  at.path = path;
  Object.assign(tr, {
    cx: [[N - 0.9 * H, 0.5], [N - 0.1 * H, n ? 0.5 : 0.655], [E - 0.6 * H, n ? 0.5 : 0.655], [E + 0.2 * H, 0.5]],
    cy: [[N - 0.9 * H, 0.5], [N - 0.1 * H, n ? 0.36 : 0.5], [E - 0.6 * H, n ? 0.36 : 0.5], [E + 0.2 * H, n ? 0.33 : 0.3]],
    yaw: [[N - 0.3 * H, 0], [N + 0.35 * H, 90, smoother], [C - 0.45 * H, 90], [C + 3.95 * H, 90 + 360 * 5, (t) => lerp(t, smooth(t), 0.4)], [E - 0.2 * H, 2160, (t) => 1 - (1 - t) ** 2]],
    lean: [[N + 0.4 * H, 0], [N + 0.6 * H, -5], [N + 1.1 * H, 20], [C - 0.45 * H, 0]],
    dark: [[E - 0.35 * H, 0], [E + 0.35 * H, 1]],
  });
  const words = (el, from, end, a = 0.2, b = 0.16) => ({ el, from, end, a, b, v: -1 });
  for (const p of at.pins || []) p.el.style.opacity = '';
  at.pins = [
    words($('.line__lead span'), -1e4, 0.1 * H), words($('.line__words'), -1e4, 0.95 * H, 0.2, 0.3),
    ...says.map((el, i) => words(el, at.hold[i + 1] - 0.42 * H, at.hold[i + 1] + 0.42 * H, 0.2, 0.22)),
    words($('.s-thin .text'), N, C - 1.1 * H), words($('.s-turn .text'), C - 0.1 * H, E - 1.1 * H), words($('.s-end .text'), E + 0.1 * H, 1e7),
  ];
}

function frame(dt) {
  const calm = reduced();
  const raw = clamp(scrollY, 0, 1e7);
  scroll.to = raw;
  if (calm || Math.abs(raw - scroll.v) > at.H * 2.5) scroll.jump(raw); else scroll.step(dt);
  const s = at.s = scroll.v;
  const { H, fit } = at;
  look.step(dt);
  spin.step(dt);
  if (cross.on && cross.in < 1 && raw > 0.12 * H) cross.t += dt * 6;
  cross.step(dt);
  const lie = 1 - smoother(span(cross.in, 0.1, 0.92));     // 1 한 줄 – 0 일곱 대

  // 첫 방의 일곱 대
  ROW.forEach((k, i) => {
    const side = i - 3;
    const t = calm ? (s > 0.8 * H ? 1 : 0) : smoother(span(s, (0.18 + 0.13 * i) * H, (0.98 + 0.13 * i) * H));
    const m = worlds.hero[k];
    m.x = lerp(side * 0.42, side * GAP, lie);
    m.z = lerp(-Math.abs(side) * 0.3, 0, lie);
    m.yaw = t === 1 && !side ? 0 : 180 * (1 - t) - side * 7 * (1 - lie);
    m.on = smooth(span(t, 0.55, 1));
  });

  // 카메라
  const v = stage.view;
  const { org, glassZ: g, free } = worlds;
  const [z, x] = course(at.path, s);
  const go = smoother(span(s, 1.45 * H, 2.05 * H));
  Object.assign(v, { q: null, fov: FOV, near: 0.02, sx: 0, sy: 0, x: x + look.v * 0.035, y: EYE, z });
  let [tx, ty, tz] = [v.x, EYE, z - 1];
  worlds.ajar = smooth(span(s, 2.05 * H, 2.35 * H));
  if (go < 1) {
    const el = lerp(lerp(at.narrow ? 14 : 10, 4, smooth(span(s, 0.2 * H, 1.3 * H))), EDGE, lie) * RAD;
    const far = lerp(at.all, (GAP * 7 - (GAP - WIDE)) * stage.w / cross.goal?.w / (2 * tan * stage.w / H) || at.all, lie);
    const az = (spin.v - look.v * 3) * RAD * (1 - lie) * (1 - go);
    const mid = [0, lerp(0.23, 0.46, lie), lerp(-0.3, -0.03, lie)];
    const e = [mid[0] + far * Math.sin(az) * Math.cos(el), mid[1] + far * Math.sin(el), mid[2] + far * Math.cos(az) * Math.cos(el)];
    const u = 1 - go;
    v.x = lerp(v.x, e[0], u); v.y = lerp(v.y, e[1], u); v.z = lerp(v.z, e[2], u);
    // 보는 방향을 섞습니다. 길 위에서는 곧장 앞을 봅니다
    const dir = new T.Vector3(mid[0] - e[0], mid[1] - e[1], mid[2] - e[2]).normalize().lerp(new T.Vector3(0, 0, -1), go).normalize();
    [tx, ty, tz] = [v.x + dir.x, v.y + dir.y, v.z + dir.z];
    const y = lerp(at.narrow ? 0.62 : 0.66, cross.goal ? cross.goal.y / H : 0.6, lie);
    v.sy = (y - 0.5) * H * u - Math.max(0, raw - at.end);
  }
  // 흰 방의 한 대
  const gone = smoother(span(cross.out, 0.04, 0.55));
  const dark = worlds.dark.value = smooth(read('dark', s));
  free.yaw = lerp(read('yaw', s) + spin.v * (s > at.N - 0.3 * H ? 1 : 0), 2160, gone);
  free.lean = read('lean', s);
  worlds.solo.wear(TURNS[clamp(Math.floor((free.yaw - 90) / 360) + 1, 0, 5)]);
  free.band = 1 - smoother(span(cross.out, 0.3, 0.8)) * 0.985;
  free.beads = smooth(span(cross.out, 0.5, 0.85));
  if (s > at.N - 0.9 * H) {
    let [cx, cy, d] = [read('cx', s), read('cy', s), v.z - org[LAST].z - g];
    if (gone && cross.goal) {
      const { x: X, y: Y, w } = cross.goal;
      d = lerp(d, fit(kit.face.w, w / stage.w), gone);
      cx = lerp(cx, X / stage.w, gone);
      cy = lerp(cy, (Y + Math.max(0, raw - at.end)) / H, gone);
    }
    v.z = org[LAST].z + g + d;
    tz = v.z - 1;
    v.sx = (cx - 0.5) * stage.w;
    v.sy = (cy - 0.5) * H - Math.max(0, raw - at.end);
  }
  Object.assign(v, { tx, ty, tz });
  stage.aim();
  worlds.stay = s >= at.N;
  worlds.aim(stage);
  if (cross.line) cross.show(cross.out > 0 ? smooth(span(cross.out, 0.78, 0.95)) : 1 - smooth(span(cross.in, 0.04, 0.2)));

  // 막대와 글
  const { now } = worlds;
  const white = now === LAST ? dark > 0.5 : DARK_SKY[now];
  ink(white);
  tint(now === LAST && dark > 0.5 ? '#000' : '');
  for (const p of at.pins) {
    const o = smooth(span(raw, p.from - p.a * H, p.from)) * (1 - smooth(span(raw, p.end, p.end + p.b * H)));
    if (o === p.v) continue;
    p.el.style.opacity = p.v = o;
    p.el.classList.toggle('is-away', o < 0.4);
  }
  return watch.moved([v.x, v.y, v.z, v.tx, v.ty, v.tz, v.sx, v.sy, s, cross.in, cross.out, dark, loaded, look.v, spin.v]);
}

/* ---------- 손: 옆으로 끌면 조금 돌아보고, 놓으면 돌아옵니다 ---------- */
let hand = null;
addEventListener('pointermove', (e) => {
  if (e.pointerType === 'mouse' && !reduced()) look.to = (e.clientX / innerWidth) * 2 - 1;
  if (!hand || e.pointerId !== hand.id) return;
  if (!hand.on) {
    const [dx, dy] = [Math.abs(e.clientX - hand.x), Math.abs(e.clientY - hand.y)];
    if (Math.max(dx, dy) < 7) return;
    if (dy > dx && e.pointerType !== 'mouse') { hand = null; return; }
    hand.on = true;
    show.classList.add('is-turning');
  }
  spin.to = clamp(((e.clientX - hand.x) / stage.w) * 110, -50, 50);
});
show.addEventListener('pointerdown', (e) => { if (!e.button && !e.target.closest('a, button')) hand = { id: e.pointerId, x: e.clientX, y: e.clientY }; });
for (const n of ['pointerup', 'pointercancel']) addEventListener(n, (e) => { if (hand && e.pointerId === hand.id) { hand = null; spin.to = 0; show.classList.remove('is-turning'); } });

/* ---------- 시작 ---------- */
/** 풍경은 지나갈 차례대로 받습니다. 못 받은 풍경은 그 색의 빈 벽으로 남습니다 */
async function photos(gl) {
  const get = async (c) => { try { const t = texture(await picture(`assets/imac/${c}.webp`), false); worlds.photo(c, t); gl.initTexture(t); loaded++; } catch { /* 빈 벽 */ } };
  await get('blue');
  for (const c of COLORS.slice(1)) await get(c);
}
stage.onresize = () => { if (worlds) layout(); };
document.fonts.ready.then(() => { if (worlds) layout(); });
stage.start(async (s) => {
  kit = await loadImac();
  worlds = new Worlds(kit);
  const { gl } = s;
  gl.autoClear = false;
  at.photos = photos(gl);
  s.onrender = (r, cam) => { worlds.scene.environment = s.scene.environment; worlds.render(r, cam, s); };
  s.onwarm = (r, cam) => {
    worlds.scene.environment = s.scene.environment;
    worlds.rays(cam);
    for (const k of [0, 1, 2, LAST]) { worlds.set(k, cam.position, k < LAST); r.render(worlds.scene, cam); }
  };
  layout();
  scroll.jump(scrollY);
  frame(0.001);
}).then((s) => {
  cross.start();
  s.onframe = frame;
  document.documentElement.dataset.ready = '';
  window.__ready = true;
}).catch((e) => { console.error(e); flat(show, 'imac', 1400, 900); });
/** 살펴볼 때: 그리지 않고 시간을 앞으로 돌립니다 */
const tick = (n = 60, h = 1 / 60) => { for (let i = 0; i < n; i++) frame(h); stage.draw(); };
Object.assign(window, { __page: { tick, frame, stage, at, tr, scroll, cross, layout, get worlds() { return worlds; } } });
