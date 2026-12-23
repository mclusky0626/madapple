/* =====================================================================
   macOS의 바탕 화면: 벽지, 메뉴 막대, Dock, 제어 센터, 앱 목록, 그리고 창틀. 전부 DOM입니다.

     const desk = new Desk({ act });
     desk.el, desk.over        벽지 층과, 창 위에 놓일 메뉴 막대·Dock 층
     desk.win('music', { w: 900, h: 620 })   창틀 하나. 내용은 win.body에 채웁니다
     desk.show('music', true)  Dock의 점
     desk.front('music')       메뉴 막대를 그 앱의 것으로
     desk.tops()               열려 있는 메뉴와 판들의 자리
     act(이름, 값)             메뉴·Dock·신호등을 누르면 부릅니다. '앱:일' 꼴이면 그 앱에 건넵니다

   치수는 실제 화면 사진에서 쟀습니다. 바탕 화면은 1352 × 882pt, Dock은 아이콘 35.5pt에 간격 46.5pt입니다.
   창은 바탕 화면의 자식이 아니라 저마다 따로 선 요소입니다. 그래야 화면에 붙어 있다가도 혼자 밖으로 나갑니다 (js/panes.js).
   ===================================================================== */
import { NAMES, GLYPH, icon } from './mac-icons.js';
import { MENUS, TITLES } from './mac-menus.js';

const DOCK = ['finder', 'apps', 'safari', 'messages', 'mail', 'maps', 'photo', 'facetime', 'call', 'calendar', 'contacts', 'reminders', 'notes', 'tv', 'music', 'keynote', 'numbers', 'pages', 'games', 'store', 'phone', 'settings', '|', 'code', '|', 'downloads', 'trash'];
export const WINDOWS = ['finder', 'music', 'pages', 'photo', 'code', 'phone'];
const [PITCH, GAP] = [46.5, 15];
const SHELF = ['store', 'pages', 'phone', 'keynote', 'numbers', 'music', 'photo', 'code', 'safari', 'mail', 'messages', 'facetime', 'call', 'calendar', 'contacts', 'reminders', 'notes', 'freeform', 'maps', 'home', 'tv', 'games', 'shortcuts', 'settings'];
const div = (cls, html = '') => Object.assign(document.createElement('div'), { className: cls, innerHTML: html });
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const slider = (name, label, v) => `<input type="range" min="0" max="100" value="${v}" data-slide="${name}" aria-label="${label}" style="--p:${v}%">`;
const card = (k, g, t, on, off) => `<button class="cc cc--wide" type="button" data-flip="${k}" aria-pressed="true" data-on="${on}" data-off="${off}"><i>${g}</i><span><b>${t}</b><em>${on}</em></span></button>`;

export class Desk {
  constructor({ act, wall = 'assets/mac/wall.webp', soft = 'assets/mac/wall-soft.webp' }) {
    Object.assign(this, { act, app: 'finder', on: new Set(), light: 1, apps: {}, state: { black: 0, out: false, heavy: false } });
    this.el = div('desk', `
      <div class="desk__ghost"><p>iPhone은<br>지금 밖에 있습니다</p></div>
      <button class="desk__wake" type="button" aria-label="맥 가까이 가기"></button>`);
    this.el.style.backgroundImage = `url('${wall}')`;
    this.over = div('desk desk--over', `
      <i class="desk__dim"></i>
      <div class="mbar"><div class="mbar__menus"></div>
        <span class="mbar__end"><i class="mbar__cell"><i></i></i>${GLYPH.wifi}<button type="button" data-center aria-label="제어 센터" aria-expanded="false">${GLYPH.center}</button>${GLYPH.siri}<time></time></span></div>
      <div class="mmenu" role="menu" hidden></div>
      <div class="center" role="group" aria-label="제어 센터" hidden>
        ${card('wifi', GLYPH.wifi, 'Wi-Fi', 'madapple', '끔')}
        <div class="cc cc--now"><img alt="" width="38" height="38"><b></b><em></em><span><button type="button" data-act="music:prev" aria-label="이전 곡">${Kit.icon('prev')}</button><button type="button" data-act="toggle" aria-label="재생">${Kit.icon('play')}</button><button type="button" data-act="music:next" aria-label="다음 곡">${Kit.icon('next')}</button></span></div>
        ${card('blue', GLYPH.blue, 'Bluetooth', '켬', '끔')}${card('drop', GLYPH.drop, 'AirDrop', '모두에게', '수신 끔')}
        <button class="cc cc--dot" type="button" data-act="spill" aria-pressed="false" aria-label="창 모두 꺼내기">${GLYPH.stack}</button><button class="cc cc--dot" type="button" data-act="gravity" aria-pressed="false" aria-label="중력">${GLYPH.weight}</button>
        <label class="cc cc--bar"><b>디스플레이</b><span>${GLYPH.dim}${slider('light', '화면 밝기', 100)}${GLYPH.bright}</span></label>
        <label class="cc cc--bar"><b>사운드</b><span>${Kit.icon('volume')}${slider('volume', '음량', 100)}${Kit.icon('volume-high')}</span></label></div>
      <div class="launch" role="dialog" aria-label="앱" hidden><label>${GLYPH.store}<input type="search" placeholder="앱" aria-label="앱 검색" autocomplete="off" spellcheck="false"></label><div>${SHELF.map((k) => `<button type="button" data-app="${k}">${icon(k)}<b>${NAMES[k]}</b></button>`).join('')}</div></div>
      <div class="about" role="dialog" aria-label="이 Mac에 관하여" hidden><span class="lights"><button class="light light--x" type="button" data-shut aria-label="닫기"></button><i class="light"></i><i class="light"></i></span>
        <svg class="about__mac" viewBox="0 0 160 96" aria-hidden="true"><rect x="22" y="3" width="116" height="78" rx="7" fill="#1b1b1e"/><rect x="26" y="7" width="108" height="70" rx="3.5" fill="url(#ab)"/><path d="M69 7h22v3a2.4 2.4 0 0 1-2.4 2.4H71.4A2.4 2.4 0 0 1 69 10z" fill="#1b1b1e"/><path d="M4 82h152v3c0 5-5 8-12 8H16C9 93 4 90 4 85z" fill="#c9cbd0"/><path d="M67 82h26c0 2.6-2 4-5 4H72c-3 0-5-1.4-5-4z" fill="#a6a8ae"/><defs><linearGradient id="ab" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#ff8a3d"/><stop offset=".45" stop-color="#e0468a"/><stop offset="1" stop-color="#3b64ff"/></linearGradient></defs></svg>
        <h2>MacBook Pro</h2><p>14형, 640KB</p>
        <dl><dt>칩</dt><dd>지금 쓰는 브라우저</dd><dt>그래픽</dt><dd>WebGL 2, 삼각형 11만 개</dd><dt>메모리</dt><dd data-dom></dd><dt>운영체제</dt><dd>HTML</dd></dl></div>
      <div class="dock" role="toolbar" aria-label="Dock">${DOCK.map((k) => (k === '|' ? '<hr>' : `<button class="dk" type="button" data-app="${k}" aria-label="${NAMES[k]}">${icon(k)}<em>${NAMES[k]}</em></button>`)).join('')}</div>`);
    const q = (s) => this.over.querySelector(s);
    Object.assign(this, { wake: this.el.querySelector('.desk__wake'), ghost: this.el.querySelector('.desk__ghost'), bar: q('.mbar__menus'), clock: q('time'), menu: q('.mmenu'), center: q('.center'), launch: q('.launch'), about: q('.about'), dock: q('.dock'), items: [...this.over.querySelectorAll('.dk')] });
    this.over.style.setProperty('--soft', `url('${new URL(soft, document.baseURI)}')`);
    this.local = (e) => { const r = this.over.getBoundingClientRect(); return [((e.clientX - r.left) / r.width) * 1352, ((e.clientY - r.top) / r.height) * 882]; };
    // 부풀지 않았을 때 아이콘들이 놓이는 자리
    let x = 0;
    this.at = [];
    for (const k of DOCK) if (k === '|') x += GAP; else { this.at.push(x + PITCH / 2); x += PITCH; }
    this.at = this.at.map((v) => v - x / 2);
    this.bind();
    this.tick();
    setInterval(() => this.tick(), 1000);
    this.front('finder');
  }
  tick() {
    const d = new Date();
    const t = `${d.getMonth() + 1}월 ${d.getDate()}일 (${'일월화수목금토'[d.getDay()]}) ${d.getHours() < 12 ? '오전' : '오후'} ${d.getHours() % 12 || 12}:${String(d.getMinutes()).padStart(2, '0')}`;
    if (t !== this._t) this.clock.textContent = this._t = t;
  }
  /** Dock 속 아이콘의 한가운데 (pt) */
  spot(id) {
    const i = this.items.findIndex((n) => n.dataset.app === id);
    return i < 0 ? [676, 850] : [676 + this.at[i], 850];
  }
  /** 켜진 앱에는 점이 찍힙니다 */
  show(id, on) { if (on) this.on.add(id); else this.on.delete(id); this.items.forEach((n) => n.classList.toggle('is-on', this.on.has(n.dataset.app) || n.dataset.app === 'finder')); }
  /** 메뉴 막대는 맨 앞에 있는 앱의 것입니다 */
  front(id) {
    if (this.app === id && this.bar.firstChild) return;
    this.app = id;
    this.bar.innerHTML = `<button type="button" data-menu="apple" aria-haspopup="menu" aria-label="Apple 메뉴">${GLYPH.apple}</button>${[NAMES[id], ...TITLES[id]].map((t, i) => `<button type="button" data-menu="${i ? t : 'app'}" aria-haspopup="menu">${i ? t : `<b>${t}</b>`}</button>`).join('')}`;
  }
  /** 노래와 단추들의 지금 상태를 제어 센터에 적습니다 */
  sync({ title, artist, cover, playing, volume } = {}) {
    const c = this.center;
    if (title) {
      const now = c.querySelector('.cc--now');
      now.querySelector('img').src = cover;
      now.querySelector('b').textContent = title;
      now.querySelector('em').textContent = artist;
      const b = now.querySelector('[data-act="toggle"]');
      b.innerHTML = Kit.icon(playing ? 'pause' : 'play');
      b.setAttribute('aria-label', playing ? '일시 정지' : '재생');
    }
    if (volume != null) { const s = c.querySelector('[data-slide="volume"]'); s.value = volume * 100; s.style.setProperty('--p', `${volume * 100}%`); }
    c.querySelector('[data-act="spill"]').setAttribute('aria-pressed', this.state.out);
    c.querySelector('[data-act="gravity"]').setAttribute('aria-pressed', this.state.heavy);
  }

  /** 창틀. 신호등 셋과 내용이 들어갈 자리 */
  win(id, { w, h, r = 24, dark = false }) {
    const el = document.createElement('section');
    el.className = `win win--${id}${dark ? ' is-dark' : ''}`;
    el.setAttribute('role', 'group');
    el.setAttribute('aria-label', NAMES[id]);
    el.style.cssText = `width:${w}px;height:${h}px;--r:${r}px`;
    const light = (k, act, name, d) => `<button class="light light--${k}" type="button" data-light="${act}" aria-label="${NAMES[id]} ${name}"><svg viewBox="0 0 12 12" aria-hidden="true"><path d="${d}"/></svg></button>`;
    el.innerHTML = `<div class="win__body"></div><span class="lights">${light('x', 'hide', '닫기', 'M3.7 3.7l4.6 4.6M8.3 3.7L3.7 8.3')}${light('m', 'hide', 'Dock으로 보내기', 'M2.9 6h6.2')}${light('z', 'near', '가까이 보기', 'M3.7 6.8v1.5h1.5M8.3 5.2V3.7H6.8')}</span><button class="win__wake" type="button" aria-label="${NAMES[id]} 창 가까이 보기"></button>`;
    el.addEventListener('click', (e) => { const b = e.target.closest('[data-light]'); if (b) this.act(b.dataset.light, id); });
    el.body = el.firstChild;
    el.wake = el.lastChild;
    return el;
  }

  bind() {
    const { over, menu, dock, items, center, launch, about } = this;
    const toggle = over.querySelector('[data-center]');
    const shut = (keep) => {
      const any = [menu, center, launch, about].some((n) => n !== keep && !n.hidden);
      for (const n of [menu, center, launch, about]) if (n !== keep) n.hidden = true;
      this.bar.querySelectorAll('[aria-expanded]').forEach((b) => b.removeAttribute('aria-expanded'));
      if (keep !== center) toggle.setAttribute('aria-expanded', 'false');
      return any;
    };
    this.shut = () => shut();
    const drop = (b) => {
      shut();
      const list = MENUS(this, b.dataset.menu);
      menu.innerHTML = list.map((r) => (r === '-' ? '<hr>' : `<button type="button" role="menuitem"${r[1] ? ` data-act="${r[1]}" data-v="${r[2] ?? ''}"` : ' disabled'}><i>${r[4] ? '✓' : ''}</i>${r[0]}${r[3] ? `<kbd>${r[3]}</kbd>` : ''}</button>`)).join('');
      menu.style.left = `${this.bar.offsetLeft + b.offsetLeft - 4}px`;
      menu.hidden = false;
      b.setAttribute('aria-expanded', 'true');
    };
    this.settings = () => { shut(center); center.hidden = !center.hidden; toggle.setAttribute('aria-expanded', String(!center.hidden)); this.sync(); };
    this.apps_ = () => { shut(launch); launch.hidden = !launch.hidden; const i = launch.querySelector('input'); i.value = ''; i.dispatchEvent(new Event('input')); if (!launch.hidden && matchMedia('(hover: hover)').matches) i.focus({ preventScroll: true }); };
    over.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) { if (!e.target.closest('.center, .launch, .about')) shut(); return; }
      const { menu: m, act, v, app, flip } = b.dataset;
      if (m) { if (b.getAttribute('aria-expanded')) shut(); else { drop(b); if (!e.detail) menu.querySelector('button:enabled').focus({ preventScroll: true }); } return; }
      if ('center' in b.dataset) { this.settings(); return; }
      if ('shut' in b.dataset) { about.hidden = true; return; }
      if (flip) { const on = b.getAttribute('aria-pressed') !== 'true'; b.setAttribute('aria-pressed', on); b.querySelector('em').textContent = on ? b.dataset.on : b.dataset.off; return; }
      const inside = b.closest('.center');
      if (!inside) shut(app === 'settings' ? center : app === 'apps' ? launch : null);
      if (act === 'about') { about.hidden = false; about.querySelector('[data-dom]').textContent = `DOM ${document.querySelectorAll('*').length.toLocaleString('ko')}개`; } else if (act === 'settings') this.settings(); else if (act) { this.act(act, v); if (inside) this.sync(); }
      if (app) this.run(app, b);
    });
    this.bar.addEventListener('pointerover', (e) => { const b = e.target.closest('[data-menu]'); if (b && !menu.hidden && !b.getAttribute('aria-expanded')) drop(b); });
    menu.addEventListener('keydown', (e) => { // 화살표로 오르내립니다
      const d = { ArrowDown: 1, ArrowUp: -1 }[e.key];
      if (!d) return;
      const l = [...menu.querySelectorAll('button:enabled')];
      l[(l.indexOf(document.activeElement) + d + l.length) % l.length].focus({ preventScroll: true });
      e.preventDefault();
      e.stopPropagation();
    });
    center.addEventListener('input', (e) => {
      const s = e.target;
      const p = +s.value;
      s.style.setProperty('--p', `${p}%`);
      if (s.dataset.slide === 'light') { this.light = 0.25 + 0.75 * (p / 100); over.style.setProperty('--dim', (0.62 * (1 - p / 100)).toFixed(3)); this.act('light', this.light); } else this.act('volume', p / 100);
    });
    launch.querySelector('input').addEventListener('input', (e) => { const k = e.target.value.trim().toLowerCase(); launch.querySelectorAll('[data-app]').forEach((b) => { b.hidden = !!k && !(NAMES[b.dataset.app] + b.dataset.app).toLowerCase().includes(k); }); });
    launch.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.matches('input')) { const b = launch.querySelector('[data-app]:not([hidden])'); if (b) b.click(); } });
    // 손끝이 지나는 자리의 아이콘이 부풀어 오릅니다
    dock.addEventListener('pointermove', (e) => {
      if (e.pointerType === 'touch') return;
      const x = this.local(e)[0] - 676;
      dock.classList.add('is-live');
      items.forEach((n, i) => { const d = Math.min(1, Math.abs(x - this.at[i]) / (PITCH * 2.7)); n.style.setProperty('--m', (1 + 0.8 * Math.cos((d * Math.PI) / 2) ** 2).toFixed(3)); });
    });
    dock.addEventListener('pointerleave', () => { dock.classList.remove('is-live'); items.forEach((n) => n.style.removeProperty('--m')); });
  }
  /** Dock이나 앱 목록에서 앱을 켭니다. 창이 없는 앱은 통통 튀기만 합니다 */
  run(id, from) {
    const b = this.items.find((n) => n.dataset.app === id);
    if (b && (from === b || !WINDOWS.includes(id))) { b.classList.remove('is-up'); void b.offsetWidth; b.classList.add('is-up'); setTimeout(() => b.classList.remove('is-up'), 1300); }
    if (id === 'apps') this.apps_();
    else if (id === 'settings') this.settings();
    else if (id === 'downloads') this.act('open', 'finder');
    else if (WINDOWS.includes(id)) this.act('open', id);
  }
  /** 창 위에 떠 있는 것들의 자리 [x, y, 너비, 높이, 둥글기]. 달라졌을 때만 다시 잽니다 */
  tops() {
    const { menu, center, launch, about } = this;
    const key = [menu.hidden || menu.style.left + menu.childElementCount, center.hidden, launch.hidden, about.hidden].join();
    if (key !== this._tops) {
      this._tops = key;
      this._list = [menu, launch, about].filter((n) => !n.hidden).map((n) => [n.offsetLeft, n.offsetTop, n.offsetWidth, n.offsetHeight, 13]);
      if (!center.hidden) this._list.push(...[...center.children].slice(0, 7).map((n) => [center.offsetLeft + n.offsetLeft, center.offsetTop + n.offsetTop, n.offsetWidth, n.offsetHeight, 30]));
    }
    return this._list;
  }
  /** 전체 화면. 메뉴 막대와 Dock이 비켜 줍니다 */
  full(on) { this.shut(); this.over.classList.toggle('is-full', on); }
}
export { clamp };
