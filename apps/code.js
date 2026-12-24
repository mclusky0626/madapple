/* =====================================================================
   Xcode: 값이 곧 손잡이인 코드. 숫자를 밀거나 고쳐 치면 on(이름, 값)을 부르고,
   맥이 다른 까닭으로 움직이면 set(이름, 값)으로 글자가 따라 바뀝니다. 글자는 발표용 테마의 크기입니다.

     const code = new Code(el, { on: (name, value) => … });
     code.set('lid', 108);
   ===================================================================== */
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const NUM = { lid: [0, 130, 0.42, '덮개 각도'], turn: [-180, 180, 0.6, '도는 각도'], apart: [0, 100, 0.4, '벌어진 정도'] };

const num = (k) => `<span class="cd__num" role="slider" tabindex="0" data-num="${k}" aria-label="${NUM[k][3]}" aria-valuemin="${NUM[k][0]}" aria-valuemax="${NUM[k][1]}"></span>`;
const flip = (k, name) => `<button class="cd__flip" type="button" data-flip="${k}" aria-label="${name}"></button>`;
const LINES = [
  '<b>import</b> { <u>MacBook</u> } <b>from</b> <s>"madapple"</s>;',
  '',
  '<b>const</b> mac = <b>new</b> <u>MacBook</u>(<s>"Pro 14"</s>);',
  '',
  `mac.<i>lid</i> = ${num('lid')};<em>// 닫을수록 밤</em>`,
  `mac.<i>turn</i> = ${num('turn')};<em>// 책상째 돌리기</em>`,
  `mac.<i>apart</i> = ${num('apart')};<em>// 여덟 겹으로 벌리기</em>`,
  `mac.<i>color</i> = ${flip('color', '색')};<em>// 누른 자리부터 번짐</em>`,
  `mac.<i>gravity</i> = ${flip('gravity', '중력')};<em>// 창에도 무게를</em>`,
  '',
  `mac.${flip('play', '노래')};<em>// 노래까지 한 줄</em>`,
];

export class Code {
  constructor(el, { on }) {
    this.on = on;
    this.v = {};
    el.classList.add('cd');
    el.innerHTML = `<header class="cd__top" data-grab><span class="cd__run"><button type="button" data-flip="play" data-run aria-label="실행"></button></span><p class="cd__name">macbook<em>main</em></p><p class="cd__scheme">macbook<i></i>MacBook Pro 14</p></header>
      <p class="cd__path"><b>JS</b>macbook<i></i>madapple<i></i>macbook.js</p>
      <ol class="cd__text">${LINES.map((l) => `<li>${l}</li>`).join('')}</ol>`;
    this.el = el;
    this.run = el.querySelector('[data-run]');
    const mark = (e) => { const li = e.target.closest && e.target.closest('li'); if (li) el.querySelectorAll('li').forEach((n) => n.classList.toggle('is-at', n === li)); };
    el.addEventListener('pointerdown', mark);
    el.addEventListener('focusin', mark);
    this.at = {};
    el.querySelectorAll('.cd__text :is([data-num], [data-flip])').forEach((n) => { this.at[n.dataset.num || n.dataset.flip] = n; });
    for (const k of Object.keys(NUM)) this.scrub(this.at[k], k);
    el.addEventListener('click', (e) => { const b = e.target.closest('[data-flip]'); if (b) on(b.dataset.flip, null, e); });
    this.set('color', 'silver');
    this.set('gravity', false);
    this.set('play', false);
  }
  set(k, v) {
    if (NUM[k]) v = Math.round(v);
    if (this.v[k] === v || this._typing === k) return;
    this.v[k] = v;
    const n = this.at[k];
    n.textContent = { color: `"${v}"`, gravity: String(v), play: v ? 'pause()' : 'play("Idol")' }[k] || String(v).replace('-', '−');
    if (NUM[k]) n.setAttribute('aria-valuenow', v);
    n.classList.toggle('is-on', v === true);
    if (k === 'play') { this.run.innerHTML = `<svg viewBox="0 0 14 14" aria-hidden="true"><path d="${v ? 'M3 2.5h8a.5.5 0 0 1 .5.5v8a.5.5 0 0 1-.5.5H3a.5.5 0 0 1-.5-.5V3a.5.5 0 0 1 .5-.5z' : 'M3 1.7v10.6a.8.8 0 0 0 1.2.7l8.6-5.3a.8.8 0 0 0 0-1.4L4.2 1a.8.8 0 0 0-1.2.7z'}"/></svg>`; this.run.setAttribute('aria-label', v ? '중지' : '실행'); }
  }
  /** 메뉴 막대에서 */
  act(name, v) { if (name === 'run') this.on('play'); if (name === 'jump') this.at[v].focus({ preventScroll: true }); }
  scrub(n, k) {
    const [min, max, rate] = NUM[k];
    const give = (v) => { v = clamp(v, min, max); this.set(k, v); this.on(k, v); };
    let hand = null;
    n.addEventListener('pointerdown', (e) => {
      if (e.button) return;
      n.focus({ preventScroll: true });
      hand = { x: e.clientX, v: this.v[k] };
      try { n.setPointerCapture(e.pointerId); } catch (_) { /* 합성 이벤트 */ }
      this.el.classList.add('is-scrub');
      e.preventDefault();
    });
    n.addEventListener('pointermove', (e) => { if (hand) give(hand.v + (e.clientX - hand.x) * rate); });
    const up = () => { hand = null; this.el.classList.remove('is-scrub'); };
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) n.addEventListener(t, up);
    // 화살표로 밀고, 숫자를 쳐서 고칩니다
    let typed = '';
    const commit = () => { if (this._typing !== k) return; this._typing = ''; const v = parseInt(typed, 10); typed = ''; this.v[k] = null; if (Number.isFinite(v)) give(v); else this.on(k, null); };
    n.addEventListener('keydown', (e) => {
      const d = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1, PageUp: 10, PageDown: -10 }[e.key];
      if (d) { commit(); give(this.v[k] + d * (e.shiftKey ? 10 : 2)); } else if (e.key === 'Home' || e.key === 'End') give(e.key === 'Home' ? min : max);
      else if (/^[\d-]$/.test(e.key) && !e.metaKey && !e.ctrlKey) { typed = this._typing === k ? (typed + e.key).slice(0, 4) : e.key; this._typing = k; n.textContent = typed.replace('-', '−'); } else if (e.key === 'Backspace' && this._typing === k) { typed = typed.slice(0, -1); n.textContent = typed.replace('-', '−') || ' '; } else if (e.key === 'Enter') commit(); else return;
      e.preventDefault();
      e.stopPropagation();
    });
    n.addEventListener('blur', commit);
  }
}
