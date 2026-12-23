/* =====================================================================
   사진: 편집 보기. 한자리에서 조리개만 바꿔 찍은 밤을 열어 둡니다.
   조리개 막대를 밀면 불빛이 망울에서 점으로 조여듭니다. iPhone 페이지의 렌즈 장면과 같은 그림 세 장을 캔버스에 바로 그립니다 (js/night.js).

     const photo = new Photo(el);
     photo.load();       그림 받기 (한 번)
     photo.set(1.5);     0(f/1.48) – 3(f/4)
   ===================================================================== */
import { asset, clamp } from '../js/stage.js';
import { SHEETS, frameAt, cellOf } from '../js/night.js';

const STOPS = [1.48, 1.8, 2.8, 4];
const FS = [1.48, 1.8, 2.2, 2.8, 3.4, 4];
const FILTERS = [['원본', ''], ['선명하게', 'saturate(1.35) contrast(1.08)'], ['선명하게(따뜻하게)', 'saturate(1.3) sepia(.22) hue-rotate(-8deg)'], ['선명하게(차갑게)', 'saturate(1.25) hue-rotate(14deg)'], ['드라마틱', 'contrast(1.32) saturate(.82)'], ['모노', 'grayscale(1)'], ['실버톤', 'grayscale(1) contrast(.88) brightness(1.18)'], ['느와르', 'grayscale(1) contrast(1.5)']];
const CROPS = [['원본', 0], ['정사각형', 1], ['16:9', 16 / 9], ['4:5', 4 / 5]];
const at = (f) => { const i = f < 1.8 ? 0 : f < 2.8 ? 1 : 2; return i + Math.log(f / STOPS[i]) / Math.log(STOPS[i + 1] / STOPS[i]); };
const svg = (d) => `<svg viewBox="0 0 20 20" aria-hidden="true"><path d="${d}"/></svg>`;
const rows = (name, list, thumb) => `<div class="ph__rows">${list.map((t, i) => `<button type="button" data-${name}="${i}" aria-pressed="${!i}">${thumb ? '<canvas width="56" height="56"></canvas>' : ''}${t}</button>`).join('')}</div>`;

export class Photo {
  constructor(el) {
    Object.assign(this, { el, u: 0, turn: 0, crop: 0, tight: false });
    el.classList.add('ph');
    el.innerHTML = `
      <div class="ph__stage"><canvas class="ph__pic" width="944" height="630" role="img" aria-label="밤의 불빛 사진"></canvas></div>
      <aside class="ph__side">
        <div data-pane="adjust"><h3>조리개</h3>${rows('f', FS.map((f) => `f/${f}`), true)}<label class="ph__lens"><span>심도<output></output></span><input type="range" min="0" max="3" step="0.01" value="0" aria-label="조리개"></label></div>
        <div data-pane="filter" hidden><h3>필터</h3>${rows('filter', FILTERS.map((f) => f[0]), true)}</div>
        <div data-pane="crop" hidden><h3>자르기</h3>${rows('crop', CROPS.map((c) => c[0]))}</div></aside>
      <header class="ph__top" data-grab>
        <label class="ph__glass ph__zoom">−<input type="range" min="100" max="260" value="100" data-zoom aria-label="확대">+</label>
        <div class="ph__glass ph__tabs">${[['adjust', '조절'], ['filter', '필터'], ['crop', '자르기']].map(([k, t], i) => `<button type="button" data-tab="${k}" aria-pressed="${!i}">${t}</button>`).join('')}</div>
        <div class="ph__glass ph__tools"><button type="button" data-like aria-pressed="false" aria-label="즐겨찾기">${svg('M10 16.5C5.5 13 2.8 10.5 2.8 7.5A3.7 3.7 0 0 1 10 6a3.7 3.7 0 0 1 7.2 1.5c0 3-2.7 5.5-7.2 9z')}</button><button type="button" data-turn aria-label="시계 반대 방향으로 회전">${svg('M4.5 9h8c.6 0 1 .4 1 1v6.5c0 .6-.4 1-1 1h-8c-.6 0-1-.4-1-1V10c0-.6.4-1 1-1zM16.5 9.5c0-3.5-1.5-5.5-5-5.5M13.3 1.8L11 4l2.3 2.2')}</button></div>
        <button class="ph__done" type="button">완료</button></header>`;
    const q = (s) => el.querySelector(s);
    Object.assign(this, { pic: q('.ph__pic'), bar: q('.ph__lens input'), out: q('.ph__lens output'), zoom: q('[data-zoom]') });
    this.x = this.pic.getContext('2d', { alpha: false });
    this.bar.addEventListener('input', () => this.set(+this.bar.value));
    this.zoom.addEventListener('input', () => { this.zoom.style.setProperty('--p', `${(this.zoom.value - 100) / 1.6}%`); this.pic.style.scale = this.zoom.value / 100; this.tight = this.zoom.value > 101; });
    el.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      const { f, filter, crop, tab } = b.dataset;
      const press = () => b.parentNode.querySelectorAll('button').forEach((n) => n.setAttribute('aria-pressed', n === b));
      if (f) this.glide(at(FS[f]));
      if (filter) { press(); this.pic.style.filter = FILTERS[filter][1]; }
      if (crop) { press(); this.crop = CROPS[crop][1]; this.shape(); }
      if (tab) { press(); el.querySelectorAll('[data-pane]').forEach((n) => { n.hidden = n.dataset.pane !== tab; }); }
      if ('like' in b.dataset) b.setAttribute('aria-pressed', b.getAttribute('aria-pressed') !== 'true');
      if ('turn' in b.dataset) { this.turn -= 90; this.pic.style.rotate = `${this.turn}deg`; this.shape(); }
      if (b.className === 'ph__done') b.textContent = el.classList.toggle('is-view') ? '편집' : '완료';
    });
    this.set(0);
  }
  act(name, v) {
    if (name === 'set') this.glide(+v);
    if (name === 'turn') this.el.querySelector('[data-turn]').click();
    if (name === 'fit') { this.zoom.value = this.tight ? 100 : 200; this.zoom.dispatchEvent(new Event('input')); }
  }
  /** 돌리거나 자른 만큼 사진을 다시 맞춥니다 */
  shape() {
    const [W, H] = [944, 630];
    const r = this.crop || W / H;
    const w = Math.min(W, H * r);
    const h = Math.min(H, W / r);
    // 캔버스는 object-fit으로 놓이므로 비율로만 셈합니다
    const box = this.pic.getBoundingClientRect ? [this.pic.offsetWidth, this.pic.offsetHeight] : [1, 1];
    const k = Math.min(box[0] / W, box[1] / H) || 1;
    const [ix, iy] = [(box[0] - w * k) / 2, (box[1] - h * k) / 2];
    this.pic.style.clipPath = this.crop ? `inset(${iy}px ${ix}px)` : '';
    if (!this.tight) { const side = this.turn % 180 !== 0; this.pic.style.scale = side ? Math.min(1, box[1] / (w * k), box[0] / (h * k)).toFixed(3) : ''; }
  }
  load() {
    this._load = this._load || Promise.all(SHEETS.map(async (s) => createImageBitmap(await (await fetch(asset(`assets/iphone/${s.file}`))).blob())))
      .then((l) => { this.sheets = l; this.draw(); this.thumbs(); }).catch(() => { this._load = null; });
    return this._load;
  }
  /** 지금 조리개 값 */
  get f() { const i = Math.min(2, Math.floor(this.u)); return STOPS[i] * (STOPS[i + 1] / STOPS[i]) ** (this.u - i); }
  set(u) {
    this.u = clamp(u, 0, 3);
    this.bar.value = this.u;
    this.bar.style.setProperty('--p', `${(this.u / 3) * 100}%`);
    this.out.textContent = `f/${this.f.toFixed(2).replace(/0$/, '')}`;
    this.bar.setAttribute('aria-valuetext', this.out.textContent);
    this.el.querySelectorAll('[data-f]').forEach((b) => b.setAttribute('aria-pressed', Math.abs(at(FS[b.dataset.f]) - this.u) < 0.02));
    if (this.sheets) this.draw();
  }
  /** 눌러서 고른 조리개까지 매끄럽게 */
  glide(to) {
    cancelAnimationFrame(this._go);
    if (matchMedia('(prefers-reduced-motion: reduce)').matches || !this.sheets) { this.set(to); return; }
    const [from, t0] = [this.u, performance.now()];
    const step = (t) => { const k = clamp((t - t0) / (260 + 260 * Math.abs(to - from))); this.set(from + (to - from) * k * k * (3 - 2 * k)); if (k < 1) this._go = requestAnimationFrame(step); };
    this._go = requestAnimationFrame(step);
  }
  draw(x = this.x, u = this.u, ...box) {
    const n = Math.min(46.999, frameAt(u));
    const lo = Math.floor(n);
    for (const [frame, alpha] of [[lo, 1], [lo + 1, n - lo]]) {
      const [s, cx, cy, w, h] = cellOf(frame);
      x.globalAlpha = alpha;
      if (box.length) x.drawImage(this.sheets[s], cx + w * box[0], cy + h * box[1], h * box[2], h * box[2], 0, 0, 56, 56); else x.drawImage(this.sheets[s], cx, cy, w, h, 0, 0, 944, 630);
    }
  }
  thumbs() {
    this.el.querySelectorAll('[data-f] canvas').forEach((c, i) => this.draw(c.getContext('2d'), at(FS[i]), 0.34, 0.2, 0.5));
    this.el.querySelectorAll('[data-filter] canvas').forEach((c, i) => { this.draw(c.getContext('2d'), 0.6, 0.2, 0, 1); c.style.filter = FILTERS[i][1]; });
  }
}
