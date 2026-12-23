/* =====================================================================
   Finder. 사이드바의 자리마다 담긴 것이 다르고, 파일을 누르면 그 앱의 창이 열립니다.

     const finder = new Finder(el, { act, song: { title, cover } });
     finder.go('docs');       사이드바의 자리로
     finder.act('view', 'list');
   ===================================================================== */
import { NAMES, icon } from './mac-icons.js';

const FOLDER = '<svg viewBox="0 0 120 96" aria-hidden="true"><defs><linearGradient id="fo-a" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#7ec5ea"/><stop offset="1" stop-color="#57aad9"/></linearGradient></defs><path fill="#4b9fd0" d="M5 13a7 7 0 0 1 7-7h28c3.5 0 5.5 1 7.5 3.2l2.3 2.6c1.3 1.5 2.9 2.2 5 2.2H108a7 7 0 0 1 7 7v20H5z"/><path fill="url(#fo-a)" d="M5 27a6 6 0 0 1 6-6h98a6 6 0 0 1 6 6v56a7 7 0 0 1-7 7H12a7 7 0 0 1-7-7z"/><path d="M11 21.6h98" stroke="#fff" stroke-opacity=".5" stroke-width="1.2"/></svg>';
const sheet = (body) => `<svg viewBox="0 0 76 96" class="fi-doc" aria-hidden="true"><path fill="#fff" d="M4 10a6 6 0 0 1 6-6h40l22 22v60a6 6 0 0 1-6 6H10a6 6 0 0 1-6-6z"/>${body}<path fill="#e3e4e8" d="M50 4l22 22H56a6 6 0 0 1-6-6z"/></svg>`;
const lines = (y, n, c = '#c4c6cc') => Array.from({ length: n }, (_, i) => `<rect x="13" y="${y + i * 7}" width="${[50, 46, 50, 34][i % 4]}" height="2.4" rx="1.2" fill="${c}"/>`).join('');
const DOC = sheet(`<rect x="13" y="24" width="30" height="4" rx="1.5" fill="#1d1d1f"/><rect x="13" y="32" width="24" height="4" rx="1.5" fill="#1d1d1f"/>${lines(46, 5)}`);
const JS = sheet('<text x="38" y="66" text-anchor="middle" font-size="21" font-weight="700" fill="#8a8a90">JS</text>');
const NUM = sheet(`<rect x="13" y="34" width="50" height="6" fill="#3c8f4a"/>${[0, 1, 2, 3].map((i) => `<path d="M13 ${47 + i * 8}h50" stroke="#c9ccd2" stroke-width="1.4"/>`).join('')}<path d="M30 34v38M46 34v38" stroke="#c9ccd2" stroke-width="1.4"/><rect x="17" y="76" width="7" height="8" fill="#3c8f4a"/><rect x="27" y="72" width="7" height="12" fill="#7cc26a"/><rect x="37" y="78" width="7" height="6" fill="#3c8f4a"/>`);

const L = (d) => `<svg viewBox="0 0 20 20" aria-hidden="true"><path d="${d}" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const SIDE = [
  [['recent', '최근 항목', L('M10 5.2V10H6.2M10 2.5a7.5 7.5 0 1 1 0 15 7.5 7.5 0 0 1 0-15z')], ['shared', '공유', L('M2.5 6V4.5c0-.6.4-1 1-1h3.3c.4 0 .7.1 1 .4l1.1 1.1h7.6c.6 0 1 .4 1 1v2.5M2.5 6v9.3c0 .6.4 1 1 1H11M2.5 8h15M15 14.2a1.7 1.7 0 1 0 0-3.4 1.7 1.7 0 0 0 0 3.4zM12 18.3c.2-1.7 1.4-2.6 3-2.6s2.8.9 3 2.6z')]],
  ['즐겨찾기', ['apps', '응용 프로그램', L('M6.2 14.8L11.6 5M8.5 5l5.4 9.8M3.2 12.3h13.6M4.7 17.3l.6-1M15.4 17.3l-.6-1')], ['desktop', '데스크탑', L('M3.6 3.6h12.8c.6 0 1.1.5 1.1 1.1v10.6c0 .6-.5 1.1-1.1 1.1H3.6c-.6 0-1.1-.5-1.1-1.1V4.7c0-.6.5-1.1 1.1-1.1zM2.5 6.3h15M5.5 13.7h9')], ['docs', '문서', L('M5 2.5h6.2L15.5 7v9.3c0 .7-.5 1.2-1.2 1.2H5.7c-.7 0-1.2-.5-1.2-1.2V3.7c0-.7.5-1.2 1.2-1.2M11 2.7v3.5c0 .6.4 1 1 1h3.3')], ['loads', '다운로드', L('M10 6v7.5M6.8 10.7l3.2 3.1 3.2-3.1M10 2.5a7.5 7.5 0 1 1 0 15 7.5 7.5 0 0 1 0-15z')]],
  ['위치', ['cloud', 'iCloud Drive', L('M5.5 15.5a3.7 3.7 0 0 1-.4-7.3 5 5 0 0 1 9.7-.7 4 4 0 0 1 .2 8z')], ['airdrop', 'AirDrop', L('M7.9 12.1a3 3 0 1 1 4.2 0M6 14a5.7 5.7 0 1 1 8 0M4.3 15.9a8.1 8.1 0 1 1 11.4 0M10 10v.01')], ['trash', '휴지통', L('M3.5 5h13M8 5V3.3h4V5M5 5l.8 11.3c0 .7.5 1.2 1.2 1.2h6c.7 0 1.2-.5 1.2-1.2L15 5M8 8l.3 6.5M12 8l-.3 6.5')]],
];
const PLACES = {
  recent: ['why', 'song', 'night', 'code', 'covers', 'coffee'], shared: [], desktop: ['iphone', 'ipad', 'covers', 'night', 'song', 'why', 'code', 'coffee'],
  docs: ['why', 'code', 'coffee'], loads: ['night', 'song'], cloud: ['iphone', 'ipad', 'covers'], airdrop: [], trash: [],
};
const EMPTY = { shared: '함께 쓰는 폴더가 없습니다', airdrop: '가까이에 다른 기기가 없습니다', trash: '휴지통이 비어 있습니다' };
const SHOW = ['music', 'pages', 'photo', 'code', 'phone', 'finder'];
const VIEW = {
  icons: '<svg viewBox="0 0 20 20" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="1.4"><rect x="3" y="3" width="5.6" height="5.6" rx="1.3"/><rect x="11.4" y="3" width="5.6" height="5.6" rx="1.3"/><rect x="3" y="11.4" width="5.6" height="5.6" rx="1.3"/><rect x="11.4" y="11.4" width="5.6" height="5.6" rx="1.3"/></g></svg>',
  list: L('M7 5h10M7 10h10M7 15h10M3.5 5h.01M3.5 10h.01M3.5 15h.01'),
};
const nameOf = (k) => SIDE.flat().find((r) => r[0] === k)[1];

export class Finder {
  constructor(el, { act, song }) {
    Object.assign(this, { el, act_: act, view: 'icons', past: [], next: [] });
    this.files = {
      iphone: ['iPhone', '폴더', FOLDER, 'href="iphone.html"'], ipad: ['iPad', '폴더', FOLDER, 'href="ipad.html"'], covers: ['앨범 표지', '폴더', FOLDER, 'data-act="music:go" data-v="album"'],
      night: ['밤.heic', 'HEIF 이미지', '<span class="fi-pic fi-night"></span>', 'data-act="open" data-v="photo"'], song: [`${song.title}.m4a`, '오디오', `<img class="fi-pic" src="${song.cover}" alt="" width="62" height="62" loading="lazy">`, 'data-act="open" data-v="music"'],
      why: ['창이 넘치는 이유.pages', 'Pages 문서', DOC, 'data-act="pages:open" data-v="why"'], code: ['macbook.js', 'JavaScript', JS, 'data-act="open" data-v="code"'], coffee: ['하루 커피.numbers', '스프레드시트', NUM, 'href="ipad.html"'],
    };
    el.classList.add('fd');
    el.innerHTML = `<aside class="side"><nav aria-label="Finder">${SIDE.map((g) => g.map((r) => (typeof r === 'string' ? `<h3>${r}</h3>` : `<button type="button" data-go="${r[0]}">${r[2]}<span>${r[1]}</span></button>`)).join('')).join('')}</nav></aside>
      <header class="fd__top" data-grab><span class="tb"><button type="button" data-back aria-label="뒤로">${L('M12.5 4.5L7 10l5.5 5.5')}</button><i></i><button type="button" data-fore aria-label="앞으로">${L('M7.5 4.5L13 10l-5.5 5.5')}</button></span><h2></h2>
        <span class="tb tb--view" role="group" aria-label="보기">${Object.entries(VIEW).map(([k, g]) => `<button type="button" data-view="${k}" aria-label="${k === 'list' ? '목록' : '아이콘'}">${g}</button>`).join('')}</span>
        <label class="tb tb--find">${L('M13 13l4.2 4.2M14.3 8.7a5.7 5.7 0 1 1-11.4 0 5.7 5.7 0 0 1 11.4 0z')}<input type="search" aria-label="검색" placeholder="검색" autocomplete="off" spellcheck="false"></label></header>
      <div class="fd__main"></div>`;
    this.main = el.querySelector('.fd__main');
    this.find = el.querySelector('input');
    this.find.addEventListener('input', () => this.draw());
    el.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      const { go, view, act: name, v, app } = b.dataset;
      if (go) this.go(go);
      if (view) this.act('view', view);
      if (name) act(name, v);
      if (app) act('run', app);
      if ('back' in b.dataset && this.past.length) { this.next.push(this.place); this.go(this.past.pop(), true); }
      if ('fore' in b.dataset && this.next.length) { this.past.push(this.place); this.go(this.next.pop(), true); }
    });
    this.go('desktop');
  }
  act(name, v) { if (name === 'go') this.go(v); if (name === 'view') { this.view = v; this.draw(); } }
  go(place, quiet) {
    if (!quiet && this.place && this.place !== place) { this.past.push(this.place); this.next = []; }
    this.place = place;
    this.find.value = '';
    this.el.querySelector('h2').textContent = nameOf(place);
    this.el.querySelectorAll('[data-go]').forEach((b) => { if (b.dataset.go === place) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
    this.el.querySelector('[data-back]').disabled = !this.past.length;
    this.el.querySelector('[data-fore]').disabled = !this.next.length;
    this.draw();
  }
  draw() {
    const k = this.find.value.trim().toLowerCase();
    this.el.classList.toggle('is-list', this.view === 'list');
    this.el.querySelectorAll('[data-view]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.view === this.view));
    let rows;
    if (this.place === 'apps') rows = SHOW.map((a) => [NAMES[a], '응용 프로그램', icon(a), `data-app="${a}"`]);
    else rows = (k ? Object.keys(this.files) : PLACES[this.place]).map((f) => this.files[f]);
    if (k) rows = rows.filter((r) => r[0].toLowerCase().includes(k));
    this.main.innerHTML = rows.length ? rows.map(([t, kind, pic, a]) => { const tag = a.startsWith('href') ? 'a' : 'button'; return `<${tag} class="fi" ${tag === 'button' ? 'type="button" ' : ''}${a}><span>${pic}</span><b>${t}</b><em>${kind}</em></${tag}>`; }).join('') : `<p>${k ? `‘${k.replace(/[<&]/g, '')}’에 맞는 항목이 없습니다` : EMPTY[this.place]}</p>`;
  }
}
