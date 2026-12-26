/* =====================================================================
   기기 뒤에 크게 선 글자.

     const letters = new Letters(h1);
     letters.typed                      이름을 다 친 때 (Promise)
     letters.stamp(0);                  휴대폰이 내려앉을 때마다 두 자씩 제 크기로 조판합니다
     const i = letters.word('iPad');    같은 자리에 설 다른 낱말을 더합니다. 0번은 이름입니다
     letters.type(i, 2.4);              앞에서부터 몇 자까지 보일지. 스크롤이 정하므로 거꾸로 올리면 한 자씩 지워집니다
     letters.step(dt);
   ===================================================================== */
import { Spring, reduced } from './stage.js';

const span = (text) => Object.assign(document.createElement('span'), { className: 'key', textContent: text });
export class Letters {
  constructor(name) {
    this.name = name;
    this.keys = [...name.querySelectorAll('.key:not(.key--start)')];
    this.typed = Promise.all((name.getAnimations ? name.getAnimations({ subtree: true }) : []).filter((a) => a.animationName === 'strike').map((a) => a.finished)).catch(() => {});
    this.types = null;
    this.words = [this.entry(name, this.keys)];
    this.index = { [name.getAttribute('aria-label')]: 0 };       // 낱말 → 번호. 같은 낱말은 다시 만들지 않습니다
  }

  /* ---------- 이름 조판 ----------
     작게 찍힌 글자를 제자리로 보냅니다. 여덟 글자를 두 자씩, 휴대폰 네 대가 내려앉는 박자에 맞춥니다.
     아직 차례가 안 온 글자는 작은 채로 뒤에 바짝 따라붙습니다 */
  stamp(pair) {
    const { name, keys } = this;
    if (reduced()) { name.classList.add('is-set'); return; }
    if (!this.types) {
      if (name.classList.contains('is-set')) return;
      const from = keys.map((k) => k.getBoundingClientRect());
      name.classList.add('is-set');
      this.types = keys.map((el, i) => {
        const [a, b] = [from[i], el.getBoundingClientRect()];
        const t = { el, a, b, x: new Spring(0, 400, 21), y: new Spring(0, 400, 21), s: new Spring(1, 400, 21) };
        t.x.jump(t.dx = a.x + a.width / 2 - b.x - b.width / 2);
        t.y.jump(a.y + a.height / 2 - b.y - b.height / 2);
        t.s.jump(a.width / b.width || 1);
        return t;
      });
      this.step(0); // 큰 자리로 옮긴 그 순간에도 작은 모습 그대로 보이게 합니다
    }
    const { types } = this;
    const last = pair * 2 + 1;
    types.forEach((t, i) => {
      if (i <= last) { t.x.to = t.y.to = 0; t.s.to = 1; return; }
      const head = types[last];
      if (Math.abs(t.b.y - head.b.y) < 4) t.x.to = t.dx + head.b.right + (types[last + 1].a.x - head.a.right) - types[last + 1].a.x;
    });
  }
  step(dt) {
    const { types } = this;
    if (!types) return;
    for (const t of types) t.el.style.transform = `translate(${t.x.step(dt).toFixed(2)}px, ${t.y.step(dt).toFixed(2)}px) scale(${t.s.step(dt).toFixed(4)})`;
    if (types.every((t) => t.s.to === 1 && t.x.still && t.y.still && t.s.still)) { for (const t of types) t.el.style.transform = ''; this.types = null; }
  }

  /* ---------- 스크롤로 치고 지우는 낱말 ---------- */
  entry(el, keys) { return { el, keys, n: keys.length, caret: null, on: true }; }
  word(text) {
    if (text in this.index) return this.index[text];
    const el = Object.assign(document.createElement('p'), { className: 'home__name is-set' });
    el.setAttribute('aria-hidden', 'true');
    el.style.setProperty('--len', text.length);
    const keys = [...text].map(span);
    el.append(...keys);
    this.name.parentElement.append(el);
    this.words.push(this.entry(el, keys));
    const i = this.index[text] = this.words.length - 1;
    this.type(i, 0);
    return i;
  }
  type(i, count) {
    const w = this.words[i];
    const all = w.keys.length;
    const n = Math.max(0, Math.min(all, Math.floor(count + 1e-4)));
    const busy = count > 0.02 && count < all;                 // 치는 동안에만 커서가 보입니다
    if (n === w.n && busy === w.busy) return;
    if (n !== w.n) for (let k = 0; k < all; k++) w.keys[k].style.visibility = k < n ? '' : 'hidden';
    w.n = n;
    w.busy = busy;
    if (busy && !w.caret) w.el.append(w.caret = Object.assign(document.createElement('i'), { className: 'caret' }));
    if (!w.caret) return;
    w.caret.hidden = !busy;
    if (busy) { const k = w.keys[Math.max(0, n - 1)]; w.caret.style.left = `${k.offsetLeft + (n ? k.offsetWidth : 0)}px`; }
  }
}
