/* =====================================================================
   macOS의 Pages. 템플릿을 고르면 그 종이가 커지며 문서 창이 되고, 자판으로 바로 씁니다.

     const pages = new Pages(win.body, { act, song });
     pages.act('open', 'why');     Finder의 파일을 엽니다
     pages.key({ code, shift });   3D 자판에서 온 누름. 글상자에 초점을 주지 않고 제 커서로 쓰므로 화면 자판이 올라오지 않습니다
     pages.open                    문서가 열려 있는지

   종이는 744 × 962px로 짜고 0.8배로 놓습니다. 그래서 화면의 100%에서 17px이 13.6pt입니다.
   ===================================================================== */
import { TEMPLATES, CATS, byId } from './pages-templates.js';
import { Hangul, jamo } from './hangul.js';

const BASE = 0.8;
const THUMB = 142;
const S = (d, more = '') => `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/>${more}</svg>`;
const paper = (x, y, w, h, r = 1.8) => `M${x + r} ${y}h${w - 2 * r}a${r} ${r} 0 0 1 ${r} ${r}v${h - 2 * r}a${r} ${r} 0 0 1 -${r} ${r}h-${w - 2 * r}a${r} ${r} 0 0 1 -${r} -${r}v-${h - 2 * r}a${r} ${r} 0 0 1 ${r} -${r}z`;
const CAT = {
  all: S(`${paper(3, 3, 5.8, 5.8, 1.3)}${paper(11.2, 3, 5.8, 5.8, 1.3)}${paper(3, 11.2, 5.8, 5.8, 1.3)}${paper(11.2, 11.2, 5.8, 5.8, 1.3)}`),
  basic: S(`${paper(4.2, 2.6, 11.6, 14.8)}M7 5.8h6M7 8.2h4`), premium: S('M3.3 7.5C3.7 5 5.4 3.3 7.7 3.3h7.2a2.1 2.1 0 0 1 0 4.2H7.9a4.6 4.6 0 0 0 0 9.2h7a2.1 2.1 0 0 0 0-4.2H6.9'),
  report: S('M2 14.5l4.7-4.7 3.3 3 6-6', '<path fill="currentColor" d="M13.5 5.5l4.3-.7-.9 4.3z"/>'), learn: S('M10 4.2l7.8 3.5L10 11.2 2.2 7.7zM5.2 9.3v3.9c2.8 2.5 6.8 2.5 9.6 0V9.3M3 8.2v5.3M2.6 13.5h.9v2.3h-.9z'),
  proof: S('M10 3a3.9 3.9 0 1 1 0 7.8A3.9 3.9 0 0 1 10 3z', '<path fill="currentColor" d="M7.7 10.7v6.2l2.3-1.7 2.3 1.7v-6.2c-1.3 1-3.3 1-4.6 0z"/>'),
  table: S(paper(2, 4, 16, 12), '<g fill="currentColor" stroke="none"><path d="M4.4 6.2h3v2h-3zM8.6 6.2h3v2h-3zM12.7 6.2h3v2h-3zM8.6 9.1h3v2h-3zM12.7 9.1h3v2h-3zM8.6 12h3v2h-3z"/></g>'),
  paper: S(`${paper(4.2, 2.6, 11.6, 14.8)}M7 5.4h6M7 7.4h4`, '<path fill="currentColor" stroke="none" d="M6.6 9.5h6.8V15H6.6z"/>'), fold: S(`M8.5 15H5a1.8 1.8 0 0 1-1.8-1.8V4.3A1.8 1.8 0 0 1 5 2.5h6.3L8.7 5.6${paper(8.5, 5.3, 8.7, 12.2)}`),
  work: S(`${paper(2.3, 6, 15.4, 10.2)}M7 5.8V4.7c0-.7.5-1.2 1.2-1.2h3.6c.7 0 1.2.5 1.2 1.2v1.1M2.5 9.5c4.7 2.6 10.3 2.6 15 0M9 11.3h2`), book: S('M6.4 2.6h8.4c.5 0 .9.4.9.9v13H6.3a1.9 1.9 0 0 1-1.9-1.9V4.6c0-1.1.9-2 2-2zM7 2.6v11M4.5 14.8c.1-.8.8-1.3 1.8-1.3h9.4'),
  card: S('M4.5 5l9.3-2.4c.6-.2 1.2.3 1.2.9v11.7c0 .5-.3.8-.8.9L5.8 14.5A1.7 1.7 0 0 1 4.5 13zM4.5 5l9.7 1'), poster: S(`M8.7 17H5.8A1.8 1.8 0 0 1 4 15.2V4.5a1.8 1.8 0 0 1 1.8-1.8h6.9a1.8 1.8 0 0 1 1.8 1.8v2.2${paper(10, 8.2, 6.7, 9.2, 1.3)}`),
  letter: S('M15.5 6.5V3.7h-1.7a1 1 0 0 1-2 0h-1.7a1 1 0 0 1-2 0H6.4a1 1 0 0 1-2 0H3v2.6a1 1 0 0 1 0 2v1.9a1 1 0 0 1 0 2v1.9a1 1 0 0 1 0 1.9h1.4a1 1 0 0 1 2 0h1.7a1 1 0 0 1 2 0h1.7a1 1 0 0 1 2 0h1.7v-2.5M11 8.7c2-1.2 4 1.2 7 0M11 11.2c2-1.2 4 1.2 7 0'),
  resume: S(`${paper(4.2, 2.6, 11.6, 14.8)}M7.3 12.5h5.4M7.3 14.7h3.4`, '<path fill="currentColor" stroke="none" d="M10 5.2a1.5 1.5 0 1 1 0 3 1.5 1.5 0 0 1 0-3zM7.3 10.9c.2-1.4 1.2-2.1 2.7-2.1s2.5.7 2.7 2.1z"/>'),
  desk: S('M8.2 9.8c.5-1.6-1-2.8-1-4.5a2.8 2.8 0 0 1 5.6 0c0 1.7-1.5 2.9-1 4.5M5.4 9.9h9.2c1 0 1.8.8 1.8 1.8v1.9H3.6v-1.9c0-1 .8-1.8 1.8-1.8zM4.5 16.5h11'), other: S(`${paper(2, 4.3, 8, 5, 1.3)}${paper(4, 11.2, 6, 4.7, 1.3)}${paper(12.3, 4.3, 5.7, 11.6, 1.3)}`),
};
const G = {
  view: S(`${paper(2.5, 4, 15, 12, 2.4)}M7.5 4.2v11.6M4.5 7h1.2M4.5 9.2h1.2`), plus: S(`${paper(3.2, 3.2, 13.6, 13.6, 2.2)}M10 6.8v6.4M6.8 10h6.4`), para: S('M10.8 5h6.2M10.8 8.5h6.2M3 12h14M3 15.5h14', '<circle cx="5.7" cy="6.7" r="3" fill="currentColor"/><path d="M5.7 5.2v3M4.2 6.7h3" stroke="#fff" stroke-width="1"/>'),
  tools: S('M10 3c1.7 2.2 4.5 1.2 5.6 2.5M4.4 5.2C5.8 3.6 7.7 4.7 10 3M3.2 10c1.5-1 1-3 1.2-4.8M16.8 10c-1.4 1-.8 3.2-1.2 4.8-2-.2-4 .4-5.6 2.2-1.6-1.8-3.6-2.4-5.6-2.2-.4-1.6.2-3.8-1.2-4.8M8 12l.6-2.2L15.5 3l1.6 1.6-6.9 6.8z'),
  gen: '<svg viewBox="0 0 20 20" aria-hidden="true"><path fill="#a05bdc" d="M3.6 5h7.2a3.6 3.6 0 0 0 5.2 4.7V14c0 1-.7 1.7-1.7 1.7H3.6c-1 0-1.7-.7-1.7-1.7V6.7C1.9 5.7 2.6 5 3.6 5zm.6 8.6h9.7l-3.1-4-2.3 2.5-1.5-1.2zM5.6 7a1.2 1.2 0 1 0 0 2.4 1.2 1.2 0 0 0 0-2.4zM14 1.8l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8zM17.7 6.3l.4 1.1 1.1.4-1.1.4-.4 1.1-.4-1.1-1.1-.4 1.1-.4z"/></svg>',
  fill: `<svg viewBox="0 0 20 20" aria-hidden="true"><g fill="currentColor">${[4, 7, 10, 13, 16].map((y) => [4, 7, 10, 13, 16].map((x) => `<circle cx="${x}" cy="${y}" r="${(1.05 - (x - 4) * 0.045).toFixed(2)}"/>`).join('')).join('')}</g></svg>`,
  hub: `<svg viewBox="0 0 20 20" fill="none" stroke="#a05bdc" stroke-width="1.3" stroke-linecap="round" aria-hidden="true"><path d="${paper(4.5, 7, 11, 10.3, 2.2)}M5.7 4.7h8.6M7 2.5h6"/></svg>`,
  table: S(`${paper(2.5, 4, 15, 12)}M2.7 8h14.6M2.7 12h14.6M10 4.2v11.6`), chart: S('M10 3a7 7 0 1 1 0 14 7 7 0 0 1 0-14zM10 3v7l5.2 4.6M10 10l6.8-1.7'), box: S(paper(2.5, 4.5, 15, 11), '<path stroke-width="1.4" d="M7.5 8l1.9 4.3M7.5 8h2M11.7 7.5v5.3M11.7 10h1.3"/>'),
  shape: S(`M8 12.5A5 5 0 1 1 12.5 8${paper(8, 8, 9, 9, 2)}`), clip: S('M16 8.7l-6.5 6.6a3.5 3.5 0 0 1-5-5l6.8-6.8a2.4 2.4 0 0 1 3.4 3.4l-6.7 6.7a1.2 1.2 0 0 1-1.7-1.7l5.9-5.9'), note: S('M4.5 3.8h11c1 0 1.7.7 1.7 1.7v6.8c0 1-.7 1.7-1.7 1.7H9.2l-3 2.8V14H4.5c-1 0-1.7-.7-1.7-1.7V5.5c0-1 .7-1.7 1.7-1.7zM6 7.3h8M6 10.2h5'),
  share: S('M7 8H5.6C4.7 8 4 8.7 4 9.6v5.8c0 .9.7 1.6 1.6 1.6h8.8c.9 0 1.6-.7 1.6-1.6V9.6c0-.9-.7-1.6-1.6-1.6H13M10 12V2.8M7.2 5.3L10 2.6l2.8 2.7'),
  brush: S('', '<g transform="translate(10.4 9.6) rotate(45)"><path d="M-3.3-8.2h6.6v6.9h-6.6zM-3.3-3.7h6.6M-3.3-1.3C-3.3.9-1.5.7-1.5 2.4v5a1.5 1.5 0 0 0 3 0v-5C1.5.7 3.3.9 3.3-1.3"/></g>'), sheet: S('M5.8 2.6h5.9l4 4v9c0 1-.8 1.8-1.8 1.8H5.8c-1 0-1.8-.8-1.8-1.8V4.4c0-1 .8-1.8 1.8-1.8zM11.5 2.8v4h4M7 10.2h6M7 13h6'),
};
const LINES = { left: 'M3 5h14M3 8.5h9M3 12h14M3 15.5h7', center: 'M3 5h14M5.5 8.5h9M3 12h14M6.5 15.5h7', right: 'M3 5h14M8 8.5h9M3 12h14M10 15.5h7', justify: 'M3 5h14M3 8.5h14M3 12h14M3 15.5h14' };
const STYLES = { title: '제목', sub: '부제', head: '머리말', mid: '머리말 2', body: '본문', cap: '캡션' };
const FONTS = { sans: ['Apple SD 산돌고딕 Neo', ''], serif: ['명조', 'ui-serif, "New York", AppleMyungjo, "Nanum Myeongjo", Batang, "Noto Serif KR", serif'], mono: ['SF Mono', 'ui-monospace, "SF Mono", SFMono-Regular, Menlo, Consolas, "Noto Sans KR", monospace'] };
const INKS = ['#1d1d1f', '#8e8e93', '#ff3b30', '#ff9500', '#28a745', '#0a7cff', '#7d3fc8', '#ffffff'];
const SPACES = [0.9, 1.1, 1.3, 1.6, 2];
const LISTS = { '': '없음', dot: '구분점', num: '숫자' };
const seg = (name, list) => `<div class="pf__seg" role="group">${list.map(([v, t, label]) => `<button type="button" data-f="${name}" data-v="${v}" aria-pressed="false"${label ? ` aria-label="${label}"` : ''}>${t}</button>`).join('')}</div>`;
const pop = (name, cls = 'is-two') => `<button class="pf__pop ${cls}" type="button" data-pop="${name}"><span></span></button>`;
const thumb = (t, song) => `<button class="tp" type="button" data-tpl="${t.id}" style="--w:${Math.round((t.w / 962) * THUMB)}px;--h:${Math.round((t.h / 962) * THUMB)}px"><span class="tp__pic"><span class="sheet t-${t.kind}" style="width:${t.w}px;height:${t.h}px;${t.tone}" aria-hidden="true">${t.html(song)}</span>${t.star ? '<svg class="tp__star" viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="#b996ea" stroke-width="1.7" stroke-linejoin="round" d="M11 7.1C11.8 4.5 12.2 4.5 13 7.1L16 16.4C16.9 19.1 16.6 19.2 14.4 17.6L6.5 11.9C4.3 10.3 4.4 9.9 7.1 9.9L16.9 9.9C19.6 9.9 19.7 10.3 17.5 11.9L9.6 17.6C7.4 19.2 7.1 19.1 8 16.4z"/></svg>' : ''}</span><b><u>${t.name}</u></b></button>`;

export class Pages {
  constructor(el, { act, song }) {
    Object.assign(this, { el, host: act, song, open: false, side: true, count: false, zoom: 100, cat: 'all', pick: 'blank', past: [], next: [], lang: 'ko', ime: new Hangul(), range: null, nav: false });
    el.classList.add('pg');
    el.innerHTML = `
      <div class="pk"><main class="pk__main"></main><div class="pk__top" data-grab></div>
        <aside class="side"><nav aria-label="템플릿">${CATS.map(([k, t]) => `<button type="button" data-cat="${k}">${CAT[k]}<span>${t}</span></button>`).join('')}</nav></aside>
        <footer class="pk__foot"><button type="button" data-do="cancel">취소</button><button class="is-main" type="button" data-do="make">생성</button></footer></div>
      <div class="pd" hidden>
        <div class="pd__desk"><div class="pd__fit"><div class="pd__book"></div></div></div>
        <div class="pd__nav" hidden></div>
        <header class="pd__top" data-grab><span class="tb"><button type="button" data-do="nav" aria-pressed="false" aria-label="페이지 축소판">${G.view}</button></span><h2></h2>
          <span class="tb"><button type="button" data-do="page" aria-label="페이지 추가">${G.plus}</button><button type="button" data-pop="style" aria-label="단락 스타일">${G.para}</button><button type="button" disabled aria-label="글쓰기 도구">${G.tools}</button></span>
          <span class="tb is-premium"><button type="button" disabled class="is-gen" aria-label="이미지 생성">${G.gen}</button><button type="button" disabled aria-label="배경">${G.fill}</button></span>
          <span class="tb"><button type="button" disabled class="is-hub" aria-label="콘텐츠 허브">${G.hub}</button><button type="button" data-do="table" aria-label="표">${G.table}</button><button type="button" data-do="chart" aria-label="차트">${G.chart}</button><button type="button" data-do="box" aria-label="텍스트 상자">${G.box}</button><button type="button" data-do="shape" aria-label="도형">${G.shape}</button><button type="button" data-pop="media" aria-label="미디어">${G.clip}</button></span>
          <span class="tb"><button type="button" disabled aria-label="주석">${G.note}</button></span>
          <span class="tb"><button type="button" data-pop="zoom" class="pd__zoom" aria-label="확대 및 축소"><span></span></button></span>
          <span class="tb"><button type="button" data-pop="share" aria-label="공유">${G.share}</button></span>
          <span class="tb pd__panes"><button type="button" data-do="side" data-pane="text" aria-pressed="true" aria-label="포맷">${G.brush}</button><button type="button" data-do="side" data-pane="doc" aria-pressed="false" aria-label="문서">${G.sheet}</button></span></header>
        <aside class="pd__side"><h3></h3>
          <div data-pane="text"><button class="pf__style" type="button" data-pop="style"><span></span></button>
            <div class="pf__seg pf__tabs" role="group">${[['look', '스타일'], ['lay', '레이아웃'], ['more', '기타']].map(([k, t], i) => `<button type="button" data-tab="${k}" aria-pressed="${!i}">${t}</button>`).join('')}</div>
            <div data-page="look"><h4>서체</h4>${pop('font')}<div class="pf__row">${pop('weight')}<span class="pf__size"><output></output><button type="button" data-f="size" data-v="1" aria-label="크게"></button><button type="button" data-f="size" data-v="-1" aria-label="작게"></button></span></div>
              ${seg('mark', [['bold', '<b>B</b>', '볼드체'], ['italic', '<i>I</i>', '이탤릭체'], ['underline', '<u>U</u>', '밑줄'], ['strike', '<s>S</s>', '취소선']])}
              <div class="pf__line"><h4>텍스트 색상</h4>${pop('ink', 'pf__ink')}</div>
              ${seg('align', Object.entries(LINES).map(([k, d]) => [k, S(d), { left: '왼쪽 정렬', center: '가운데 정렬', right: '오른쪽 정렬', justify: '양쪽 정렬' }[k]]))}${seg('indent', [['-1', S('M3 5h14M9 8.5h8M9 12h8M3 15.5h14M5.5 8.5L3.5 10.2l2 1.8'), '내어쓰기'], ['1', S('M3 5h14M9 8.5h8M9 12h8M3 15.5h14M3.5 8.5l2 1.7-2 1.8'), '들여쓰기']])}
              <div class="pf__line"><h4>간격</h4>${pop('space')}</div><div class="pf__line"><h4>구분점 및 목록</h4>${pop('list', '')}</div>
              <label class="pf__check"><input type="checkbox" data-check="is-drop">단락의 첫 문자 장식</label></div>
            <div data-page="lay" hidden><h4>단</h4>${seg('cols', [['1', '1'], ['2', '2'], ['3', '3']])}<h4>종이 색상</h4><div class="pf__inks">${['#ffffff', '#fbf6ea', '#eaf3ee', '#e8eefb', '#1d1d1f'].map((c) => `<button type="button" data-f="paper" data-v="${c}" style="--c:${c}" aria-label="종이 ${c}"></button>`).join('')}</div></div>
            <div data-page="more" hidden><h4>페이지 매김 및 분리</h4><label class="pf__check"><input type="checkbox" data-check="is-pretty">외톨이줄 방지</label><label class="pf__check"><input type="checkbox" data-check="is-hyphen">하이픈 넣기</label><label class="pf__check"><input type="checkbox" data-check="is-box">테두리</label></div></div>
          <div data-pane="doc" hidden><h4>프린터 및 용지 크기</h4><p>US 레터, 21.59 × 27.94cm</p><h4>통계</h4><dl></dl></div></aside>
        <p class="pd__count" hidden></p><div class="pd__menu" role="menu" hidden></div></div>`;
    const q = (s) => el.querySelector(s);
    Object.assign(this, { chooser: q('.pk'), main: q('.pk__main'), doc: q('.pd'), desk: q('.pd__desk'), fit: q('.pd__fit'), book: q('.pd__book'), form: q('.pd__side'), menu: q('.pd__menu') });
    this.caret = Object.assign(document.createElement('i'), { className: 'pg__caret' });
    this.frame = el.parentNode;
    this.frame.classList.add('is-choosing');
    this.show('all');
    this.bind();
    if (window.ResizeObserver) new ResizeObserver(() => this.scale()).observe(this.book);
  }

  /* ---------- 고르기 ---------- */
  show(cat) {
    this.cat = cat;
    this.el.querySelectorAll('[data-cat]').forEach((b) => { if (b.dataset.cat === cat) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
    const song = this.song();
    const rail = ([k, t]) => { const list = TEMPLATES.filter((x) => x.cats.includes(k)); return list.length ? `<section class="pk__sec"><h2>${t}</h2><div class="pk__rail">${list.map((x) => thumb(x, song)).join('')}</div></section>` : ''; };
    if (cat === 'all') {
      const rest = CATS.slice(4);
      this.main.innerHTML = `<h1>템플릿 선택</h1>${CATS.slice(1, 4).map(rail).join('')}`;
      // 아래쪽 칸은 내려 볼 때 채웁니다
      const more = () => { this.main.removeEventListener('scroll', more); if (this.cat === 'all') { this.main.insertAdjacentHTML('beforeend', rest.map(rail).join('')); this.mark(); } };
      this.main.addEventListener('scroll', more, { passive: true });
    } else this.main.innerHTML = `<h1>${CATS.find((c) => c[0] === cat)[1]}</h1><div class="pk__grid">${TEMPLATES.filter((x) => x.cats.includes(cat)).map((x) => thumb(x, song)).join('')}</div>`;
    this.main.scrollTop = 0;
    this.mark();
  }
  mark() { this.main.querySelectorAll('[data-tpl]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.tpl === this.pick)); }
  /** 듣는 노래가 바뀌면 포스터도 바뀝니다 */
  tune() {
    const s = this.song();
    this.main.querySelectorAll('[data-now]').forEach((n) => { if (n.dataset.now === 'cover') n.src = s.cover; else n.textContent = s[n.dataset.now]; });
  }

  /* ---------- 문서 ---------- */
  make(id = this.pick, name) {
    const t = byId[id];
    const from = !this.open && !name && this.main.querySelector(`[data-tpl="${id}"] .tp__pic`);
    this.settle();
    this.book.innerHTML = `<article class="sheet t-${t.kind}" style="width:${t.w}px;min-height:${t.h}px;${t.tone}">${t.html(this.song())}</article>`;
    this.arm(this.book, !name);
    Object.assign(this, { past: [], next: [], range: null, last: null, open: true, zoom: t.w > 800 ? 75 : 100 });
    this.doc.querySelector('h2').textContent = name || (t.cats[0] === 'basic' && id !== 'note' ? '무제' : t.name.replace('<br>', ' '));
    this.chooser.hidden = true;
    this.frame.classList.remove('is-choosing');
    this.doc.hidden = false;
    this.desk.scrollTop = 0;
    this.scale();
    this.thumbs();
    const texts = [...this.book.querySelectorAll('.tx > p')];
    this.last = this.book.querySelector('.s-title') || texts[0];
    this.look();
    if (from) this.grow(from);
    // 자판이 달린 기기에서는 바로 쓸 수 있게 커서를 둡니다
    if (matchMedia('(any-pointer: fine)').matches && !this.el.inert) this.select(this.last, !!(this.last && this.last.dataset.ph)); else if (!this.last.textContent) this.stand();
  }
  /** 글상자를 고칠 수 있게 합니다. 본보기 글은 누르면 통째로 잡힙니다 */
  arm(root, sample) {
    root.querySelectorAll('.tx').forEach((n) => { n.contentEditable = 'true'; n.spellcheck = false; n.setAttribute('role', 'textbox'); n.setAttribute('aria-multiline', 'true'); });
    root.querySelectorAll('.tx figure').forEach((n) => { n.contentEditable = 'false'; });
    if (sample) root.querySelectorAll('.tx > p').forEach((n) => { if (n.textContent) n.dataset.ph = '1'; });
  }
  /** 고른 작은 종이가 그 자리에서 문서로 커집니다 */
  grow(from) {
    const sheet = this.book.firstChild;
    if (!sheet.animate || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const place = (n) => { let [x, y] = [0, 0]; for (let e = n; e && e !== this.el; e = e.offsetParent) { x += e.offsetLeft - (e === n ? 0 : e.scrollLeft); y += e.offsetTop - (e === n ? 0 : e.scrollTop); } return [x, y]; };
    this.chooser.hidden = false; // 자리를 재는 동안만
    const [ax, ay] = place(from);
    const w = from.offsetWidth;
    this.chooser.hidden = true;
    const z = BASE * this.zoom / 100;
    const [bx, by] = place(this.fit);
    const k = w / (sheet.offsetWidth * z);
    this.fit.animate([{ transform: `translate(${ax - bx}px, ${ay - by}px) scale(${k})` }, { transform: 'none' }], { duration: 460, easing: 'cubic-bezier(.3, .75, .2, 1)' });
    this.doc.querySelectorAll('.pd__top, .pd__side').forEach((n) => n.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 380 }));
  }
  /** 문서를 닫고 템플릿 화면으로 */
  leave() { this.settle(); this.open = false; this.doc.hidden = true; this.chooser.hidden = false; this.frame.classList.add('is-choosing'); this.menu.hidden = true; this.tune(); }
  scale() {
    const z = (BASE * this.zoom) / 100;
    this.book.style.transform = `scale(${z})`;
    this.fit.style.width = `${this.book.offsetWidth * z}px`;
    this.fit.style.height = `${this.book.offsetHeight * z}px`;
    this.doc.querySelector('.pd__zoom span').textContent = `${this.zoom}%`;
  }
  thumbs() {
    const nav = this.doc.querySelector('.pd__nav');
    nav.hidden = !this.nav;
    this.doc.classList.toggle('has-nav', this.nav);
    if (this.nav) nav.innerHTML = [...this.book.children].map((s, i) => `<button type="button" data-goto="${i}" style="height:${(s.offsetHeight * 86) / s.offsetWidth}px"><span style="transform:scale(${86 / s.offsetWidth})">${s.outerHTML.replace(/ contenteditable="\w+"/g, '')}</span><b>${i + 1}</b></button>`).join('');
  }

  /* ---------- 커서와 단락 ---------- */
  get focused() { const a = document.activeElement; return !!a && this.book.contains(a) && a.isContentEditable; }
  blocks() {
    if (this.caret.isConnected) return [this.caret.closest('p')].filter(Boolean);
    const all = [...this.book.querySelectorAll('.tx > p')];
    const r = this.range;
    const hit = r && this.book.contains(r.startContainer) ? all.filter((n) => r.intersectsNode(n)) : [];
    if (hit.length) return hit;
    if (!this.last || !this.last.isConnected) this.last = this.book.querySelector('.s-title') || all[0];
    return this.last ? [this.last] : [];
  }
  select(p, whole) {
    const box = p && p.closest('.tx');
    if (!box) return;
    box.focus({ preventScroll: true });
    const r = document.createRange();
    r.selectNodeContents(p);
    if (!whole) r.collapse(false);
    const s = getSelection();
    s.removeAllRanges();
    s.addRange(r);
    this.range = r.cloneRange();
  }
  /** 초점 없이 쓰는 커서. 만들고 있는 글자는 커서가 안고 있습니다 */
  stand() {
    if (this.caret.isConnected) return this.caret;
    const p = this.blocks().pop();
    if (!p) return this.caret;
    if (p.dataset.ph) { p.textContent = ''; delete p.dataset.ph; }
    if (p.childNodes.length === 1 && p.firstChild.nodeName === 'BR') p.textContent = '';
    const r = this.range;
    if (r && p.contains(r.endContainer) && p !== r.endContainer) { const at = r.cloneRange(); at.collapse(false); at.insertNode(this.caret); } else p.append(this.caret);
    return this.caret;
  }
  settle() {
    if (!this.caret.isConnected) return;
    const p = this.caret.closest('p');
    if (this.ime.text) this.caret.before(this.ime.flush());
    this.caret.textContent = '';
    this.caret.remove();
    if (p) { p.normalize(); if (!p.childNodes.length) p.innerHTML = '<br>'; this.last = p; }
  }
  /** 글자를 커서 앞에 놓습니다 */
  put(text) {
    if (!text) return;
    const c = this.stand();
    const t = c.previousSibling;
    if (t && t.nodeType === 3) t.data += text; else c.before(text);
  }
  write(text) { if (this.focused) document.execCommand('insertText', false, text); else { this.snap(); this.put(this.ime.flush()); this.put(text); this.caret.textContent = ''; } this.after(); }
  after() { this.tally(); clearTimeout(this._t); this._t = setTimeout(() => { if (this.nav) this.thumbs(); }, 400); }

  /* ---------- 되돌리기 ---------- */
  /** 바꾸기 직전의 종이를 접어 둡니다. 이어 치는 글은 한 묶음으로 봅니다 */
  snap(kind = '') {
    const now = performance.now();
    if (kind && kind === this._kind && now - this._at < 900) { this._at = now; return; }
    this._kind = kind;
    this._at = now;
    this.past.push(this.state());
    if (this.past.length > 80) this.past.shift();
    this.next = [];
  }
  state() { const c = this.caret.isConnected; const mark = c && this.caret.textContent; const html = this.book.innerHTML.replace(/<i class="pg__caret">([^<]*)<\/i>/, '$1'); return { html, mark }; }
  travel(from, to) {
    if (!from.length) return;
    to.push(this.state());
    this.ime.flush();
    this.caret.remove();
    const focus = this.focused;
    this.book.innerHTML = from.pop().html;
    this._kind = '';
    this.range = null;
    this.last = [...this.book.querySelectorAll('.tx > p')].filter((n) => n.textContent && !n.dataset.ph).pop() || null;
    if (focus) this.select(this.blocks()[0]);
    this.look();
    this.after();
  }

  /* ---------- 꾸미기 ---------- */
  format(k, v) {
    if (!this.open) return;
    const list = this.blocks();
    if (!list.length) return;
    this.snap();
    const r = this.range;
    const part = this.focused && r && !r.collapsed && !(list.length === 1 && list[0].dataset.ph);
    const all = (fn) => list.forEach((n) => fn(n, n.style));
    const css = getComputedStyle(list[0]);
    if (k === 'style') all((n) => { n.className = n.className.replace(/\bs-\w+/g, '').trim(); n.classList.add('s-' + v); n.removeAttribute('style'); });
    if (k === 'font') all((n, s) => { s.fontFamily = FONTS[v][1]; });
    if (k === 'weight') all((n, s) => { s.fontWeight = v; });
    if (k === 'size') { const to = Math.min(140, Math.max(8, Math.round(parseFloat(css.fontSize) * BASE) + +v)) / BASE; all((n, s) => { s.fontSize = `${to}px`; }); }
    if (k === 'mark') {
      if (part) document.execCommand({ strike: 'strikeThrough' }[v] || v);
      else if (v === 'bold') { const on = +css.fontWeight >= 600; all((n, s) => { s.fontWeight = on ? 400 : 750; }); } else if (v === 'italic') { const on = css.fontStyle === 'italic'; all((n, s) => { s.fontStyle = on ? 'normal' : 'italic'; }); } else { const w = v === 'strike' ? 'line-through' : 'underline'; const on = css.textDecorationLine.includes(w); all((n, s) => { s.textDecoration = on ? 'none' : w; }); }
    }
    if (k === 'ink') { if (part) document.execCommand('foreColor', false, v); else all((n, s) => { s.color = v; }); }
    if (k === 'align') all((n, s) => { s.textAlign = v; });
    if (k === 'indent') all((n, s) => { s.paddingLeft = `${Math.max(0, (parseFloat(css.paddingLeft) || 0) + v * 28)}px`; });
    if (k === 'space') all((n, s) => { s.lineHeight = v; });
    if (k === 'list') all((n) => { n.classList.remove('is-dot', 'is-num'); if (v) n.classList.add('is-' + v); });
    if (k === 'cols') { const t = list[0].closest('.tx'); t.style.columns = v > 1 ? v : ''; t.style.columnGap = '30px'; }
    if (k === 'paper') { const s = list[0].closest('.sheet'); s.style.background = v; s.style.color = v === '#1d1d1f' ? '#fff' : ''; }
    this.look();
    this.after();
  }
  /** 지금 단락의 모양을 사이드바에 적습니다 */
  look() {
    const b = this.blocks()[0];
    const f = this.form;
    if (!b) return;
    const css = getComputedStyle(b);
    const style = (/\bs-(\w+)/.exec(b.className) || [0, 'body'])[1];
    const pill = f.querySelector('.pf__style span');
    pill.textContent = STYLES[style] || '본문';
    pill.className = `s-${style}`;
    const font = Object.keys(FONTS).find((k) => k !== 'sans' && css.fontFamily.startsWith(FONTS[k][1].split(',')[0])) || 'sans';
    const put = (name, t) => { f.querySelector(`[data-pop="${name}"] span`).textContent = t; };
    put('font', FONTS[font][0]);
    const w = +css.fontWeight;
    put('weight', w >= 700 ? '볼드체' : w >= 550 ? '세미볼드체' : w < 380 ? '라이트체' : '일반체');
    f.querySelector('.pf__size output').textContent = `${Math.round(parseFloat(css.fontSize) * BASE)}pt`;
    put('space', String(Math.round((parseFloat(css.lineHeight) / parseFloat(css.fontSize)) * 10) / 10 || 1.6));
    put('list', LISTS[b.classList.contains('is-dot') ? 'dot' : b.classList.contains('is-num') ? 'num' : '']);
    f.querySelector('.pf__ink span').style.background = css.color;
    const on = { bold: w >= 600, italic: css.fontStyle === 'italic', underline: css.textDecorationLine.includes('underline'), strike: css.textDecorationLine.includes('line-through') };
    const align = { start: 'left', '-webkit-auto': 'left' }[css.textAlign] || css.textAlign;
    const cols = b.closest('.tx').style.columnCount || '1';
    f.querySelectorAll('[data-f]').forEach((n) => { const { f: k, v } = n.dataset; if (k === 'mark') n.setAttribute('aria-pressed', !!on[v]); if (k === 'align') n.setAttribute('aria-pressed', v === align); if (k === 'cols') n.setAttribute('aria-pressed', v === cols); });
    f.querySelectorAll('[data-check]').forEach((n) => { n.checked = b.classList.contains(n.dataset.check); });
    this.tally();
  }
  /** 글자 수를 셉니다 */
  tally() {
    if (!this.open) return;
    const text = [...this.book.querySelectorAll('.tx > p')].map((n) => n.textContent).filter(Boolean);
    const all = text.join(' ');
    const words = all.split(/\s+/).filter(Boolean).length;
    const c = this.doc.querySelector('.pd__count');
    c.hidden = !this.count;
    c.textContent = `${words.toLocaleString('ko')} 단어`;
    this.form.querySelector('dl').innerHTML = [['단어', words], ['문자(공백 제외)', all.replace(/\s/g, '').length], ['단락', text.length], ['페이지', this.book.children.length]].map(([k, v]) => `<dt>${k}</dt><dd>${v.toLocaleString('ko')}</dd>`).join('');
  }
  /** 지금 단락 바로 뒤에 그림이나 표를 끼웁니다 */
  add(html, cls = '') {
    this.snap();
    const p = this.blocks().pop();
    this.settle();
    const box = document.createElement('div');
    box.innerHTML = html;
    const n = box.firstChild;
    if (cls) n.className = cls;
    if (n.nodeName !== 'P') n.contentEditable = n.nodeName === 'TABLE' ? 'true' : 'false';
    p.after(n);
    let next = n.nextElementSibling;
    if (!next || next.nodeName !== 'P') { next = document.createElement('p'); next.className = 's-body'; next.innerHTML = '<br>'; n.after(next); }
    this.last = n.nodeName === 'P' ? n : next;
    this.range = null;
    if (this.focused) this.select(this.last, !!this.last.dataset.ph);
    const top = n.offsetTop * BASE * (this.zoom / 100);
    if (top > this.desk.scrollTop + this.desk.clientHeight - 120) this.desk.scrollTo({ top: top - 160, behavior: 'smooth' });
    this.look();
    this.after();
  }

  /* ---------- 고르는 판 ---------- */
  popup(kind, b) {
    const m = this.menu;
    if (!m.hidden && m.dataset.kind === kind) { m.hidden = true; return; }
    const cur = this.blocks()[0];
    const row = (f, v, t, on, cls = '') => `<button type="button" role="menuitem" data-f="${f}" data-v="${v}"><i>${on ? '✓' : ''}</i><span class="${cls}">${t}</span></button>`;
    m.dataset.kind = kind;
    m.innerHTML = {
      style: () => Object.entries(STYLES).map(([k, t]) => row('style', k, t, cur && cur.classList.contains('s-' + k), 's-' + k)),
      font: () => Object.entries(FONTS).map(([k, [t, f]]) => row('font', k, `<span style='font-family:${f || 'inherit'}'>${t}</span>`)),
      weight: () => [[300, '라이트체'], [400, '일반체'], [600, '세미볼드체'], [800, '볼드체']].map(([v, t]) => row('weight', v, `<span style="font-weight:${v}">${t}</span>`)),
      space: () => SPACES.map((v) => row('space', v, v)),
      list: () => Object.entries(LISTS).map(([k, t]) => row('list', k, t)),
      ink: () => [`<div class="pf__inks">${INKS.map((c) => `<button type="button" data-f="ink" data-v="${c}" style="--c:${c}" aria-label="${c}"></button>`).join('')}</div>`],
      zoom: () => [75, 100, 125, 150].map((z) => row('zoom', z, `${z}%`, z === this.zoom)),
      media: () => [row('media', 'night', '사진, 밤.heic'), row('media', 'song', '음악, 지금 듣는 노래')],
      share: () => [row('share', 'copy', '텍스트 복사하기'), row('share', 'save', '텍스트 파일로 내보내기')],
    }[kind]().join('');
    m.hidden = false;
    let [x, y] = [0, 0];
    for (let n = b; n && n !== this.doc; n = n.offsetParent) { x += n.offsetLeft; y += n.offsetTop - (n === b ? 0 : n.scrollTop); }
    m.style.left = `${Math.max(8, Math.min(x, this.el.clientWidth - m.offsetWidth - 8))}px`;
    m.style.top = `${Math.min(y + b.offsetHeight + 5, this.el.clientHeight - m.offsetHeight - 8)}px`;
  }
  share(how) {
    const text = [...this.book.querySelectorAll('.tx')].map((t) => [...t.children].map((n) => n.innerText).join('\n')).join('\n\n');
    if (how === 'copy') { if (navigator.clipboard) navigator.clipboard.writeText(text).catch(() => {}); return; }
    const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob([text], { type: 'text/plain' })), download: `${this.doc.querySelector('h2').textContent}.txt` });
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }

  /** 단추와 메뉴 막대가 모두 이리로 옵니다 */
  act(name, v) {
    if (name === 'new') { if (this.open) this.leave(); this.host('open', 'pages'); return; }
    if (name === 'open') { this.host('open', 'pages'); if (v === 'why') this.make('modern', '창이 넘치는 이유'); return; }
    if (name === 'cancel') { this.host('hide', 'pages'); return; }
    if (name === 'make') { this.make(); return; }
    if (!this.open) return;
    if (name === 'undo') this.travel(this.past, this.next);
    if (name === 'redo') this.travel(this.next, this.past);
    if (name === 'all') { this.settle(); const box = (this.blocks()[0] || this.book).closest('.tx'); this.select(box.firstElementChild); const r = document.createRange(); r.selectNodeContents(box); getSelection().removeAllRanges(); getSelection().addRange(r); }
    if (['bold', 'italic', 'underline'].includes(name)) this.format('mark', name);
    if (['left', 'center', 'right'].includes(name)) this.format('align', name);
    if (name === 'date') { const d = new Date(); this.write(`${d.getFullYear()}년 ${d.getMonth() + 1}월 ${d.getDate()}일`); }
    if (name === 'line') this.add('<hr>');
    if (name === 'table') this.add(`<table><tbody>${[0, 1, 2, 3].map((r) => `<tr>${[0, 1, 2].map(() => (r ? '<td><br></td>' : '<th><br></th>')).join('')}</tr>`).join('')}</tbody></table>`);
    if (name === 'chart') this.add(`<figure class="bars">${[['1월', 46], ['2월', 62], ['3월', 58], ['4월', 91]].map(([t, h]) => `<i style="--v:${h}%"><b>${h}</b><u>${t}</u></i>`).join('')}</figure>`);
    if (name === 'box') this.add('<p class="s-body is-box" data-ph="1">텍스트</p>');
    if (name === 'shape') this.add('<figure class="shapes"><i></i><i></i><i></i></figure>');
    if (name === 'photo') this.add('<figure class="shot is-wide"><i></i></figure>');
    if (name === 'song') { const s = this.song(); this.add(`<figure class="track"><img src="${s.cover}" alt="" width="96" height="96"><b>${s.title}</b><span>${s.artist}</span></figure>`); }
    if (name === 'page') { this.snap(); this.settle(); this.book.insertAdjacentHTML('beforeend', '<article class="sheet t-blank" style="width:744px;min-height:962px"><div class="tx x-full"><p class="s-body"><br></p></div></article>'); const s = this.book.lastChild; this.arm(s); this.last = s.querySelector('p'); this.range = null; if (this.focused) this.select(this.last); else this.stand(); this.scale(); this.thumbs(); this.look(); this.desk.scrollTo({ top: this.desk.scrollHeight, behavior: 'smooth' }); }
    if (name === 'side') { const pane = v || 'text'; const same = this.pane === pane || (!this.pane && pane === 'text'); this.side = same ? !this.side : true; this.pane = pane; this.doc.classList.toggle('no-side', !this.side); this.form.querySelectorAll(':scope > [data-pane]').forEach((n) => { n.hidden = n.dataset.pane !== pane; }); this.doc.querySelectorAll('.pd__panes button').forEach((n) => n.setAttribute('aria-pressed', this.side && n.dataset.pane === pane)); this.form.querySelector('h3').textContent = pane === 'text' ? '텍스트' : '문서'; }
    if (name === 'nav') { this.nav = !this.nav; this.thumbs(); this.doc.querySelector('[data-do="nav"]').setAttribute('aria-pressed', this.nav); }
    if (name === 'count') { this.count = !this.count; this.tally(); }
    if (name === 'zoom') { this.zoom = +v; this.scale(); }
  }
  escape() {
    if (!this.menu.hidden) { this.menu.hidden = true; return true; }
    if (this.focused) { document.activeElement.blur(); return true; }
    return false;
  }

  /* ---------- 손과 자판 ---------- */
  bind() {
    const { el, main, book, doc } = this;
    this.form.querySelector('h3').textContent = '텍스트';
    // 사이드바와 도구를 눌러도 글자를 잡은 자리는 그대로입니다
    el.addEventListener('mousedown', (e) => { if (e.target.closest('.pd__side, .pd__top, .pd__menu') && !e.target.closest('[data-grab]:not(button)') === false && !e.target.closest('button, label')) return; if (e.target.closest('.pd__side, .pd__menu, .pd__top button')) e.preventDefault(); });
    el.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      const inBook = book.contains(e.target);
      if (!this.menu.hidden && !(b && (this.menu.contains(b) || b.dataset.pop))) this.menu.hidden = true;
      if (inBook) { const p = e.target.closest('p'); if (p && p.dataset.ph && getSelection().isCollapsed) this.select(p, true); if (p) this.last = p; this.look(); return; }
      if (!b) return;
      const d = b.dataset;
      if (d.cat) this.show(d.cat);
      if (d.tpl) { const twice = this.pick === d.tpl && performance.now() - (this._tap || 0) < 480; this._tap = performance.now(); this.pick = d.tpl; this.mark(); if (twice) this.make(); }
      if (d.do === 'side') this.act('side', d.pane); else if (d.do) this.act(d.do);
      if (d.pop) this.popup(d.pop, b);
      if (d.tab) { b.parentNode.querySelectorAll('button').forEach((n) => n.setAttribute('aria-pressed', n === b)); this.form.querySelectorAll('[data-page]').forEach((n) => { n.hidden = n.dataset.page !== d.tab; }); }
      if (d.goto) this.desk.scrollTo({ top: book.children[d.goto].offsetTop * BASE * (this.zoom / 100), behavior: 'smooth' });
      if (d.f) {
        if (this.menu.contains(b)) this.menu.hidden = true;
        if (d.f === 'zoom') this.act('zoom', d.v); else if (d.f === 'media') this.act(d.v === 'night' ? 'photo' : 'song'); else if (d.f === 'share') this.share(d.v); else this.format(d.f, d.v);
      }
    });
    this.form.addEventListener('change', (e) => { const k = e.target.dataset.check; if (!k) return; this.snap(); this.blocks().forEach((n) => n.classList.toggle(k, e.target.checked)); });
    // 글을 치기 직전과 직후
    book.addEventListener('beforeinput', (e) => {
      if (e.inputType === 'historyUndo' || e.inputType === 'historyRedo') { e.preventDefault(); this.act(e.inputType === 'historyUndo' ? 'undo' : 'redo'); return; }
      this.snap(e.inputType);
      this.blocks().forEach((n) => { delete n.dataset.ph; });
    });
    book.addEventListener('input', (e) => {
      const box = e.target.closest('.tx');
      if (box && !box.querySelector(':scope > p')) { const p = document.createElement('p'); p.className = 's-body'; p.append(...box.childNodes); if (!p.childNodes.length) p.innerHTML = '<br>'; box.append(p); this.select(p); }
      if (e.inputType === 'insertParagraph') { const n = getSelection().anchorNode; const p = n && (n.nodeType === 1 ? n : n.parentNode).closest('.tx > p'); if (p) { delete p.dataset.ph; p.classList.remove('is-drop'); if (/s-(title|sub|head|mid)/.test(p.className)) p.className = 's-body'; } }
      this.after();
    });
    book.addEventListener('paste', (e) => { e.preventDefault(); document.execCommand('insertText', false, e.clipboardData.getData('text/plain')); });
    book.addEventListener('focusin', () => this.settle());
    book.addEventListener('keydown', (e) => { if ((e.metaKey || e.ctrlKey) && e.code === 'KeyZ') { e.preventDefault(); e.stopPropagation(); this.act(e.shiftKey ? 'redo' : 'undo'); } });
    document.addEventListener('selectionchange', () => {
      const s = getSelection();
      if (!this.open || !s.rangeCount || !book.contains(s.anchorNode)) return;
      this.range = s.getRangeAt(0).cloneRange();
      const p = this.blocks()[0];
      if (p !== this.last) { this.last = p; this.look(); }
    });
  }
  /** 자판 하나. 문서에 초점이 없을 때만 옵니다 */
  key({ code, shift, meta, caps }) {
    this.glyph = ''; // 방금 친 글자
    if (!this.open) {
      const step = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: 5, ArrowUp: -5 }[code];
      if (step) { const l = [...this.main.querySelectorAll('[data-tpl]')]; const i = Math.max(0, l.findIndex((b) => b.dataset.tpl === this.pick)); const b = l[Math.min(l.length - 1, Math.max(0, i + step))]; this.pick = b.dataset.tpl; this.mark(); b.scrollIntoView({ block: 'nearest', inline: 'nearest' }); return true; }
      if (code === 'Enter' || code === 'Space') { this.make(); return true; }
      return false;
    }
    if (meta) {
      const f = { KeyZ: () => this.act(shift ? 'redo' : 'undo'), KeyB: () => this.format('mark', 'bold'), KeyI: () => this.format('mark', 'italic'), KeyU: () => this.format('mark', 'underline'), KeyA: () => this.act('all') }[code];
      if (f) f();
      return !!f;
    }
    if (code === 'CapsLock' || code === 'Fn' || code === 'Lang1') { this.put(this.ime.flush()); this.caret.textContent = ''; this.lang = this.lang === 'ko' ? 'en' : 'ko'; return true; }
    const kr = /^Key[A-Z]$/.test(code) && this.lang === 'ko';
    const digit = /^(?:Digit|Numpad)(\d)$/.exec(code);
    const plain = { Minus: '-_', Equal: '=+', BracketLeft: '[{', BracketRight: ']}', Backslash: '₩|', Semicolon: ';:', Quote: '\'"', Backquote: '`~', Comma: ',<', Period: '.>', Slash: '/?', Space: '  ' }[code];
    const ch = kr ? '' : /^Key[A-Z]$/.test(code) ? (!!shift !== !!caps ? code[3] : code[3].toLowerCase()) : digit ? (shift && code[0] === 'D' ? ')!@#$%^&*('[+digit[1]] : digit[1]) : plain ? plain[shift ? 1 : 0] : '';
    const move = { ArrowLeft: -1, ArrowRight: 1 }[code];
    if (!kr && !ch && !move && !['Enter', 'Backspace', 'Delete', 'Tab'].includes(code)) return false;
    if (!move) this.snap('type');
    this.glyph = kr ? jamo(code, shift) : ch;
    const c = this.stand();
    if (kr) { const done = this.ime.add(jamo(code, shift)); this.put(done); c.textContent = this.ime.text; } else if (code === 'Backspace' || code === 'Delete') {
      if (this.ime.back()) c.textContent = this.ime.text;
      else {
        const t = c.previousSibling;
        const p = c.closest('p');
        if (t && t.nodeType === 3 && t.data) t.data = [...t.data].slice(0, -1).join('');
        else if (t && !(t.nodeType === 3 && !t.data)) t.remove();
        else { const up = p.previousElementSibling; if (up && up.nodeName === 'P') { if (up.childNodes.length === 1 && up.firstChild.nodeName === 'BR') up.textContent = ''; delete up.dataset.ph; up.append(...p.childNodes); p.remove(); } else if (up) up.remove(); }
      }
    } else {
      this.put(this.ime.flush());
      c.textContent = '';
      if (code === 'Enter') {
        const p = c.closest('p');
        const n = p.cloneNode(false);
        n.classList.remove('is-drop');
        if (/s-(title|sub|head|mid)/.test(n.className)) n.className = 's-body';
        delete n.dataset.ph;
        let k = c;
        while (k) { const after = k.nextSibling; n.append(k); k = after; }
        if (!p.childNodes.length) p.innerHTML = '<br>';
        p.after(n);
      } else if (move) {
        const t = move < 0 ? c.previousSibling : c.nextSibling;
        if (t && t.nodeType === 3 && t.data) { const l = [...t.data]; const one = move < 0 ? l.pop() : l.shift(); t.data = l.join(''); if (move < 0) c.after(one); else c.before(one); c.parentNode.normalize(); }
      } else this.put(code === 'Tab' ? '    ' : ch);
    }
    this.last = c.closest('p');
    // 커서가 종이 아래로 내려가면 따라갑니다
    const y = (this.last.offsetTop + this.last.offsetHeight) * BASE * (this.zoom / 100);
    if (y > this.desk.scrollTop + this.desk.clientHeight - 90) this.desk.scrollTop = y - this.desk.clientHeight + 120;
    if (code === 'Enter' || code === 'Backspace') this.look();
    this.after();
    return true;
  }
}
