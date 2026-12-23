/* =====================================================================
   아이패드 음악 앱. 보내 준 화면을 재어 옮긴 배치에, 리퀴드글래스랩의 음원과 표지를 담았습니다.

     왼쪽 사이드바 · 가운데 내용 · 떠 있는 재생 막대 · 지금 재생 중(감상 노트, 다음 곡)
   ===================================================================== */
import { NOTES, TITLES, NAMES, ARTISTS, UPDATED, EPISODES, COMPOSER } from './music-notes.js';

const Kit = window.Kit;
const { ALBUMS, TRACKS, LISTS, GENRES } = Kit.data;
const icon = Kit.icon;
const esc = (v) => String(v ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const mix = (list) => list.map((v) => [Math.random(), v]).sort((a, b) => a[0] - b[0]).map((v) => v[1]);
const ALL = Object.keys(TRACKS);

/* 사이드바의 파란 선 아이콘 (28칸) */
const L = (d, more = '') => `<svg viewBox="0 0 28 28" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/>${more}</svg>`;
const S = {
  search: L('M18.6 18.8l5.6 5.6', '<circle cx="12.2" cy="12.2" r="8.7"/>'),
  home: L('M3.6 12.7L13 4.3c.6-.5 1.4-.5 2 0l9.4 8.4M5.9 11v11c0 1.1.8 1.9 1.9 1.9h12.4c1.1 0 1.9-.8 1.9-1.9V11', '<path d="M11.3 23.8v-6.6h5.4v6.6z" fill="currentColor"/>'),
  new: L('M5 4h6a1 1 0 0 1 1 1v6a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1zM17 4h6a1 1 0 0 1 1 1v6a1 1 0 0 1-1 1h-6a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1zM5 16h6a1 1 0 0 1 1 1v6a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1v-6a1 1 0 0 1 1-1zM17 16h6a1 1 0 0 1 1 1v6a1 1 0 0 1-1 1h-6a1 1 0 0 1-1-1v-6a1 1 0 0 1 1-1z'),
  radio: L('M10.3 10.6a4.9 4.9 0 0 0 0 6.8M17.7 10.6a4.9 4.9 0 0 1 0 6.8M7.3 7.9a9 9 0 0 0 0 12.2M20.7 7.9a9 9 0 0 1 0 12.2M4.3 5.2a13 13 0 0 0 0 17.6M23.7 5.2a13 13 0 0 1 0 17.6', '<circle cx="14" cy="14" r="1.5" fill="currentColor"/>'),
  recent: L('M14 7.5V14H8.8', '<circle cx="14" cy="14" r="10.3"/>'),
  artist: L('M13.5 12.3L4.9 21.8c-.5.6-.5 1.3 0 1.8s1.2.5 1.8 0l9.3-8.7M18.3 14.9a5.3 5.3 0 1 0-5.1-5.2 5.3 5.3 0 0 0 5.1 5.2zM14.6 6.2l7.2 7.2'),
  album: L('M7 9.5h14a2.2 2.2 0 0 1 2.2 2.2v10.6a2.2 2.2 0 0 1-2.2 2.2H7a2.2 2.2 0 0 1-2.2-2.2V11.7A2.2 2.2 0 0 1 7 9.5zM7 6.3h14M9 3.3h10'),
  song: L('M11.6 21.2V6.9l8.8-2v4.2l-8.8 2', '<path d="M11.6 20.9c0 1.9-1.3 3.1-3 3.1-1.5 0-2.5-.9-2.5-2.2 0-1.5 1.1-2.3 2.7-2.5l2.8-.4z" fill="currentColor"/>'),
  genre: L('M8.5 3.5v9.6M6.7 3.5h3.6M8.5 13.1c-2 0-2.7 1-2.7 2.2 0 1-.9 1.5-1.6 2.3-1.7 2-.9 6.4 4.3 6.4s6-4.4 4.3-6.4c-.7-.8-1.6-1.3-1.6-2.3 0-1.2-.7-2.2-2.7-2.2zM20 5v8.6M18.5 5h3M20 13.6c-1.6 0-2.3.8-2.3 1.9 0 .9-.8 1.3-1.3 2-1.2 1.8-.4 5.5 3.6 5.5s4.8-3.7 3.6-5.5c-.5-.7-1.3-1.1-1.3-2 0-1.1-.7-1.9-2.3-1.9zM7.2 19h2.6M18.9 18.6h2.2'),
  loaded: L('M14 8.3v11M9.7 15.2l4.3 4.2 4.3-4.2', '<circle cx="14" cy="14" r="10.3"/>'),
  lists: `<svg viewBox="0 0 28 28" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true">${[4.5, 11.5, 18.5].flatMap((y) => [4.5, 11.5, 18.5].map((x) => `<rect x="${x}" y="${y}" width="5" height="5" rx="1.2"/>`)).join('')}</svg>`,
  down: L('M7.5 11l6.5 6.3L20.5 11'),
  side: L('M5.8 5h16.4A2.8 2.8 0 0 1 25 7.8v12.4a2.8 2.8 0 0 1-2.8 2.8H5.8A2.8 2.8 0 0 1 3 20.2V7.8A2.8 2.8 0 0 1 5.8 5zM11 8.7H7.2M11 12H7.2'),
};
const MENU = [['search', '검색'], ['home', '홈'], ['new', '새로운 음악'], ['radio', '라디오']];
const SHELF = [['recent', '최근 추가된 항목'], ['artist', '아티스트'], ['album', '앨범'], ['song', '노래'], ['genre', '장르'], ['loaded', '다운로드됨']];

/* ---------- 조각 ---------- */
const nameOf = (ref) => { const [k, id] = ref.split(':'); return k === 'list' ? LISTS[id].title : NAMES[id]; };
const byOf = (ref) => { const [k, id] = ref.split(':'); return k === 'album' ? ARTISTS[ALBUMS[id].artist] : k === 'list' ? 'Liquid Glass Lab' : '장르'; };
const artOf = (ref) => { const [k, id] = ref.split(':'); return k === 'list' ? LISTS[id].art : id; };
const pic = (src, w, h = w) => `<img src="${src}" alt="" width="${w}" height="${h}" loading="lazy" decoding="async" draggable="false">`;
const head = (t, go) => (go ? `<h2><button type="button" data-go="${go}">${t}${icon('chevron')}</button></h2>` : `<h2>${t}</h2>`);
const rail = (t, items, { go, cls = '' } = {}) => `<section class="sec ${cls}">${t ? head(t, go) : ''}<div class="rail">${items.join('')}</div></section>`;
const cell = (ref) => `<button class="cell" type="button" data-go="${ref}">${pic(Kit.cover(artOf(ref)), 185)}<b>${esc(nameOf(ref))}</b><i>${esc(byOf(ref))}</i></button>`;
const card = (img, note, name, by, go, tint, crop) => `<button class="tcard${crop ? ' tcard--crop' : ''}" type="button" data-go="${go}" style="--tint:${tint}">${pic(img, 236, 315)}<span><i>${note}</i><b>${esc(name)}</b><em>${esc(by)}</em></span></button>`;
const feature = (img, note, name, by, text, go) => `<button class="feat" type="button" data-go="${go}"><small>${note}</small><b>${esc(name)}</b><i>${esc(by)}</i><span>${pic(Kit.img(`features/${img}.jpg`), 321, 214)}<em>${text}</em></span></button>`;
const live = (id, img, text, color) => `<button class="live" type="button" data-station="${id}"><span style="--c:${color}">${img ? pic(Kit.img(`radio/${img}.jpg`), 185, 104) : `<strong>${text}</strong>`}<u>LIVE</u></span>지금 감상하기</button>`;
const song = (id, from) => `<li class="song" data-track="${id}"${from ? ` data-from="${from}"` : ''}><button type="button" data-play="${id}">${pic(Kit.cover(TRACKS[id].album, true), 48)}<span><b>${esc(TITLES[id])}</b><i>${esc(ARTISTS[TRACKS[id].artist])}</i></span></button><button class="dots" type="button" data-menu="${id}" aria-label="${esc(TITLES[id])} 더 보기">${icon('more')}</button></li>`;
const columns = (t, list, go) => { const c = []; for (let i = 0; i < list.length; i += 4) c.push(`<ul class="songs">${list.slice(i, i + 4).map((s) => song(s, 'new')).join('')}</ul>`); return rail(t, c, { go }); };

const LIVES = [live('dawn', 'live-dawn'), live('dance', 'live-dance'), live('piano', '', '피아노는<br>낮밤이 없다', '#6d3df0'), live('storm', 'live-storm'), live('strings', '', '활 네 개', '#0a7d6d'), live('all', '', '전부 이어 듣기', '#1d1d1f')];
const STATIONS = {
  dawn: ['Morning Piano', ['wtc-prelude-c', 'raindrop', 'goldberg-aria', 'morning']], dance: ['Dance 1890', ['valse', 'mountain-king', 'figaro']], piano: ['피아노는 낮밤이 없다', ['nocturne', 'impromptu', 'raindrop', 'valse', 'wtc-prelude-c']],
  storm: ['Storm & Sea', ['hebrides', 'vltava', 'mountain-king']], strings: ['활 네 개', ['american', 'figaro', 'hebrides']], all: ['전부 이어 듣기', ALL], you: ['나만의 스테이션', ALL],
};
const PAGES = {
  home: () => `<h1>홈</h1>${rail('인기 추천곡', [
    `<button class="tcard" type="button" data-station="you" style="--tint:#f0406a">${pic(Kit.img('picks/station.jpg'), 236, 315)}<span><i>나만을 위한 추천</i><b>나만의 스테이션</b><em>쇼팽, 그리그, 드보르자크 등</em></span></button>`,
    card(Kit.img('picks/cabaret.jpg'), '새 플레이리스트', 'Paris, After Dark', 'Liquid Glass Lab', 'list:cabaret', '#8d6f5b'),
    card(Kit.img('picks/preludes.jpg'), '쇼팽을 좋아한다면', NAMES.preludes, '쇼팽', 'album:preludes', '#4d5b66'),
    card(Kit.cover('figaro'), '최신 발매', NAMES.figaro, '모차르트', 'album:figaro', '#8f1c16', true),
    card(Kit.img('picks/quiet.jpg'), '업데이트된 플레이리스트', 'Quiet Piano', 'Liquid Glass Lab', 'list:quiet', '#0089b3'),
    card(Kit.cover('mavlast'), '강을 따라', NAMES.mavlast, '스메타나', 'album:mavlast', '#23566e', true),
  ], { cls: 'sec--cards' })}
    ${rail('최근 재생한 음악', ['album:hebrides', 'list:quiet', 'album:american', 'album:wtc', 'album:peergynt', 'album:valses', 'list:strings', 'album:goldberg'].map(cell), { go: 'recent' })}
    ${rail('최신 발매', ['album:figaro', 'album:nocturnes', 'list:ballet', 'album:impromptu', 'list:cabaret', 'album:mavlast', 'album:preludes'].map(cell), { go: 'album' })}
    ${rail('추천 스테이션', [['you', '나만의 스테이션', '#ff375f', '#ff9f0a'], ['piano', '피아노는 낮밤이 없다', '#3a1fb8', '#30b0c7'], ['strings', '활 네 개', '#0a7d6d', '#ffd60a'], ['storm', 'Storm & Sea', '#12316e', '#64d2ff'], ['dance', 'Dance 1890', '#ff4a2e', '#ffd0a8'], ['dawn', 'Morning Piano', '#12a150', '#d8ff9e']].map(([id, t, a, b]) => `<button class="cell" type="button" data-station="${id}"><span class="beam" style="--a:${a};--b:${b}"></span><b>${t}</b><i>라디오 스테이션</i></button>`))}
    ${rail('장르로 듣기', GENRES.slice(0, 8).map((g) => tile(g)), { go: 'genre', cls: 'sec--tiles' })}`,
  new: () => `<h1>새로운 음악</h1>${rail('', [
    feature('quiet', '업데이트된 플레이리스트', 'Quiet Piano', 'Liquid Glass Lab', '피아노 한 대로 채운 조용한 저녁.', 'list:quiet'),
    feature('hebrides', '스코틀랜드 서쪽 바다', NAMES.hebrides, '멘델스존', '여행길에 적은 가락이 파도가 되었습니다.', 'album:hebrides'),
    feature('goldberg', '아리아로 돌아오는 길', NAMES.goldberg, '이시자카 키미코', '누구나 쓸 수 있게 공개한 녹음입니다.', 'album:goldberg'),
    feature('ballet', '새 플레이리스트', 'On Pointe', 'Liquid Glass Lab', '발끝으로 듣는 다섯 곡.', 'list:ballet'),
  ], { cls: 'sec--feats' })}${rail('논스톱으로 듣는 음악', LIVES)}${columns('인기 신곡', ['american', 'nocturne', 'mountain-king', 'goldberg-aria', 'valse', 'morning', 'figaro', 'vltava', 'impromptu', 'hebrides', 'wtc-prelude-c', 'raindrop'], 'song')}
    ${rail('이번 주의 새 앨범', ['album:peergynt', 'album:wtc', 'album:valses', 'album:american', 'album:goldberg', 'album:nocturnes'].map(cell), { go: 'album' })}`,
  radio: () => `<h1>라디오</h1>${rail('논스톱으로 듣는 음악', LIVES)}
    ${rail('', [['all', '440', '#fa233b', '표준음 라디오'], ['piano', '88', '#1d1d1f', '피아노 라디오'], ['strings', 'V', '#8a4b1f', '현악 라디오'], ['dance', '¾', '#d6336c', '왈츠 라디오'], ['storm', '〰', '#1f5fae', '바다 라디오'], ['dawn', '☼', '#f08c00', '아침 라디오']].map(([id, t, c, n]) => `<button class="stn" type="button" data-station="${id}" style="--c:${c}"><strong>${t}</strong><i>${n}</i></button>`), { cls: 'sec--stns' })}
    ${rail('실시간 방송 중', [['all', 'a440', '#8c7277', '종일 방송', '표준음 라디오', '라 음에 맞춰 시작하는 클래식 방송.'], ['dance', 'moulin', '#5e4a34', '밤 9시까지', '물랭 루주의 밤', '왈츠와 캉캉, 그리고 조금 취한 피아노.'], ['storm', 'storm', '#5f7690', '종일 방송', '폭풍과 바다', '핑갈의 동굴에서 몰다우까지.']].map(([id, img, c, t, n, x]) => `<button class="air" type="button" data-station="${id}" style="--c:${c}">${pic(Kit.img(`radio/${img}.jpg`), 321, 181)}<span><small>${t}</small><b>${n}</b>${x}</span></button>`), { cls: 'sec--feats' })}
    ${rail('최신 라디오 에피소드', [0, 2, 4].map((k) => `<div class="eps">${EPISODES.slice(k, k + 2).map(([a, t, x, id]) => `<button class="ep" type="button" data-play="${id}">${pic(Kit.cover(a), 102)}<span><b>${t}</b><i>${x}</i></span></button>`).join('')}</div>`))}`,
  recent: () => grid('최근 추가된 항목', ['list:cabaret', 'album:figaro', 'album:american', 'list:quiet', 'album:hebrides', 'album:mavlast', 'album:peergynt', 'list:strings', 'album:wtc', 'album:goldberg', 'list:ballet', 'album:valses', 'album:nocturnes', 'album:impromptu', 'album:preludes']),
  album: () => grid('앨범', Object.keys(ALBUMS).sort((a, b) => NAMES[a].localeCompare(NAMES[b], 'ko')).map((a) => 'album:' + a)),
  artist: () => `<h1>아티스트</h1><div class="who">${Object.keys(ARTISTS).filter((a) => a !== 'Liquid Glass Lab').sort((a, b) => ARTISTS[a].localeCompare(ARTISTS[b], 'ko')).map((a) => { const own = Object.keys(ALBUMS).filter((k) => ALBUMS[k].artist === a); return `<section>${pic(Kit.cover(own[0], true), 64)}<h2>${ARTISTS[a]}</h2><div class="rail">${own.map((k) => cell('album:' + k)).join('')}</div></section>`; }).join('')}</div>`,
  song: () => `<h1>노래</h1>${table([...ALL].sort((a, b) => TITLES[a].localeCompare(TITLES[b], 'ko')), 'song')}`,
  genre: () => `<h1>장르</h1><div class="tiles">${GENRES.map((g) => tile(g)).join('')}</div>`,
  loaded: (app) => `<h1>다운로드됨</h1>${app.loaded.size ? table(ALL.filter((t) => app.loaded.has(t)), 'loaded') : '<p class="none">아직 없습니다. 한 번 들은 곡이 여기에 모입니다.</p>'}`,
  favs: (app) => `<h1>즐겨찾는 노래</h1>${app.favs.size ? table(ALL.filter((t) => app.favs.has(t)), 'favs') : '<p class="none">아직 없습니다. 곡 옆의 점 세 개를 눌러 별을 달아 보세요.</p>'}`,
  lists: () => grid('모든 플레이리스트', Object.keys(LISTS).map((l) => 'list:' + l)),
  search: () => `<h1>검색</h1><label class="field">${S.search}<input type="search" placeholder="곡, 작곡가, 앨범" aria-label="음악 검색" autocomplete="off" spellcheck="false"></label><div class="found"></div>`,
};
const tile = (g) => `<button class="tile" type="button" data-go="genre:${g.id}" style="--c:${g.tint}">${pic(Kit.img(`tiles/${g.tile}.jpg`), 185, 118)}<b>${NAMES[g.id]}</b></button>`;
const grid = (t, refs) => `<h1>${t}</h1><div class="grid">${refs.map(cell).join('')}</div>`;
const table = (list, from) => `<ul class="tbl">${list.map((id) => `<li class="song" data-track="${id}" data-from="${from}"><button type="button" data-play="${id}">${pic(Kit.cover(TRACKS[id].album, true), 44)}<b>${esc(TITLES[id])}</b><i>${esc(ARTISTS[TRACKS[id].artist])}</i><i>${esc(NAMES[TRACKS[id].album])}</i><i>0:40</i></button><button class="dots" type="button" data-menu="${id}" aria-label="${esc(TITLES[id])} 더 보기">${icon('more')}</button></li>`).join('')}</ul>`;
function near(ref) {
  const [kind, id] = ref.split(':');
  const by = kind === 'album' && ALBUMS[id].artist;
  const same = by ? Object.keys(ALBUMS).filter((a) => a !== id && ALBUMS[a].artist === by) : [];
  const rest = Object.keys(ALBUMS).filter((a) => a !== id && !same.includes(a));
  return same.length > 1 ? rail(`${ARTISTS[by]}의 다른 앨범`, same.map((a) => cell('album:' + a))) : rail('이어서 듣기 좋은 앨범', [...same, ...rest.slice(id.length % 4), ...rest.slice(0, id.length % 4)].slice(0, 6).map((a) => cell('album:' + a)));
}
function detail(ref) {
  const c = Kit.data.collection(ref);
  const [kind, id] = ref.split(':');
  const src = kind === 'genre' ? Kit.img(`tiles/${c.tile}.jpg`) : Kit.cover(artOf(ref));
  return `<button class="back pad__glass" type="button" data-back aria-label="뒤로">${icon('back')}</button>
    <header class="top">${pic(src, 270)}<div><h1>${esc(nameOf(ref))}</h1><p>${esc(byOf(ref))}</p><small>${kind === 'album' ? `클래식, ${c.year}년` : kind === 'list' ? UPDATED[id] : `${c.tracks.length}곡`}</small>
    <span><button class="go" type="button" data-all="${ref}">${icon('play')}재생</button><button class="go" type="button" data-all="${ref}" data-mix>${icon('shuffle')}임의 재생</button></span></div></header>${table(c.tracks, ref)}${near(ref)}`;
}

export class PadMusic {
  constructor(el, pad) {
    Object.assign(this, { el, pad, ink: 'dark', queue: ALL.slice(), at: ALL.indexOf('raindrop'), playing: false, repeat: false, order: null, favs: new Set(['american']), loaded: new Set(), now: false, panel: 'notes', stack: [] });
    el.classList.add('mus');
    el.innerHTML = `
      <div class="mus__main"></div>
      <aside class="mus__side">
        <div class="mus__tools"><button class="pill pad__glass" type="button" data-act="edit">편집</button><button class="round pad__glass" type="button" data-act="side" aria-label="사이드바 가리기">${S.side}</button></div>
        <nav aria-label="음악">
          ${MENU.map(([k, t]) => `<button class="item" type="button" data-go="${k}">${S[k]}<span>${t}</span></button>`).join('')}
          <details open><summary>보관함${S.down}</summary>${SHELF.map(([k, t]) => `<button class="item" type="button" data-go="${k}">${S[k]}<span>${t}</span><em aria-hidden="true"></em></button>`).join('')}</details>
          <details open><summary>플레이리스트${S.down}</summary>
            <button class="item" type="button" data-go="lists">${S.lists}<span>모든 플레이리스트</span></button>
            <button class="item item--pic" type="button" data-go="favs"><i class="fav">${icon('star-fill')}</i><span>즐겨찾는 노래</span></button>
            ${Object.keys(LISTS).map((l) => `<button class="item item--pic" type="button" data-go="list:${l}">${pic(Kit.cover(l, true), 28)}<span>${LISTS[l].title}</span></button>`).join('')}
          </details>
        </nav>
        <div class="mus__me">${pic(Kit.img('avatar.jpg'), 32)}<b>madapple</b></div>
      </aside>
      <button class="round pad__glass mus__show" type="button" data-act="side" aria-label="사이드바 보기">${S.side}</button>
      <div class="mus__bar pad__glass" role="group" aria-label="재생 막대">
        <button type="button" data-act="shuffle" aria-label="임의 재생" aria-pressed="false">${icon('shuffle')}</button><button type="button" data-act="prev" aria-label="이전 곡">${icon('prev')}</button><button class="big" type="button" data-act="toggle" aria-label="재생">${icon('play')}</button><button type="button" data-act="next" aria-label="다음 곡">${icon('next')}</button><button type="button" data-act="repeat" aria-label="한 곡 반복" aria-pressed="false">${icon('repeat')}</button>
        <button class="what" type="button" data-act="open" aria-label="지금 재생 중 열기"><img alt="" width="46" height="46"><span><b></b><i></i></span></button>
        <button type="button" data-act="more" aria-label="더 보기">${icon('more')}</button><button type="button" data-act="notes" aria-label="감상 노트">${icon('lyrics')}</button><button type="button" data-act="queue" aria-label="다음 곡 목록">${icon('queue')}</button>
      </div>
      <div class="np" inert>
        <canvas class="np__bg" width="48" height="36" aria-hidden="true"></canvas>
        <button class="np__grab" type="button" data-act="close" aria-label="지금 재생 중 닫기"></button>
        <div class="np__left">
          <img class="np__art" alt="" width="460" height="460" draggable="false">
          <p class="np__name"><b></b><i></i></p>
          <button class="np__star" type="button" data-act="fav" aria-label="즐겨찾기" aria-pressed="false"></button><button class="np__more" type="button" data-act="more" aria-label="더 보기">${icon('more')}</button>
          <div class="np__time" role="slider" tabindex="0" aria-label="재생 위치" aria-valuemin="0" aria-valuemax="40" data-bar="time"><i></i></div><p class="np__clock"><span></span><span></span><span></span></p>
          <div class="np__ctl"><button type="button" data-act="shuffle" aria-label="임의 재생" aria-pressed="false">${icon('shuffle')}</button><button type="button" data-act="prev" aria-label="이전 곡">${icon('prev')}</button><button class="big" type="button" data-act="toggle" aria-label="재생">${icon('play')}</button><button type="button" data-act="next" aria-label="다음 곡">${icon('next')}</button><button type="button" data-act="repeat" aria-label="한 곡 반복" aria-pressed="false">${icon('repeat')}</button></div>
          <div class="np__vol">${icon('volume')}<div role="slider" tabindex="0" aria-label="음량" aria-valuemin="0" aria-valuemax="100" data-bar="vol"><i></i></div>${icon('volume-high')}</div>
          <button class="np__air" type="button" data-act="airplay" aria-label="AirPlay" hidden>${icon('airplay')}</button>
        </div>
        <div class="np__notes"><div></div></div>
        <div class="np__queue"><h2>다음에 재생</h2><ul></ul></div>
        <button class="np__tab np__tab--notes" type="button" data-act="notes" aria-label="감상 노트">${icon('lyrics')}</button><button class="np__tab np__tab--queue" type="button" data-act="queue" aria-label="다음 곡 목록">${icon('queue')}</button>
      </div>
      <div class="mus__menu pad__glass" role="menu" hidden></div>
      <div class="mus__toast" role="status"></div>`;
    const q = (s) => el.querySelector(s);
    Object.assign(this, { main: q('.mus__main'), side: q('.mus__side'), bar: q('.mus__bar'), np: q('.np'), menu: q('.mus__menu') });
    this.audio = new Audio();
    this.audio.preload = 'none';
    // iPhone·iPad에서는 웹이 음량을 바꿀 수 없으므로 그때는 음량 막대를 감춥니다
    this.audio.volume = 0.5;
    q('.np__vol').hidden = this.audio.volume !== 0.5;
    this.audio.volume = 1;
    q('.np__air').hidden = !this.audio.webkitShowPlaybackTargetPicker;
    this.bind();
    this.go('home');
    this.showTrack();
    this.paintVolume();
  }

  /* ---------- 화면 ---------- */
  go(ref, back) {
    const old = this.page;
    if (old) old.__y = this.main.scrollTop;
    if (!back) { if (ref.includes(':')) this.stack.push(this.ref); else this.stack = []; }
    this.pages = this.pages || {};
    let page = this.pages[ref];
    if (!page || ref === 'favs' || ref === 'loaded') {
      if (page) page.remove();
      page = this.pages[ref] = document.createElement('div');
      page.className = 'page';
      page.innerHTML = PAGES[ref] ? PAGES[ref](this) : detail(ref);
      this.main.append(page);
      if (ref === 'search') this.search(page);
    }
    for (const p of this.main.children) p.hidden = p !== page;
    this.main.scrollTop = back ? page.__y || 0 : ref === this.ref ? 0 : page.__y || 0;
    this.page = page;
    this.ref = ref;
    this.side.querySelectorAll('[data-go]').forEach((b) => { const on = b.dataset.go === ref || (!!this.stack[0] && b.dataset.go === this.stack[0]); b.classList.toggle('is-on', on); if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
    this.mark();
    this.onscroll();
  }
  onscroll() { this.el.classList.toggle('is-scrolled', this.main.scrollTop > 8); }
  search(page) {
    const input = page.querySelector('input');
    const out = page.querySelector('.found');
    const run = () => {
      const k = input.value.trim().toLowerCase();
      if (!k) { out.innerHTML = `<h2>둘러보기</h2><div class="tiles">${GENRES.map((g) => tile(g)).join('')}</div>`; return; }
      const hit = (...s) => s.some((v) => String(v).toLowerCase().includes(k));
      const songs = ALL.filter((t) => hit(TITLES[t], TRACKS[t].title, TRACKS[t].artist, ARTISTS[TRACKS[t].artist], NAMES[TRACKS[t].album], COMPOSER[TRACKS[t].album] || ''));
      const refs = [...Object.keys(ALBUMS).filter((a) => hit(NAMES[a], ALBUMS[a].title, ALBUMS[a].artist, ARTISTS[ALBUMS[a].artist], COMPOSER[a] || '')).map((a) => 'album:' + a), ...Object.keys(LISTS).filter((l) => hit(LISTS[l].title)).map((l) => 'list:' + l)];
      out.innerHTML = songs.length || refs.length ? `${refs.length ? `<h2>앨범과 플레이리스트</h2><div class="grid">${refs.map(cell).join('')}</div>` : ''}${songs.length ? `<h2>노래</h2>${table(songs, 'search')}` : ''}` : `<p class="none">‘${esc(input.value)}’에 맞는 음악이 없습니다. 작곡가 이름으로 찾아보세요.</p>`;
      this.mark();
    };
    input.addEventListener('input', run);
    run();
  }

  /* ---------- 재생 ---------- */
  get track() { return this.queue[this.at]; }
  play(id, queue, from) {
    if (queue) { this.queue = queue.slice(); this.order = null; this.from = from || ''; }
    let i = this.queue.indexOf(id);
    if (i < 0) { this.queue.splice(this.at + 1, 0, id); i = this.at + 1; }
    this.at = i;
    this.showTrack();
    this.start();
  }
  start() {
    const a = this.audio;
    const src = Kit.audio(this.track);
    if (this._src !== src) { this._src = src; a.src = src; }
    this.setPlaying(true);
    const p = a.play();
    if (p) p.catch((e) => { if (e.name === 'AbortError') return; this.setPlaying(false); this.toast(e.name === 'NotAllowedError' ? '재생 단추를 한 번 더 눌러 주세요' : '이 곡을 불러오지 못했습니다'); });
  }
  pause() { this.audio.pause(); this.setPlaying(false); }
  toggle() { if (this.playing) this.pause(); else this.start(); }
  step(d, auto) {
    if (d < 0 && this.audio.currentTime > 3) { this.audio.currentTime = 0; return; }
    if (auto && this.repeat) { this.audio.currentTime = 0; this.start(); return; }
    const go = this.playing || auto;
    this.at = (this.at + d + this.queue.length) % this.queue.length;
    this.showTrack();
    if (go) this.start(); else { this._src = ''; this.audio.removeAttribute('src'); }
  }
  station(id) { const [name, list] = STATIONS[id]; const q = mix(list); this.play(q[0], q, 'station:' + id); this.toast(`${name} 방송을 틀었습니다`); }
  shuffle(on = !this.order) {
    const cur = this.track;
    if (on && !this.order) { this.order = this.queue.slice(); this.queue = [cur, ...mix(this.queue.filter((t) => t !== cur))]; this.at = 0; } else if (!on && this.order) { this.queue = this.order; this.order = null; this.at = Math.max(0, this.queue.indexOf(cur)); }
    this.showTrack();
  }
  setPlaying(on) {
    this.playing = on;
    this.np.classList.toggle('is-paused', !on);
    this.el.querySelectorAll('[data-act="toggle"]').forEach((b) => { b.innerHTML = icon(on ? 'pause' : 'play'); b.setAttribute('aria-label', on ? '일시 정지' : '재생'); });
    this.mark();
    if (on) this.follow();
    if ('mediaSession' in navigator) navigator.mediaSession.playbackState = on ? 'playing' : 'paused';
    this.el.dispatchEvent(new CustomEvent('app-play', { bubbles: true, detail: { playing: on, track: this.track } }));
  }
  get tint() { return ALBUMS[TRACKS[this.track].album].tint; }
  showTrack() {
    const id = this.track;
    const t = TRACKS[id];
    const [bar, np] = [this.bar, this.np];
    bar.querySelector('img').src = Kit.cover(t.album, true);
    np.querySelector('.np__art').src = Kit.cover(t.album);
    for (const n of [bar.querySelector('.what'), np.querySelector('.np__name')]) { n.querySelector('b').textContent = TITLES[id]; n.querySelector('i').textContent = ARTISTS[t.artist]; }
    const fav = np.querySelector('.np__star');
    fav.innerHTML = icon(this.favs.has(id) ? 'star-fill' : 'star');
    fav.setAttribute('aria-pressed', this.favs.has(id));
    this.el.querySelectorAll('[data-act="shuffle"]').forEach((b) => b.setAttribute('aria-pressed', !!this.order));
    np.querySelector('.np__clock').children[1].textContent = `녹음 ${t.by}`;
    np.querySelector('.np__notes div').innerHTML = NOTES[id].map((l) => `<button type="button">${l}</button>`).join('');
    np.querySelector('.np__queue ul').innerHTML = [...this.queue.slice(this.at + 1), ...this.queue.slice(0, this.at)].slice(0, 9).map((s) => song(s, 'queue')).join('');
    this._line = -1;
    this.wash(t.album);
    this.paintTime(0);
    this.mark();
    if ('mediaSession' in navigator && window.MediaMetadata) navigator.mediaSession.metadata = new MediaMetadata({ title: TITLES[id], artist: ARTISTS[t.artist], album: NAMES[t.album], artwork: [{ src: Kit.cover(t.album), sizes: '600x600', type: 'image/jpeg' }] });
  }
  /** 표지를 아주 작게 줄여 흐린 뒤 크게 늘립니다. 넓은 화면에 흐림 필터를 거는 것보다 훨씬 가볍습니다 */
  wash(album) {
    const c = this.np.querySelector('.np__bg');
    const img = new Image();
    img.onload = () => {
      if (TRACKS[this.track].album !== album) return;
      const [w, h] = [c.width, c.height];
      const x = c.getContext('2d', { willReadFrequently: true });
      x.save();
      x.translate(w / 2, h / 2);
      x.rotate(-0.5);
      x.drawImage(img, -w * 0.75, -w * 0.75, w * 1.5, w * 1.5);
      x.restore();
      const d = x.getImageData(0, 0, w, h);
      const p = Float32Array.from(d.data);
      const o = new Float32Array(p.length);
      const pass = (a, b, dx, dy) => { for (let y = 0; y < h; y++) for (let i = 0; i < w; i++) for (let k = 0; k < 3; k++) { let s = 0; for (let r = -4; r <= 4; r++) s += a[(clamp(y + dy * r, 0, h - 1) * w + clamp(i + dx * r, 0, w - 1)) * 4 + k]; b[(y * w + i) * 4 + k] = s / 9; } };
      for (let n = 0; n < 2; n++) { pass(p, o, 1, 0); pass(o, p, 0, 1); }
      for (let i = 0; i < p.length; i += 4) { const g = p[i] * 0.3 + p[i + 1] * 0.59 + p[i + 2] * 0.11; for (let k = 0; k < 3; k++) d.data[i + k] = clamp((g + (p[i + k] - g) * 1.5) * 0.5 + 6, 0, 150); }
      x.putImageData(d, 0, 0);
    };
    img.src = Kit.cover(album, true);
  }
  mark() {
    this.el.querySelectorAll('.song').forEach((n) => { n.classList.toggle('is-on', n.dataset.track === this.track && !!this._src); n.classList.toggle('is-going', n.dataset.track === this.track && this.playing); });
  }
  get length() { const d = this.audio.duration; return d > 0 && isFinite(d) ? d : 40; }
  paintTime(t) {
    const bar = this.np.querySelector('.np__time');
    bar.style.setProperty('--p', clamp(t / this.length).toFixed(4));
    bar.setAttribute('aria-valuenow', Math.round(t));
    bar.setAttribute('aria-valuetext', `${clock(this.length)} 중 ${clock(t)}`);
    const c = this.np.querySelector('.np__clock').children;
    c[0].textContent = clock(t);
    c[2].textContent = '−' + clock(Math.max(0, this.length - t));
    const rows = this.np.querySelectorAll('.np__notes button');
    const n = this._src ? Math.min(rows.length - 1, Math.floor((t / this.length) * rows.length + 0.02)) : -1;
    if (n === this._line) return;
    this._line = n;
    rows.forEach((r, i) => { r.classList.toggle('is-on', i === n); r.style.setProperty('--far', Math.min(4, Math.abs(i - Math.max(0, n)))); });
    this.np.querySelector('.np__notes div').style.transform = `translateY(${n > 1 ? -rows[n - 1].offsetTop : 0}px)`;
  }
  follow() { if (this._raf) return; const f = () => { this._raf = 0; if (!this.playing) return; if (!this._drag) this.paintTime(this.audio.currentTime); this._raf = setTimeout(f, 100); }; f(); }
  paintVolume() { const b = this.np.querySelector('[data-bar="vol"]'); b.style.setProperty('--p', this.audio.volume); b.setAttribute('aria-valuenow', Math.round(this.audio.volume * 100)); }

  /* ---------- 지금 재생 중 ---------- */
  openNow(panel) {
    if (panel) this.panel = panel;
    this.now = true;
    this.np.dataset.panel = this.panel;
    this.np.inert = false;
    this.np.style.transform = '';
    this.el.classList.add('is-now');
    this.ink = 'light';
    if (this.pad.app === 'music') this.pad.ink('light');
    this.np.querySelectorAll('.np__tab').forEach((b) => b.setAttribute('aria-pressed', b.dataset.act === this.panel));
    this.el.dispatchEvent(new CustomEvent('app-now', { bubbles: true, detail: { open: true } }));
  }
  closeNow() {
    this.now = false;
    this.np.inert = true;
    this.np.style.transform = '';
    this.el.classList.remove('is-now');
    this.ink = 'dark';
    if (this.pad.app === 'music') this.pad.ink('dark');
    this.el.dispatchEvent(new CustomEvent('app-now', { bubbles: true, detail: { open: false } }));
  }
  setPanel(p) { if (this.now && this.panel === p) p = ''; this.openNow(); this.panel = this.np.dataset.panel = p; this.np.querySelectorAll('.np__tab').forEach((b) => b.setAttribute('aria-pressed', b.dataset.act === p)); }
  toast(text) { const t = this.el.querySelector('.mus__toast'); t.textContent = text; t.classList.add('is-on'); clearTimeout(this._toast); this._toast = setTimeout(() => t.classList.remove('is-on'), 2200); }

  popup(id, x, y) {
    const items = [['play', 'play', '재생'], ['queue', 'after', '다음에 재생'], [this.favs.has(id) ? 'star-fill' : 'star', 'fav', this.favs.has(id) ? '즐겨찾기 취소' : '즐겨찾기'], ['album', 'album', '앨범으로 이동']];
    const m = this.menu;
    m.innerHTML = items.map(([i, a, t]) => `<button type="button" role="menuitem" data-do="${a}">${icon(i)}${t}</button>`).join('');
    m.dataset.id = id;
    if (m.hidden) this._from = document.activeElement;
    m.hidden = false;
    m.style.left = `${clamp(x - 240, 16, 1376 - 266)}px`;
    m.style.top = `${clamp(y + 12, 40, 1032 - 230)}px`;
    m.querySelector('button').focus({ preventScroll: true });
  }
  fav(id) { if (this.favs.has(id)) this.favs.delete(id); else this.favs.add(id); this.toast(this.favs.has(id) ? '즐겨찾는 노래에 넣었습니다' : '즐겨찾는 노래에서 뺐습니다'); this.showTrack(); this.paintTime(this.audio.currentTime); if (this.ref === 'favs') this.go('favs'); }

  /* ---------- 손과 자판 ---------- */
  bind() {
    const { el, audio } = this;
    this.main.addEventListener('scroll', () => this.onscroll(), { passive: true });
    el.addEventListener('click', (e) => {
      const d = e.target.closest('[data-do]');
      if (!this.menu.hidden) {
        const id = this.menu.dataset.id;
        this.menu.hidden = true;
        if (d) {
          if (d.dataset.do === 'play') this.play(id);
          if (d.dataset.do === 'after') { this.queue = this.queue.filter((t, i) => t !== id || i === this.at); this.at = Math.max(0, this.at - 0); this.queue.splice(this.queue.indexOf(this.track) + 1, 0, id); this.at = this.queue.indexOf(this.track); this.showTrack(); this.toast('바로 다음 곡으로 넣었습니다'); }
          if (d.dataset.do === 'fav') this.fav(id);
          if (d.dataset.do === 'album') { if (this.now) this.closeNow(); this.go('album:' + TRACKS[id].album); }
          return;
        }
      }
      const b = e.target.closest('button');
      if (!b) return;
      const { go, play, menu, station, all, act } = b.dataset;
      if (this.editing && b.classList.contains('item') && b.closest('details') && b.querySelector('em')) { b.classList.toggle('is-off'); return; }
      if (go) this.go(go);
      else if (b.hasAttribute('data-back')) this.go(this.stack.pop() || 'home', true);
      else if (play) {
        const box = b.closest('.song');
        if (play === this.track && this._src) { this.toggle(); return; }
        const from = box && box.dataset.from;
        if (from === 'queue') { this.play(play); return; }
        const list = box ? [...box.closest('ul, .page').querySelectorAll('.song')].map((n) => n.dataset.track) : null;
        this.play(play, list && list.length > 1 ? [...new Set(list)] : ALL, from);
      } else if (menu) { const r = this.pad.local(e); this.popup(menu, r[0], r[1]); } else if (station) this.station(station);
      else if (all) { const c = Kit.data.collection(all); const list = b.hasAttribute('data-mix') ? mix(c.tracks) : c.tracks; this.play(list[0], list, all); } else if (act) this.act(act, e);
      else if (b.closest('.np__notes')) { const rows = [...b.parentNode.children]; if (!this._src) this.start(); audio.currentTime = (rows.indexOf(b) / rows.length) * this.length + 0.01; this.paintTime(audio.currentTime); }
    });
    // 막대 끌기: 기울어진 화면에서도 맞도록 앱 좌표로 바꿔 셈합니다
    this.np.addEventListener('pointerdown', (e) => {
      const bar = e.target.closest('[data-bar]');
      const grab = e.target.closest('.np__grab');
      if (!bar && !grab) return;
      const t = bar || grab;
      try { t.setPointerCapture(e.pointerId); } catch (_) { /* 합성 이벤트 */ }
      const start = this.pad.local(e);
      this._drag = bar ? bar.dataset.bar : 'grab';
      const [x0, w] = this._drag === 'time' ? [52, 554] : [77, 495];
      const shift = this.np.dataset.panel ? 0 : 359;
      const move = (ev) => {
        const [x, y] = this.pad.local(ev);
        if (this._drag === 'grab') { this._dy = Math.max(0, y - start[1]); this.np.style.transition = 'none'; this.np.style.transform = `translateY(${this._dy}px)`; return; }
        const p = clamp((x - x0 - shift) / w);
        if (this._drag === 'vol') { audio.volume = p; this.paintVolume(); } else { this._to = p * this.length; this.paintTime(this._to); }
      };
      const up = () => {
        t.removeEventListener('pointermove', move);
        this.np.style.transition = '';
        if (this._drag === 'time' && this._to != null) { if (!this._src) { this._src = Kit.audio(this.track); audio.src = this._src; } audio.currentTime = this._to; }
        if (this._drag === 'grab') { if (this._dy > 170) this.closeNow(); else this.np.style.transform = ''; this._moved = this._dy > 6; }
        this._drag = this._to = null;
        this._dy = 0;
      };
      t.addEventListener('pointermove', move);
      t.addEventListener('pointerup', up, { once: true });
      t.addEventListener('pointercancel', up, { once: true });
      move(e);
    });
    this.np.addEventListener('keydown', (e) => {
      const bar = e.target.closest('[data-bar]');
      const d = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key];
      if (!bar || !d) return;
      e.preventDefault();
      e.stopPropagation();
      if (bar.dataset.bar === 'vol') { audio.volume = clamp(audio.volume + d * 0.06); this.paintVolume(); } else { audio.currentTime = clamp(audio.currentTime + d * 3, 0, this.length); this.paintTime(audio.currentTime); }
    });
    audio.addEventListener('ended', () => this.step(1, true));
    audio.addEventListener('canplaythrough', () => { this.loaded.add(this.track); });
    audio.addEventListener('pause', () => { if (this.playing && !audio.ended && audio.readyState > 2) this.setPlaying(false); });
    if ('mediaSession' in navigator) for (const [k, f] of [['play', () => this.start()], ['pause', () => this.pause()], ['previoustrack', () => this.step(-1)], ['nexttrack', () => this.step(1)]]) try { navigator.mediaSession.setActionHandler(k, f); } catch (_) { /* 지원하지 않는 동작 */ }
  }
  act(a, e) {
    if (a === 'side') this.el.classList.toggle('is-wide');
    if (a === 'edit') { this.editing = !this.editing; this.side.classList.toggle('is-edit', this.editing); this.side.querySelector('[data-act="edit"]').textContent = this.editing ? '완료' : '편집'; }
    if (a === 'toggle') this.toggle();
    if (a === 'prev') this.step(-1);
    if (a === 'next') this.step(1);
    if (a === 'shuffle') { const t = this.audio.currentTime; this.shuffle(); this.paintTime(t); }
    if (a === 'repeat') { this.repeat = !this.repeat; this.el.querySelectorAll('[data-act="repeat"]').forEach((b) => b.setAttribute('aria-pressed', this.repeat)); }
    if (a === 'open') this.openNow();
    if (a === 'close') { if (this._moved) this._moved = false; else this.closeNow(); }
    if (a === 'notes' || a === 'queue') this.setPanel(a);
    if (a === 'fav') this.fav(this.track);
    if (a === 'more') { const r = this.pad.local(e); this.popup(this.track, r[0], r[1] > 700 ? r[1] - 250 : r[1]); }
    if (a === 'airplay') this.audio.webkitShowPlaybackTargetPicker();
  }
  /** esc: 열려 있는 것을 하나 닫습니다. 닫을 것이 없으면 false */
  escape() {
    if (!this.menu.hidden) { this.menu.hidden = true; if (this._from) this._from.focus({ preventScroll: true }); return true; }
    if (this.now) { this.closeNow(); return true; }
    return false;
  }
  /** 자판에서 온 누름. 처리했으면 true */
  key(k) {
    if (k.typing) return false;
    const way = { ArrowDown: 1, ArrowUp: -1 }[k.code];
    if (way && !this.menu.hidden) { const b = [...this.menu.children]; b[(b.indexOf(document.activeElement) + way + b.length) % b.length].focus({ preventScroll: true }); return true; }
    const f = { Space: () => this.toggle(), F8: () => this.toggle(), F7: () => this.step(-1), F9: () => this.step(1), ArrowRight: () => this.step(1), ArrowLeft: () => this.step(-1), F4: () => { if (this.now) this.closeNow(); this.go('search'); } }[k.code];
    if (!f) return false;
    f();
    return true;
  }
}
