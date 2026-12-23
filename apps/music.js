/* =====================================================================
   아이패드 음악 앱. 보내 준 화면을 재어 옮긴 배치에 J-팝 마흔네 곡을 담았습니다.

     왼쪽 사이드바 · 가운데 내용 · 떠 있는 재생 막대 · 지금 재생 중(감상 노트, 다음 곡)
   ===================================================================== */
import { NOTES, NAMES, UPDATED, EPISODES } from './music-notes.js';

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
const nameOf = (ref) => { const [k, id] = ref.split(/:(.*)/); return k === 'album' ? ALBUMS[id].title : k === 'artist' ? id : NAMES[id]; };
const byOf = (ref) => { const [k, id] = ref.split(/:(.*)/); return k === 'album' ? ALBUMS[id].artist : { list: 'madapple', genre: '장르', artist: '아티스트' }[k]; };
const pic = (src, w, h = w) => `<img src="${src}" alt="" width="${w}" height="${h}" loading="lazy" decoding="async" draggable="false">`;
const head = (t, go) => (go ? `<h2><button type="button" data-go="${go}">${t}${icon('chevron')}</button></h2>` : `<h2>${t}</h2>`);
const rail = (t, items, { go, cls = '' } = {}) => `<section class="sec ${cls}">${t ? head(t, go) : ''}<div class="rail">${items.join('')}</div></section>`;
const cell = (ref) => `<button class="cell" type="button" data-go="${ref}">${pic(Kit.cover(ref.split(':')[1]), 185)}<b>${esc(nameOf(ref))}</b><i>${esc(byOf(ref))}</i></button>`;
const face = (n) => `<button class="cell cell--face" type="button" data-go="artist:${esc(n)}">${pic(Kit.cover(n), 185)}<b>${esc(n)}</b></button>`;
const card = (ref, note) => { const id = ref.split(':')[1]; return `<button class="tcard tcard--crop" type="button" data-go="${ref}" style="--tint:${(ALBUMS[id] || LISTS[id]).tint};--on:${(ALBUMS[id] || LISTS[id]).tone === 'light' ? '#1d1d1f' : '#fff'}">${pic(Kit.cover(id), 236)}<span><i>${note}</i><b>${esc(nameOf(ref))}</b><em>${esc(byOf(ref))}</em></span></button>`; };
const feature = (ref, note, text) => `<button class="feat" type="button" data-go="${ref}"><small>${note}</small><b>${esc(nameOf(ref))}</b><i>${esc(byOf(ref))}</i><span>${pic(Kit.cover(ref.split(':')[1]), 321, 214)}<em>${text}</em></span></button>`;
const live = (id) => `<button class="live" type="button" data-station="${id}"><span>${pic(Kit.pic(id, 'radio'), 185, 104)}<u>LIVE</u></span>지금 감상하기</button>`;
const song = (id, from) => `<li class="song" data-track="${id}"${from ? ` data-from="${from}"` : ''}><button type="button" data-play="${id}">${pic(Kit.cover(TRACKS[id].album, true), 48)}<span><b>${esc(TRACKS[id].title)}</b><i>${esc(TRACKS[id].artist)}</i></span></button><button class="dots" type="button" data-menu="${id}" aria-label="${esc(TRACKS[id].title)} 더 보기">${icon('more')}</button></li>`;
const columns = (t, list, go, from = 'new') => { const c = []; for (let i = 0; i < list.length; i += 4) c.push(`<ul class="songs">${list.slice(i, i + 4).map((s) => song(s, from)).join('')}</ul>`); return rail(t, c, { go }); };

const STATIONS = {
  you: ['나만의 스테이션', ALL], all: ['제이팝 온종일', ALL], oshi: ['최애 라디오', LISTS.oshi.tracks], roar: ['크게, 더 크게', LISTS.roar.tracks],
  night: ['새벽 두 시 라디오', LISTS.night.tracks], anime: ['오프닝만 골라서', LISTS.anime.tracks], city: ['되감기 라디오', LISTS.city.tracks],
};
const LIVES = ['all', 'oshi', 'roar', 'night', 'anime', 'city'].map(live);
const NEWEST = Object.keys(ALBUMS).reverse();
const MAKERS = [...new Set(NEWEST.map((a) => ALBUMS[a].artist))].sort((a, b) => a.localeCompare(b, 'en'));
const PAGES = {
  home: () => `<h1>홈</h1>${rail('인기 추천곡', [
    `<button class="tcard" type="button" data-station="you" style="--tint:#0c1415">${pic(Kit.pic('station'), 236, 315)}<span><i>나만을 위한 추천</i><b>나만의 스테이션</b><em>마흔네 곡을 아무 순서로</em></span></button>`,
    card('list:oshi', '업데이트된 플레이리스트'), card('album:value', '뮤직비디오를 iPad로 그린 노래'), card('album:irisout', '동그랗게 닫히는 결말'), card('album:testme', '최신 발매'), card('album:mayonaka', '1979년에서 온 추천'), card('album:kira', '경기 시작 전에'),
  ], { cls: 'sec--cards' })}
    ${rail('최근 재생한 음악', ['album:idol', 'album:kickback', 'list:night', 'album:lemon', 'album:kyougen', 'list:city', 'album:nightdancer', 'album:lilac'].map(cell), { go: 'recent' })}
    ${rail('최신 발매', NEWEST.slice(0, 7).map((a) => cell('album:' + a)), { go: 'album' })}
    ${rail('추천 스테이션', ['Kenshi Yonezu', 'Ado', 'QUEEN BEE', 'RADWIMPS', 'King Gnu', 'Hikaru Utada', 'Eve'].map((n) => `<button class="cell" type="button" data-station="artist:${n}">${pic(Kit.cover(n), 185)}<b>${n}와 비슷한 음악</b><i>라디오 스테이션</i></button>`))}
    ${rail('장르로 듣기', GENRES.slice(0, 8).map(tile), { go: 'genre', cls: 'sec--tiles' })}`,
  new: () => `<h1>새로운 음악</h1>${rail('', [
    feature('list:oshi', '업데이트된 플레이리스트', '세 시즌의 오프닝과 엔딩, 그리고 B코마치.'),
    feature('album:irisout', '극장판 주제가', '화면은 동그랗게 닫혀도 노래는 안 끝납니다.'),
    feature('album:serenade', '새 싱글', '원작을 다 읽은 사람이 쓴 작별 인사.'),
    feature('album:nightdancer', '서울에서 먼저 춤춘 노래', '멜론 TOP 100에 들어온 첫 J-팝.'),
  ], { cls: 'sec--feats' })}${rail('논스톱으로 듣는 음악', LIVES)}${columns('인기 신곡', ['serenade', 'kira', 'testme', 'irisout', 'elf', 'fatal', 'burning', 'rule', 'lilac', 'value', 'bling', 'haru'], 'song')}
    ${rail('화면에서 튀어나온 노래', ['album:suzume', 'album:collins', 'album:uta', 'album:specialz', 'album:zankyo', 'album:pretender', 'album:yusha'].map(cell), { go: 'genre:screen' })}`,
  radio: () => `<h1>라디오</h1>${rail('논스톱으로 듣는 음악', LIVES)}
    ${rail('', [['all', 'J', '#2334e6', '온종일 라디오'], ['oshi', '推', '#e0218a', '최애 라디오'], ['roar', '!!!', '#ff2f14', '큰 소리 라디오'], ['night', '2:00', '#2a3080', '새벽 라디오'], ['anime', 'OP', '#0f5fd0', '오프닝 라디오'], ['city', '’79', '#b3401f', '되감기 라디오']].map(([id, t, c, n]) => `<button class="stn" type="button" data-station="${id}" style="--c:${c}"><strong>${t}</strong><i>${n}</i></button>`), { cls: 'sec--stns' })}
    ${rail('실시간 방송 중', [['all', 'idol', '#3a357c', '종일 방송', '1979년부터 올해까지, 순서 없이.'], ['anime', 'yusha', '#5a5f92', '밤 12시까지', '한 곡에 1분 30초, 아무도 건너뛰지 않습니다.'], ['city', 'mayonaka', '#3d4a52', '새벽에만', '이어폰이 나오기를 오래 기다린 노래들.']].map(([id, art, c, t, x]) => `<button class="air" type="button" data-station="${id}" style="--c:${c}">${pic(Kit.cover(art), 321, 181)}<span><small>${t}</small><b>${STATIONS[id][0]}</b>${x}</span></button>`), { cls: 'sec--feats' })}
    ${rail('최신 라디오 에피소드', [0, 2, 4].map((k) => `<div class="eps">${EPISODES.slice(k, k + 2).map(([a, t, x, id]) => `<button class="ep" type="button" data-play="${id}">${pic(Kit.cover(a), 102)}<span><b>${t}</b><i>${x}</i></span></button>`).join('')}</div>`))}`,
  recent: () => grid('최근 추가된 항목', ['list:oshi', 'album:serenade', 'album:kira', 'album:irisout', 'list:night', 'album:lilac', 'album:burning', 'list:city', 'album:bling', 'album:mayonaka', 'album:kyougen', 'list:anime', 'album:specialz', 'album:nightdancer', 'album:lemon']),
  album: () => grid('앨범', NEWEST.map((a) => 'album:' + a)),
  artist: () => `<h1>아티스트</h1><div class="grid">${MAKERS.map(face).join('')}</div>`,
  song: () => `<h1>노래</h1>${table([...ALL].sort((a, b) => TRACKS[a].title.localeCompare(TRACKS[b].title)), 'song')}`,
  genre: () => `<h1>장르</h1><div class="tiles">${GENRES.map(tile).join('')}</div>`,
  loaded: () => '<h1>다운로드됨</h1><p class="none">비어 있습니다. 여기 있는 노래는 저장하지 않고, 들을 때마다 Apple에서 흘려보냅니다.</p>',
  favs: (app) => `<h1>즐겨찾는 노래</h1>${app.favs.size ? table(ALL.filter((t) => app.favs.has(t)), 'favs') : '<p class="none">아직 없습니다. 곡 옆의 점 세 개를 눌러 별을 달아 보세요.</p>'}`,
  lists: () => grid('모든 플레이리스트', Object.keys(LISTS).map((l) => 'list:' + l)),
  search: () => `<h1>검색</h1><label class="field">${S.search}<input type="search" placeholder="노래, 작가, 앨범" aria-label="음악 검색" autocomplete="off" spellcheck="false"></label><div class="found"></div>`,
};
const tile = (g) => `<button class="tile" type="button" data-go="genre:${g.id}" style="--c:${g.tint}">${pic(Kit.cover(g.art), 185, 118)}<b>${NAMES[g.id]}</b></button>`;
const grid = (t, refs) => `<h1>${t}</h1><div class="grid">${refs.map(cell).join('')}</div>`;
const table = (list, from) => `<div class="cols" aria-hidden="true"><span></span><i>노래</i><i>쓴 사람</i><i>앨범</i><i>시간</i></div><ul class="tbl">${list.map((id) => `<li class="song" data-track="${id}" data-from="${from}"><button type="button" data-play="${id}">${pic(Kit.cover(TRACKS[id].album, true), 44)}<b>${esc(TRACKS[id].title)}</b><i>${esc(TRACKS[id].by)}</i><i>${esc(ALBUMS[TRACKS[id].album].title)}</i><i>0:30</i></button><button class="dots" type="button" data-menu="${id}" aria-label="${esc(TRACKS[id].title)} 더 보기">${icon('more')}</button></li>`).join('')}</ul>`;
function near(ref) {
  const [kind, id] = ref.split(':');
  if (kind !== 'album') return rail('다른 플레이리스트', Object.keys(LISTS).filter((l) => l !== id).map((l) => cell('list:' + l)));
  const i = NEWEST.indexOf(id);
  const rest = [...NEWEST.slice(i + 1), ...NEWEST.slice(0, i)];
  const by = ALBUMS[id].artist;
  const more = rest.filter((a) => ALBUMS[a].artist === by);
  // 한 장뿐인 아티스트라면 같은 재생 목록에 든 앨범을 권합니다
  const kin = new Set(Object.values(LISTS).filter((l) => l.tracks.some((t) => TRACKS[t].album === id)).flatMap((l) => l.tracks.map((t) => TRACKS[t].album)));
  return rail(more.length ? `${esc(by)}의 다른 앨범` : '함께 듣기 좋은 앨범', (more.length ? more : rest.filter((a) => kin.has(a))).slice(0, 8).map((a) => cell('album:' + a)));
}
function person(name) {
  const songs = ALL.filter((t) => TRACKS[t].artist === name);
  const lists = Object.keys(LISTS).filter((l) => LISTS[l].tracks.some((t) => songs.includes(t)));
  return `<button class="back pad__glass" type="button" data-back aria-label="뒤로">${icon('back')}</button>
    <header class="top top--face">${pic(Kit.cover(name), 270)}<div><h1>${esc(name)}</h1><small>${songs.length}곡</small><span><button class="go" type="button" data-all="artist:${esc(name)}">${icon('play')}재생</button></span></div></header>
    ${columns('노래', songs, '', `artist:${esc(name)}`)}${rail('앨범', NEWEST.filter((a) => ALBUMS[a].artist === name).map((a) => cell('album:' + a)))}${lists.length ? rail('이 아티스트가 담긴 플레이리스트', lists.map((l) => cell('list:' + l))) : ''}`;
}
function detail(ref) {
  if (ref.startsWith('artist:')) return person(ref.slice(7));
  const c = Kit.data.collection(ref);
  const [kind, id] = ref.split(':');
  return `<button class="back pad__glass" type="button" data-back aria-label="뒤로">${icon('back')}</button>
    <header class="top">${pic(Kit.cover(c.art), 270)}<div><h1>${esc(nameOf(ref))}</h1><p>${kind === 'album' ? `<button type="button" data-go="artist:${esc(c.artist)}">${esc(c.artist)}</button>` : esc(byOf(ref))}</p><small>${kind === 'album' ? `J-팝, ${c.year}년` : kind === 'list' ? UPDATED[id] : `${c.tracks.length}곡`}</small>
    <span><button class="go" type="button" data-all="${ref}">${icon('play')}재생</button><button class="go" type="button" data-all="${ref}" data-mix>${icon('shuffle')}임의 재생</button></span></div></header>${table(c.tracks, ref)}
    <p class="from">30초 미리듣기, iTunes 제공.${kind === 'album' ? ` <a href="${Kit.link(id)}" target="_blank" rel="noopener">Apple Music에서 전곡 듣기</a>` : ''}</p>${near(ref)}`;
}

export class PadMusic {
  constructor(el, pad) {
    Object.assign(this, { el, pad, ink: 'dark', queue: ALL.slice(), at: 0, playing: false, repeat: false, order: null, favs: new Set(['lemon', 'usseewa', 'robinson']), now: false, panel: 'notes', stack: [] });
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
            ${Object.keys(LISTS).map((l) => `<button class="item item--pic" type="button" data-go="list:${l}">${pic(Kit.cover(l, true), 28)}<span>${NAMES[l]}</span></button>`).join('')}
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
          <div class="np__time" role="slider" tabindex="0" aria-label="재생 위치" aria-valuemin="0" aria-valuemax="30" data-bar="time"><i></i></div><p class="np__clock"><span></span><span>iTunes 제공 미리듣기</span><span></span></p>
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
    if (!page || ref === 'favs') {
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
      if (!k) { out.innerHTML = `<h2>둘러보기</h2><div class="tiles">${GENRES.map(tile).join('')}</div>`; return; }
      const hit = (...s) => s.some((v) => String(v).toLowerCase().includes(k));
      const songs = ALL.filter((t) => hit(TRACKS[t].title, TRACKS[t].artist, TRACKS[t].by, TRACKS[t].also, ALBUMS[TRACKS[t].album].title));
      const refs = [...Object.keys(LISTS).filter((l) => hit(NAMES[l], LISTS[l].title, LISTS[l].also || '')).map((l) => 'list:' + l), ...NEWEST.filter((a) => hit(ALBUMS[a].title, ALBUMS[a].artist)).map((a) => 'album:' + a)];
      out.innerHTML = songs.length || refs.length ? `${refs.length ? `<h2>앨범과 플레이리스트</h2><div class="grid">${refs.map(cell).join('')}</div>` : ''}${songs.length ? `<h2>노래</h2>${table(songs, 'search')}` : ''}` : `<p class="none">‘${esc(input.value)}’에 맞는 음악이 없습니다. ‘최애의 아이’, ‘요네즈’, ‘시티팝’으로 찾아보세요.</p>`;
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
    Kit.roll(a, () => this.toast('소리를 받지 못해 화면만 연주합니다')).catch(() => { this.setPlaying(false); this.toast('재생 단추를 한 번 더 눌러 주세요'); });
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
  station(id) {
    const who = id.startsWith('artist:') && id.slice(7);
    const [name, list] = who ? [`${who}와 비슷한 음악`, ALL] : STATIONS[id];
    const q = who ? [...mix(list.filter((t) => TRACKS[t].artist === who)), ...mix(list.filter((t) => TRACKS[t].artist !== who))] : mix(list);
    this.play(q[0], q, 'station:' + id); this.toast(`${name} 방송을 틀었습니다`);
  }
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
    for (const n of [bar.querySelector('.what'), np.querySelector('.np__name')]) { n.querySelector('b').textContent = t.title; n.querySelector('i').textContent = t.artist; }
    const fav = np.querySelector('.np__star');
    fav.innerHTML = icon(this.favs.has(id) ? 'star-fill' : 'star');
    fav.setAttribute('aria-pressed', this.favs.has(id));
    this.el.querySelectorAll('[data-act="shuffle"]').forEach((b) => b.setAttribute('aria-pressed', !!this.order));
    np.querySelector('.np__notes div').innerHTML = NOTES[id].map((l) => `<button type="button">${l}</button>`).join('');
    np.querySelector('.np__queue ul').innerHTML = [...this.queue.slice(this.at + 1), ...this.queue.slice(0, this.at)].slice(0, 9).map((s) => song(s, 'queue')).join('');
    this._line = -1;
    this.wash(t.album);
    this.paintTime(0);
    this.mark();
    if ('mediaSession' in navigator && window.MediaMetadata) navigator.mediaSession.metadata = new MediaMetadata({ title: t.title, artist: t.artist, album: ALBUMS[t.album].title, artwork: [{ src: Kit.cover(t.album), sizes: '600x600', type: 'image/jpeg' }] });
  }
  /** 표지를 아주 작게 줄여 흐린 뒤 크게 늘립니다. 넓은 화면에 흐림 필터를 거는 것보다 훨씬 가볍습니다 */
  wash(album) {
    const c = this.np.querySelector('.np__bg');
    const img = new Image();
    img.crossOrigin = 'anonymous'; // Apple에서 받은 그림을 다시 읽으려면 필요합니다
    img.onerror = () => { const x = c.getContext('2d'); x.fillStyle = ALBUMS[album].tint; x.fillRect(0, 0, c.width, c.height); };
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
    img.src = Kit.cover(album).replace('600x600', '80x80');
  }
  mark() {
    this.el.querySelectorAll('.song').forEach((n) => { n.classList.toggle('is-on', n.dataset.track === this.track && !!this._src); n.classList.toggle('is-going', n.dataset.track === this.track && this.playing); });
  }
  get length() { const d = this.audio.duration; return d > 0 && isFinite(d) ? d : 30; }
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
    const items = [['play', 'play', '재생'], ['queue', 'after', '다음에 재생'], [this.favs.has(id) ? 'star-fill' : 'star', 'fav', this.favs.has(id) ? '즐겨찾기 취소' : '즐겨찾기'], ['album', 'album', '앨범으로 이동'], ['song', 'full', 'Apple Music에서 듣기']];
    const m = this.menu;
    m.innerHTML = items.map(([i, a, t]) => `<button type="button" role="menuitem" data-do="${a}">${icon(i)}${t}</button>`).join('');
    m.dataset.id = id;
    if (m.hidden) this._from = document.activeElement;
    m.hidden = false;
    m.style.left = `${clamp(x - 240, 16, 1376 - 266)}px`;
    m.style.top = `${clamp(y + 12, 40, 1032 - 280)}px`;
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
          if (d.dataset.do === 'full') window.open(Kit.link(id), '_blank', 'noopener');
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
      else if (all) { const c = all.startsWith('artist:') ? { tracks: ALL.filter((t) => TRACKS[t].artist === all.slice(7)) } : Kit.data.collection(all); const list = b.hasAttribute('data-mix') ? mix(c.tracks) : c.tracks; this.play(list[0], list, all); } else if (act) this.act(act, e);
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
    if (a === 'more') { const r = this.pad.local(e); this.popup(this.track, r[0], r[1] > 700 ? r[1] - 300 : r[1]); }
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
