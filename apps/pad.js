/* =====================================================================
   아이패드 안쪽: 홈 화면, 상태 막대, 앱 창. 전부 DOM이고, 3D 화면 자리에 matrix3d로 얹힙니다.

     const pad = new Pad(el, { music: PadMusic, numbers: Numbers });
     pad.open('music');     앱 열기
     pad.home();            홈 화면으로
     pad.local = (e) => [x, y]    기울어진 화면 위의 손가락을 앱 좌표로 바꾸는 함수 (무대가 채웁니다)
   ===================================================================== */
const wifi = '<svg viewBox="0 0 17 13" aria-hidden="true"><path d="M8.5 2.6c2.3 0 4.4.9 6 2.4.1.1.3.1.4 0l1.1-1.1c.2-.1.2-.4 0-.5C14 1.6 11.4.5 8.5.5S3 1.6 1 3.4c-.2.1-.2.4 0 .5L2.1 5c.1.1.3.1.4 0 1.6-1.5 3.7-2.4 6-2.4z"/><path d="M8.5 6.2c1.3 0 2.5.5 3.4 1.3.1.1.3.1.4 0l1.2-1.2c.1-.1.1-.4 0-.5a7.3 7.3 0 0 0-10 0c-.1.1-.1.4 0 .5l1.2 1.2c.1.1.3.1.4 0 .9-.8 2.1-1.3 3.4-1.3z"/><path d="M10.9 8.9c.1-.1.1-.3 0-.5a3.7 3.7 0 0 0-4.8 0c-.1.2-.1.4 0 .5l2.2 2.2c.1.1.3.1.4 0z"/></svg>';
export const ICONS = {
  music: `<svg viewBox="0 0 100 100" aria-hidden="true"><defs><linearGradient id="pi-m" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#fb5c74"/><stop offset="1" stop-color="#fa233b"/></linearGradient></defs><path fill="url(#pi-m)" d="M0 0h100v100H0z"/><path fill="#fff" d="M70.5 21.2c0-1.9-1.5-3-3.3-2.6L41 23.9c-2.2.5-3.3 1.8-3.3 3.9v36.3c0 1.6-.6 2.3-2.1 2.6l-4 .8c-5 1-8.2 3.9-8.2 8.5 0 4.6 3.6 7.8 8.4 7.8 6.5 0 10.7-4.5 10.7-11.3V42.3c0-1.3.4-1.8 1.6-2l19.6-4c1.3-.3 1.8.1 1.8 1.3v19.5c0 1.6-.7 2.3-2.1 2.6l-4 .8c-5.1 1-8.3 3.9-8.3 8.5 0 4.6 3.6 7.8 8.4 7.8 6.5 0 11-4.5 11-11.3z"/></svg>`,
  numbers: `<svg viewBox="0 0 100 100" aria-hidden="true"><defs><linearGradient id="pi-n" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#3ee35f"/><stop offset="1" stop-color="#0db14b"/></linearGradient></defs><path fill="url(#pi-n)" d="M0 0h100v100H0z"/><g fill="#fff"><rect x="19" y="52" width="13" height="27" rx="2.5"/><rect x="35.5" y="37" width="13" height="42" rx="2.5"/><rect x="52" y="21" width="13" height="58" rx="2.5"/><rect x="68.5" y="44" width="13" height="35" rx="2.5"/></g></svg>`,
};
const NAMES = { music: '음악', numbers: 'Numbers' };

export class Pad {
  constructor(el, apps, { wallpaper }) {
    this.el = el;
    el.classList.add('pad');
    el.dataset.app = '';
    el.innerHTML = `
      <div class="pad__desk" style="background-image:url('${wallpaper}')">
        <div class="pad__clock"><span></span><b></b></div>
        <div class="pad__dock">${Object.keys(apps).map((k) => `<button class="pad__icon" type="button" data-open="${k}" aria-label="${NAMES[k]} 열기">${ICONS[k]}</button>`).join('')}</div>
      </div>
      ${Object.keys(apps).map((k) => `<div class="pad__win" data-win="${k}" role="group" aria-label="${NAMES[k]}" hidden></div>`).join('')}
      <div class="pad__status"><span></span><span></span>${wifi}<b><i>86</i></b></div>
      <button class="pad__home" type="button" aria-label="홈 화면으로"></button>`;
    this.apps = {};
    this.win = {};
    this.local = (e) => { const r = el.getBoundingClientRect(); return [((e.clientX - r.left) / r.width) * 1376, ((e.clientY - r.top) / r.height) * 1032]; };
    for (const [k, App] of Object.entries(apps)) {
      this.win[k] = el.querySelector(`[data-win="${k}"]`);
      this.apps[k] = new App(this.win[k], this);
    }
    el.addEventListener('click', (e) => { const b = e.target.closest('[data-open]'); if (b) this.open(b.dataset.open, b); });
    // 막대는 눌러도, 위로 쓸어도 홈으로 갑니다
    const bar = el.querySelector('.pad__home');
    let from = null;
    bar.addEventListener('pointerdown', (e) => { from = e.clientY; bar.setPointerCapture(e.pointerId); });
    bar.addEventListener('pointerup', (e) => { if (from !== null && from - e.clientY > 8) { this._swiped = true; this.home(); } from = null; });
    bar.addEventListener('click', () => { if (!this._swiped) this.home(); this._swiped = false; });
    this.tick();
    setInterval(() => this.tick(), 1000);
    this.ink('light');
  }
  tick() {
    const d = new Date();
    const time = `${d.getHours() % 12 || 12}:${String(d.getMinutes()).padStart(2, '0')}`;
    if (time === this._time) return;
    this._time = time;
    const day = new Intl.DateTimeFormat('ko', { month: 'long', day: 'numeric', weekday: 'long' }).format(d);
    const [a, b] = this.el.querySelectorAll('.pad__status > span');
    a.textContent = `${d.getHours() < 12 ? '오전' : '오후'} ${time}`;
    b.textContent = day;
    this.el.querySelector('.pad__clock span').textContent = day;
    this.el.querySelector('.pad__clock b').textContent = time;
  }
  /** 위쪽 글자색. 앱이 바탕을 바꿀 때 부릅니다 */
  ink(v) { this.el.dataset.ink = v; }
  get app() { return this.el.dataset.app; }
  lock(on) { this.el.toggleAttribute('data-locked', on); }
  open(name, from, instant) {
    if (this.app === name) return;
    this.el.classList.toggle('is-instant', !!instant);
    const w = this.win[name];
    const icon = from || this.el.querySelector(`[data-open="${name}"]`);
    let [x, y] = [icon.offsetWidth / 2, icon.offsetHeight / 2];
    for (let n = icon; n && n !== this.el; n = n.offsetParent) { x += n.offsetLeft; y += n.offsetTop; }
    if (icon.closest('.pad__dock')) x = 688 + (Object.keys(this.apps).indexOf(name) - (Object.keys(this.apps).length - 1) / 2) * 104;
    w.style.setProperty('--ox', `${x}px`);
    w.style.setProperty('--oy', `${y}px`);
    void w.offsetWidth;
    if (this.app) this.win[this.app].hidden = true;
    this.el.dataset.app = name;
    w.hidden = false;
    this.lock(false);
    this.ink(this.apps[name].ink || 'dark');
    if (this.apps[name].shown) this.apps[name].shown();
    this.el.dispatchEvent(new CustomEvent('pad-app', { detail: { app: name } }));
  }
  home(instant) {
    if (!this.app) return;
    this.el.classList.toggle('is-instant', !!instant);
    this.win[this.app].hidden = true;
    this.el.dataset.app = '';
    this.ink('light');
    this.el.dispatchEvent(new CustomEvent('pad-app', { detail: { app: '' } }));
  }
}
