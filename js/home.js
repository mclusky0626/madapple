/* =====================================================================
   첫 페이지.

     탑 (js/tower.js) → 아래로 넘기면 카메라가 물러나고, 탑에 쌓여 있던 기기가 바닥으로 내려와 나머지와 함께 섬
     → 아이폰 → iPad → 맥 → 책상 위의 큰 기기들 → AirPods → 불이 꺼지고 화면마다 같은 밤하늘이 비침

   장면의 차례와 머무는 길이는 index.html의 section에, 자리와 구도는 js/cast.js의 표에 있습니다.

   스크롤 자리마다 장면의 상태가 하나로 정해집니다 (state). 거꾸로 올리면 탑으로 되쌓이고, 메뉴를 누르거나 단숨에 건너뛰면
   지금의 상태에서 그 자리의 상태로 곧장 날아갑니다 (mix). 기기를 누르면 그 위에 한 대만 앞으로 나온 만큼을 더합니다 (js/star.js).
   제 페이지가 있는 기기는 소개를 마치면 선 하나로 누워 그 페이지로 이어집니다 (lay).
   ===================================================================== */
import { T, Stage, Spring, Watch, RAD, clamp, lerp, smooth, smoother, span, reduced, picture, texture, wait, breath } from './stage.js';
import { FINISH, PHONE, SCREEN as FACE } from './fleet.js';
import { shared as light, SCREEN } from './laptop.js';
import { PAD } from './tablet.js';
import { INNER } from './duo.js';
import { Tower } from './tower.js';
import { Lineup, GROUND } from './lineup.js';
import { Letters } from './letters.js';
import { Star } from './star.js';
import { FOLD } from './acts.js';
import { LINE, press as squash } from './line.js';
import { Cross, ahead } from './cross.js';
import { Sky, OUTSIDE, view } from './sky.js';
import { pane, crop } from './family.js';
import { PLACE, FRONT, AWAY, SEEN, SHOT, FOOT, PHOTO } from './cast.js';
import { ink, tint, sorry, unclick } from './site.js';

const $ = (q) => document.querySelector(q);
const $$ = (q) => [...document.querySelectorAll(q)];
const show = $('#main');
const stage = new Stage($('#stage'));
const room = Object.assign(document.createElement('div'), { className: 'room' });
show.prepend(room);
const tower = new Tower(stage);
const letters = new Letters($('.home__name'));
tower.onland = (i) => letters.stamp(i);
/* 장면: 화면 높이의 배수로 [도착하는 자리, 떠나는 자리] */
const stops = $$('.stop').map((el) => ({ id: el.id, el, at: ['--at', '--out'].map((n) => +el.style.getPropertyValue(n)), says: [...el.querySelectorAll(':scope > div > .home__say')] }));
const AT = Object.fromEntries(stops.map((p) => [p.id, p.at]));
const END = AT.night[1];
/* 기기의 이름표. 한 장면의 이름은 왼쪽부터 적혀 있고, at은 그 장면입니다 */
const tags = $$('.tags li').map((li) => ({ is: li.dataset.is, el: li.firstElementChild, line: li.querySelector('.home__say'), word: li.dataset.word, at: stops.findIndex((p) => p.id === (li.dataset.at || li.closest('.stop').id)) }));
const tagOf = (name) => tags.find((t) => t.is === name.split('-')[0]);
const PHONES = FINISH.map((f) => `i18-${f}`);
const STACK = new Set([...PHONES, 'ipadpro', 'mbp', 'airpods']);       // 탑에 쌓여 있던 것
const LATE = { iphone: 'iphone', ipad: 'ipad', note: 'mac', desk: 'mac', airpods: 'airtag' };          // 뒤늦게 받는 무리와 그 파일
const here = Object.fromEntries(['iphone', 'ipad', 'mac', 'airtag', 'night'].map((g) => [g, new Spring(0, 30, 11)]));   // 받은 다음 스며드는 정도. night는 창밖의 밤하늘입니다
const come = (name) => (STACK.has(name) ? 1 : all.size(name) ? clamp(here[LATE[PLACE[name][0]]].v) : 0);                    // 받아 둔 정도. 탑에 있던 것은 처음부터 있습니다
const scroll = new Spring(0, 260, 32);
const watch = new Watch();
const star = new Star(letters);
const cross = new Cross(stage, { go: 1.25 });
let trip = null;                                                        // 제 페이지로 건너가는 기기: { name, is, at: 누울 자리 }
let all;
let mac;                                                                // 맥북 프로의 화면
let last = null;                                                        // 방금 그린 상태
let leap = null;                                                        // 건너뛰는 중: { from, t, long }. 탑에서 곧장 앞으로 부른 기기가 있으면 lead가 그 이름이고, free는 그러다 돌려놓은 다음 흐른 정도입니다
let over = '';                                                          // 가리키고 있는 기기

/* ---------- 낱말 ----------
   이름은 처음과 끝에 서고, 그 사이에는 무리의 이름이 섭니다. 다음 이름이 올 때까지 서 있다가 한 자씩 지워집니다 */
const WORDS = [{ i: 0, n: 8, at: [-9, -8], off: [99, 100] }];
stops.forEach((p, k) => {
  const { word } = p.el.dataset;
  if (!word) return;
  const left = stops[k - 1].at[1];                                      // 앞 장면을 떠나는 자리
  WORDS[WORDS.length - 1].off = [left + 0.04, left + 0.36];
  WORDS.push({ i: letters.word(word), n: word.length, at: [p.at[0] - 0.52, p.at[0] - 0.16], off: [99, 100] });
});

/* ---------- 구도 ---------- */
const at = { tan: 1, asp: 1, d: 1, cy: 0.5 };
function layout() {
  const asp = at.asp = stage.w / stage.h;
  at.tan = Math.tan((stage.view.fov / 2) * RAD);
  const narrow = at.narrow = stage.w <= 760 || asp < 0.8;
  const low = narrow ? 0 : span(asp, 1.5, 1.95); // 낮고 넓은 창에서는 조금 물러나 아래쪽이 잘리지 않게 합니다
  at.d = Math.max(0.37 / ((narrow ? 0.96 : 0.66) * asp), narrow ? 0.39 : lerp(0.39, 0.372, low)) / (2 * at.tan);
  at.cy = lerp(narrow ? 0.55 : 0.54, 0.51, low) - (stage.h - stage.low) / 2 / stage.h;
  if (narrow) at.cy = Math.min(at.cy, (stage.low - stage.h * 0.05 - 124 - stage.w * 0.32) / stage.h); // 낮은 휴대폰에서는 아래쪽 글에 닿지 않을 만큼 더 올립니다
  cross.measure();
}
/** 표에 적힌 구도를 카메라의 값으로. 너비와 높이가 모두 담기는 거리에 섭니다 */
const aim = (o) => ({ at: [o.at[0], o.at[1] + GROUND, o.at[2]], d: Math.max(o.w / (2 * at.tan * at.asp), o.h / (2 * at.tan)), el: o.el, az: o.az, cy: o.cy });
function frameOf(name, u = 0) {
  if (name === 'tower') return { at: [0, 0.058, 0], d: at.d * lerp(1, 1.11, tower.open), el: lerp(at.narrow ? 23 : 19, at.narrow ? 36 : 33, tower.open), az: 0, cy: at.cy };
  const a = aim(SHOT[name]);
  const o = u && SHOT[name].to ? blend(a, aim({ ...SHOT[name], ...SHOT[name].to }), u) : a;
  return { ...o, d: o.d * retreat[name], cy: CREST + (o.cy - CREST) / retreat[name] };
}
/* 낮고 넓은 창에서는 앞에 선 기기의 발치가 왼쪽 아래의 한마디에 닿습니다. 그런 장면은 위쪽 끝을 제자리에 두고, 닿지 않을 만큼만 물러나 봅니다 */
const CREST = 0.28;                                                     // 가장 큰 기기의 위쪽 끝이 놓이는 높이 (0 – 1)
const retreat = Object.fromEntries(Object.keys(SHOT).map((id) => [id, 1]));                            // 장면마다 물러나는 배율
/** 장면이 머무는 동안 발치가 글줄(rows)에 닿는 때가 있는지 */
function touches(id, rows) {
  const stand = Object.keys(FOOT).filter((n) => SEEN[id].split(' ').includes(PLACE[n][0]));
  for (let u = 0; u < 1.05; u += 0.1) {
    camera(frameOf(id, u));
    for (const n of stand) {
      const [, x, z, yaw] = PLACE[n];
      const [c, s] = [Math.cos(yaw * RAD) / 2, Math.sin(yaw * RAD) / 2];
      const ring = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => stage.project(x + i * FOOT[n][0] * c + j * FOOT[n][1] * s, GROUND, z - i * FOOT[n][0] * s + j * FOOT[n][1] * c));
      for (const { left, right, top } of rows) if (ring.some((p, i) => dip(p, ring[(i + 1) % 4], left - 24, right + 24) > top - 16)) return true;
    }
  }
  return false;
}
/** 선분 pq가 두 세로줄 l과 r 사이에서 가장 낮게 내려온 높이 */
function dip([px, py], [qx, qy], l, r) {
  if (Math.max(px, qx) < l || Math.min(px, qx) > r) return -Infinity;
  const on = (x) => lerp(py, qy, clamp((x - px) / (qx - px || 1e-9)));
  return Math.max(on(l), on(r));
}
function recede() {
  const was = { ...stage.view };
  const line = document.createRange();
  for (const { id, says: [say] } of stops) {
    if (!SHOT[id] || !say) continue;
    line.selectNodeContents(say);
    const rows = [...line.getClientRects()].filter((r) => r.width);
    for (retreat[id] = 1; retreat[id] < 1.3 && touches(id, rows);) retreat[id] += 0.01;
  }
  Object.assign(stage.view, was);
  stage.aim();
}
/** 구도 a에서 b로. 너비가 같은 비율로 달라지는 동안 보는 곳도 그만큼씩 옮겨 가고, 서로 멀면 둘이 함께 보일 만큼 물러났다가 다가갑니다. 기기와 함께 옮겨 갈 때는 물러나지 않습니다 (far = 0) */
function blend(a, b, t, far = 1) {
  if (t <= 0) return a;
  if (t >= 1) return b;
  const d = Math.exp(lerp(Math.log(a.d), Math.log(b.d), t));
  const w = Math.abs(a.d - b.d) > 0.02 * a.d ? (a.d - d) / (a.d - b.d) : t;
  const k = far ? lerp(w, t, 0.35) : t;
  const gap = Math.hypot(...a.at.map((v, i) => v - b.at[i]));
  const rise = clamp((1.25 * gap) / (2 * at.tan * at.asp) / Math.sqrt(a.d * b.d) - 1, 0, 2.2);
  return { at: a.at.map((v, i) => lerp(v, b.at[i], k)), d: d * (1 + far * rise * Math.sin(Math.PI * t) ** 2), el: lerp(a.el, b.el, t), az: lerp(a.az, b.az, t), cy: lerp(a.cy, b.cy, t) };
}

/* ---------- 장면의 상태 ---------- */
/** 스크롤 s에서의 [앞 장면, 뒤 장면, 그 사이의 정도]. 머물러 있으면 둘이 같고, 정도는 머문 만큼입니다 */
function where(s) {
  for (let i = 0; i < stops.length; i++) {
    const { id, at: [a, b] } = stops[i];
    if (s <= b || i === stops.length - 1) return [id, id, span(s, a, b)];
    if (s < stops[i + 1].at[0]) return [id, stops[i + 1].id, span(s, b, stops[i + 1].at[0])];
  }
}
/** 장면 사이에서 무리가 보이는 정도. 나란히 선 아이폰과 iPad는 카메라가 옆으로 옮겨 가는 동안 함께 보입니다 */
const seen = Object.fromEntries(Object.entries(SEEN).map(([k, v]) => [k, new Set(v.split(' '))]));
function sight(group, a, b, u) {
  if (a === 'tower') return 1;
  const [x, y] = [seen[a].has(group), seen[b].has(group)];
  if (x === y) return x ? 1 : 0;
  if (a === 'iphone') return x ? 1 - smooth(span(u, 0.55, 0.9)) : smooth(span(u, 0.02, 0.35));
  return x ? 1 - smooth(span(u, 0.15, 0.65)) : smooth(span(u, 0.1, 0.6));
}
function state(s) {
  const [a, b, u] = where(s);
  const words = {};
  for (const w of WORDS) words[w.i] = Math.max(words[w.i] || 0, w.n * Math.min(span(s, ...w.at), 1 - span(s, ...w.off)));
  return {
    k: span(s, AT.tower[1], AT.family[0]),                              // 탑이 풀린 정도
    see: Object.fromEntries([...seen.family].map((g) => [g, sight(g, a, b, u)])),
    night: b !== 'night' ? 0 : a === 'night' ? 1 : smooth(span(u, 0.35, 0.9)),
    front: b !== 'night' ? 0 : a === 'night' ? 1 : span(u, 0.3, 0.92),   // 아이폰이 돌아선 정도
    raise: span(s, AT.night[0] - 0.14, AT.night[0] + 0.34),             // 화면의 사진이 걷힌 정도
    lift: Math.min(span(s, AT.airpods[0] - 0.45, AT.airpods[0] + 0.42), 1 - span(s, AT.airpods[1] - 0.04, AT.airpods[1] + 0.25)),   // 다 왔을 때 뚜껑이 열려 있고, 머무는 동안 두 쪽이 떠오릅니다
    cam: a === b ? frameOf(a, u) : blend(frameOf(a, 1), frameOf(b), smoother(u)),
    words,                                                              // 낱말마다 보이는 글자 수
    says: stops.map(({ at: [p, q] }) => Math.min(p > 0 ? span(s, p - 0.32, p - 0.06) : 1, q < END ? 1 - span(s, q + 0.02, q + 0.24) : 1 - span(scrollY / stage.h, END, END + 0.08))),   // 마지막 글은 맨 밑의 작은 글이 올라올 때 비킵니다
    names: stops.map(({ at: [p, q] }) => Math.min(span(s, p - 0.16, p - 0.02), 1 - span(s, q + 0.02, q + 0.16))),
    now: u > 0.5 ? b : a,
  };
}
/** 상태 a에서 b로. 글은 앞의 것을 다 거둔 다음에 다음 것을 칩니다. 카메라만 따로 옮길 때는 그 정도 c를 줍니다 */
function mix(a, b, t, c = t) {
  const u = smoother(t);
  const each = (x, y, f) => (Array.isArray(y) ? y.map((v, i) => f(x[i], v)) : Object.fromEntries(Object.keys(y).map((k) => [k, f(x[k] || 0, y[k])])));
  const go = (x, y) => lerp(x, y, u);
  const swap = (x, y) => (x === y ? y : Math.max(x * (1 - span(t, 0, 0.35)), y * span(t, 0.55, 0.95)));
  return { k: go(a.k, b.k), see: each(a.see, b.see, go), night: go(a.night, b.night), front: go(a.front, b.front), raise: go(a.raise, b.raise), lift: go(a.lift, b.lift), cam: blend(a.cam, b.cam, smoother(c)), words: each(a.words, b.words, swap), says: each(a.says, b.says, swap), names: each(a.names, b.names, swap), now: b.now };
}

/* ---------- 매 프레임 ---------- */
function frame(dt) {
  const calm = reduced();
  const raw = clamp(scrollY / stage.h, 0, END);
  let st = last;
  if (!trip || !last || leap?.lead) {                                   // 건너가는 동안에는 넘겨도 장면이 바뀌지 않습니다
    const to = leap?.lead ? star.from : raw;                            // 탑에서 부른 기기가 다 올 때까지는 그 자리로 갑니다
    const far = Math.abs(to - scroll.to);
    if (far > 0.6 && last && !calm && !(leap?.t < 0.15)) leap = { from: last, t: 0, long: lerp(1.1, 1.7, span(far, 1, 6)) };   // 메뉴를 누르거나 뒤로 가기로 단숨에 옮겨 왔습니다. 막 떠난 참이면 그대로 갑니다
    if (calm || leap) scroll.jump(to); else { scroll.to = to; scroll.step(dt); }
    st = state(scroll.v);
    // 탑이 아닌 자리에서 열렸습니다. 이름이 지워지고 그 자리의 낱말이 쳐지는 동안 기기가 스며듭니다
    if (!last && st.k > 0 && !calm) leap = { from: { ...st, see: {}, words: { 0: 8 }, says: st.says.map(() => 0), names: st.names.map(() => 0) }, t: 0, long: 1.3 };
    if (leap) {
      leap.t += dt / leap.long;
      if (leap.lead && !star.on) leap.free = Math.min(1, leap.free + dt / 1.2);
      if (leap.t < 1 || (leap.free > 0 && leap.free < 1)) st = mix(leap.from, st, Math.min(1, leap.t), leap.free); else leap = null;
    }
    last = st;
  }
  cross.step(dt);
  if (trip && !cross.way && !cross.out) trip = null;                    // 건너가지 못하고 되돌아왔습니다
  if (star.on && !trip && Math.abs(raw - star.from) > 0.02) star.back();
  star.lie = trip ? cross.out : 0;
  star.step(dt, calm);
  st = lay(star.over(st, blend, aim, at.asp));
  letters.step(dt);
  for (const g of Object.values(here)) if (calm) g.jump(g.to); else g.step(dt);
  tower.night = st.night;
  const { seat = 0, down = 0 } = star.act('airpods', tower.pods);
  tower.lift = st.k > 0.99 ? Math.max(st.lift * (1 - down), seat) * (1 - span(star.lie, 0, 0.5)) : 0;
  tower.step(dt, st.k);
  const dark = Math.max(tower.dark, st.night, st.dusk || 0);

  // 방의 불
  const c = `rgb(${[245, 245, 247].map((v) => Math.round(v * (1 - dark) ** 1.6)).join()})`;
  if (c !== room.__c) room.style.background = room.__c = c;
  ink(dark > 0.4);
  tint(dark > 0.5 ? '#000' : '');
  const haze = (st.haze || 0).toFixed(3);
  if (haze !== room.__haze) document.getElementById('nav').style.setProperty('--haze', room.__haze = haze);
  show.classList.toggle('is-dark', dark > 0.4);
  show.classList.toggle('is-away', st.k > 0);
  show.classList.toggle('is-front', star.on);
  stage.scene.environmentIntensity = lerp(lerp(1, 0.28, dark), 0.07, st.night);
  tower.key.intensity = lerp(lerp(0.8, 0.12, dark), 0.5, st.night);
  tower.key.position.set(-0.4, lerp(0.85, 0.5, st.night), lerp(0.7, -0.9, st.night));                    // 밤에는 뒤에서 비쳐 윤곽만 남습니다
  tower.fleet.sun.intensity = lerp(lerp(1.1, 0.25, dark), 0.06, st.night);
  tower.set.room(lerp(1, 0.45, dark), 0);
  tower.set.show(0, false, lerp(1, 0.5, dark));
  tower.mac.room(1 - dark);
  light.uDim.value = lerp(1, 0.4, dark);
  tower.aurora.u.uOn.value = tower.dark * 0.9;
  tower.aurora.u.uT.value = tower.time;
  all.floor.u.uDark.value = 1 - Math.max(st.night, st.dusk || 0);
  all.spark.value = clamp(st.k);

  pose(st);
  const v = camera(st.cam);
  all.detail(stage, star.name);
  lookout(st);
  write(st);

  const { fleet, set, mac: book, pods } = tower;
  const moved = watch.moved(fleet.iMat.array, fleet.iMore.array, book.root.matrix.elements, set.pad.matrix.elements, pods.root.matrix.elements, star.marks, Object.values(st.see), Object.values(here).map((g) => g.v),
    [cross.out, v.x, v.y, v.z, v.tx, v.ty, v.tz, v.sx, v.sy, st.k, st.raise, dark, tower.ajar, tower.cover, pods.left.position.y, pods.right.position.y]);
  if (!moved && !tower.wet && !(tower.dark > 0) && !fresh.length) return false;
  tower.settle(0.09 * tower.dark);
  book.mist(stage.cam);
  all.commit();
  label(st);
  return true;
}

/* ---------- 탑에서 바닥으로 ---------- */
const [A, B, C, D] = [new T.Matrix4(), new T.Matrix4(), new T.Matrix4(), new T.Matrix4()];
const [PA, PB, QA, QB, SC] = [new T.Vector3(), new T.Vector3(), new T.Quaternion(), new T.Quaternion(), new T.Vector3()];
const E = new T.Euler(0, 0, 0, 'YXZ');
let front = 0;
/** 돌아선 각도. 불이 꺼지면 아이폰은 왼쪽부터 차례로 화면을 보입니다 */
const yawOf = (name) => { const [, x, , yaw] = PLACE[name]; return FRONT[name] === undefined ? yaw : lerp(yaw, FRONT[name], smoother(span(front, (x - 0.34) * 0.6, (x - 0.34) * 0.6 + 0.62))); };
const floor = (out, name) => { const [, x, z] = PLACE[name]; return out.compose(PA.set(x, GROUND, z), QA.setFromEuler(E.set(0, (yawOf(name) + star.turn(name)) * RAD, 0)), SC.set(1, 1, 1)); };
/** 자리 a에서 b로 포물선을 그리며 옮깁니다 */
function fly(out, a, b, t, hop) {
  if (t <= 0) return out.copy(a);
  if (t >= 1) return out.copy(b);
  a.decompose(PA, QA, SC);
  b.decompose(PB, QB, SC);
  const u = smoother(t);
  PA.lerp(PB, u);
  PA.y += hop * 4 * u * (1 - u);
  return out.compose(PA, QA.slerp(QB, u), SC);
}
/** 모여드는 기기의 지금 자리 [x, z, 돌아선 각도]와 다가온 정도. 가운데에서 가까운 것이 먼저 서고, 뒷줄의 큰 것들은 맨 나중에 옵니다 */
function glide(k, name) {
  const p = PLACE[name];
  const [, x, z] = p;
  const t = (k - (z < -0.3 ? 0.42 : 0.14 + 0.16 * Math.abs(x))) / 0.52;
  const left = (1 - clamp(t)) ** 3;
  const [dx, dz] = AWAY(p);
  return { at: [x + dx * left, z + dz * left, yawOf(name)], t };
}
const phones = PHONES.map((_, i) => ({ iris: (f) => tower.fleet.iris(i, f) }));
/** 모두의 자리. 카메라가 물러나는 만큼 뒤늦게 내려앉아, 뛰어내린 것이 화면 밖으로 나가지 않습니다 */
function pose({ k, see, ...st }) {
  front = st.front;
  const { set, mac: book } = tower;
  const out = trip ? cross.out : 0;
  const lie = span(out, 0, 0.76);                                       // 건너가는 기기가 선으로 누운 정도
  const rest = 1 - smooth(span(out, 0, 0.42));                          // 그 곁에 있던 것들이 남아 있는 정도
  const goes = (what) => lie > 0 && trip.is === what;
  const down = (m, what, i) => (goes(what) ? thin(fly(m, m, LINE[what].put(D, trip.at, i), lie, 0)) : m);
  const { thick } = LINE[trip?.is] || {};                               // 선보다 두꺼우면 선이 이어받는 동안 납작해집니다
  const thin = (m) => (thick ? squash(m, LINE[trip.is].at(trip.at)[1], lerp(1, (cross.goal.h / cross.goal.w) * (LINE[trip.is].w / thick), smoother(span(out, 0.64, 0.86)))) : m);
  const on = (name) => see[PLACE[name][0]] * star.leave(name) * (goes(name.split('-')[0]) ? 1 : rest);
  const hop = (h) => (leap?.lead ? 0.035 : h);
  const led = (name, t) => (leap?.lead === name ? clamp((leap.t * leap.long) / star.rise) : t);        // 탑에서 곧장 앞으로 나오는 기기는 다가가는 카메라와 걸음을 맞춥니다
  const stance = (m, name, act) => all.stance(m, PLACE[name][1], PLACE[name][2], yawOf(name) + star.turn(name) + act.yaw, act);
  // 아이폰 네 대는 차례로 뛰어내립니다
  PHONES.forEach((name, i) => {
    const t = led(name, span(k, 0.16 + 0.06 * i, 0.68 + 0.06 * i));
    const act = star.act(name, phones[i]);
    let show = on(name);
    fly(B, tower.phone(i, A), star.name === name ? stance(C, name, act) : floor(C, name), t, hop(0.1));
    if (goes('i18') && star.name && star.name !== name) {                // 앞에 나온 한 대가 눕는 동안 나머지 세 대가 양옆에서 미끄러져 와 나란히 눕습니다
      LINE.i18.put(B, trip.at, i).elements[12] += (i < PHONES.indexOf(star.name) ? -0.5 : 0.5) * (1 - smoother(span(out, 0.06, 0.76)));
      thin(B);
      show = smooth(span(out, 0.06, 0.2));
    } else down(B, 'i18', i);
    all.put(name, B, show);
    all.shadow(name, B, smooth(span(t, 0.8, 1)) * show * (1 - lie));
    light.uSize.value[3 + i].w *= show;                                 // 바탕으로 스며든 것은 그림자도 거둡니다
  });
  // AirPods
  const t = led('airpods', span(k, 0.1, 0.7));
  fly(B, tower.heart(A), star.name === 'airpods' ? stance(C, 'airpods', star.pose) : floor(C, 'airpods'), t, hop(0.1));
  all.put('airpods', down(B, 'airpods'), on('airpods'));
  all.shadow('airpods', B, smooth(span(t, 0.8, 1)) * on('airpods'));
  // iPad는 자판이 놓일 자리에 미끄러져 온 다음 날아가 붙습니다. 앞에 나오면 자판에서 떨어져 나와 허공에 눕습니다
  // 탑에서 곧장 부르면 iPad가 먼저 와서 떠 있고, 자판이 왼쪽에서 그 뒤로 미끄러져 들어온 다음 붙습니다
  const since = leap?.lead === 'ipadpro' ? leap.t * leap.long : Infinity;                              // 부른 다음 흐른 시간 (초)
  const [x, z, yaw] = glide(since < Infinity ? 1 : k, 'ipadpro').at;
  const face = (yaw + star.turn('ipadpro')) * RAD;
  const side = 1.1 * (1 - smoother(span(since, 0.6, 1.4)));
  const [sx, sz] = [-side * Math.cos(face), side * Math.sin(face)];
  const pad = on('ipadpro');
  light.uSize.value[2].w *= pad;
  const kit = pad * (goes('ipadpro') ? rest : 1);
  const { off = 0, out: free = 0, own } = star.act('ipadpro', set);
  all.stand('ipadpro', x + sx, z + sz, face / RAD, { show: k > 0 ? kit : 0 });
  const up = led('ipadpro', span(k, 0.42, 0.88));
  set.dockPad(B).premultiply(A.makeTranslation(-sx, 0, -sz)).multiply(A.makeTranslation(0, 0, 0.08 * (1 - smooth(span(since, 1.3, 1.62)))));
  fly(set.pad.matrix, tower.pad(A), B, up, hop(0.16));
  if (off) {
    set.pad.matrix.multiply(A.makeTranslation(0, 0, 0.03 * off));
    all.stance(B, x, z, face / RAD).multiply(A.makeTranslation(0, AIR[0], AIR[1])).multiply(A.makeRotationY(star.wheel.a * own * RAD)).multiply(A.makeRotationX(-90 * RAD));
    fly(set.pad.matrix, set.pad.matrix, B, free, 0);
  }
  down(set.pad.matrix, 'ipadpro');
  all.fade.set.value = pad;
  set.pad.visible = pad > 0.004;
  set.pad.matrixWorldNeedsUpdate = true;
  set.pencil.matrix.multiplyMatrices(set.pad.matrix, set.pen0);
  set.pencil.visible = set.pad.visible && up > 0.9;
  slate.uPhotoOn.value = smooth(span(up, 0.35, 1));
  // 맥은 제자리에서 돌아 앞을 보고, 혼자 남으면 덮개를 엽니다. 앞에 나오면 덮개를 덮고, 틈으로 빛이 샙니다
  const land = smooth(span(k, 0.5, 0.92));
  const { shut, ajar = 0, yaw: more } = star.act('mbp', book);
  all.put('mbp', down(tower.base(B).multiply(A.makeRotationY((star.turn('mbp') + more) * RAD)), 'mbp'), on('mbp'));
  all.shadow('mbp', B, land * on('mbp') * (1 - lie));
  all.fade.desk.value = (1 - land) * (1 - smooth(span(out, 0, 0.3)));
  book.desk.visible = land < 0.996;
  const lid = 108 * smoother(span(k, 0.62, 0.96)) * (1 - shut) * (goes('mbp') ? 1 - smoother(lie) : 1);
  tower.pry = goes('mbp') ? lerp(ajar, 0.16, smoother(lie)) : ajar;
  book.open(Math.max(tower.ajar, lid));
  for (const o of tower.inside) o.visible = lid > 0.4;
  const gather = leap?.lead ? smooth(leap.free) : 1;                    // 한 대만 부른 동안에는 모여들지 않습니다
  // 나머지는 화면 밖에서 모여듭니다. 덮개가 있는 것은 자리에 서며 열리고, 화면은 그때 켜집니다
  for (const [name, [group]] of Object.entries(PLACE)) {
    if (STACK.has(name)) continue;
    const { at: [px, pz, turn], t: near } = glide(k, name);
    const d = all.kin.of[name];
    const act = star.act(name, name === 'duo' ? all.duo : d);
    let face = turn + star.turn(name) + act.yaw;
    if (goes(name) && !LINE[name]?.put) { const { yaw = 0 } = LINE[name] || {}; face = lerp(face, yaw + 360 * Math.round((face - yaw) / 360), smoother(lie)); act.along *= 1 - smoother(lie); act.lift *= 1 - smoother(lie); }
    if (goes(name) && d?.lid) act.shut = lerp(act.shut, 1, smoother(lie));                                // 노트북은 덮고 건너갑니다
    if (goes(name) && (!LINE[name] || LINE[name].flat)) Object.assign(act, { mid: d.size[1] / 2, flat: 0.99 * smoother(lie) });
    if (name === 'duo') act.fold = lerp(act.fold ?? FOLD, 1, goes(name) ? smoother(lie) : 0);
    all.stand(name, px, pz, face, { ...act, show: k > 0 ? on(name) * come(name) * gather : 0, shade: act.shade * (goes(name) ? 1 - lie : 1), then: LINE[name]?.put && ((m) => down(m, name)) });
    if (!d) continue;
    d.keep = goes(name) ? rest : 1;
    if (d.lid) d.open(110 * smoother(span(near, 0.62, 1.12)) * (1 - act.shut));
    if (d.view) d.view.uOn.value = smooth(span(near, -0.1, 0.45)) * d.awake;
  }
}

/* ---------- 제 페이지로 ----------
   기기가 선으로 눕고(js/line.js), 카메라가 그 선을 다음 페이지가 열리는 선에 맞춥니다. 글자는 한 자씩 지워지고, 어두운 방으로 갈 때는 불도 꺼집니다 */
const AIR = [0.16, 0.07];                                               // 자판에서 떨어져 나온 iPad Pro가 눕는 높이와, 앞으로 나온 거리 (m)
/** 건너갈 기기의 발밑. 이미 떨어져 나와 누운 iPad는 그 자리에서 이어 갑니다 */
function feet(name) {
  const [, x, z] = PLACE[name];
  const e = tower.set.pad.matrix.elements;
  return name === 'ipadpro' ? [e[12], Math.max(e[13], GROUND + AIR[0]), e[14]] : [x, GROUND, z];
}
function depart(name, href) {
  if (trip) return;
  if (reduced() || document.hidden) { location.href = href; return; }
  const is = name.split('-')[0];
  trip = { name, is, at: feet(name) };
  star.auto = false;
  cross.leave({ dataset: { cross: new URL(href, location).pathname.match(/([\w-]+)\.html$/)?.[1] }, href });
  if (!cross.line.getBoundingClientRect().width) cross.goal = { x: stage.w / 2, y: stage.h * 0.6, w: stage.w * 0.9, h: 3 };          // 다음 페이지의 선이 아직 정해지지 않았습니다
  if (is === 'max' || is === 'vision') cross.line.style.setProperty('--seam', '#fff');                                       // 불을 끄고 떠나므로 선이 하얗습니다
  if (is === 'sdx') cross.line.style.setProperty('--bead', 'radial-gradient(circle, #fff 24%, rgb(170 200 255 / .5) 34%, transparent 62%) 0 0 / calc(var(--w) / 64) 100%');   // 밝은 방에서 떠나는 색을 어두운 방의 색으로
}
function lay(st) {
  const u = trip ? cross.out : 0;
  if (stage.canvas.__u !== u) {
    stage.canvas.__u = u;
    stage.canvas.style.opacity = u > 0.8 ? 1 - smooth(span(u, 0.8, 0.98)) : '';
    if (u) cross.show(smooth(span(u, 0.7, 0.88)));
    const { part } = LINE[trip?.is] || {};
    if (u && part) { const w = 100 * (1 - smoother(span(u, 0.72, 1))); cross.line.style.clipPath = `inset(0 ${((1 - part[1]) * w).toFixed(2)}% 0 ${(part[0] * w).toFixed(2)}%)`; }      // 기기가 누운 토막에서 양옆으로 뻗습니다
  }
  if (!u) return st;
  const { goal } = cross;
  const [size, line] = [all.size(trip.name), LINE[trip.is]];
  const to = { at: line ? line.at(trip.at, all.kin.of[trip.is]) : [trip.at[0], trip.at[1] + size[1] / 2, trip.at[2]], d: ((line ? line.w : size[0]) * stage.w) / goal.w / (2 * at.tan * at.asp), el: line?.el || 0, az: 0, cy: goal.y / stage.h };
  const left = 1 - span(u, 0, 0.42);
  const less = (v) => v * left;
  return { ...st, cam: blend(st.cam, to, smoother(span(u, 0, 0.8))), words: Object.fromEntries(Object.entries(st.words).map(([i, n]) => [i, less(n)])), says: st.says.map(less), names: st.names.map(less), dusk: line?.night ? Math.max(st.dusk || 0, smooth(span(u, 0.08, 0.6))) : (st.dusk || 0) * left };
}

function camera(cam) {
  const [el, az] = [cam.el * RAD, cam.az * RAD];
  const v = stage.view;
  [v.tx, v.ty, v.tz] = cam.at;
  v.x = v.tx + cam.d * Math.sin(az) * Math.cos(el);
  v.y = v.ty + cam.d * Math.sin(el);
  v.z = v.tz + cam.d * Math.cos(az) * Math.cos(el);
  v.sy = (cam.cy - 0.5) * stage.h;
  v.near = clamp(cam.d * 0.05, 0.012, 0.2);
  stage.cam.far = Math.max(12, cam.d + 6);                              // 폭이 좁은 화면에서는 카메라가 멀찍이 물러납니다
  stage.aim();
  return v;
}

/* ---------- 글 ---------- */
const fade = (n, o) => { if (n.__o === o) return; n.__o = o; n.style.opacity = o; n.style.visibility = o > 0 ? 'visible' : 'hidden'; };
const links = $$('.nav nav a');
let now = '';
function write({ words, says, now: stop }) {
  for (const [i, n] of Object.entries(words)) letters.type(+i, n);
  stops.forEach((p, i) => p.says.forEach((n) => fade(n, says[i])));
  if (stop === now) return;
  now = stop;
  for (const a of links) { if (a.hash === `#${now === 'desk' ? 'mac' : now}`) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current'); }
}
/** 이름을 저마다의 발치에 놓습니다. 바닥에서 가장 앞으로 나온 자리의 바로 밑입니다. 왼쪽 아래의 한마디에 닿을 것 같으면 옅어지고, 가리키고 있는 이름은 옆으로 비킵니다.
    창이 좁아 이웃한 이름끼리 닿으면 그 장면의 이름은 함께 거둡니다 */
let quiet = [];                                                         // 장면마다 한마디가 놓인 네모
const slack = stops.map(() => 1);                                       // 장면마다 이름이 나란히 설 틈이 있는지
function measure() {
  quiet = stops.map((p) => p.says[0]?.getBoundingClientRect());
  for (const t of tags) t.box = [t.el.offsetWidth / 2, t.el.offsetHeight, parseFloat(getComputedStyle(t.el).paddingLeft)];
  recede();
}
function label({ names, says }) {
  slack.fill(1);
  let left = null;
  for (const t of tags) {
    const name = t.is === 'i18' ? 'i18-black' : t.is;
    t.held = over && !star.name && tagOf(over) === t;
    t.to = come(name) * (t.held ? 1 : names[t.at]);
    if (!t.to) continue;
    const [, x, z, yaw] = PLACE[name];
    const [w, , d] = all.size(name);
    // 둥근 앞유리는 직육면체의 모서리보다 뒤에서 바닥에 닿는다.
    const front = t.is === 'vision' ? 0.105 : (Math.abs(Math.cos(yaw * RAD)) * d + Math.abs(Math.sin(yaw * RAD)) * w) / 2;
    [t.x, t.y] = stage.project(t.is === 'i18' ? 0.439 : x, GROUND, z + front);
    t.y += 6;
    if (left?.at === t.at && Math.abs(t.y - left.y) < 14) slack[t.at] = Math.min(slack[t.at], clamp((t.x - left.x - t.box[0] - left.box[0] + 2 * t.box[2] - 4) / 2));
    left = t;
  }
  for (const t of tags) {
    let o = t.held ? t.to : t.to * slack[t.at];
    if (o) {
      const box = quiet.find((q, i) => q && says[i] > 0 && t.y < q.bottom && t.y + t.box[1] > q.top - 18);
      if (box) { const gap = t.x - t.box[0] - box.right; if (t.held) t.x += Math.max(0, 8 - gap); else o *= clamp(gap / 24); }
      t.el.style.transform = `translate(${t.x.toFixed(1)}px, ${t.y.toFixed(1)}px) translateX(-50%)`;
    }
    if (t.o !== o) { t.o = o; t.el.style.opacity = o; t.el.classList.toggle('is-on', o > 0.5); }
  }
}

/* ---------- 화면 ----------
   저마다의 사진을 걸어 두었다가, 불이 꺼지면 블라인드처럼 걷고 창밖을 보입니다 */
const slate = { ...view, uPhoto: { value: null }, uPhotoCut: { value: new T.Vector4(0, 0, 1, 1) }, uPhotoOn: { value: 0 }, uRaise: { value: 0 } };
const leaf = { ...view, uRaise: { value: 0 } };
const app = {
  phone: { key: 'home', uniforms: view, head: `uniform float uUp; ${OUTSIDE}`, body: 'if (uUp > 0.) { vec2 p = vS + vec2(0., uUp); pic = p.y > 1. ? outside(p.y - 1., uUp) : texture2D(uA, p).rgb; }' },
  pad: { key: 'home-pad', uniforms: slate, head: `uniform sampler2D uPhoto; uniform vec4 uPhotoCut; uniform float uPhotoOn, uRaise; ${OUTSIDE}`, body: 'if (uPhotoOn > 0.) { vec2 p = at + vec2(0., uRaise); pic = mix(pic, p.y > 1. ? outside(p.y - 1., uRaise) : texture2D(uPhoto, uPhotoCut.xy + p * uPhotoCut.zw).rgb, uPhotoOn); }' },
  duo: { key: 'home', uniforms: leaf, head: `uniform float uRaise; ${OUTSIDE}`, body: 'if (uRaise > 0.) { vec2 p = vMapUv + vec2(0., uRaise); shown.rgb = p.y > 1. ? outside(p.y - 1., uRaise) : texture2D(uShow, uCrop.xy + p * uCrop.zw).rgb; }' },
};
/** 맥북 프로의 화면도 다른 기기와 같은 재질로 그립니다 */
function skin(g) {
  const p = g.attributes.position;
  const uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) uv.set([(p.getX(i) - SCREEN.x) / SCREEN.w, (SCREEN.y - p.getY(i)) / SCREEN.h], i * 2);
  g.setAttribute('uv', new T.BufferAttribute(uv, 2));
  const m = pane();
  mac = m.userData.u;
  return m;
}

const heaven = $('.home__sky');
/* 창이 된 화면들. 화면의 네모는 저마다의 발밑에서 잽니다: [네모, 앞에 펼친 자판의 깊이] */
const DOWN = [0, -1, 0];
const [cf, sf] = [Math.cos(FOLD * 90 * RAD), Math.sin(FOLD * 90 * RAD)];
const HALF = { v: DOWN, w: INNER.w / 2, h: INNER.h };
const PANES = {
  i18: [{ o: [FACE.x, FACE.y + PHONE.h / 2, FACE.z], v: DOWN, w: FACE.w, h: FACE.h }, 0],
  ipadpro: [{ o: [PAD.x, PAD.y, PAD.z], v: DOWN, w: PAD.w, h: PAD.h }, 0.16],
  mbp: [{ o: [SCREEN.x, SCREEN.y, SCREEN.z], v: DOWN, w: SCREEN.w, h: SCREEN.h }, 0.21],
  duoL: [{ ...HALF, o: [-HALF.w * cf, 0.115, HALF.w * sf], u: [cf, 0, -sf] }, 0],
  duoR: [{ ...HALF, o: [0, 0.115, 0], u: [cf, 0, sf] }, 0],
};
const ORDER = Object.keys(PLACE).filter((n) => !['airpods', 'airtag', 'max', 'vision', 'macmini', 'macstudio', 'pro'].includes(n)).sort((a, b) => PLACE[b][2] - PLACE[a][2]);   // 앞에 선 것부터
const sky = new Sky({ y: GROUND, names: ORDER.flatMap((n) => (n === 'duo' ? ['duoL', 'duoR'] : n)) });
const lamps = Array.from({ length: 8 }, () => new T.Color());
function lookout({ night, see, cam, ...st }) {
  const { set, mac: laptop, fleet } = tower;
  const raise = st.raise * clamp(here.night.v);                         // 하늘을 받기 전에는 사진을 걷지 않습니다
  sky.aim(stage, cam.el, cam.az);
  sky.commit(raise > 0 ? night : 0);
  // 뒤에 선 글자도 아래부터 창이 됩니다
  const open = raise > 0 && night > 0.999;
  if (open !== !heaven.hidden) { heaven.hidden = !open; show.classList.toggle('is-window', open); }
  if (open) {
    const [k, { y, w }] = [smoother(span(raise, 0.3, 1)), view.uSkyAt.value];
    const place = sky.place(stage);
    if (heaven.__at !== place) heaven.style.transform = heaven.__at = place;
    if (heaven.__k !== k) { heaven.__k = k; heaven.style.clipPath = k < 1 ? `inset(${((y + (0.42 - 0.4 * k) * w) * 100).toFixed(2)}% 0 0)` : ''; }
  }
  for (const name of ORDER) {
    const [group, x] = PLACE[name];
    const up = smoother(span(raise, (x + 1.15) * 0.2, (x + 1.15) * 0.2 + 0.52));                       // 왼쪽부터 걷힙니다
    const on = see[group] * star.leave(name) * come(name) * night;
    const d = all.kin.of[name];
    const glass = ([face, deep], m, id = name) => sky.pane(id, m, { ...face, o: face.o.map((o, i) => o + face.v[i] * face.h * (1 - up)), h: Math.max(1e-3, face.h * up) }, { on: up > 0 ? on : 0, front: deep });
    if (d) {
      d.view.uRaise.value = up;
      const { o, v, h } = d.face;
      const c = glass([d.face, d.lid || name === 'ipadair' ? (d.size[2] / 2 - o[2] - v[2] * h) * 0.92 : 0], all.spot[name]);
      d.glow.value.copy(c).multiplyScalar(1.8 * on * up);
    } else if (name === 'ipadpro') { slate.uRaise.value = up; glass(PANES.ipadpro, set.pad.matrix); }
    else if (name === 'mbp') {
      mac.uRaise.value = up;
      const c = glass(PANES.mbp, laptop.lid.matrixWorld);
      if (night > 0) laptop.shine(lamps.map((l) => l.copy(c)), 0.7 * on * up);
    } else if (name === 'duo') { leaf.uRaise.value = up; if (all.duo) { glass(PANES.duoL, all.spot.duo, 'duoL'); glass(PANES.duoR, all.spot.duo, 'duoR'); } }
    else if (PHONES.includes(name)) { fleet.app(PHONES.indexOf(name), up); glass(PANES.i18, all.spot[name]); }
  }
}
const maps = {};
async function hang(name) {
  if (!PHOTO[name]) return;
  const [file, ...mid] = PHOTO[name];
  maps[file] ||= picture(`assets/${file}`).then((img) => texture(img));
  const map = await maps[file];
  if (name === 'ipadpro') { slate.uPhoto.value = map; crop(slate.uPhotoCut.value, map, 1.33, mid); return; }
  if (name === 'mbp') { mac.uPhoto.value = map; crop(mac.uCut.value, map, SCREEN.w / SCREEN.h, mid); return; }
  if (name === 'duo') { const { duo } = all; duo.inner(map); duo.outer(map); duo.crop([0.1, 0.1, 0.8, 0.8]); return; }
  all.kin.of[name].show(map, mid);
}

/* ---------- 손 ----------
   탑은 옆으로 끌면 돕니다. 탑에서나 바닥에서나 누른 기기가 앞으로 나오고, 나온 기기는 옆으로 끌면 돕니다 */
let hand = null;
const atTower = () => !!last && last.k <= 0;
const around = () => !!last && last.k >= 1 && !leap;
function pick(x, y) {
  if (!all) return '';
  if (atTower()) return tower.pick(x, y);
  if (!around()) return '';
  return all.pick(stage.ray(x, y), Object.keys(PLACE).filter((n) => last.see[PLACE[n][0]] * star.leave(n) > 0.5 && come(n) > 0.5));
}
function point(what) {
  const up = atTower();
  if (up ? what === tower.over : what === over && tower.over === '') return;
  tower.over = up ? what : '';
  if (up && typeof what === 'number') tower.hop(what, 0.42);                                            // 가리키면 폴짝 뛰고, 내려앉으며 물결을 남깁니다
  over = up ? '' : what;
  show.classList.toggle('is-over', what !== '');
  if (!up && last) label(last);
}
const NAMES = { ipad: 'ipadpro', mac: 'mbp', airpods: 'airpods' };                                      // 탑에서 부르는 이름과 바닥에서 부르는 이름
function press(what, x, y) {
  if (trip) return;
  if (atTower()) {
    if (what === '') return;
    if (what === 'ipad') { const p = tower.touch(x, y); tower.drip(p.x, p.y, 1); }
    point('');
    tower.wheel.w = 0;
    const name = NAMES[what] || PHONES[what];
    if (!reduced()) {                                                   // 탑에서 곧장 앞으로 나옵니다. 스크롤은 그 기기의 무리가 선 자리로 옮겨 둡니다
      scrollTo({ top: stops[tagOf(name).at].at[0] * stage.h, behavior: 'instant' });
      leap = { from: last, t: 0, long: 1.7, lead: name, free: 0 };
    }
    call(name, 1.4);
    return;
  }
  if (!star.on) { if (what !== '') call(what); return; }
  if (early()) return;
  if (what !== star.name) star.back(); else more();
}
/** 막 부른 참입니다. 두 번 누르는 버릇에 소개가 건너뛰어지거나 기기가 되돌아가지 않습니다 */
const early = () => star.f * star.rise < 0.5;
/** 앞에 나온 기기를 한 번 더 눌렀습니다. 제 페이지가 있으면 곧장 건너가고, 없으면 몸짓을 다시 합니다 */
function more() { if (star.door.hidden) star.again(); else depart(star.name, star.door.href); }
/** 기기를 앞으로 부릅니다. 제 페이지가 있으면 소개를 마친 다음 그 페이지로 이어집니다. rise는 앞으로 나오는 시간입니다 */
function call(name, rise) {
  if (come(name) < 0.5) return;
  const tag = tagOf(name);
  if (tag.el.href && reduced()) { location.href = tag.el.href; return; }
  star.call(name, tag, all.size(name), [...PLACE[name].slice(0, 3), yawOf(name)], clamp(scrollY / stage.h, 0, END), rise);
  point('');
  if (tag.el.href) ahead(tag.el.href);
}
star.ondone = more;
star.door.addEventListener('click', (e) => { if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) { star.auto = false; return; } e.preventDefault(); more(); });   // 새 탭으로 열었으면 여기 남습니다
for (const t of tags) {
  t.el.addEventListener('click', (e) => {
    if (e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || !around()) return;               // 새 탭으로 여는 것은 브라우저에 맡깁니다
    e.preventDefault();
    if (!star.on) call(t.is === 'i18' ? 'i18-black' : t.is); else if (tagOf(star.name) === t && !early()) more();
  });
  // 글쇠로 옮겨 다닐 때는 그 이름이 보이는 자리로 갑니다
  t.el.addEventListener('focus', () => { if (t.el.matches(':focus-visible') && last && last.names[t.at] <= 0.5) scrollTo({ top: stops[t.at].at[0] * stage.h, behavior: 'instant' }); });
}
star.button.addEventListener('click', () => star.back());
addEventListener('keydown', (e) => { if (e.key === 'Escape' && !trip) star.back(); });
addEventListener('pageshow', (e) => {                                                                  // 뒤로 가기로 돌아오면 모두 제자리에서 다시 스며듭니다
  if (!e.persisted) return;
  star.back(true);
  cross.back();
  cross.out = 0;
  cross.clear();
  trip = last = leap = null;
});
show.addEventListener('pointerdown', (e) => {
  if (e.button || !all || trip || e.target.closest('a, button')) return;
  hand = { id: e.pointerId, x: e.clientX, y: e.clientY, px: e.clientX, t: e.timeStamp, what: pick(e.clientX, e.clientY), moved: false, tower: atTower() };
});
addEventListener('pointermove', (e) => {
  if (!hand) { if (e.pointerType === 'mouse') point(e.target.closest?.('#main') && !e.target.closest('a, button') && !star.on ? pick(e.clientX, e.clientY) : ''); return; }
  if (e.pointerId !== hand.id) return;
  if (!hand.moved) {
    if (Math.hypot(e.clientX - hand.x, e.clientY - hand.y) < 7) return;
    if (!hand.tower && !star.on) { hand = null; return; }                                                // 돌릴 것이 없는 자리입니다
    if (e.pointerType !== 'mouse' && Math.abs(e.clientY - hand.y) > Math.abs(e.clientX - hand.x)) { hand = null; return; }
    hand.moved = true;
    hand.wheel = hand.tower ? tower.wheel : star.wheel;
    hand.wheel.held = true;
    point('');
    show.classList.add('is-turning');
  }
  const turn = ((e.clientX - hand.px) / Math.min(stage.w, stage.h)) * 230;                             // 화면 높이만큼 끌면 230도
  const dt = Math.max(4, e.timeStamp - hand.t) / 1000;
  hand.wheel.a += turn;
  hand.wheel.w = lerp(hand.wheel.w, clamp(turn / dt, -1100, 1100), 0.4);
  [hand.px, hand.t] = [e.clientX, e.timeStamp];
});
function release(e) {
  if (!hand || e.pointerId !== hand.id) return;
  const { moved, wheel, what, t, tower: up } = hand;
  hand = null;
  if (moved) {
    wheel.held = false;
    if (e.timeStamp - t > 120) wheel.w = 0;                                                              // 멈췄다가 놓으면 돌던 힘이 남지 않습니다
    show.classList.remove('is-turning');
    unclick(show);
  } else if (e.type === 'pointerup' && (up ? atTower() : around())) press(what, e.clientX, e.clientY);
}
addEventListener('pointerup', release);
addEventListener('pointercancel', release);

/* ---------- 시작 ---------- */
stage.onratio = (w, h) => tower.size(w, h);
stage.onresize = () => { if (all) { layout(); measure(); } };
stage.start(async (s) => {
  await tower.load({ skin, app });
  all = new Lineup(tower, app);
  s.scene.add(all.root, sky.floor);
  s.onrender = (gl, cam) => { if (fresh.length) seat(fresh.shift()); tower.render(gl, cam, last.k); };
  // 유리에 비친 모습과 오로라도 여는 동안 한 번 그려 둡니다. 첫 프레임에 맡기면 셰이더를 만드느라 1초 넘게 멎습니다
  s.onwarm = (gl, cam) => { tower.aurora.u.uOn.value = 1; tower.render(gl, cam, 0); };
  layout();
  if (!reduced()) tower.wheel.w = 210;
  scroll.jump(clamp(scrollY / stage.h, 0, END));
  frame(0.001);
  tower.set.root.updateMatrixWorld(true);
  tower.aurora.mesh.visible = true;
}).then((s) => {
  s.onframe = frame;
  letters.typed.then(() => tower.legs.forEach((b, i) => { b.wait = 0.02 + i * 0.17; }));               // 이름을 다 친 다음에 떨어집니다
  show.classList.add('is-live');
  measure();
  document.fonts?.ready.then(() => { measure(); stage.wake(); });
  document.documentElement.dataset.ready = '';
  window.__ready = true;
  rest();
}).catch((e) => { console.error(e); plain(); });

/** 3D를 켤 수 없으면 이름과 한마디를 줄글로 늘어놓고 (css/home.css의 is-plain), 모두 모인 그림을 겁니다 */
function plain() {
  document.documentElement.classList.add('is-plain');
  ink(false);
  tint('');
  $('.home__words').after(...sorry('home', 1400, 659));
  if (location.hash) $(location.hash)?.scrollIntoView();
}

/* 탑이 돌기 시작한 다음 나머지 기기를 무리마다 받습니다. 보고 있는 무리가 먼저입니다.
   받은 것은 셰이더를 만든 다음 한 프레임에 하나씩 한구석에 그려 그래픽카드에 올려 둡니다. 보이는 순간에 한꺼번에 올리면 화면이 멎습니다 */
const fresh = [];
async function rest() {
  await Promise.allSettled(['ipadpro', 'mbp'].map(hang));
  const first = { ipad: 'ipad', mac: 'mac', desk: 'mac', iphone: 'iphone', airpods: 'airtag' }[last.now];
  const { gl, cam, scene } = stage;
  for (const group of ['mac', 'ipad', 'iphone', 'airtag'].sort((a, b) => (b === first) - (a === first))) {
    const names = await all.load(group).catch(() => 0);
    if (!names) continue;                                                // 받지 못한 무리는 비워 둡니다
    if (group === 'iphone') names.push('duo');
    await Promise.allSettled(names.map(hang));
    gl.compile(all.root, cam, scene);
    while (!gl.info.programs.every((p) => p.isReady())) await wait(16);
    fresh.push(...names.map((n) => (n === 'duo' ? all.duo : all.kin.of[n]).root));
    while (fresh.length) await breath();
    here[group].to = 1;
  }
  await sky.load('assets/home/night.webp').then(() => { heaven.src = sky.img.src; here.night.to = 1; }, () => {});
  window.__all = true;
}
const eye = stage.cam.clone();
function seat(root) {
  const { gl, scene, cam } = stage;
  const parts = [];
  root.traverse((o) => { parts.push([o, o.visible, o.frustumCulled]); o.layers.enable(1); o.visible = true; o.frustumCulled = false; });
  scene.traverseVisible((o) => { if (o.isLight) o.layers.enable(1); });
  eye.copy(cam, false);
  eye.layers.set(1);
  gl.setViewport(0, 0, 4, 4);
  gl.render(scene, eye);
  gl.setViewport(0, 0, stage.w, stage.h);
  for (const [o, visible, culled] of parts) { o.layers.disable(1); o.visible = visible; o.frustumCulled = culled; }
}
Object.assign(window, { __page: { retreat, sky, stage, tower, scroll, star, letters, cross, at, here, fresh, hang, pick, call, press, get last() { return last; }, get all() { return all; }, tick(n = 1) { for (let i = 0; i < n; i++) frame(1 / 60); stage.draw(); } } });
