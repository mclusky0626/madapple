/* =====================================================================
   iPhone 화면 속의 음악 앱. 웹 요소를 겹치지 않고 화면의 셰이더 안에서 바로 그립니다.

     const feed = new Feed(prints);
     await feed.load();
     loadFleet(12, { flow, app: feed.part });     화면 재질에 끼웁니다 (js/fleet.js의 screenMaterial)
     fleet.app(i, 1);                             i번 휴대폰의 잠금 화면이 걷히고 앱이 보이는 정도 (0 – 1)
     feed.turn(2);                                세 번째 휴대폰이 듣던 화면으로
     feed.scroll(300);                            내용을 300pt 넘긴 자리
     feed.mini('idol', true);                     재생 막대에 적힐 곡과 재생 중인지
     feed.hit(x, y);                              화면의 한 점(pt)에 있는 표지: { track }, null
     feed.bar(x, y);                              유리 막대의 한 점(pt)에 있는 단추: 'play', 'next', null. 막대가 없는 자리면 undefined

   내용은 tools/screens가 끝까지 길게 찍은 그림이고, 표지는 Apple 서버에서 받아 끼웁니다(js/print.js).
   아래 막대는 내용 위에 떠 있는 유리라서 여기에 없습니다. js/pool.js가 만들고, 그 위에 얹힐 글과 아이콘만 여기서 준비합니다.
   ===================================================================== */
import { T, clamp, picture } from './stage.js';
import { FONT, cover, letters, plain, round } from './print.js';

const Kit = window.Kit;
const K = 3;                                          // 1pt에 세 칸
export const [WIDE, TALL] = [375, 812];                // 화면의 크기 (pt)
/** 유리에 얹힐 것을 담는 그림의 자리 [위, 높이] (pt): 상태 막대, 탭 막대, 재생 막대 */
export const STRIP = { status: [0, 50], tabs: [50, 62], mini: [112, 48], h: 160 };
/** 재생 막대와 탭 막대: 한가운데, 너비와 높이의 절반 (pt) */
export const MINI = { x: 187.5, y: 697, w: 166.5, h: 24 };
export const TABS = { x: 187.5, y: 760, w: 166.5, h: 31 };
const ART = { x: 37, y: 682, w: 30 };                  // 재생 막대 속의 표지
/* 네 대가 저마다 듣던 화면 */
const LISTS = Kit.data.LISTS;
const PAGES = ['home', 'oshi', 'night', 'anime'].map((id) => {
  const l = LISTS[id];
  const tile = l ? [0, 96, WIDE, 0] : [14, 485, 319, 1045.4];              // 유리 속에서 이어 붙일 조각 (왼쪽, 위, 너비, 높이)
  return { id, name: `feed-${id}`, tile, paper: l ? l.tint : '#ffffff', ink: l && l.tone === 'dark' ? '#ffffff' : '#000000', accent: l ? l.accent : '#0a84ff', dark: !!l && l.tone === 'dark' };
});
/** 표지의 주인에게서 틀 노래를 고릅니다: 앨범이면 그 앨범의 첫 곡, 재생 목록이면 맨 위의 곡, 아티스트면 그 사람의 곡 */
const songOf = (id) => {
  const all = Object.entries(Kit.data.TRACKS);
  const hit = all.find(([, t]) => t.album === id);
  if (hit) return hit[0];
  if (LISTS[id]) return LISTS[id].tracks[0];
  const by = all.find(([, t]) => Kit.data.ALBUMS[t.album].artist === id);
  return by ? by[0] : 'idol';
};

const canvas = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });

/** 화면의 자리 p (pt)에 보이는 앱의 빛. gx와 gy는 이웃한 화소까지의 거리 (pt) */
export const FEED = `
  uniform sampler2D uFeed, uBars; uniform vec4 uPage, uPress, uTile; uniform vec3 uPaper, uInk;   // uPage: 그림의 길이, 넘긴 만큼 (pt), 위쪽이 스며드는 정도. uPress: 누른 칸 (왼쪽, 위, 너비, 짙기)
  /* 같은 화면을 끝없이 이어 붙인 바닥. 이음매는 표지와 표지 사이의 빈 곳에 오고, 옆 칸은 반만큼 어긋나게 놓습니다 */
  vec3 tile(vec2 p, vec2 gx, vec2 gy) {
    vec2 s = 1. / vec2(${WIDE}., uPage.x), q = p + vec2(0., uPage.y) - uTile.xy; q.y += floor(q.x / uTile.z) * uTile.w * .5;
    return textureGrad(uFeed, (uTile.xy + mod(q, uTile.zw)) * s, gx * s, gy * s).rgb;
  }
  vec3 feed(vec2 p, vec2 gx, vec2 gy) {
    vec2 s = 1. / vec2(${WIDE}., uPage.x), b = 1. / vec2(${WIDE}., ${STRIP.h}.);
    vec3 c = textureGrad(uFeed, vec2(p.x, p.y + uPage.y) * s, gx * s, gy * s).rgb;
    if (uPress.w > 0.) { vec2 q = abs(p - uPress.xy - vec2(uPress.z) * .5) - uPress.z * .5; c *= 1. - uPress.w * step(max(q.x, q.y), 0.); }
    if (p.y < 58.) {
      c = mix(c, uPaper, uPage.z * smoothstep(58., 28., p.y));
      c = mix(c, uInk, textureGrad(uBars, p * b, gx * b, gy * b).r * step(p.y, ${STRIP.status[1]}.));
      vec2 o = vec2(max(abs(p.x - 187.5) - 27.1, 0.), p.y - 30.);            // 카메라가 있는 검은 알약
      c *= smoothstep(-.4, .4, length(o) - 16.6);
    }
    return c;
  }`;

export class Feed {
  constructor(prints) {
    this.prints = prints;
    this.maps = [];
    this.page = -1;
    this.top = 0;
    const blank = new T.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
    blank.needsUpdate = true;
    this.strip = canvas(WIDE * K, STRIP.h * K);
    this.bars = plain(this.strip);
    this.u = {
      uFeed: { value: blank }, uBars: { value: this.bars }, uThumb: { value: blank }, uPage: { value: new T.Vector4(TALL, 0, 0, 0) }, uPress: { value: new T.Vector4() }, uTile: { value: new T.Vector4(0, 0, WIDE, TALL) },
      uPaper: { value: new T.Color(1, 1, 1) }, uInk: { value: new T.Color(0, 0, 0) }, uAccent: { value: new T.Color() },
    };
    this.part = {
      key: 'feed', uniforms: this.u, head: `uniform float uUp; ${FEED}`,
      body: `if (uUp > 0.) { vec2 p = at * vec2(${WIDE}., ${TALL}.); pic = mix(pic, feed(p, dFdx(p), dFdy(p)), uUp); }`,
    };
  }
  async load() {
    const [home, icons] = await Promise.all([this.prints.load(PAGES[0].name, { srgb: true }), picture('assets/screens/bars.webp'), letters()]);
    this.maps[0] = home;
    // 상태 막대와 탭 막대의 아이콘은 덮인 만큼만 남깁니다. 색은 화면에 맞춰 셰이더가 입힙니다. 빨강은 글과 아이콘 전부, 초록은 고른 탭입니다
    const c = canvas(WIDE * K, STRIP.h * K);
    const x = c.getContext('2d', { willReadFrequently: true });
    const put = ([at, h], top) => x.drawImage(icons, 0, top * K, WIDE * K, h * K, 0, at * K, WIDE * K, h * K);
    put(STRIP.status, 0);
    put(STRIP.tabs, TABS.y - TABS.h);
    x.clearRect(140 * K, 10 * K, 95 * K, 38 * K);       // 카메라가 있는 검은 알약은 셰이더가 그립니다
    const d = x.getImageData(0, 0, c.width, c.height);
    for (let i = 0; i < d.data.length; i += 4) {
      const [px, py] = [(i / 4) % c.width / K, Math.floor(i / 4 / c.width) / K];
      const on = d.data[i + 3];
      d.data[i] = on;
      d.data[i + 1] = py > STRIP.tabs[0] && px < 106 ? on : 0;
      d.data[i + 2] = 0;
      d.data[i + 3] = 255;
    }
    x.putImageData(d, 0, 0);
    this.icons = c;
    this.turn(0);
  }
  /** 나머지 세 화면을 한 장씩 받아 둡니다 */
  async rest() {
    for (let i = 1; i < PAGES.length && !document.hidden; i++) await this.fetch(i);
  }
  async fetch(i) {
    if (!this.maps[i]) this.maps[i] = this.prints.load(PAGES[i].name, { srgb: true, slow: true }).then((t) => { this.maps[i] = t; if (this.page === i) this.show(i); }).catch(() => { this.maps[i] = null; });
    return this.maps[i];
  }
  turn(i) {
    if (i === this.page) return;
    this.page = i;
    this.show(this.maps[i] instanceof T.Texture ? i : 0);
    this.fetch(i);
  }
  show(i) {
    const p = PAGES[i];
    const { u } = this;
    this.now = p;
    u.uFeed.value = this.maps[i];
    u.uPage.value.x = this.prints.page(p.name).h;
    const last = this.prints.page(p.name).slots.at(-1);
    u.uTile.value.set(p.tile[0], p.tile[1], p.tile[2], p.tile[3] || last[2] + last[4] + 4 - p.tile[1]);
    u.uPaper.value.set(p.paper);
    u.uInk.value.set(p.ink);
    u.uAccent.value.set(p.accent);
    this.scroll(this.want || 0);
    this.changed = true;
  }
  get dark() { return this.now.dark; }
  /** 넘길 수 있는 끝 */
  get end() { return this.u.uPage.value.x - TALL; }
  /** 0 – 1: 맨 위에서 맨 아래까지 */
  roll(k) { this.scroll(k * this.end); }
  scroll(top) {
    this.want = top;
    const v = this.u.uPage.value;
    v.y = clamp(top, 0, this.end);
    v.z = 0.94 * clamp(v.y / 24);
  }
  /** 재생 막대에 곡의 이름과 단추를 적습니다 */
  mini(track, playing) {
    const t = Kit.data.TRACKS[track];
    const { artist } = Kit.data.ALBUMS[t.album];
    const x = this.strip.getContext('2d');
    x.setTransform(1, 0, 0, 1, 0, 0);
    x.drawImage(this.icons, 0, 0);
    x.setTransform(K, 0, 0, K, 0, STRIP.mini[0] * K);
    x.fillStyle = '#000';
    x.fillRect(0, 0, WIDE, STRIP.mini[1]);
    x.textBaseline = 'alphabetic';
    x.fillStyle = '#f00';
    x.font = `600 13.2px ${FONT}`;
    x.fillText(t.title, 75.5, 21.4, 178);
    x.fillStyle = '#940000';
    x.font = `400 12px ${FONT}`;
    x.fillText(artist, 75.5, 36.2, 178);
    x.fillStyle = '#f00';
    x.beginPath();
    if (playing) { round(x, 276, 15.4, 5.6, 17.4, 1.6); round(x, 286, 15.4, 5.6, 17.4, 1.6); }
    else { x.moveTo(277, 16.6); x.quadraticCurveTo(277, 14.4, 279, 15.4); x.lineTo(292.4, 22.6); x.quadraticCurveTo(294.4, 24, 292.4, 25.4); x.lineTo(279, 32.6); x.quadraticCurveTo(277, 33.6, 277, 31.4); }
    x.fill();
    for (const l of [316, 327.6]) { x.beginPath(); x.moveTo(l, 17.4); x.quadraticCurveTo(l, 15.8, l + 1.5, 16.6); x.lineTo(l + 11, 22.9); x.quadraticCurveTo(l + 12.4, 24, l + 11, 25.1); x.lineTo(l + 1.5, 31.4); x.quadraticCurveTo(l, 32.2, l, 30.6); x.fill(); }
    this.bars.needsUpdate = true;
    this.changed = true;
    if (t.album === this.art) return;
    this.art = t.album;
    cover(t.album, true).then((img) => {
      if (this.art !== t.album) return;
      const old = this.u.uThumb.value;
      this.u.uThumb.value = plain(img, true);
      this.changed = true;
      if (old.image && old.image.width > 1) old.dispose();
    });
  }
  /** 유리 막대의 한 점(pt)에 있는 단추. 막대가 없는 자리면 undefined */
  bar(x, y) {
    if (Math.abs(x - MINI.x) < MINI.w && Math.abs(y - MINI.y) < MINI.h) return x > 306 ? 'next' : 'play';
    if (Math.abs(x - TABS.x) < TABS.w && Math.abs(y - TABS.y) < TABS.h) return null;
    return undefined;
  }
  /** 화면의 한 점(pt)에 있는 표지 */
  hit(x, y) {
    const at = y + this.u.uPage.value.y;
    const wide = this.now.id !== 'home';               // 목록에서는 줄 전체가 단추입니다
    const s = this.prints.page(this.now.name).slots.find(([, l, t, w, h]) => at >= t && at <= t + h && x >= l && x <= (wide && w < 60 ? 355 : l + w));
    return s ? { track: songOf(s[0]), box: s.slice(1) } : null;
  }
  /** 누른 표지를 살짝 어둡게 */
  press(box, dark) { const u = this.u.uPress.value; if (box) u.set(box[0], box[1] - this.u.uPage.value.y, box[2], dark); else u.w = 0; this.changed = true; }
}
/** 재생 막대 속 표지의 자리 */
export { ART as THUMB };
