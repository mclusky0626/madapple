/* =====================================================================
   macOS의 앱 이름과 아이콘.
   스무 개는 Apple이 공개한 아이콘 그림이고(assets/mac/icons.webp, 5 × 4칸), 큰 그림이 공개되지 않은
   Finder, 앱, Keynote, Numbers, Pages, iPhone 미러링, 휴지통과 날짜가 바뀌는 캘린더는 실제 Dock 사진을 보고 다시 그렸습니다.

     icon('music')     Dock 한 칸에 넣을 HTML
     NAMES.music       '음악'
   ===================================================================== */
export const NAMES = {
  finder: 'Finder', apps: '앱', safari: 'Safari', messages: '메시지', mail: 'Mail', maps: '지도', photo: '사진', facetime: 'FaceTime', call: '전화',
  calendar: '캘린더', contacts: '연락처', reminders: '미리 알림', notes: '메모', tv: 'TV', music: '음악', keynote: 'Keynote', numbers: 'Numbers', pages: 'Pages',
  games: 'Games', store: 'App Store', phone: 'iPhone 미러링', settings: '시스템 설정', code: 'Xcode', downloads: '다운로드', trash: '휴지통',
  home: '홈', freeform: 'Freeform', shortcuts: '단축어',
};
const SHEET = ['safari', 'messages', 'mail', 'maps', 'photo', 'facetime', 'call', 'contacts', 'reminders', 'notes', 'tv', 'music', 'games', 'store', 'settings', 'code', 'downloads', 'home', 'freeform', 'shortcuts'];

const svg = (body) => `<svg viewBox="0 0 100 100" aria-hidden="true">${body}</svg>`;
const grad = (id, ...stops) => `<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1">${stops.map(([o, c, a = 1]) => `<stop offset="${o}" stop-color="${c}" stop-opacity="${a}"/>`).join('')}</linearGradient>`;
const TILE = 'M50 1.5C89 1.5 98.5 11 98.5 50S89 98.5 50 98.5 1.5 89 1.5 50 11 1.5 50 1.5z';
const dots = [['#34c759', 21, 45], ['#0a84ff', 41.5, 45], ['#ff453a', 62, 45], ['#ff9f0a', 21, 65.5], ['#a550d8', 41.5, 65.5], ['#a9a9ae', 62, 65.5]].map(([c, x, y]) => `<rect x="${x}" y="${y}" width="16" height="16" rx="4.6" fill="${c}"/>`).join('');
const box = (id) => `<rect x="1.5" y="1.5" width="97" height="97" rx="23" fill="url(#${id})"/>`;
const bar = (x, y, o) => `<rect x="${x}" y="${y}" width="13" height="${86.5 - y}" rx="3" fill="#fff" fill-opacity="${o}"/>`;
/* Keynote 연단에 붙은 색깔 동그라미 */
const wheel = ['#ff3b30', '#ff9500', '#34c759', '#00c7e6', '#3a6bff', '#af52de'].map((c, i) => { const [a, b] = [i, i + 1].map((k) => (k / 6) * 2 * Math.PI - 1.2); const at = (t) => `${(50 + 10.5 * Math.cos(t)).toFixed(2)} ${(25 + 10.5 * Math.sin(t)).toFixed(2)}`; return `<path fill="${c}" d="M50 25L${at(a)}A10.5 10.5 0 0 1 ${at(b)}z"/>`; }).join('');
const cells = (x, y, cols, rows, gap, r, last = cols) => Array.from({ length: rows }, (_, j) => Array.from({ length: j === rows - 1 ? last : cols }, (_, i) => `<rect x="${x + i * gap}" y="${y + j * gap}" width="${r}" height="${r}" rx="1.3"/>`).join('')).join('');
const DRAWN = {
  finder: svg(`<defs>${grad('mi-a', [0, '#09c8ff'], [1, '#0a62ff'])}${grad('mi-b', [0, '#ffffff'], [0.55, '#f1f9ff'], [1, '#a9d6ff'])}</defs><rect x="1.5" y="1.5" width="97" height="97" rx="23" fill="url(#mi-a)"/>
    <path fill="url(#mi-b)" d="M61.5 8H78.5A14.5 14.5 0 0 1 93 22.5V79.5A14.5 14.5 0 0 1 78.5 94H62.5C57.4 94 53.8 91 52.8 86 51.3 78.5 50.6 70.5 50.6 62A4.6 4.6 0 0 0 46 57.4H41.8C39 57.4 37.4 55 38.3 52.2 41.7 40.7 46.8 27 52.7 14.4 54.7 10 57.5 8 61.5 8Z"/>
    <path fill="none" stroke="#0b0b10" stroke-width="4.3" stroke-linecap="round" d="M26.8 31.5v7M70 31.5v7M20 66.5c16.5 16.5 41.5 16.5 58 0"/>`),
  apps: svg(`<defs>${grad('mi-c', [0, '#ffffff'], [1, '#eeeef1'])}</defs><rect x="1.5" y="1.5" width="97" height="97" rx="23" fill="url(#mi-c)"/><rect x="19" y="19" width="62" height="17" rx="8.5" fill="#b4b4b9"/><circle cx="27.6" cy="26.8" r="3.3" fill="none" stroke="#fff" stroke-width="1.7"/><path d="M30.2 29.4l2.7 2.7" stroke="#fff" stroke-width="1.7" stroke-linecap="round"/>${dots}`),
  keynote: svg(`<defs>${grad('mi-k', [0, '#1fb0ff'], [1, '#1c59f2'])}${grad('mi-l', [0, '#ffffff'], [0.66, '#eef8ff'], [0.68, '#b9e2fb'], [1, '#9fd4f8'])}</defs>${box('mi-k')}<rect x="47.7" y="43" width="4.6" height="40" fill="#e9f5ff"/><rect x="34" y="81" width="32" height="5" rx="2.5" fill="#e9f5ff"/><path fill="url(#mi-l)" d="M28 13.5h44c2.3 0 3.7 1.3 4.1 3.3l4.2 22.7c.5 2.6-1 4.5-3.6 4.5H23.3c-2.6 0-4.1-1.9-3.6-4.5l4.2-22.7c.4-2 1.8-3.3 4.1-3.3z"/>${wheel}`),
  numbers: svg(`<defs>${grad('mi-n', [0, '#1fff4e'], [1, '#00cf12'])}</defs>${box('mi-n')}${bar(17, 65, 0.72)}${bar(34, 46.5, 0.8)}${bar(51, 14.5, 0.96)}${bar(68, 32, 0.8)}`),
  pages: svg(`<defs>${grad('mi-p', [0, '#ffae2e'], [1, '#fb8113'])}${grad('mi-q', [0, '#ffffff'], [1, '#fff1df'])}</defs>${box('mi-p')}<path d="M27 83.5h50" stroke="#ffd79c" stroke-width="3.2" stroke-linecap="round"/><path fill="url(#mi-q)" d="M59.5 34.5L73.6 19.4c2.3-2.4 5.9-3.2 8.2-.9s1.5 5.9-.9 8.2L66 41z"/><path fill="#ffc163" d="M57.7 36.5l6.3 6.3-2.3 2.2-6.2-6.3z"/><path fill="url(#mi-q)" d="M53.6 40.7l6.2 6.2-27.4 27-13.7 6.6c-1.2.5-2-.3-1.4-1.5l7.3-13z"/>`),
  phone: svg(`<defs>${grad('mi-m', [0, '#7fc9ff'], [0.55, '#7b9df8'], [1, '#7f68f0'])}${grad('mi-r', [0, '#17203d'], [0.6, '#33417a'], [1, '#6a7fd0', 0.7])}${grad('mi-s', [0, '#ffffff'], [0.55, '#eef0fa'], [1, '#d5d6f3', 0.94])}</defs>${box('mi-m')}<rect x="24.5" y="13" width="32" height="61" rx="6.5" fill="url(#mi-r)"/><rect x="41.5" y="25" width="32" height="61.5" rx="6.5" fill="url(#mi-s)"/><g fill="#8b8fa8" fill-opacity=".62">${cells(46.5, 30, 3, 3, 7.9, 6, 1)}${cells(45.6, 77, 4, 1, 6.2, 4.9)}</g>`),
  trash: svg(`<defs>${grad('mi-d', [0, '#f2f4f7', 0.2], [0.5, '#eef0f4', 0.5], [1, '#fbfcfd', 0.96])}</defs><path fill="url(#mi-d)" d="M9 15h82l-9.5 71.5C80.7 92.5 77 96 71 96H29c-6 0-9.7-3.5-10.5-9.5z"/><path d="M9.5 17l9.5 69.2C19.7 92 23.3 95.2 29 95.2h42c5.7 0 9.3-3.2 10-9L90.5 17" fill="none" stroke="#fff" stroke-opacity=".5" stroke-width="1.4"/>
    <rect x="7.5" y="6.5" width="85" height="15.5" rx="7.7" fill="#5d646e" fill-opacity=".42" stroke="#fbfcfd" stroke-width="2.6"/>`),
};
/** 오늘 날짜가 적힌 캘린더 */
const today = () => { const d = new Date(); return `<span class="ico ico--day"><b>${'일월화수목금토'[d.getDay()]}요일</b><i>${d.getDate()}</i></span>`; };

let made = 0; // 그라디언트의 id가 겹치면 숨은 그림의 것을 가리킬 수 있어, 그릴 때마다 새로 붙입니다
export function icon(id) {
  if (id === 'calendar') return today();
  if (DRAWN[id]) { made++; return `<span class="ico ico--drawn ico--${id}">${DRAWN[id].replace(/mi-/g, `mi${made}-`)}</span>`; }
  const n = SHEET.indexOf(id);
  return `<span class="ico ico--${id}" style="background-position:${(n % 5) * 25}% ${(Math.floor(n / 5) * 100) / 3}%"></span>`;
}
/** 메뉴 막대와 제어 센터의 흰 그림들 */
export const GLYPH = {
  apple: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12.15 6.9c-.95 0-2.42-1.08-3.96-1.04-2.04.03-3.91 1.18-4.96 3.01-2.12 3.68-.55 9.1 1.52 12.09 1.01 1.45 2.2 3.09 3.79 3.04 1.52-.07 2.09-.99 3.93-.99 1.83 0 2.35.99 3.96.95 1.64-.03 2.68-1.48 3.68-2.95 1.15-1.69 1.63-3.32 1.66-3.41-.04-.02-3.18-1.22-3.22-4.86-.03-3.04 2.48-4.5 2.6-4.56-1.43-2.09-3.63-2.32-4.4-2.38-2-.15-3.67 1.1-4.6 1.1zM15.53 3.83c.84-1.01 1.4-2.43 1.24-3.83-1.2.05-2.66.8-3.53 1.82-.78.9-1.45 2.34-1.27 3.71 1.34.1 2.72-.69 3.56-1.7"/></svg>',
  wifi: '<svg viewBox="0 0 17 13" aria-hidden="true"><path d="M8.5 2.6c2.3 0 4.4.9 6 2.4.1.1.3.1.4 0l1.1-1.1c.2-.1.2-.4 0-.5C14 1.6 11.4.5 8.5.5S3 1.6 1 3.4c-.2.1-.2.4 0 .5L2.1 5c.1.1.3.1.4 0 1.6-1.5 3.7-2.4 6-2.4z"/><path d="M8.5 6.2c1.3 0 2.5.5 3.4 1.3.1.1.3.1.4 0l1.2-1.2c.1-.1.1-.4 0-.5a7.3 7.3 0 0 0-10 0c-.1.1-.1.4 0 .5l1.2 1.2c.1.1.3.1.4 0 .9-.8 2.1-1.3 3.4-1.3z"/><path d="M10.9 8.9c.1-.1.1-.3 0-.5a3.7 3.7 0 0 0-4.8 0c-.1.2-.1.4 0 .5l2.2 2.2c.1.1.3.1.4 0z"/></svg>',
  center: '<svg viewBox="0 0 18 18" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="1.5"><rect x="1.7" y="2" width="14.6" height="6.2" rx="3.1"/><rect x="1.7" y="9.9" width="14.6" height="6.2" rx="3.1" fill="currentColor"/></g><circle cx="5" cy="5.1" r="1.9"/><circle cx="13" cy="13" r="1.9" fill="#5d5a66"/></svg>',
  siri: '<svg viewBox="0 0 18 18" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="1.4"><circle cx="9" cy="9" r="7"/><path d="M2.2 9.9c3.3 2.3 4.9-2.5 7.6-2.3 2.4.2 3 3.4 6 1.4" stroke-linecap="round"/></g></svg>',
  blue: '<svg viewBox="0 0 18 18" aria-hidden="true"><path d="M5 5.5l8 7-4 3.5V2l4 3.5-8 7" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round"/></svg>',
  drop: '<svg viewBox="0 0 18 18" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"><path d="M6.7 11.3a3.2 3.2 0 1 1 4.6 0M5 13.2a5.7 5.7 0 1 1 8 0M3.3 15.1a8.2 8.2 0 1 1 11.4 0"/></g><path d="M9 9l3.6 6.6H5.4z"/></svg>',
  stack: '<svg viewBox="0 0 24 24" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="1.8"><rect x="9" y="5.5" width="12.5" height="13" rx="2.6"/></g><rect x="2.5" y="5.5" width="3.6" height="3.4" rx=".9"/><rect x="2.5" y="10.3" width="3.6" height="3.4" rx=".9"/><rect x="2.5" y="15.1" width="3.6" height="3.4" rx=".9"/></svg>',
  weight: '<svg viewBox="0 0 24 24" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3.5v12M7 11l5 5 5-5M4 20.5h16"/></g></svg>',
  dim: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="3.6"/><g stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><path d="M12 5.6v.01M12 18.4v.01M5.6 12h.01M18.4 12h.01M7.5 7.5h.01M16.5 16.5h.01M16.5 7.5h.01M7.5 16.5h.01"/></g></svg>',
  bright: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4.4"/><g stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M12 2.8v2.4M12 18.8v2.4M2.8 12h2.4M18.8 12h2.4M5.5 5.5l1.7 1.7M16.8 16.8l1.7 1.7M18.5 5.5l-1.7 1.7M7.2 16.8l-1.7 1.7"/></g></svg>',
  keys: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 17.5h18M7 13.5a5 5 0 0 1 10 0M12 4.5v1.6M5.3 7.2l1.2 1.2M18.7 7.2l-1.2 1.2" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
  find: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15.7 15.7L21 21M17.5 10.3a7.2 7.2 0 1 1-14.4 0 7.2 7.2 0 0 1 14.4 0z" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
  store: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7.2 17.5L13.7 6M10.3 6l6.5 11.5M4 14.7h16M5.5 20.3l.6-1M18.5 20.3l-.6-1" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
};
