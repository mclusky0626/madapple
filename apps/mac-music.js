/* =====================================================================
   macOS의 음악 앱. 실제 화면의 치수를 재어 옮겼습니다: 사이드바 178pt, 카드 194 × 260pt, 떠 있는 재생 막대 626 × 48pt.

     const music = new MacMusic(win.body, { local, full, pass });
     music.play('idol'); music.go('new'); music.act('now');

   전체 화면 플레이어는 창이 맥 화면에 붙어 있으면 화면 전체를, 밖에 나와 있으면 제 창을 채웁니다.
   가사가 흐르는 자리에는 가사 대신 직접 쓴 감상 노트가 낱말 하나씩 밝아집니다.
   ===================================================================== */
import { NOTES, NAMES, UPDATED, EPISODES } from './music-notes.js';
import { Player, ALBUMS, TRACKS, LISTS, GENRES, ALL, NEWEST, MAKERS, STATIONS, esc, clamp, clock, mix, nameOf, byOf, byTitle, songsOf, tracksOf, kin, seek } from './player.js';

const Kit = window.Kit;
const icon = Kit.icon;
const L = (d, more = '') => `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/>${more}</svg>`;
const S = {
  search: L('M13.2 13.2L17.5 17.5M14.7 8.8a5.9 5.9 0 1 1-11.8 0 5.9 5.9 0 0 1 11.8 0z'),
  home: L('M2.6 9.2l6.5-5.9a1.4 1.4 0 0 1 1.8 0l6.5 5.9M4.2 8v7.9c0 .7.5 1.2 1.2 1.2h9.2c.7 0 1.2-.5 1.2-1.2V8', '<path d="M8 17v-4.6h4V17z" fill="currentColor"/>'),
  new: L('M3.9 3h4c.5 0 .9.4.9.9v4c0 .5-.4.9-.9.9h-4a.9.9 0 0 1-.9-.9v-4c0-.5.4-.9.9-.9zM12.1 3h4c.5 0 .9.4.9.9v4c0 .5-.4.9-.9.9h-4a.9.9 0 0 1-.9-.9v-4c0-.5.4-.9.9-.9zM3.9 11.2h4c.5 0 .9.4.9.9v4c0 .5-.4.9-.9.9h-4a.9.9 0 0 1-.9-.9v-4c0-.5.4-.9.9-.9zM12.1 11.2h4c.5 0 .9.4.9.9v4c0 .5-.4.9-.9.9h-4a.9.9 0 0 1-.9-.9v-4c0-.5.4-.9.9-.9z'),
  radio: L('M7.3 7.5a3.6 3.6 0 0 0 0 5M12.7 7.5a3.6 3.6 0 0 1 0 5M5.1 5.5a6.6 6.6 0 0 0 0 9M14.9 5.5a6.6 6.6 0 0 1 0 9M2.9 3.7a9.7 9.7 0 0 0 0 12.6M17.1 3.7a9.7 9.7 0 0 1 0 12.6', '<circle cx="10" cy="10" r="1.2" fill="currentColor"/>'),
  pin: L('M7.3 2.7h5.4M8.3 2.7l-.5 5.6c-1.9.8-3 2.2-3 3.8h10.4c0-1.6-1.1-3-3-3.8l-.5-5.6M10 12.1v5.4'),
  recent: L('M10 5.4V10H6.3M10 2.7a7.3 7.3 0 1 1 0 14.6 7.3 7.3 0 0 1 0-14.6z'),
  artist: L('M9.6 8.9L3.5 15.6c-.4.4-.4 1 0 1.3s.9.4 1.3 0l6.7-6.1M13 10.7a3.8 3.8 0 1 0-3.7-3.7A3.8 3.8 0 0 0 13 10.7zM10.4 4.4l5.2 5.2'),
  album: L('M5 6.9h10c.9 0 1.6.7 1.6 1.6v7.3c0 .9-.7 1.6-1.6 1.6H5c-.9 0-1.6-.7-1.6-1.6V8.5c0-.9.7-1.6 1.6-1.6zM5 4.6h10M6.4 2.5h7.2'),
  song: L('M8.2 15.1V4.9l6.3-1.4v3l-6.3 1.4', '<path d="M8.2 14.9c0 1.4-.9 2.2-2.1 2.2-1.1 0-1.8-.6-1.8-1.6 0-1.1.8-1.6 1.9-1.8l2-.3z" fill="currentColor"/>'),
  genre: L('M6 2.7v6.5M4.7 2.7h2.6M6 9.2c-1.3 0-1.9.7-1.9 1.5 0 .7-.6 1.1-1.1 1.7-1.1 1.5-.5 4.6 3 4.6s4.1-3.1 3-4.6c-.5-.6-1.1-1-1.1-1.7 0-.8-.6-1.5-1.9-1.5zM14.2 3.7v6M13.2 3.7h2M14.2 9.7c-1.1 0-1.6.6-1.6 1.3 0 .7-.6 1-1 1.5-.8 1.3-.2 4 2.6 4s3.4-2.7 2.6-4c-.4-.5-1-.8-1-1.5 0-.7-.5-1.3-1.6-1.3z'),
  lists: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.25" aria-hidden="true">${[3, 8.2, 13.4].flatMap((y) => [3, 8.2, 13.4].map((x) => `<rect x="${x}" y="${y}" width="3.6" height="3.6" rx=".9"/>`)).join('')}</svg>`,
  favs: L('M5 2.9h10c1.2 0 2.1.9 2.1 2.1v10c0 1.2-.9 2.1-2.1 2.1H5A2.1 2.1 0 0 1 2.9 15V5c0-1.2.9-2.1 2.1-2.1z', '<path d="M10 6l1.2 2.6 2.8.3-2.1 1.9.6 2.8L10 12.2l-2.5 1.4.6-2.8L6 8.9l2.8-.3z" fill="currentColor" stroke="none"/>'),
  list: L('M5 2.9h10c1.2 0 2.1.9 2.1 2.1v10c0 1.2-.9 2.1-2.1 2.1H5A2.1 2.1 0 0 1 2.9 15V5c0-1.2.9-2.1 2.1-2.1zM6.2 7.2h7.6M6.2 10.2h7.6M6.2 13.2h4.6'),
};
const TOP = [['search', '검색'], ['home', '홈'], ['new', '새로운 음악'], ['radio', '라디오']];
const SHELF = [['recent', '최근 추가된 항목'], ['artist', '아티스트'], ['album', '앨범'], ['song', '노래'], ['genre', '장르']];
const PINS = ['album:idol', 'list:night', 'album:lemon', 'album:kickback', 'list:city'];

/* ---------- 조각 ---------- */
const artOf = (ref) => ref.split(/:(.*)/)[1];
const pic = (src, w, h = w) => `<img src="${src}" alt="" width="${w}" height="${h}" loading="lazy" decoding="async" draggable="false">`;
const item = (k, t, g) => `<button type="button" data-go="${k}">${g}<span>${t}</span></button>`;
const head = (t, go) => (go ? `<h2><button type="button" data-go="${go}">${t}${icon('chevron')}</button></h2>` : `<h2>${t}</h2>`);
const rail = (t, items, { go, cls = '' } = {}) => `<section class="mm-sec ${cls}">${t ? head(t, go) : ''}<div class="mm-rail">${items.join('')}</div><button class="mm-more" type="button" data-slide aria-label="다음 항목 보기" tabindex="-1">${icon('chevron')}</button></section>`;
const cell = (ref) => `<button class="mm-cell" type="button" data-go="${ref}">${pic(Kit.cover(artOf(ref)), 152)}<b>${esc(nameOf(ref))}</b><i>${esc(byOf(ref))}</i></button>`;
const face = (n) => `<button class="mm-cell mm-cell--face" type="button" data-go="artist:${esc(n)}">${pic(Kit.cover(n), 152)}<b>${esc(n)}</b></button>`;
const card = (ref, note, more = byOf(ref)) => { const o = ALBUMS[artOf(ref)] || LISTS[artOf(ref)]; return `<button class="mm-card" type="button" data-go="${ref}" style="--c:${o.tint};--on:${o.tone === 'light' ? '#1d1d1f' : '#fff'}">${pic(Kit.cover(artOf(ref)), 194)}<span><i>${note}</i><b>${esc(nameOf(ref))}</b><em>${esc(more)}</em></span></button>`; };
const feature = (ref, note, text) => `<button class="mm-feat" type="button" data-go="${ref}"><small>${note}</small><b>${esc(nameOf(ref))}</b><i>${esc(byOf(ref))}</i><span>${pic(Kit.cover(artOf(ref)), 265, 177)}<em>${text}</em></span></button>`;
const dots = (id) => `<button class="mm-dots" type="button" data-menu="${id}" aria-label="${esc(TRACKS[id].title)} 더 보기">${icon('more')}</button>`;
const song = (id, from) => `<li class="song" data-track="${id}" data-from="${from}"><button type="button" data-play="${id}"><span class="mm-art">${pic(Kit.cover(TRACKS[id].album, true), 43)}</span><span><b>${esc(TRACKS[id].title)}</b><i>${esc(TRACKS[id].artist)}</i></span></button>${dots(id)}</li>`;
const columns = (t, list, go, from = 'new') => { const c = []; for (let i = 0; i < list.length; i += 4) c.push(`<ul class="mm-songs">${list.slice(i, i + 4).map((s) => song(s, from)).join('')}</ul>`); return rail(t, c, { go }); };
const tile = (g) => `<button class="mm-tile" type="button" data-go="genre:${g.id}" style="--c:${g.tint}">${pic(Kit.cover(g.art), 156, 88)}<b>${NAMES[g.id]}</b></button>`;
const grid = (t, refs) => `<h1>${t}</h1><div class="mm-grid">${refs.map(cell).join('')}</div>`;
const table = (list, from, art = true) => `<div class="mm-cols" aria-hidden="true"><i>노래</i><i>아티스트</i><i>앨범</i><i>시간</i></div><ul class="mm-table">${list.map((id, i) => `<li class="song" data-track="${id}" data-from="${from}"><button type="button" data-play="${id}"><span class="mm-art">${art ? pic(Kit.cover(TRACKS[id].album, true), 34) : `<u>${i + 1}</u>`}</span><b>${esc(TRACKS[id].title)}</b><i>${esc(TRACKS[id].artist)}</i><i>${esc(ALBUMS[TRACKS[id].album].title)}</i><i>0:30</i></button>${dots(id)}</li>`).join('')}</ul>`;
const station = (id, note, art, text) => `<button class="mm-feat" type="button" data-station="${id}"><small>${note}</small><b>${STATIONS[id][0]}</b><i>madapple 라디오</i><span>${pic(Kit.pic(art, 'radio'), 265, 177)}<em>${text}</em></span></button>`;

const PAGES = {
  home: () => `<h1>홈</h1>${rail('나를 위한 추천', [
    `<button class="mm-card" type="button" data-station="you" style="--c:#2a1a2c;--on:#fff">${pic(Kit.pic('station'), 194)}<span><i>나만을 위한 추천</i><b>나만의 스테이션</b><em>마흔네 곡을 아무 순서로</em></span></button>`,
    card('album:irisout', '최근에 자주 들은 음악'), card('list:oshi', '업데이트된 플레이리스트', 'YOASOBI, QUEEN BEE, GEMN, natori 외'), card('album:lilac', '새로운 앨범'), card('album:mayonaka', '1979년에서 온 추천'), card('list:night', '업데이트된 플레이리스트', 'ZUTOMAYO, imase, tuki. 외'), card('album:value', '이어 듣기'),
  ], { cls: 'mm-sec--cards' })}
    ${rail('최근 재생한 음악', ['album:idol', 'album:kickback', 'list:city', 'album:lemon', 'album:kyougen', 'album:nightdancer', 'list:anime', 'album:suzume'].map(cell), { go: 'recent' })}
    ${rail('비슷한 음악 스테이션', ['Kenshi Yonezu', 'Ado', 'QUEEN BEE', 'RADWIMPS', 'King Gnu', 'Hikaru Utada', 'Eve'].map((n) => `<button class="mm-cell" type="button" data-station="artist:${n}">${pic(Kit.cover(n), 152)}<b>${n}</b><i>그리고 비슷한 아티스트</i></button>`))}
    ${rail('새로 나온 앨범', NEWEST.slice(0, 8).map((a) => cell('album:' + a)), { go: 'album' })}`,
  new: () => `<h1>새로운 음악</h1>${rail('', [
    feature('list:oshi', '업데이트된 플레이리스트', '세 시즌의 오프닝과 엔딩, 그리고 B코마치.'),
    station('night', '새 라디오 방송', 'night', '이어폰을 꽂고 나서야 시작되는 노래들.'),
    feature('album:irisout', '극장판 주제가', '화면은 동그랗게 닫혀도 노래는 안 끝납니다.'),
    feature('album:serenade', '새 싱글', '원작을 다 읽은 사람이 쓴 작별 인사.'),
    feature('album:nightdancer', '서울에서 먼저 춤춘 노래', '멜론 TOP 100에 들어온 첫 J-팝.'),
  ], { cls: 'mm-sec--feats' })}${columns('인기 신곡', ['serenade', 'kira', 'testme', 'irisout', 'elf', 'fatal', 'burning', 'rule', 'lilac', 'value', 'bling', 'haru'], 'song')}
    ${rail('이번 주에 새로 나온 음악', NEWEST.slice(0, 9).map((a) => cell('album:' + a)), { go: 'album' })}
    ${rail('화면에서 튀어나온 노래', ['album:suzume', 'album:collins', 'album:uta', 'album:specialz', 'album:zankyo', 'album:pretender', 'album:yusha'].map(cell), { go: 'genre:screen' })}`,
  radio: () => `<h1>라디오</h1>${rail('', [station('all', '하루 종일', 'all', '1979년부터 올해까지, 순서 없이.'), station('anime', '밤 12시까지', 'anime', '한 곡에 1분 30초, 아무도 건너뛰지 않습니다.'), station('city', '새벽에만', 'city', '이어폰이 나오기를 오래 기다린 노래들.'), station('roar', '이웃이 없을 때', 'roar', '볼륨은 끝까지, 창문은 꼭 닫고.'), station('oshi', '앙코르', 'oshi', '맨 앞줄은 이미 분홍색입니다.')], { cls: 'mm-sec--feats' })}
    ${rail('최신 라디오 에피소드', [0, 2, 4].map((k) => `<div class="mm-eps">${EPISODES.slice(k, k + 2).map(([a, t, x, id]) => `<button class="mm-ep" type="button" data-play="${id}">${pic(Kit.cover(a), 76)}<span><b>${t}</b><i>${x}</i></span></button>`).join('')}</div>`))}
    ${rail('아티스트 스테이션', ['YOASOBI', 'ZUTOMAYO', 'LiSA', 'Aimer', 'natori', 'Vaundy', 'Aimyon'].filter((n) => MAKERS.includes(n)).map((n) => `<button class="mm-cell mm-cell--face" type="button" data-station="artist:${n}">${pic(Kit.cover(n), 152)}<b>${n}</b></button>`))}`,
  recent: () => grid('최근 추가된 항목', ['list:oshi', 'album:serenade', 'album:kira', 'album:irisout', 'list:night', 'album:lilac', 'album:burning', 'list:city', 'album:bling', 'album:mayonaka', 'album:kyougen', 'list:anime', 'album:specialz', 'album:nightdancer', 'album:lemon', 'album:idol']),
  album: () => grid('앨범', NEWEST.map((a) => 'album:' + a)),
  artist: () => `<h1>아티스트</h1><div class="mm-grid">${MAKERS.map(face).join('')}</div>`,
  song: () => `<h1>노래</h1>${table([...ALL].sort(byTitle), 'song')}`,
  genre: () => `<h1>장르</h1><div class="mm-tiles">${GENRES.map(tile).join('')}</div>`,
  lists: () => grid('모든 플레이리스트', Object.keys(LISTS).map((l) => 'list:' + l)),
  favs: (app) => `<h1>즐겨찾는 노래</h1>${app.favs.size ? table(ALL.filter((t) => app.favs.has(t)), 'favs') : '<p class="mm-none">아직 없습니다. 곡 옆의 점 세 개를 눌러 별을 달아 보세요.</p>'}`,
  search: () => '<div class="mm-found"></div>',
};
function detail(ref) {
  const [kind, id] = ref.split(/:(.*)/);
  if (kind === 'artist') {
    const songs = songsOf(id);
    const lists = Object.keys(LISTS).filter((l) => LISTS[l].tracks.some((t) => songs.includes(t)));
    return `<header class="mm-head mm-head--face">${pic(Kit.cover(id), 172)}<div><h1>${esc(id)}</h1><small>${songs.length}곡</small><span><button class="mm-go" type="button" data-all="${esc(ref)}">${icon('play')}재생</button><button class="mm-go" type="button" data-station="${esc(ref)}">${S.radio}스테이션</button></span></div></header>
      ${columns('인기 곡', songs, '', esc(ref))}${rail('앨범', NEWEST.filter((a) => ALBUMS[a].artist === id).map((a) => cell('album:' + a)))}${lists.length ? rail('이 아티스트가 담긴 플레이리스트', lists.map((l) => cell('list:' + l))) : ''}`;
  }
  const c = Kit.data.collection(ref);
  const near = kind === 'album' ? kin(id) : null;
  return `<header class="mm-head">${pic(Kit.cover(c.art), 230)}<div><h1>${esc(nameOf(ref))}</h1><p>${kind === 'album' ? `<button type="button" data-go="artist:${esc(c.artist)}">${esc(c.artist)}</button>` : esc(byOf(ref))}</p><small>${kind === 'album' ? `J-팝, ${c.year}년` : kind === 'list' ? UPDATED[id] : `${c.tracks.length}곡`}</small>
    <span><button class="mm-go" type="button" data-all="${ref}">${icon('play')}재생</button><button class="mm-go" type="button" data-all="${ref}" data-mix>${icon('shuffle')}임의 재생</button></span></div></header>${table(c.tracks, ref, kind !== 'album')}
    <p class="mm-from">30초 미리듣기, iTunes 제공.${kind === 'album' ? ` <a href="${Kit.link(id)}" target="_blank" rel="noopener">Apple Music에서 전곡 듣기</a>` : ''}</p>
    ${near ? rail(near.own ? `${esc(ALBUMS[id].artist)}의 다른 앨범` : '함께 듣기 좋은 앨범', near.list.map((a) => cell('album:' + a))) : rail('다른 플레이리스트', Object.keys(LISTS).filter((l) => l !== id).map((l) => cell('list:' + l)))}`;
}
/** 낱말마다 나누어 둡니다. 노래가 흐르는 만큼 하나씩 밝아집니다 */
const words = (l) => `<button type="button">${l.split(' ').map((w) => `<span>${w}</span>`).join(' ')}</button>`;

export class MacMusic extends Player {
  constructor(el, host) {
    super(el);
    Object.assign(this, { host, now: false, panel: '', face: 'notes', stack: [], pages: {} });
    el.classList.add('mm');
    const act = (k, name, cls = '', pressed) => `<button type="button" data-act="${k}" aria-label="${name}"${cls ? ` class="${cls}"` : ''}${pressed ? ' aria-pressed="false"' : ''}>${icon({ toggle: 'play', notes: 'lyrics', loud: 'volume-high', pass: 'airplay' }[k] || k)}</button>`;
    const transport = `${act('shuffle', '임의 재생', 'mm-on', true)}${act('prev', '이전 곡')}${act('toggle', '재생')}${act('next', '다음 곡')}${act('repeat', '한 곡 반복', 'mm-on', true)}`;
    el.innerHTML = `
      <main class="mm__main"></main>
      <div class="mm__top" data-grab><button class="mm__back" type="button" data-back aria-label="뒤로" hidden>${icon('back')}</button><label class="mm__find" hidden>${S.search}<input type="search" placeholder="Apple Music" aria-label="음악 검색" autocomplete="off" spellcheck="false"></label></div>
      <aside class="side"><nav aria-label="음악">${TOP.map(([k, t]) => item(k, t, S[k])).join('')}
        <h3>보관함</h3><details open><summary>${S.pin}<span>고정</span></summary>${PINS.map((r) => item(r, esc(nameOf(r).replace(/ - (Single|EP)$/, '')), pic(Kit.cover(artOf(r), true), 20))).join('')}</details>${SHELF.map(([k, t]) => item(k, t, S[k])).join('')}
        <h3>플레이리스트</h3>${item('lists', '모든 플레이리스트', S.lists)}${item('favs', '즐겨찾는 노래', S.favs)}${Object.keys(LISTS).map((l) => item('list:' + l, NAMES[l], S.list)).join('')}</nav>
        <p class="mm__me">${pic(Kit.img('avatar.jpg'), 24)}madapple</p></aside>
      <aside class="mm__panel" inert><h2></h2><div class="mm__notes"></div><ul class="mm__queue"></ul></aside>
      <div class="mm__bar" role="group" aria-label="재생 막대">${transport}
        <button class="what" type="button" data-act="now" aria-label="전체 화면 플레이어 열기"><img alt="" width="31" height="31"><span><b></b><i></i></span></button>
        ${act('more', '더 보기')}${act('notes', '감상 노트', '', true)}${act('queue', '다음에 재생', '', true)}${act('pass', 'iPhone으로 넘기기')}${act('loud', '음량')}
        <div class="mm__line" role="slider" tabindex="0" aria-label="재생 위치" aria-valuemin="0" aria-valuemax="30" data-bar><i></i></div>
        <label class="mm__vol" hidden><input type="range" min="0" max="100" value="100" aria-label="음량" style="--p:100%"></label></div>
      <div class="mm__menu" role="menu" hidden></div>
      <div class="mm__toast" role="status"></div>
      <div class="mx is-paused" inert>
        <canvas class="mx__bg" width="48" height="36" aria-hidden="true"></canvas>
        <button class="mx__pill mx__close" type="button" data-act="now" aria-label="전체 화면 플레이어 닫기">${icon('close')}</button>
        <label class="mx__pill mx__vol">${icon('volume')}<input type="range" min="0" max="100" value="100" aria-label="음량" style="--p:100%">${icon('volume-high')}</label>
        <div class="mx__left"><img class="mx__art" alt="" width="378" height="378" draggable="false"><p class="mx__name"><b></b><i></i></p>
          <button class="mx__round" type="button" data-act="fav" aria-label="즐겨찾기" aria-pressed="false"></button><button class="mx__round" type="button" data-act="more" aria-label="더 보기">${icon('more')}</button>
          <div class="mx__line" role="slider" tabindex="0" aria-label="재생 위치" aria-valuemin="0" aria-valuemax="30" data-bar><i></i></div><p class="mx__clock"><span></span><span>iTunes 제공 미리듣기</span><span></span></p>
          <div class="mx__ctl">${transport}</div></div>
        <div class="mx__notes"><div></div></div><div class="mx__queue"><h2>다음에 재생</h2><ul></ul></div>
        <div class="mx__pill mx__tabs"><button type="button" data-face="notes" aria-label="감상 노트">${icon('lyrics')}</button><button type="button" data-face="queue" aria-label="다음에 재생">${icon('queue')}</button></div>
      </div>`;
    const q = (s) => el.querySelector(s);
    Object.assign(this, { main: q('.mm__main'), side: q('.side'), bar: q('.mm__bar'), menu: q('.mm__menu'), full: q('.mx'), find: q('.mm__find input'), box: q('.mm__panel') });
    this.vols = [...el.querySelectorAll(':is(.mm__vol, .mx__vol) input')];
    if (!this.loud) q('.mx__vol').hidden = true;
    this.bind(el);
    this.bind(this.full);
    this.go('home');
    this.showTrack();
    this.setFace('notes');
  }
  /** 창 안과 전체 화면을 함께 찾습니다. 전체 화면은 맥 화면으로 옮겨 가기도 합니다 */
  all(s) { return [...new Set([...this.el.querySelectorAll(s), ...this.full.querySelectorAll(s)])]; }

  /* ---------- 화면 ---------- */
  go(ref, back) {
    if (this.page) this.page.__y = this.main.scrollTop;
    if (!back && ref !== this.ref) { if (ref.includes(':') && this.ref) this.stack.push(this.ref); else this.stack = []; }
    let page = this.pages[ref];
    if (!page || ref === 'favs') {
      if (page) page.remove();
      page = this.pages[ref] = document.createElement('div');
      page.className = 'mm-page';
      page.innerHTML = PAGES[ref] ? PAGES[ref](this) : detail(ref);
      this.main.append(page);
    }
    for (const p of this.main.children) p.hidden = p !== page;
    const same = ref === this.ref;
    this.page = page;
    this.ref = ref;
    if (ref === 'search') this.search();
    this.main.scrollTop = back ? page.__y || 0 : same ? 0 : page.__y || 0;
    this.side.querySelectorAll('[data-go]').forEach((b) => { if (b.dataset.go === ref) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
    this.el.querySelector('.mm__back').hidden = !this.stack.length;
    this.el.querySelector('.mm__find').hidden = ref !== 'search';
    this.mark();
  }
  search() {
    const out = this.page.firstChild;
    const k = this.find.value.trim().toLowerCase();
    if (k) {
      const { songs, refs } = seek(k);
      out.innerHTML = songs.length || refs.length ? `${refs.length ? `<h2>앨범과 플레이리스트</h2><div class="mm-grid">${refs.map(cell).join('')}</div>` : ''}${songs.length ? `<h2>노래</h2>${table(songs, 'search')}` : ''}` : `<p class="mm-none">‘${esc(this.find.value)}’에 맞는 음악이 없습니다. ‘최애의 아이’, ‘요네즈’, ‘시티팝’으로 찾아보세요.</p>`;
    } else out.innerHTML = `<h2>카테고리 둘러보기</h2><div class="mm-tiles">${GENRES.map(tile).join('')}</div>`;
    this.mark();
  }

  /* ---------- 재생 ---------- */
  onplaying(on) {
    this.full.classList.toggle('is-paused', !on);
    this.all('[data-act="toggle"]').forEach((b) => { b.innerHTML = icon(on ? 'pause' : 'play'); b.setAttribute('aria-label', on ? '일시 정지' : '재생'); });
    this.mark();
  }
  showTrack() {
    const id = this.track;
    const t = TRACKS[id];
    const { bar, full } = this;
    bar.querySelector('img').src = Kit.cover(t.album, true);
    full.querySelector('.mx__art').src = Kit.cover(t.album);
    const star = this.favs.has(id);
    for (const n of [bar.querySelector('.what'), full.querySelector('.mx__name')]) { n.querySelector('b').innerHTML = `${esc(t.title)}${star ? `<s>${icon('star-fill')}</s>` : ''}`; n.querySelector('i').textContent = `${t.artist} — ${ALBUMS[t.album].title}`; }
    const fav = full.querySelector('[data-act="fav"]');
    fav.innerHTML = icon(star ? 'star-fill' : 'star');
    fav.setAttribute('aria-pressed', star);
    this.all('[data-act="shuffle"]').forEach((b) => b.setAttribute('aria-pressed', !!this.order));
    const lines = NOTES[id].map(words).join('');
    this.rows = [this.el.querySelector('.mm__notes'), full.querySelector('.mx__notes div')].map((n) => { n.innerHTML = lines; return [...n.children]; });
    const next = [...this.queue.slice(this.at + 1), ...this.queue.slice(0, this.at)].slice(0, 11).map((s) => song(s, 'queue')).join('');
    this.el.querySelector('.mm__queue').innerHTML = full.querySelector('.mx__queue ul').innerHTML = next;
    this._line = this._word = -2;
    this.wash(full.querySelector('.mx__bg'), t.album);
    this.paintTime(0);
    this.mark();
    super.showTrack();
  }
  mark() {
    this.all('.song').forEach((n) => { const on = n.dataset.track === this.track && !!this._src; n.classList.toggle('is-on', on); n.classList.toggle('is-going', on && this.playing); });
  }
  paintTime(t) {
    const p = clamp(t / this.length);
    this.all('[data-bar]').forEach((b) => { b.style.setProperty('--p', p.toFixed(4)); b.setAttribute('aria-valuenow', Math.round(t)); b.setAttribute('aria-valuetext', `${clock(this.length)} 중 ${clock(t)}`); });
    const c = this.full.querySelector('.mx__clock').children;
    c[0].textContent = clock(t);
    c[2].textContent = '−' + clock(Math.max(0, this.length - t));
    // 지금 줄과, 그 줄에서 밝아진 낱말
    const n = this.rows[0].length;
    const x = p * n + 0.02;
    const line = this._src ? Math.min(n - 1, Math.floor(x)) : -1;
    const lit = line < 0 ? 0 : Math.ceil((x - line) * 1.35 * this.rows[0][line].children.length);
    if (line !== this._line) {
      this._line = line;
      this._word = -1;
      for (const rows of this.rows) {
        rows.forEach((r, i) => { r.classList.toggle('is-on', i === Math.max(0, line)); r.style.setProperty('--far', Math.min(4, Math.abs(i - Math.max(0, line)))); if (i !== line) for (const w of r.children) w.classList.toggle('is-lit', i < line); });
        const on = rows[Math.max(0, line)];
        const box = on.parentNode;
        if (box.classList.contains('mm__notes')) box.scrollTo({ top: Math.max(0, on.offsetTop - 70), behavior: 'smooth' }); else box.style.transform = `translateY(${rows[0].offsetTop - on.offsetTop}px)`;
      }
    }
    if (lit !== this._word && line >= 0) { this._word = lit; for (const rows of this.rows) [...rows[line].children].forEach((w, i) => w.classList.toggle('is-lit', i < lit)); }
  }
  volume(v) {
    this.audio.volume = clamp(v);
    this.vols.forEach((n) => { n.value = v * 100; n.style.setProperty('--p', `${v * 100}%`); });
    this.el.dispatchEvent(new CustomEvent('app-volume', { bubbles: true, detail: v }));
  }

  /* ---------- 전체 화면 플레이어 ---------- */
  openNow() {
    if (this.now) return;
    this.now = true;
    this.menu.hidden = true;
    const at = this.host.full(this.full, true); // 맥 화면 전체를 덮을 때의 처음 자리
    const f = this.full;
    f.style.setProperty('--u', at ? '1px' : `${this.el.clientWidth / 1352}px`);
    f.style.transition = 'none';
    f.style.transform = at ? `translate(${at[0]}px, ${at[1]}px) scale(${at[2]}, ${at[3]})` : '';
    void f.offsetWidth;
    f.style.transition = '';
    f.style.transform = '';
    f.classList.add('is-on');
    f.inert = false;
    this._line = -2;
    this.paintTime(this.audio.currentTime);
    const b = f.querySelector('.mx__close');
    if (document.activeElement && document.activeElement.matches(':focus-visible')) b.focus({ preventScroll: true });
  }
  closeNow(quick) {
    if (!this.now) return;
    this.now = false;
    const f = this.full;
    f.classList.remove('is-on');
    f.inert = true;
    clearTimeout(this._home);
    this.host.full(f, false);
    if (quick) this.el.append(f); else this._home = setTimeout(() => { if (!this.now) this.el.append(f); }, 420);
  }
  setFace(k) {
    this.face = this.full.dataset.face = this.face === k && this.now ? '' : k;
    this.full.querySelectorAll('[data-face]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.face === this.face));
  }
  setPanel(k) {
    this.panel = this.panel === k ? '' : k;
    this.el.classList.toggle('has-panel', !!this.panel);
    this.box.inert = !this.panel;
    if (this.panel) { this.box.dataset.panel = this.panel; this.box.querySelector('h2').textContent = this.panel === 'notes' ? '감상 노트' : '다음에 재생'; }
    for (const p of ['notes', 'queue']) this.bar.querySelector(`[data-act="${p}"]`).setAttribute('aria-pressed', this.panel === p);
    this._line = -2;
    this.paintTime(this.audio.currentTime);
  }
  toast(text) { const t = this.el.querySelector('.mm__toast'); t.textContent = text; t.classList.add('is-on'); clearTimeout(this._toast); this._toast = setTimeout(() => t.classList.remove('is-on'), 2200); }

  popup(id, e) {
    const star = this.favs.has(id);
    const m = this.menu;
    m.innerHTML = [['play', '재생'], ['after', '바로 다음에 재생'], ['radio', '스테이션 생성'], ['-'], ['fav', star ? '즐겨찾기 해제' : '즐겨찾기'], ['-'], ['album', '앨범으로 이동'], ['artist', '아티스트로 이동'], ['store', 'Apple Music에서 보기']].map(([a, t]) => (t ? `<button type="button" role="menuitem" data-do="${a}">${t}</button>` : '<hr>')).join('');
    m.dataset.id = id;
    this._from = document.activeElement;
    m.hidden = false;
    // 전체 화면이면 그 위에, 아니면 창 위에 엽니다
    const box = this.now ? this.full : this.el;
    box.append(m);
    const r = e.target.closest('button');
    let [x, y] = [r.offsetWidth / 2, r.offsetHeight];
    for (let n = r; n && n !== box; n = n.offsetParent) { x += n.offsetLeft - n.scrollLeft; y += n.offsetTop - (n === r ? 0 : n.scrollTop); }
    m.style.left = `${clamp(x - 190, 10, box.clientWidth - m.offsetWidth - 10)}px`;
    m.style.top = `${clamp(y + 4, 10, box.clientHeight - m.offsetHeight - 10)}px`;
    if (!e.detail) m.querySelector('button').focus({ preventScroll: true });
  }
  chose(name, id) {
    if (name === 'play') this.play(id);
    if (name === 'after') this.after(id);
    if (name === 'fav') this.fav(id);
    if (name === 'radio') this.station(`artist:${TRACKS[id].artist}`);
    if (name === 'store') window.open(Kit.link(id), '_blank', 'noopener');
    if (name === 'album' || name === 'artist') { this.closeNow(); this.go(name === 'album' ? `album:${TRACKS[id].album}` : `artist:${TRACKS[id].artist}`); }
  }

  /* ---------- 손과 자판 ---------- */
  bind(root) {
    root.addEventListener('click', (e) => {
      if (root === this.el && this.full.contains(e.target)) return; // 전체 화면은 제 몫을 스스로 받습니다
      const d = e.target.closest('[data-do]');
      if (!this.menu.hidden && !d) { this.menu.hidden = true; if (e.target.closest('[data-menu], [data-act="more"]')) return; }
      if (!e.target.closest('.mm__vol, [data-act="loud"]')) this.el.querySelector('.mm__vol').hidden = true;
      const b = e.target.closest('button');
      if (!b) return;
      if (d) { this.menu.hidden = true; this.chose(d.dataset.do, this.menu.dataset.id); return; }
      const { go, play, menu, station: st, all, act, face: f } = b.dataset;
      if (go) this.go(go);
      else if ('back' in b.dataset) this.go(this.stack.pop() || 'home', true);
      else if ('slide' in b.dataset) { const r = b.parentNode.querySelector('.mm-rail'); r.scrollBy({ left: r.scrollLeft + r.clientWidth > r.scrollWidth - 8 ? -r.scrollWidth : r.clientWidth * 0.82, behavior: 'smooth' }); } else if (play) {
        if (play === this.track && this._src) { this.toggle(); return; }
        const box = b.closest('.song');
        const from = box && box.dataset.from;
        if (from === 'queue') { this.play(play); return; }
        const list = box ? [...box.closest('ul, .mm-page').querySelectorAll('.song')].map((n) => n.dataset.track) : null;
        this.play(play, list && list.length > 1 ? [...new Set(list)] : ALL, from);
      } else if (menu) this.popup(menu, e);
      else if (st) this.station(st);
      else if (all) { const l = tracksOf(all); const list = 'mix' in b.dataset ? mix(l) : l; this.play(list[0], list, all); } else if (f) this.setFace(f);
      else if (act) this.act(act, null, e);
      else if (b.closest('.mm__notes, .mx__notes')) { const rows = [...b.parentNode.children]; this.jump((rows.indexOf(b) / rows.length) * this.length + 0.01); if (!this.playing) this.start(); this.paintTime(this.audio.currentTime); }
    });
    if (root === this.el) {
      this.find.addEventListener('input', () => this.search());
      this.side.querySelector('nav').addEventListener('scroll', () => {}, { passive: true });
    }
    root.querySelectorAll('input[type="range"]').forEach((n) => { if (root === this.full || !this.full.contains(n)) n.addEventListener('input', () => this.volume(n.value / 100)); });
    // 재생 막대: 기울어진 화면에서도 맞도록 요소의 좌표로 바꿔 셈합니다
    root.querySelectorAll('[data-bar]').forEach((bar) => {
      if (root === this.el && this.full.contains(bar)) return;
      let to = null;
      const move = (e) => { const r = bar.getBoundingClientRect(); to = clamp((e.clientX - r.left) / r.width) * this.length; this.paintTime(to); };
      bar.addEventListener('pointerdown', (e) => { this._drag = true; try { bar.setPointerCapture(e.pointerId); } catch (_) { /* 합성 이벤트 */ } bar.classList.add('is-held'); move(e); bar.addEventListener('pointermove', move); });
      const up = () => { if (!this._drag) return; this._drag = false; bar.classList.remove('is-held'); bar.removeEventListener('pointermove', move); if (to !== null) this.jump(to); to = null; };
      for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) bar.addEventListener(t, up);
      bar.addEventListener('keydown', (e) => { const d = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key]; if (!d) return; e.preventDefault(); e.stopPropagation(); this.jump(clamp(this.audio.currentTime + d * 3, 0, this.length)); this.paintTime(this.audio.currentTime); });
    });
  }
  /** 단추, 메뉴 막대, 제어 센터가 모두 이리로 옵니다 */
  act(name, v, e) {
    if (name === 'toggle') this.toggle();
    if (name === 'prev') this.step(-1);
    if (name === 'next') this.step(1);
    if (name === 'shuffle') { const t = this.audio.currentTime; this.shuffle(); this.paintTime(t); }
    if (name === 'repeat') { this.repeat = !this.repeat; this.all('[data-act="repeat"]').forEach((b) => b.setAttribute('aria-pressed', this.repeat)); }
    if (name === 'now') { if (this.now) this.closeNow(); else this.openNow(); }
    if (name === 'notes' || name === 'queue') this.setPanel(name);
    if (name === 'more') this.popup(this.track, e);
    if (name === 'pass') this.host.pass();
    if (name === 'loud') { if (this.loud) { const n = this.el.querySelector('.mm__vol'); n.hidden = !n.hidden; } else this.audio.muted = !this.audio.muted; }
    if (name === 'go') { this.closeNow(); this.go(v); }
    if (['fav', 'radio', 'album', 'store'].includes(name)) this.chose(name, this.track);
  }
  /** esc: 열려 있는 것을 하나 닫습니다. 닫을 것이 없으면 false */
  escape() {
    if (!this.menu.hidden) { this.menu.hidden = true; if (this._from) this._from.focus({ preventScroll: true }); return true; }
    if (this.now) { this.closeNow(); return true; }
    if (this.panel) { this.setPanel(this.panel); return true; }
    return false;
  }
  /** 자판에서 온 누름. 처리했으면 true */
  key({ code }) {
    const way = { ArrowDown: 1, ArrowUp: -1 }[code];
    if (way && !this.menu.hidden) { const b = [...this.menu.querySelectorAll('button')]; b[(b.indexOf(document.activeElement) + way + b.length) % b.length].focus({ preventScroll: true }); return true; }
    const f = { Space: () => this.toggle(), F8: () => this.toggle(), F7: () => this.step(-1), F9: () => this.step(1), ArrowRight: () => this.step(1), ArrowLeft: () => this.step(-1) }[code];
    if (!f) return false;
    f();
    return true;
  }
}
