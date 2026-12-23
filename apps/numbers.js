/* =====================================================================
   아이패드 Numbers. 보내 준 영상의 화면을 재어 옮기고, 실제로 셈이 되는 표를 넣었습니다.

     app.key({ code, shift, meta })   자판 하나를 누릅니다. 3D 자판과 진짜 자판이 함께 씁니다
     app.bars                         막대그래프의 막대들. 무대가 이 값을 받아 3D로 세웁니다
     'num-change' 이벤트               값이나 그래프가 바뀔 때마다
   ===================================================================== */
import { Hangul, jamo } from './hangul.js';
import { evaluate, number, show, letters } from './formula.js';

const L = (d, more = '', w = 2) => `<svg viewBox="0 0 28 28" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/>${more}</svg>`;
const I = {
  back: L('M17 5.5L8.5 14l8.5 8.5', '', 2.4),
  down: L('M9 12l5 4.6 5-4.6', '', 2),
  art: L('M16.5 4.5H6A3 3 0 0 0 3 7.5v11a3 3 0 0 0 3 3h14.5a3 3 0 0 0 3-3V13M4 18.5l5-5.2 4 4.2 3.5-3.2 6 5.7', '<path d="M22.5 1.5l1 3 3 1-3 1-1 3-1-3-3-1 3-1z" fill="currentColor" stroke="none"/><circle cx="8.5" cy="9.5" r="1.3" fill="currentColor" stroke="none"/>', 1.9),
  dots: `<svg viewBox="0 0 28 28" fill="currentColor" aria-hidden="true">${[0, 1, 2, 3, 4].flatMap((y) => [0, 1, 2, 3, 4].map((x) => (y === 0 && x > 1 ? '' : `<circle cx="${6 + x * 4}" cy="${6 + y * 4}" r="${x > y + 1 ? 0.6 : 0.95}"/>`))).join('')}</svg>`,
  table: L('M5.5 5h17A2.5 2.5 0 0 1 25 7.5v13a2.5 2.5 0 0 1-2.5 2.5h-17A2.5 2.5 0 0 1 3 20.5v-13A2.5 2.5 0 0 1 5.5 5zM3 11.2h22M3 17h22M10.5 11.2V23M17.7 5v18', '', 1.9),
  chart: L('M14 14V4.2a9.8 9.8 0 1 1-6.9 16.7z', '<path d="M14 14L4.3 12.5a9.8 9.8 0 0 1 9.7-8.3M14 14l-6.9 6.9a9.8 9.8 0 0 1-2.8-8.4"/>', 1.9),
  shape: L('M10.5 20.5V12a2.5 2.5 0 0 1 2.5-2.5h9.5A2.5 2.5 0 0 1 25 12v9.5a2.5 2.5 0 0 1-2.5 2.5H13a2.5 2.5 0 0 1-2.5-2.5z', '<path d="M7.5 18.3a7.7 7.7 0 1 1 10.9-9.2"/>', 1.9),
  clip: L('M22.5 12.5l-9.3 9.4a5.6 5.6 0 0 1-8-7.9l9.7-9.8a3.8 3.8 0 0 1 5.4 5.3l-9.4 9.5a1.9 1.9 0 0 1-2.7-2.7l8.2-8.3', '', 1.9),
  board: L('M7.5 9h13A2.5 2.5 0 0 1 23 11.5v11a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 5 22.5v-11A2.5 2.5 0 0 1 7.5 9zM7.5 5.5h13M9.5 2h9', '', 1.9),
  brush: L('M24 4c-1.2-1.2-2.7-.9-3.8.3l-6 7-2-1.5-2.7 3.6 7.2 5.6 2.8-3.6-1.8-1.5L24 7.9c1-1.2 1.1-2.8 0-3.9zM9.5 13.4C6.5 17.5 4 18 3 18c1.5 4 5.5 6.7 9.5 6.5 1.7-1.3 3-3 4.2-5.5', '', 1.9),
  lines: L('M4 8h20M6.5 14h15M9 20h10', '', 2.1),
  undo: L('M8.5 5L4 10l4.5 5M4.3 10H17a6.5 6.5 0 0 1 0 13h-3', '', 2.1),
  share: L('M14 17V3.5M9.5 7.5L14 3l4.5 4.5M9 11.5H8A2.5 2.5 0 0 0 5.5 14v8.5A2.5 2.5 0 0 0 8 25h12a2.5 2.5 0 0 0 2.5-2.5V14a2.5 2.5 0 0 0-2.5-2.5h-1', '', 1.9),
  more: '<svg viewBox="0 0 28 28" fill="currentColor" aria-hidden="true"><circle cx="6" cy="14" r="2"/><circle cx="14" cy="14" r="2"/><circle cx="22" cy="14" r="2"/></svg>',
  plus: L('M14 5v18M5 14h18', '', 1.8),
  bolt: '<svg viewBox="0 0 28 28" fill="currentColor" aria-hidden="true"><path d="M17.5 1.5L6 16h7l-3 10.5L21.5 12h-7z"/></svg>',
  eq: L('M9.5 11.7h9M9.5 16.3h9', '<circle cx="14" cy="14" r="10.5"/>', 2),
};
const FILL = ['', '#fff3b0', '#ffd6d0', '#cdeffd', '#d3f5d6', '#e6dcfb'];
const STYLE = [['회색', '#b5b7b6', '#d6d6d6', '#000'], ['초록', '#0db14b', '#d9f3e2', '#fff'], ['파랑', '#1677d2', '#d8eafb', '#fff'], ['주황', '#f08a24', '#fdeadb', '#fff'], ['검정', '#2b2b2e', '#e4e4e6', '#fff']];
const SAMPLES = [
  ['하루에 마신 커피', '잔', [3, 2, 4, 3, 5, 1, 2]],
  ['걸은 거리', 'km', [2.1, 3.4, 1.8, 4.6, 2.7, 6.2, 5.3]],
  ['잠든 시간', '시간', [6.5, 6, 5.5, 6, 5, 9, 8.5]],
];
const DAYS = [...'월화수목금토일'];
const SHAPES = {
  circle: '<circle cx="50" cy="50" r="50"/>', square: '<rect width="100" height="100" rx="14"/>', heart: '<path d="M50 94C20 70 3 52 3 31 3 16 14 6 27 6c9 0 18 5 23 14C55 11 64 6 73 6c13 0 24 10 24 25 0 21-17 39-47 63z"/>',
  star: '<path d="M50 3l14.5 30.5L98 38 73.5 61 80 95 50 78 20 95l6.5-34L2 38l33.5-4.5z"/>', drop: '<path d="M50 2c18 26 33 42 33 62a33 33 0 0 1-66 0C17 44 32 28 50 2z"/>', bolt: '<path d="M60 0L12 58h32L34 100l54-60H54z"/>',
};
const COLORS = ['#0db14b', '#0a84ff', '#ff9f0a', '#ff375f', '#8e5cf7', '#1d1d1f'];
const ALIGN = ['left', 'center', 'right'];
const esc = (v) => String(v ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const nice = (x) => { const k = 10 ** Math.floor(Math.log10(x)); return [1, 2, 2.5, 5, 10].find((m) => m * k >= x * 0.999) * k; };

const coffee = (typed) => {
  const s = { name: '커피', table: '하루 커피', cols: 2, rows: 9, cw: 104, z: 1.8, x: 64, y: 252, style: 0, head: SAMPLES[0][0], cells: { '0,0': { t: '요일' }, '0,1': { t: '잔' }, '8,0': { t: '평균' }, '8,1': { t: '=AVERAGE(B2:B8)' } }, objs: [], chart: { kind: 'bar', x: 474, y: 176, w: 850, h: 786, r1: 1, r2: 7, c1: 0 } };
  if (typed) SAMPLES[0][2].forEach((v, i) => { s.cells[`${i + 1},0`] = { t: DAYS[i] }; s.cells[`${i + 1},1`] = { t: String(v) }; });
  return s;
};
const blank = (n) => ({ name: `시트 ${n}`, table: '표 1', cols: 7, rows: 22, cw: 127.4, z: 1, x: 40, y: 219, style: 0, cells: {}, objs: [], chart: null });

export class Numbers {
  constructor(el, pad) {
    Object.assign(this, { el, pad, ink: 'dark', sheets: [coffee(false), blank(1)], n: 0, lang: 'ko', ime: new Hangul(), edit: null, past: [], future: [], sel: { r: 1, c: 0, r2: 1, c2: 0 }, from: 0, obj: -1 });
    el.classList.add('num');
    const b = (a, name, svg, x, cls = '', more = '') => `<button type="button" class="num__b ${cls}" style="left:${x}px" data-act="${a}" aria-label="${name}"${more}>${svg}</button>`;
    el.innerHTML = `
      <div class="num__sheet"><div class="tb"></div><figure class="ch"></figure><div class="ob"></div></div>
      <div class="num__top">
        <button class="num__cap num__back" type="button" data-act="back" aria-label="홈 화면으로">${I.back}</button>
        <button class="num__title" type="button" data-act="title" aria-haspopup="menu"><b>빈 페이지</b><i>${I.down}</i></button>
        <div class="num__cap" style="left:515px;width:112px">${b('art', '그림 넣기', I.art, 28, 'is-violet')}${b('dots', '', I.dots, 85, '', ' disabled')}</div>
        <div class="num__cap" style="left:636px;width:224px">${b('table', '표 스타일', I.table, 27)}${b('chart', '차트', I.chart, 85)}${b('shape', '도형', I.shape, 143)}${b('clip', '내 사진 넣기', I.clip, 200)}</div>
        <div class="num__cap" style="left:1036px;width:163px">${b('board', '견본 자료', I.board, 24, 'is-violet')}${b('brush', '포맷', I.brush, 80)}${b('lines', '정렬', I.lines, 137)}</div>
        <div class="num__cap" style="left:1209px;width:157px">${b('undo', '실행 취소', I.undo, 25)}${b('share', 'CSV로 내려받기', I.share, 80)}${b('more', '더 보기', I.more, 134)}</div>
        <div class="num__tabs"></div>
      </div>
      <div class="num__pill"><button type="button" data-act="lang" aria-label="한글과 영문 바꾸기"><kbd></kbd></button><i></i><button type="button" data-act="eq" aria-label="수식 쓰기">${I.eq}</button><button type="button" data-act="cell" aria-haspopup="menu">${I.bolt}셀</button></div>
      <div class="num__lang" aria-hidden="true"><span>한</span><span>A</span></div>
      <div class="num__pop pad__glass" role="menu" hidden></div>
      <input type="file" accept="image/*" hidden>
      <p class="num__say" aria-live="polite"></p>`;
    const q = (s) => el.querySelector(s);
    Object.assign(this, { sheet: q('.num__sheet'), tb: q('.tb'), ch: q('.ch'), ob: q('.ob'), pop: q('.num__pop'), tabs: q('.num__tabs'), file: q('input') });
    this.bind();
    this.build();
    this.setLang('ko', true);
  }

  /* ---------- 값 ---------- */
  get s() { return this.sheets[this.n]; }
  raw(r, c) { if (this.edit && this.edit.r === r && this.edit.c === c) return this.editText; const x = this.s.cells[`${r},${c}`]; return x ? x.t || '' : ''; }
  get editText() { return this.edit.t + this.ime.text; }
  val(r, c, path = []) {
    const t = this.raw(r, c);
    if (t[0] !== '=') { const n = number(t); return n === null ? t : n; }
    const id = `${r},${c}`;
    if (path.includes(id)) throw Error('순환');
    return evaluate(t.slice(1), (y, x) => this.val(y, x, [...path, id]));
  }
  look(r, c) { try { return this.val(r, c); } catch (e) { return new Error(e.message); } }
  snap() { this.past.push(JSON.stringify([this.n, this.sheets])); if (this.past.length > 80) this.past.shift(); this.future = []; }
  put(r, c, p) { const k = `${r},${c}`; const x = { ...this.s.cells[k], ...p }; if (!x.t) delete x.t; if (Object.values(x).some((v) => v)) this.s.cells[k] = x; else delete this.s.cells[k]; }
  travel(a, b) { this.cancel(); if (!a.length) return; b.push(JSON.stringify([this.n, this.sheets])); [this.n, this.sheets] = JSON.parse(a.pop()); this.build(); }

  /* ---------- 그리기 ---------- */
  build() {
    const s = this.s;
    const st = STYLE[s.style];
    this.sel.r = clamp(this.sel.r, 0, s.rows - 1); this.sel.r2 = clamp(this.sel.r2, 0, s.rows - 1); this.sel.c = clamp(this.sel.c, 0, s.cols - 1); this.sel.c2 = clamp(this.sel.c2, 0, s.cols - 1);
    this.tb.style.cssText = `left:${s.x}px;top:${s.y - 141}px;--z:${s.z};--cw:${s.cw * s.z}px;--rh:${26.15 * s.z}px;--cols:${s.cols};--rows:${s.rows};--h:${st[1]};--s:${st[2]};--ht:${st[3]}`;
    const cells = [];
    for (let r = 0; r < s.rows; r++) cells.push(`<div role="row">${Array.from({ length: s.cols }, (_, c) => `<div role="gridcell" class="c${r ? '' : ' c--h'}${c ? '' : ' c--s'}" id="c${r}-${c}"></div>`).join('')}</div>`);
    this.tb.innerHTML = `
      <div class="tb__cols">${Array.from({ length: s.cols }, (_, c) => `<button type="button" data-col="${c}" tabindex="-1">${letters(c)}</button>`).join('')}</div>
      <div class="tb__rows">${Array.from({ length: s.rows }, (_, r) => `<button type="button" data-row="${r}" tabindex="-1">${r + 1}</button>`).join('')}</div>
      <button class="tb__all" type="button" data-act="all" aria-label="표 전체 선택"></button><button class="tb__addc" type="button" data-act="addc" aria-label="열 추가">||</button><button class="tb__addr" type="button" data-act="addr" aria-label="행 추가">=</button>
      <p class="tb__name">${esc(s.table)}</p>
      <div class="tb__grid" role="grid" tabindex="0" aria-label="${esc(s.table)}">${cells.join('')}</div>
      <div class="tb__sel"><i></i><i></i></div>`;
    this.grid = [...this.tb.querySelectorAll('.c')];
    this.tabs.innerHTML = `<button class="num__add" type="button" data-act="add" aria-label="시트 추가">${I.plus}</button>${this.sheets.map((x, i) => `<button class="num__tab" type="button" data-sheet="${i}"${i === this.n ? ' aria-current="page"' : ''}>${esc(x.name)}</button>`).join('')}`;
    this.objects();
    this._chart = '';
    this.paint();
  }
  paint() {
    const s = this.s;
    this.grid.forEach((n, i) => {
      const r = Math.floor(i / s.cols);
      const c = i % s.cols;
      const x = s.cells[`${r},${c}`] || {};
      const on = this.edit && this.edit.r === r && this.edit.c === c;
      const v = on ? null : this.look(r, c);
      const html = on ? `<span>${esc(this.edit.t)}<u>${esc(this.ime.text)}</u></span><b class="caret"></b>` : v instanceof Error ? (v.message === '빈 범위' ? '' : '<em>⚠ 식 오류</em>') : `<span>${esc(show(v))}</span>`;
      const key = html + JSON.stringify(x) + typeof v;
      if (n.__k === key) return;
      n.__k = key;
      n.innerHTML = html;
      n.style.cssText = `${x.f ? `background:${FILL[x.f]};` : ''}${x.b ? 'font-weight:700;' : ''}justify-content:${on ? 'flex-start' : { left: 'flex-start', center: 'center', right: 'flex-end' }[x.a || (typeof v === 'number' ? 'right' : 'left')]}`;
    });
    this.mark();
    this.chart();
    this.el.querySelector('[data-act="undo"]').disabled = !this.past.length && !this.edit;
    this.el.dispatchEvent(new CustomEvent('num-change', { bubbles: true }));
  }
  get box() { const a = this.sel; return { r1: Math.min(a.r, a.r2), r2: Math.max(a.r, a.r2), c1: Math.min(a.c, a.c2), c2: Math.max(a.c, a.c2) }; }
  mark() {
    const b = this.box;
    const d = this.tb.querySelector('.tb__sel');
    d.style.cssText = `left:calc(var(--cw) * ${b.c1});top:calc(var(--rh) * ${b.r1});width:calc(var(--cw) * ${b.c2 - b.c1 + 1});height:calc(var(--rh) * ${b.r2 - b.r1 + 1})`;
    d.classList.toggle('is-range', b.r1 !== b.r2 || b.c1 !== b.c2);
    this.tb.querySelectorAll('[data-col]').forEach((n, i) => n.classList.toggle('is-on', i >= b.c1 && i <= b.c2));
    this.tb.querySelectorAll('[data-row]').forEach((n, i) => n.classList.toggle('is-on', i >= b.r1 && i <= b.r2));
    this.tb.querySelector('.tb__grid').setAttribute('aria-activedescendant', `c${this.sel.r}-${this.sel.c}`);
  }

  /* ---------- 그래프 ---------- */
  data() {
    const g = this.s.chart;
    if (!g) return null;
    const pick = (r, c) => { const v = this.look(r, c); return v instanceof Error ? '' : v; };
    const out = [];
    for (let r = g.r1; r <= Math.min(g.r2, this.s.rows - 1); r++) { const v = pick(r, g.c1 + 1); out.push({ r, name: String(show(pick(r, g.c1))), v: typeof v === 'number' ? v : 0, none: typeof v !== 'number' }); }
    const top = out.map((d) => d.v).sort((a, b) => b - a);
    // 하나만 유난히 크면 축을 늘리지 않고 그 막대를 그래프 밖으로 내보냅니다
    const x = Math.max(top[1] || 0, Math.min(top[0] || 0, (top[1] || 0) * 1.3), 1) * 1.04;
    const step = nice(x / 3.2);
    const max = Math.max(step * 2, Math.ceil(x / step) * step);
    return { g, out, step, max: Math.max(max, this._floor || 0) };
  }
  /** 그래프 안의 자리 (앱 좌표) */
  get plot() { const g = this.s.chart; const k = clamp(g.w / 850, 0.56, 1); return { k, x: g.x + 62 * k, y: g.y + 96 * k, w: g.w - 84 * k, h: g.h - 156 * k }; }
  /** 무대가 3D로 세울 막대들 */
  get bars() {
    const d = this.data();
    if (!d || d.g.kind !== 'bar') return [];
    const p = this.plot;
    const w = p.w / d.out.length;
    return d.out.map((o, i) => {
      const f = Math.max(0, o.v) / d.max;
      return { r: o.r, x: p.x + w * (i + 0.5), w: Math.min(92 * p.k, w * 0.6), base: p.y + p.h, h: p.h * (f <= 1 ? f : 1 + 0.44 * Math.log(f)), v: o.v, none: o.none, name: o.name, on: this.box.r1 <= o.r && this.box.r2 >= o.r };
    });
  }
  chart() {
    const d = this.data();
    this.ch.hidden = !d;
    if (!d) return;
    const { g, out, max, step } = d;
    const p = this.plot;
    const [L0, T0] = [p.x - g.x, p.y - g.y];
    const shape = JSON.stringify([g, out.length, max, out.map((o) => o.name)]);
    if (shape !== this._chart) {
      const fresh = !this._chart || JSON.parse(this._chart)[0].kind !== g.kind;
      this._chart = shape;
      this.ch.style.cssText = `--k:${p.k};left:${g.x}px;top:${g.y - 141}px;width:${g.w}px;height:${g.h}px`;
      const w = p.w / out.length;
      const title = `<figcaption>${esc(this.title())}</figcaption>`;
      if (g.kind === 'pie') this.ch.innerHTML = `${title}<svg viewBox="0 0 ${g.w} ${g.h}"></svg>`;
      else {
        const grid = [];
        for (let v = 0; v <= max + 1e-9; v += step) grid.push(`<hr style="left:${L0}px;width:${p.w}px;top:${T0 + p.h * (1 - v / max)}px"><small style="left:0;width:${46 * p.k}px;top:${T0 + p.h * (1 - v / max)}px">${show(v)}</small>`);
        this.ch.innerHTML = `${title}${grid.join('')}${out.map((o, i) => `<b style="left:${L0 + w * i}px;width:${w}px;top:${T0 + p.h + 14 * p.k}px">${esc(o.name)}</b>`).join('')}${g.kind === 'bar' ? out.map(() => '<i></i>').join('') : `<svg viewBox="0 0 ${g.w} ${g.h}"></svg>`}`;
      }
      if (fresh) this.ch.classList.add('is-new');
      requestAnimationFrame(() => requestAnimationFrame(() => this.ch.classList.remove('is-new')));
    }
    if (g.kind === 'bar') this.ch.querySelectorAll('i').forEach((n, i) => { const b = this.bars[i]; n.style.cssText = `left:${b.x - b.w / 2 - g.x}px;width:${b.w}px;top:${b.base - g.y}px;height:${Math.min(b.h, p.h * 1.04)}px`; });
    const svg = this.ch.querySelector('svg');
    if (svg && g.kind === 'line') {
      const pt = out.map((o, i) => [L0 + (p.w / out.length) * (i + 0.5), T0 + p.h * (1 - Math.min(1.04, o.v / max))]);
      svg.innerHTML = `<polyline points="${pt.map((q) => q.join()).join(' ')}" fill="none" stroke="#0db14b" stroke-width="${6 * p.k}" stroke-linejoin="round" stroke-linecap="round"/>${pt.map((q) => `<circle cx="${q[0]}" cy="${q[1]}" r="${10 * p.k}" fill="#fff" stroke="#0db14b" stroke-width="${6 * p.k}"/>`).join('')}`;
    }
    if (svg && g.kind === 'pie') {
      const sum = out.reduce((a, o) => a + Math.max(0, o.v), 0) || 1;
      const [cx, cy, R] = [g.w / 2, g.h / 2 + 34 * p.k, Math.min(g.w, g.h) / 2 - 74 * p.k];
      let a = -Math.PI / 2;
      svg.innerHTML = out.map((o, i) => {
        const t = (Math.max(0, o.v) / sum) * Math.PI * 2;
        const m = a + t / 2;
        const at = (k, r = R) => `${cx + Math.cos(k) * r} ${cy + Math.sin(k) * r}`;
        const path = t > 6.28 ? `<circle cx="${cx}" cy="${cy}" r="${R}" fill="hsl(${152 - i * 2} ${76 - i * 3}% ${28 + i * 6}%)"/>` : `<path d="M${cx} ${cy}L${at(a)}A${R} ${R} 0 ${t > Math.PI ? 1 : 0} 1 ${at(a + t)}Z" fill="hsl(${152 - i * 2} ${76 - i * 3}% ${28 + i * 6}%)" stroke="#fff" stroke-width="4"/>`;
        a += t;
        const l = at(m, R * 0.68).split(' ');
        return path + (t > 0.18 ? `<text x="${l[0]}" y="${l[1]}">${esc(o.name)}</text>` : '');
      }).join('');
    }
  }
  title() { return this.s.head || this.raw(0, this.s.chart.c1 + 1) || this.s.table; }

  /* ---------- 그림과 도형 ---------- */
  objects() {
    this.ob.innerHTML = this.s.objs.map((o, i) => `<div class="o${i === this.obj ? ' is-on' : ''}" data-obj="${i}" style="left:${o.x}px;top:${o.y - 141}px;width:${o.w}px;height:${o.h}px">${o.src ? `<img src="${esc(o.src)}" alt="" draggable="false">` : `<svg viewBox="0 0 100 100" preserveAspectRatio="none" fill="${o.fill}">${SHAPES[o.s]}</svg>`}<button type="button" data-del="${i}" aria-label="지우기">${I.plus}</button></div>`).join('');
  }
  drop(o) {
    this.commit();
    this.snap();
    const k = this.s.objs.length;
    const free = this.s.chart ? [90 + (k % 3) * 44, 730 + (k % 3) * 24] : [1010 + (k % 3) * 40, 230 + (k % 5) * 110];
    this.s.objs.push({ x: free[0], y: free[1], w: 210, h: 210, ...o });
    this.obj = this.s.objs.length - 1;
    this.objects();
    this.paint();
  }

  /* ---------- 고치기 ---------- */
  begin(t = '') { this.edit = { r: this.sel.r, c: this.sel.c, t }; this.sel.r2 = this.sel.r; this.sel.c2 = this.sel.c; this.obj = -1; }
  commit() {
    if (!this.edit) return;
    const { r, c } = this.edit;
    const t = (this.edit.t + this.ime.flush()).trim();
    this.edit = null;
    const was = (this.s.cells[`${r},${c}`] || {}).t || '';
    if (t !== was) { this.snap(); this.put(r, c, { t }); }
    this.el.querySelector('.num__say').textContent = t ? `${letters(c)}${r + 1} ${t}` : '';
  }
  cancel() { if (!this.edit) return; this.ime.flush(); this.edit = null; }
  write(s) { if (!this.edit) this.begin(); this.edit.t += this.ime.flush() + s; this.paint(); }
  erase() { if (this.obj >= 0) { this.remove(this.obj); return; } this.snap(); const b = this.box; for (let r = b.r1; r <= b.r2; r++) for (let c = b.c1; c <= b.c2; c++) this.put(r, c, { t: '' }); this.paint(); }
  remove(i) { this.snap(); this.s.objs.splice(i, 1); this.obj = -1; this.objects(); this.paint(); }
  select(r, c, keep) {
    this.commit();
    const s = this.s;
    [r, c] = [clamp(r, 0, s.rows - 1), clamp(c, 0, s.cols - 1)];
    if (keep) { this.sel.r2 = r; this.sel.c2 = c; } else this.sel = { r, c, r2: r, c2: c };
    if (this.obj >= 0) { this.obj = -1; this.objects(); }
    this.paint();
  }
  move(dr, dc, keep) { const a = this.sel; if (keep) this.select(a.r2 + dr, a.c2 + dc, true); else { this.select(a.r + dr, a.c + dc); this.from = this.sel.c; } }
  setLang(v, quiet) {
    if (this.edit) { this.edit.t += this.ime.flush(); this.paint(); }
    this.lang = v;
    this.el.querySelector('.num__pill kbd').textContent = v === 'ko' ? '한' : 'A';
    const p = this.el.querySelector('.num__lang');
    p.dataset.lang = v;
    if (quiet) return;
    const s = this.s;
    p.style.left = `${clamp(s.x + this.sel.c * s.cw * s.z - 72, 8, 1250)}px`;
    p.style.top = `${s.y + (this.sel.r + 1) * 26.15 * s.z - 3 - this.sheet.scrollTop}px`;
    p.classList.add('is-on');
    clearTimeout(this._lang);
    this._lang = setTimeout(() => p.classList.remove('is-on'), 1300);
  }

  /** 자판 하나. 처리했으면 true */
  key({ code, shift, meta, caps }) {
    if (!this.pop.hidden) { this.pop.hidden = true; if (code === 'Escape') return true; }
    const a = this.sel;
    if (meta) {
      const f = {
        KeyZ: () => (shift ? this.travel(this.future, this.past) : this.edit ? (this.cancel(), this.paint()) : this.travel(this.past, this.future)),
        KeyA: () => this.act('all'), KeyB: () => this.format('b', this.s.cells[`${a.r},${a.c}`]?.b ? 0 : 1),
        KeyC: () => this.copy(), KeyX: () => { this.copy(); this.erase(); }, KeyV: () => this.paste(),
      }[code];
      if (f) f();
      return !!f;
    }
    const go = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[code];
    if (go) { this.move(go[0], go[1], shift); return true; }
    if (code === 'Tab') {
      const s = this.s;
      const c = a.c + (shift ? -1 : 1);
      const from = this.from;
      if (c >= s.cols) this.select(a.r + 1, 0); else if (c < 0) this.select(a.r - 1, s.cols - 1); else this.select(a.r, c);
      this.from = c >= s.cols ? 0 : from;
      return true;
    }
    if (code === 'Enter' || code === 'NumpadEnter') { const c = Math.min(this.from, a.c); this.select(a.r + (shift ? -1 : 1), c); return true; }
    if (code === 'Escape') { if (this.edit) { this.cancel(); this.paint(); return true; } return false; }
    if (code === 'Backspace' || code === 'Delete') {
      if (!this.edit) this.erase(); else { if (!this.ime.back()) this.edit.t = this.edit.t.slice(0, -1); this.paint(); }
      return true;
    }
    if (code === 'CapsLock' || code === 'Fn' || code === 'Lang1') { this.setLang(this.lang === 'ko' ? 'en' : 'ko'); return true; }
    if (/^Key[A-Z]$/.test(code) && this.lang === 'ko' && !(this.edit && this.edit.t[0] === '=')) {
      if (!this.edit) this.begin();
      this.edit.t += this.ime.add(jamo(code, shift));
      this.paint();
      return true;
    }
    const plain = { Minus: '-_', Equal: '=+', BracketLeft: '[{', BracketRight: ']}', Backslash: '₩|', Semicolon: ';:', Quote: '\'"', Backquote: '`~', Comma: ',<', Period: '.>', Slash: '/?', Space: '  ' }[code];
    const digit = /^(?:Digit|Numpad)(\d)$/.exec(code);
    const pad = { NumpadAdd: '+', NumpadSubtract: '-', NumpadMultiply: '*', NumpadDivide: '/', NumpadDecimal: '.', NumpadEqual: '=' }[code];
    const ch = /^Key[A-Z]$/.test(code) ? (shift !== !!caps || (this.edit && this.edit.t[0] === '=') ? code[3] : code[3].toLowerCase()) : digit ? (shift && code[0] === 'D' ? ')!@#$%^&*('[+digit[1]] : digit[1]) : plain ? plain[shift ? 1 : 0] : pad;
    if (!ch) return false;
    this.write(ch);
    return true;
  }
  copy() { const b = this.box; this.board = []; for (let r = b.r1; r <= b.r2; r++) { const row = []; for (let c = b.c1; c <= b.c2; c++) row.push({ ...(this.s.cells[`${r},${c}`] || { t: '' }) }); this.board.push(row); } }
  paste() { if (!this.board) return; this.commit(); this.snap(); const { r1, c1 } = this.box; this.board.forEach((row, i) => row.forEach((x, j) => { if (r1 + i < this.s.rows && c1 + j < this.s.cols) this.put(r1 + i, c1 + j, x); })); this.paint(); }
  format(k, v) { this.commit(); this.snap(); const b = this.box; for (let r = b.r1; r <= b.r2; r++) for (let c = b.c1; c <= b.c2; c++) this.put(r, c, { [k]: v }); this.paint(); }
  sort(d) {
    this.commit();
    const { c } = this.sel;
    const s = this.s;
    const rows = [];
    for (let r = 1; r < s.rows; r++) { const line = Array.from({ length: s.cols }, (_, x) => s.cells[`${r},${x}`]); if (line.some((x) => x && x.t && x.t[0] === '=')) break; rows.push([this.look(r, c), line]); }
    this.snap();
    const rank = (v) => (v === '' || v instanceof Error ? 2 : typeof v === 'number' ? 0 : 1);
    rows.sort(([a], [b]) => rank(a) - rank(b) || (rank(a) === 2 ? 0 : (typeof a === 'number' ? a - b : String(a).localeCompare(String(b), 'ko')) * d));
    rows.forEach(([, line], i) => line.forEach((x, k) => { if (x) s.cells[`${i + 1},${k}`] = x; else delete s.cells[`${i + 1},${k}`]; }));
    this.paint();
  }
  formula(fn) {
    this.commit();
    const b = this.box;
    let [r, c, r1, r2] = [this.sel.r, this.sel.c, 0, 0];
    if (b.r1 !== b.r2) { [r1, r2] = [b.r1, b.r2]; r = Math.min(this.s.rows - 1, b.r2 + 1); c = b.c1; } else { r2 = r - 1; r1 = r; while (r1 > 0 && typeof this.look(r1 - 1, c) === 'number') r1--; if (r1 > r2) { [r1, r2] = [Math.max(0, r - 1), Math.max(0, r - 1)]; } }
    this.snap();
    this.put(r, c, { t: `=${fn}(${letters(c)}${r1 + 1}:${letters(c)}${r2 + 1})` });
    this.sel = { r, c, r2: r, c2: c };
    this.paint();
  }
  sample(i) {
    this.cancel();
    this.snap();
    const [head, unit, v] = SAMPLES[i];
    this.n = 0;
    this.sheets[0] = { ...coffee(true), objs: this.sheets[0].objs, name: ['커피', '걷기', '잠'][i], table: ['하루 커피', '하루 걷기', '하루 잠'][i], head };
    this.s.cells['0,1'] = { t: unit };
    v.forEach((x, k) => { this.s.cells[`${k + 1},1`] = { t: String(x) }; });
    this.sel = { r: 5, c: 1, r2: 5, c2: 1 };
    this.build();
  }
  csv() {
    this.commit();
    const s = this.s;
    let last = 0;
    for (const k of Object.keys(s.cells)) last = Math.max(last, +k.split(',')[0]);
    const text = Array.from({ length: last + 1 }, (_, r) => Array.from({ length: s.cols }, (_, c) => { const v = this.look(r, c); const t = v instanceof Error ? '' : String(show(v)); return /[",\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; }).join(',')).join('\r\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['\ufeff' + text], { type: 'text/csv' }));
    a.download = `${s.name}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }

  /* ---------- 단추 ---------- */
  menu(html, x, y, w = 250) { const p = this.pop; p.innerHTML = html; p.hidden = false; p.style.cssText = `left:${clamp(x - w / 2, 12, 1364 - w)}px;top:${y > 600 ? 'auto' : y + 'px'};bottom:${y > 600 ? 1032 - y + 'px' : 'auto'};width:${w}px`; }
  act(a) {
    const row = (d, t, i = '') => `<button type="button" role="menuitem" data-do="${d}">${i}${t}</button>`;
    if (a === 'back') this.pad.home();
    if (a === 'title') this.menu(row('csv', 'CSV로 내려받기') + row('reset', '처음 상태로 되돌리기'), 128, 84);
    if (a === 'table') this.menu(`<p>표 스타일</p><div class="sw">${STYLE.map((s, i) => `<button type="button" data-do="style:${i}" aria-label="${s[0]}" style="--h:${s[1]};--s:${s[2]}"><i></i></button>`).join('')}</div>`, 663, 84, 300);
    if (a === 'chart') this.menu(['bar:막대', 'line:꺾은선', 'pie:원'].map((k) => { const [id, t] = k.split(':'); return row('chart:' + id, `${t} 그래프`); }).join('') + (this.s.chart ? row('chart:', '그래프 지우기') : ''), 721, 84);
    if (a === 'shape') this.menu(`<div class="sh">${Object.keys(SHAPES).map((k, i) => `<button type="button" data-do="shape:${k}" aria-label="도형 ${i + 1}"><svg viewBox="0 0 100 100" fill="${COLORS[i]}">${SHAPES[k]}</svg></button>`).join('')}</div>`, 779, 84, 270);
    if (a === 'art') { this._art = ((this._art ?? -1) + 1) % 4; this.drop({ src: `assets/iphone/wall-${['burgundy', 'glacier', 'silver', 'black'][this._art]}.webp`, w: 125, h: 271 }); }
    if (a === 'clip') this.file.click();
    if (a === 'board') this.menu(`<p>견본 자료</p>${SAMPLES.map((s, i) => row('sample:' + i, s[0])).join('')}`, 1060, 84);
    if (a === 'brush') this.menu(`<div class="ft"><button type="button" data-do="b" aria-label="굵게"><b>B</b></button>${ALIGN.map((k, i) => `<button type="button" data-do="a:${k}" aria-label="${['왼쪽', '가운데', '오른쪽'][i]} 정렬">${L(['M4 7h20M4 14h12M4 21h17', 'M4 7h20M8 14h12M5.5 21h17', 'M4 7h20M12 14h12M7 21h17'][i])}</button>`).join('')}</div><div class="fl">${FILL.map((c, i) => `<button type="button" data-do="f:${i}" aria-label="칸 색 ${i || '없음'}" style="background:${c || '#fff'}"></button>`).join('')}</div>`, 1116, 84, 290);
    if (a === 'lines') this.menu(row('sort:1', '작은 것부터 정렬') + row('sort:-1', '큰 것부터 정렬'), 1173, 84);
    if (a === 'undo') { if (this.edit) { this.cancel(); this.paint(); } else this.travel(this.past, this.future); }
    if (a === 'share') this.csv();
    if (a === 'more') this.menu(row('redo', '실행 복귀') + ['1', '1.4', '1.8'].map((z) => row('zoom:' + z, `표 크기 ${Math.round(z * 100)}%`)).join('') + row('wipe', '표 비우기'), 1343, 84);
    if (a === 'cell') this.menu(['SUM:합계', 'AVERAGE:평균', 'MAX:가장 큰 값', 'MIN:가장 작은 값', 'COUNT:개수'].map((k) => row('fn:' + k.split(':')[0], k.split(':')[1])).join('') + row('erase', '지우기'), 730, 952, 210);
    if (a === 'eq') { this.commit(); this.begin('='); this.paint(); }
    if (a === 'lang') this.setLang(this.lang === 'ko' ? 'en' : 'ko');
    if (a === 'all') { this.commit(); this.sel = { r: 0, c: 0, r2: this.s.rows - 1, c2: this.s.cols - 1 }; this.paint(); }
    if (a === 'addc' && this.s.cols < 12) { this.commit(); this.snap(); this.s.cols++; this.build(); }
    if (a === 'addr' && this.s.rows < 60) { this.commit(); this.snap(); this.s.rows++; this.build(); }
    if (a === 'add') { this.commit(); this.snap(); this.sheets.push(blank(this.sheets.length)); this.n = this.sheets.length - 1; this.sel = { r: 1, c: 1, r2: 1, c2: 1 }; this.build(); }
  }
  run(cmd) {
    const [k, v] = cmd.split(':');
    const mut = (f) => { this.commit(); this.snap(); f(); this.build(); };
    const s = this.s;
    const f = {
      csv: () => this.csv(), reset: () => { this.cancel(); this.snap(); this.sheets = [coffee(true), blank(1)]; this.n = 0; this.build(); }, style: () => mut(() => { s.style = +v; }),
      chart: () => mut(() => {
        if (!v) { s.chart = null; return; }
        if (s.chart) { s.chart.kind = v; return; }
        const b = this.box;
        const c1 = b.c2 > b.c1 ? b.c1 : Math.max(0, b.c1 - 1);
        let [r1, r2] = [b.r1, b.r2];
        if (r1 === r2) { r1 = 1; r2 = 1; while (r2 + 1 < s.rows && typeof this.look(r2 + 1, c1 + 1) === 'number') r2++; }
        s.chart = { kind: v, x: 962, y: 214, w: 396, h: 430, r1: Math.max(1, r1), r2, c1 };
      }),
      shape: () => { const i = Object.keys(SHAPES).indexOf(v); this.drop({ s: v, fill: COLORS[i], w: 150, h: 150 }); }, sample: () => this.sample(+v),
      b: () => this.format('b', s.cells[`${this.sel.r},${this.sel.c}`]?.b ? 0 : 1), a: () => this.format('a', v), f: () => this.format('f', +v),
      sort: () => this.sort(+v), redo: () => this.travel(this.future, this.past), zoom: () => mut(() => { s.z = +v; }), wipe: () => mut(() => { s.cells = {}; }), fn: () => this.formula(v), erase: () => { this.commit(); this.erase(); },
    }[k];
    if (f) f();
  }
  bind() {
    const { el } = this;
    el.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      const open = !this.pop.hidden;
      if (open && !e.target.closest('.num__pop')) this.pop.hidden = true;
      if (!b) return;
      const { act, sheet, col, row, del } = b.dataset;
      if (b.dataset.do) { this.pop.hidden = true; this.run(b.dataset.do); return; }
      if (act) { if (!(open && b.getAttribute('aria-haspopup') && this._last === act)) this.act(act); this._last = act; }
      if (sheet !== undefined && +sheet !== this.n) { this.commit(); this.n = +sheet; this.obj = -1; this.sel = { r: 1, c: 1, r2: 1, c2: 1 }; this.from = 1; this.build(); }
      if (col !== undefined) { this.commit(); this.sel = { r: 0, c: +col, r2: this.s.rows - 1, c2: +col }; this.paint(); }
      if (row !== undefined) { this.commit(); this.sel = { r: +row, c: 0, r2: +row, c2: this.s.cols - 1 }; this.paint(); }
      if (del !== undefined) this.remove(+del);
    });
    const at = (e) => { const s = this.s; const [x, y] = this.pad.local(e); return [Math.floor((y + this.sheet.scrollTop - s.y) / (26.15 * s.z)), Math.floor((x + this.sheet.scrollLeft - s.x) / (s.cw * s.z))]; };
    let tap = 0;
    this.tb.addEventListener('pointerdown', (e) => {
      if (!e.target.closest('.tb__grid, .tb__sel') || e.button) return;
      const [r, c] = at(e);
      const again = this.sel.r === r && this.sel.c === c && e.timeStamp - tap < 420;
      tap = e.timeStamp;
      if (this.edit && this.edit.r === r && this.edit.c === c) return;
      if (again) { this.commit(); const t = this.raw(r, c); this.begin(t); this.paint(); return; }
      this.select(r, c, e.shiftKey);
      this.from = this.sel.c;
      try { this.tb.setPointerCapture(e.pointerId); } catch (_) { /* 합성 이벤트 */ }
      const move = (ev) => { const [r2, c2] = at(ev); const s = this.s; if (clamp(r2, 0, s.rows - 1) !== this.sel.r2 || clamp(c2, 0, s.cols - 1) !== this.sel.c2) this.select(r2, c2, true); };
      const up = () => { this.tb.removeEventListener('pointermove', move); };
      this.tb.addEventListener('pointermove', move);
      this.tb.addEventListener('pointerup', up, { once: true });
      this.tb.addEventListener('pointercancel', up, { once: true });
    });
    this.ob.addEventListener('pointerdown', (e) => {
      const n = e.target.closest('.o');
      if (!n || e.target.closest('button')) return;
      this.commit();
      this.obj = +n.dataset.obj;
      this.ob.querySelectorAll('.o').forEach((x) => x.classList.toggle('is-on', x === n));
      const o = this.s.objs[this.obj];
      const p = this.pad.local(e);
      const [x0, y0] = [o.x, o.y];
      this.snap();
      try { n.setPointerCapture(e.pointerId); } catch (_) { /* 합성 이벤트 */ }
      const move = (ev) => { const q = this.pad.local(ev); o.x = Math.round(x0 + q[0] - p[0]); o.y = Math.round(y0 + q[1] - p[1]); n.style.left = `${o.x}px`; n.style.top = `${o.y - 141}px`; };
      const up = () => { n.removeEventListener('pointermove', move); if (o.x === x0 && o.y === y0) this.past.pop(); };
      n.addEventListener('pointermove', move);
      n.addEventListener('pointerup', up, { once: true });
      n.addEventListener('pointercancel', up, { once: true });
    });
    this.sheet.addEventListener('pointerdown', (e) => { if (e.target === this.sheet && this.obj >= 0) { this.obj = -1; this.objects(); } });
    this.file.addEventListener('change', () => {
      const f = this.file.files[0];
      if (!f) return;
      const src = URL.createObjectURL(f);
      const img = new Image();
      img.onload = () => { const k = 260 / Math.max(img.width, img.height); this.drop({ src, w: Math.round(img.width * k), h: Math.round(img.height * k) }); };
      img.src = src;
      this.file.value = '';
    });
  }
  /** 영상 속 순서대로 견본을 칠 때 누를 글쇠들 */
  static script() {
    const day = ['KeyD KeyN KeyJ KeyF', 'KeyG KeyH KeyK', 'KeyT KeyN', 'KeyA KeyH KeyR', 'KeyR KeyM KeyA', 'KeyX KeyH', 'KeyD KeyL KeyF'];
    return SAMPLES[0][2].flatMap((v, i) => [...day[i].split(' '), 'Tab', `Digit${v}`, i < 6 ? 'Enter' : '']).filter(Boolean);
  }
  fill() { this.cancel(); this.n = 0; this.sheets[0] = coffee(true); this.sel = { r: 5, c: 1, r2: 5, c2: 1 }; this.from = 1; this._floor = 0; this.build(); }
  clear() { this.cancel(); this.n = 0; this.sheets[0] = coffee(false); this.sel = { r: 1, c: 0, r2: 1, c2: 0 }; this.from = 0; this._floor = 6; this.setLang('ko', true); this.build(); }
}
