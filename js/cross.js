/* =====================================================================
   페이지 사이를 건너가는 선.

   페이지는 모두 가로선 하나에서 열립니다. 3D를 읽는 동안에는 HTML에 적어 둔 .seam만 서 있고, 다 읽으면 그 선이 기기가 됩니다.
   마지막 단추를 누르면 기기가 다시 선이 되고, 다음 페이지가 같은 자리에 같은 선을 이어 그립니다.
   선의 자리와 모양은 css/site.css 한 곳에만 적혀 있어, 떠나는 쪽과 여는 쪽이 어긋나지 않습니다.

     const cross = new Cross(stage, { come: 1.6, go: 0.9 });
     cross.step(dt)     프레임마다
     cross.in           0 선 – 1 기기. 페이지가 열릴 때
     cross.out          0 기기 – 1 선. 떠날 때
     cross.goal         지금의 선: 무대에서의 한가운데(x, y)와 크기(w, h), px. 창의 크기가 바뀌면 measure()로 다시 잽니다
     cross.show(o, dy)  선의 진하기와, 제자리에서 비켜선 높이 (px)
   ===================================================================== */
import { clamp, reduced } from './stage.js';

const HOLD = 0.12;        // 3D가 선 위에 나타날 동안 멈춰 있는 시간 (초)
const main = document.getElementById('main');

export class Cross {
  constructor(stage, { come = 1.6, go = 0.9 } = {}) {
    Object.assign(this, { stage, come, go, in: 0, out: 0, goal: null });
    this.line = main.querySelector('.seam');
    this.t = -HOLD;
    this.way = 0;         // 1 떠나는 중, -1 되돌아오는 중
    this.measure();
    if (reduced()) this.settle();
    for (const a of document.querySelectorAll('a[data-cross]')) {
      a.addEventListener('click', (e) => {
        if (e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || reduced() || !stage.ready || !stage.gl || document.hidden) return;
        e.preventDefault();
        this.leave(a);
      });
      // 단추가 보이면 다음 페이지가 쓸 것을 미리 받아 둡니다
      new IntersectionObserver((l, o) => { if (l.some((x) => x.isIntersecting)) { o.disconnect(); ahead(a.href); } }).observe(a);
    }
    // 뒤로 가기로 돌아오면 선이 다시 기기가 됩니다
    addEventListener('pageshow', (e) => { if (e.persisted) this.back(); });
  }
  /** 3D가 준비됐습니다. 중간에서 다시 열었으면 선을 건너뜁니다 */
  start() { this.on = true; if (scrollY > 40) this.settle(); }
  settle() { this.in = 1; this.line?.remove(); this.line = null; }
  step(dt) {
    if (this.on && this.in < 1) { this.t += dt; this.in = clamp(this.t / this.come); if (this.in === 1) this.settle(); }
    if (!this.way) return;
    this.out = clamp(this.out + (this.way * dt) / (this.way > 0 ? this.go : this.go * 0.8));
    if (this.out === 1 && this.way > 0) this.jump();
    if (this.out === 0) this.clear();
  }
  measure() {
    if (!this.line) return;
    this.line.style.transform = '';
    const [r, s] = [this.line.getBoundingClientRect(), this.stage.host.getBoundingClientRect()];
    if (r.width) this.goal = { x: r.left + r.width / 2 - s.left, y: r.top + r.height / 2 - s.top, w: r.width, h: r.height };
  }
  show(o, dy = 0) {
    if (!this.line) return;
    this.line.style.opacity = o.toFixed(3);
    this.line.style.transform = dy ? `translateY(${dy.toFixed(1)}px)` : '';
  }

  leave(a) {
    if (this.way > 0) return;
    this.clear();
    this.settle();
    this.line = Object.assign(document.createElement('div'), { className: `seam seam--${a.dataset.cross} is-out`, ariaHidden: 'true' });
    this.line.append(document.createElement('i'));
    this.line.style.opacity = 0;
    main.append(this.line);
    this.measure();
    main.classList.add('is-leaving');
    this.day = ['air', 'ipad-mini'].includes(a.dataset.cross);   // 밝은 방에서 밝은 방으로 건너갑니다
    this.href = a.href;
    this.way = 1;
    this.stage.wake();
    this._late = setTimeout(() => this.jump(), this.go * 1000 + 700);   // 탭이 가려져 그림이 멈춰도 건너가기는 합니다
  }
  jump() {
    clearTimeout(this._late);
    if (!this.href) return;
    location.href = this.href;
    this.href = '';
    this._late = setTimeout(() => this.back(), 9000);                    // 끝내 못 건너갔으면 제자리로 돌아옵니다
  }
  back() {
    clearTimeout(this._late);
    this.href = '';
    if (!this.out) return;
    this.way = -1;
    main.classList.remove('is-leaving');
    this.stage.wake();
  }
  clear() {
    this.way = 0;
    main.querySelector('.seam.is-out')?.remove();
    if (this.in === 1) this.line = null;
  }
}

/** 다음 페이지가 맨 먼저 찾는 파일들을 받아 둡니다. 목록은 그 페이지의 머리글에서 읽습니다 */
export async function ahead(href) {
  if (navigator.connection?.saveData) return;
  try {
    const doc = new DOMParser().parseFromString(await (await fetch(href)).text(), 'text/html');
    for (const n of doc.querySelectorAll('link[rel="preload"], link[rel="stylesheet"], script[src]')) {
      const url = new URL(n.getAttribute('href') || n.getAttribute('src'), href);
      if (url.origin === location.origin) fetch(url, { priority: 'low' }).catch(() => {});
    }
  } catch { /* 못 받아도 건너가는 데에는 지장이 없습니다 */ }
}
