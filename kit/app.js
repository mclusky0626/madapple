/* =====================================================================
   음악 앱. kit.js의 컴포넌트로만 화면을 짭니다.

     const app = MusicApp.mount(el, { full: false, start: 'home' });
     app.go('list:oshi');   화면 옮기기
     app.play('idol');      재생

   화면은 두 층입니다.
     .mapp__fit     내용 층 (탭마다 화면이 하나씩, 그 위로 밀어 넣은 화면들)
     .mapp__chrome  조작 층 (탭 막대 · 미니 플레이어 · 위쪽 버튼). 유리는 여기에만 있습니다
   ===================================================================== */
(function (global) {
  'use strict';

  const Kit = global.Kit;
  const { ALBUMS, TRACKS, LISTS, GENRES, EPISODES, collection } = Kit.data;
  const { esc, clamp, reduced, pressable } = Kit.util;
  const icon = Kit.icon;
  const ALL = Object.keys(TRACKS);
  const SPRING = 'linear(0, 0.0566, 0.1859, 0.3424, 0.4981, 0.6372, 0.7527, 0.843, 0.9098, 0.9566, 0.9873, 1.0058, 1.0156, 1.0195, 1.0196, 1.0177, 1.0148, 1.0116, 1.0086, 1.0061, 1.004, 1.0024, 1.0013, 1.0005, 1.0001, 1)';
  const PUSH = 'cubic-bezier(.32, .72, 0, 1)';

  /* ---------- 작은 도구 ---------- */
  const tag = (name, o = {}) => `<${name}${Object.entries(o).map(([k, v]) => (v === true ? ` ${k}` : v == null || v === false ? '' : ` ${k}="${esc(v)}"`)).join('')}></${name}>`;
  const make = (html) => {
    const t = document.createElement('template');
    t.innerHTML = html.trim();
    return t.content.firstElementChild;
  };
  const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
  const shuffled = (list) => {
    const a = list.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };
  const artists = () => Array.from(new Set(Object.values(ALBUMS).map((a) => a.artist))).sort();
  // 스프링 곡선을 모르는 브라우저에서는 비슷한 베지어로 바꿉니다
  const springEase = typeof CSS !== 'undefined' && CSS.supports('transition-timing-function', 'linear(0, 1)') ? SPRING : 'cubic-bezier(.3, 1.2, .4, 1)';
  function animate(el, frames, ms, easing = PUSH, fill = 'none') {
    if (!el.animate || reduced()) return Promise.resolve();
    const a = el.animate(frames, { duration: ms, easing, fill });
    return a.finished.catch(() => {});
  }
  function paintTone(el, look) {
    if (look && look.tone) {
      el.dataset.tone = look.tone;
      el.style.setProperty('--tint', look.tint);
      el.style.setProperty('--accent', look.accent);
    } else {
      delete el.dataset.tone;
      el.style.removeProperty('--tint');
      el.style.removeProperty('--accent');
    }
  }

  /* ---------- 화면 마크업 ---------- */
  const head = (t) => `<header class="page__head"><h1 tabindex="-1">${esc(t)}</h1><glass-avatar></glass-avatar></header>`;
  const sec = (name, body, o = {}) => `<section class="sec${o.first ? ' sec--first' : ''}">${tag('music-section', { name, link: !!o.open, 'data-open': o.open })}${body}</section>`;
  const hs = (items, cls = '') => `<div class="hs ${cls}" data-scroll>${items.join('')}</div>`;
  const cols = (items, n) => {
    const out = [];
    for (let i = 0; i < items.length; i += n) out.push(`<div class="hs__col">${items.slice(i, i + n).join('')}</div>`);
    return hs(out);
  };
  const song = (id, o = {}) => tag('music-song', Object.assign({ 'data-track': id, art: TRACKS[id].album, name: TRACKS[id].title, artist: TRACKS[id].artist }, o));
  const cell = (ref) => {
    const c = collection(ref);
    return tag('music-cell', { 'data-open': ref, art: c.art, name: c.title, sub: c.artist });
  };
  const episode = (e) => tag('music-episode', { 'data-track': e.track, art: e.art, kicker: e.eyebrow, name: e.title, text: e.text });
  const stations = () => hs(['all', 'oshi', 'roar', 'night', 'anime', 'city'].map((id) => tag('music-live', { 'data-station': id, img: id, name: 'Listen Now' })));
  const STATIONS = {
    all: ['J-Pop All Day', ALL],
    oshi: ['Front Row Radio', LISTS.oshi.tracks],
    roar: ['Loud, Loud, Loud', LISTS.roar.tracks],
    night: ['2 a.m. Radio', LISTS.night.tracks],
    anime: ['Openings Only', LISTS.anime.tracks],
    city: ['Rewind Radio', LISTS.city.tracks],
  };
  const pick = (ref, kicker, sub) => {
    const c = collection(ref);
    return tag('music-top-pick', { 'data-open': ref, img: c.art, kicker, name: c.title, sub: sub || c.artist, tint: c.tint });
  };
  const feature = (ref, kicker, caption) => {
    const c = collection(ref);
    return tag('music-feature', { 'data-open': ref, kicker, name: c.title, sub: c.artist, img: c.art, caption });
  };

  const PAGES = {
    home: () => head('Home') +
      sec('Top Picks for You', hs([
        tag('music-top-pick', { 'data-station': 'all', img: 'station', kicker: 'Made for You', name: 'Your Station', sub: 'Forty-four songs, any order' }),
        pick('list:oshi', 'Updated Playlist', 'All three seasons, plus B Komachi'),
        pick('album:irisout', 'From a Film You Like'),
        pick('album:testme', 'New Release'),
        pick('album:mayonaka', 'Older Than Your Playlist'),
        pick('album:kira', 'For the Stands'),
      ], 'hs--shadow'), { first: true }) +
      sec('Recently Played', hs(['album:idol', 'album:kickback', 'list:night', 'album:lemon', 'album:kyougen', 'album:nightdancer'].map(cell)), { open: 'page:albums' }) +
      sec('Playlists for Tonight', hs(['list:night', 'list:anime', 'list:city', 'list:roar', 'list:ado', 'list:oshi'].map(cell)), { open: 'page:playlists' }) +
      sec('More Kenshi Yonezu', hs(['album:irisout', 'album:kickback', 'album:lemon'].map(cell)), { open: 'artist:Kenshi Yonezu' }) +
      sec('Because You Finished Frieren', hs(['album:yusha', 'album:haru', 'album:lilac', 'album:bling', 'album:gurenge'].map(cell))),

    new: () => head('New') +
      '<section class="sec sec--first">' + hs([
        feature('album:irisout', 'Film Theme', 'The picture closes in a circle. The song doesn’t.'),
        feature('album:serenade', 'New Single', 'natori read the manga first, then wrote its goodbye.'),
        feature('list:oshi', 'Updated Playlist', 'Three seasons of openings, endings and one B Komachi.'),
        feature('album:nightdancer', 'Big in Seoul', 'The first J-pop song on Melon’s TOP 100.'),
      ], 'hs--shadow') + '</section>' +
      sec('Non-Stop J-Pop', stations()) +
      sec('Best New Songs', cols(['serenade', 'kira', 'testme', 'irisout', 'elf', 'fatal', 'burning', 'rule', 'lilac', 'value', 'bling', 'haru'].map((id, i) => song(id, { first: i % 4 === 0 })), 4), { open: 'page:songs' }) +
      sec('Straight from the Screen', hs(['album:suzume', 'album:collins', 'album:uta', 'album:specialz', 'album:zankyo', 'album:pretender'].map(cell)), { open: 'genre:screen' }),

    radio: () => head('Radio') +
      '<section class="sec sec--first">' + hs([
        tag('music-hero', { 'data-station': 'all', img: 'idol', time: 'All Day', name: 'J-Pop All Day', text: 'From 1979 to this year, in no order whatsoever.', panel: '#3a357c' }),
        tag('music-hero', { 'data-station': 'anime', img: 'yusha', time: 'On Air', name: 'Openings Only', text: 'Ninety seconds each, and nobody presses skip.', panel: '#5a5f92' }),
        tag('music-hero', { 'data-station': 'city', img: 'mayonaka', time: 'After Midnight', name: 'Rewind Radio', text: 'Songs that waited decades for headphones like yours.', panel: '#3d4a52' }),
      ], 'hs--shadow') + '</section>' +
      sec('Latest Radio Episodes', cols(EPISODES.map(episode), 3), { open: 'page:episodes' }) +
      sec('Stations', stations()) +
      sec('Whole Albums', hs(['album:help', 'album:hachimitsu', 'album:kyougen', 'album:expressions', 'album:collins', 'album:utattemita'].map(cell)), { open: 'page:albums' }),

    library: () => head('Library') +
      `<ul class="lib">${[['playlist', 'Playlists', 'page:playlists'], ['mic', 'Artists', 'page:artists'], ['album', 'Albums', 'page:albums'], ['song', 'Songs', 'page:songs']]
        .map(([i, t, ref]) => `<li data-open="${ref}"><button type="button">${icon(i)}<span>${t}</span>${icon('chevron')}</button></li>`).join('')}</ul>` +
      '<section class="sec"><music-section name="Recently Added"></music-section><div class="grid2" data-saved></div></section>',

    search: () => head('Search') +
      '<music-search-field placeholder="Artists, Songs &amp; More"></music-search-field>' +
      `<div class="genres">${GENRES.map((g) => tag('music-tile', { 'data-open': 'genre:' + g.id, art: g.art, name: g.title, color: g.tint })).join('')}</div>` +
      '<div class="results" data-queue hidden></div>',
  };

  const small = (title, body) => `<div class="page page--push"><h1 tabindex="-1">${esc(title)}</h1>${body}</div>`;
  const plainRow = (ref) => {
    const c = collection(ref);
    return tag('music-song', { 'data-open': ref, art: c.art, name: c.title, artist: c.artist });
  };
  const LISTINGS = {
    songs: () => small('Songs', `<div class="rows" data-queue>${ALL.slice().sort((a, b) => TRACKS[a].title.localeCompare(TRACKS[b].title)).map((id, i) => song(id, { first: !i })).join('')}</div>`),
    albums: () => small('Albums', `<div class="grid2">${Object.keys(ALBUMS).map((a) => cell('album:' + a)).join('')}</div>`),
    playlists: () => small('Playlists', `<div class="rows">${Object.keys(LISTS).map((l) => plainRow('list:' + l)).join('')}</div>`),
    episodes: () => small('Radio Episodes', `<div class="rows" data-queue>${EPISODES.map(episode).join('')}</div>`),
    artists: () => small('Artists', `<ul class="lib lib--faces">${artists().map((n) => `<li data-open="artist:${esc(n)}"><button type="button"><img src="${Kit.cover(n, true)}" alt="" decoding="async" draggable="false"><span>${esc(n)}</span>${icon('chevron')}</button></li>`).join('')}</ul>`),
    about: () => small('About', `<div class="about">
      <p>An unofficial study of Apple Music’s Liquid Glass interface. It is not made by, endorsed by or connected to Apple.</p>
      <p><b>Music</b>Thirty-second previews, provided courtesy of iTunes and streamed from Apple. The full songs are on Apple Music.</p>
      <p><b>Artwork</b>Album covers and artist pictures load from Apple and belong to the artists and their labels.</p></div>`),
  };

  function collectionPage(c) {
    const genre = !!c.tile;
    const by = genre ? '' : `<p class="pl__by">${esc(c.artist)}</p>`;
    const writers = Array.from(new Set(c.tracks.flatMap((t) => TRACKS[t].by.split(', ')))).join(', ');
    return `<div class="pl${genre ? ' pl--genre' : ''}">
      <img class="pl__art" src="${Kit.cover(c.art)}" alt="" decoding="async" draggable="false">
      <h1 tabindex="-1">${esc(c.title)}</h1>${by}
      <p class="pl__note">${esc(c.note)}</p>
      <music-actions data-ref="${esc(c.ref)}"></music-actions>
      <div class="pl__rows" data-queue data-ref="${esc(c.ref)}">${c.tracks.map((id, i) => song(id, { first: !i })).join('')}</div>
      <p class="pl__foot">${c.tracks.length} song${c.tracks.length > 1 ? 's' : ''}, 30-second previews<br>Written by ${esc(writers)}<br>Provided courtesy of iTunes</p>
      ${c.ref.startsWith('album') ? `<a class="pl__link" href="${Kit.link(c.art)}" target="_blank" rel="noopener">Listen on Apple Music</a>` : ''}
    </div>`;
  }
  function artistPage(c) {
    const albums = Object.keys(ALBUMS).filter((a) => ALBUMS[a].artist === c.title).reverse();
    const lists = Object.keys(LISTS).filter((l) => LISTS[l].tracks.some((t) => c.tracks.includes(t)));
    return `<div class="ar">
      <img class="ar__pic" src="${Kit.cover(c.art)}" alt="" decoding="async" draggable="false">
      <h1 tabindex="-1">${esc(c.title)}</h1>
      <music-actions data-ref="${esc(c.ref)}"></music-actions>
      <div class="rows" data-queue data-ref="${esc(c.ref)}">${c.tracks.map((id, i) => song(id, { first: !i })).join('')}</div>
      ${sec('Albums', hs(albums.map((a) => cell('album:' + a))), { open: 'page:albums' })}${lists.length ? sec('Featured On', hs(lists.map((l) => cell('list:' + l)))) : ''}
    </div>`;
  }

  const STATUS = `<time></time><svg viewBox="0 0 70 14" aria-hidden="true"><g fill="currentColor"><rect x="0" y="8.6" width="3.1" height="4.4" rx="1"/><rect x="4.8" y="6.4" width="3.1" height="6.6" rx="1"/><rect x="9.6" y="3.7" width="3.1" height="9.3" rx="1"/><rect x="14.4" y="1" width="3.1" height="12" rx="1"/><path d="M31.4 3.6c2.4 0 4.5.9 6.1 2.5.2.2.5.2.7 0l1-1.1c.2-.2.2-.5 0-.7A11.2 11.2 0 0 0 31.4 1c-3 0-5.8 1.2-7.8 3.3-.2.2-.2.5 0 .7l1 1.1c.2.2.5.2.7 0a8.6 8.6 0 0 1 6.1-2.5zm0 3.7c1.3 0 2.5.5 3.4 1.4.2.2.5.2.7 0l1.1-1.1c.2-.2.2-.5 0-.7a7.5 7.5 0 0 0-10.4 0c-.2.2-.2.5 0 .7l1.1 1.1c.2.2.5.2.7 0 .9-.9 2.1-1.4 3.4-1.4zm2.4 3.3c.2-.2.2-.5 0-.7a3.8 3.8 0 0 0-4.8 0c-.2.2-.2.5 0 .7l2 2.1c.2.2.5.2.7 0z"/><rect x="47.1" y="3" width="17.8" height="8" rx="2.3"/><path d="M68 5.2c.9.3 1.5 1 1.5 1.8S68.9 8.5 68 8.8z" opacity=".45"/></g><rect x="45.6" y="1.5" width="20.8" height="11" rx="3.7" fill="none" stroke="currentColor" stroke-opacity=".4"/></svg><span class="mapp__island"></span>`;

  const NOW = `<button class="nowp__grab" type="button" aria-label="Close Now Playing"></button>
    <div class="nowp__queue" data-queue><h3>Continue Playing</h3><div></div></div>
    <div class="nowp__body">
      <div class="nowp__art"><img alt="" draggable="false"></div>
      <div class="nowp__meta"><div><b class="clamp1"></b><span class="clamp1"></span></div><button type="button" data-act="fav" aria-label="Favorite">${icon('star')}</button><button type="button" data-act="menu" aria-label="More">${icon('more')}</button></div>
      <div class="nowp__time"><div class="bar" data-bar="time" role="slider" tabindex="0" aria-label="Playback position" aria-valuemin="0" aria-valuemax="30"><i></i></div><div><span>0:00</span><span>-0:30</span></div></div>
      <div class="nowp__ctl"><button class="press" type="button" data-act="prev" aria-label="Previous">${icon('prev')}</button><button class="big press" type="button" data-act="toggle" aria-label="Play">${icon('play')}</button><button class="press" type="button" data-act="next" aria-label="Next">${icon('next')}</button></div>
      <div class="nowp__vol">${icon('volume')}<div class="bar" data-bar="volume" role="slider" tabindex="0" aria-label="Volume" aria-valuemin="0" aria-valuemax="100"><i></i></div>${icon('volume-high')}</div>
      <div class="nowp__foot"><button type="button" data-act="shuffle" aria-label="Shuffle" aria-pressed="false">${icon('shuffle')}</button><button type="button" data-act="airplay" aria-label="AirPlay">${icon('airplay')}</button><button type="button" data-act="queue" aria-label="Queue" aria-pressed="false">${icon('queue')}</button></div>
    </div>`;

  let sounding = null; // 소리를 내고 있는 앱은 한 번에 하나

  class App {
    constructor(el, opts) {
      this.el = el;
      this.opts = Object.assign({ full: false, start: 'home' }, opts);
      this.tab = '';
      this.stacks = {};
      this.screen = null;
      this.saved = new Set(['list:oshi', 'album:irisout', 'album:kyougen', 'album:mayonaka', 'list:night', 'album:lilac']);
      this.favs = new Set();
      this.queue = LISTS.oshi.tracks.slice();
      this.order = null; // 섞기 전 순서
      this.at = 0;
      this.from = 'list:oshi';
      this.playing = false;
      this.repeat = false;
      this.now = false;
      this.build();
    }

    get track() { return this.queue[this.at]; }
    get stack() { return this.stacks[this.tab]; }
    $(s) { return this.el.querySelector(s); }
    emit(type, detail) { this.el.dispatchEvent(new CustomEvent(type, { bubbles: true, detail })); }

    /* ---------- 뼈대 ---------- */
    build() {
      const { el, opts } = this;
      el.classList.add('mapp');
      el.classList.toggle('mapp--full', !!opts.full);
      el.setAttribute('data-kit', '');
      el.setAttribute('data-glass-root', '');
      el.__behind = () => (this.now ? this.np : this.screen);
      // 내용 층을 먼저 만들어야 조작 층의 유리가 비출 화면이 있습니다
      this.fit = make('<div class="mapp__fit"></div>');
      el.replaceChildren(this.fit);
      this.chrome = make('<div class="mapp__chrome"></div>');
      this.showTab(opts.start in PAGES ? opts.start : 'home', true);
      this.chrome.innerHTML = `<div class="mapp__edge"></div><div class="mapp__back"></div><div class="mapp__nav"></div>
        <div class="mapp__bars"><glass-mini-player></glass-mini-player>${tag('glass-tab-bar', { selected: this.tab })}</div>`;
      this.np = make(`<section class="nowp" role="dialog" aria-label="Now Playing" hidden>${NOW}</section>`);
      this.toastEl = make('<div class="mapp__toast" role="status"><span class="gk" data-g="mini"></span><span></span></div>');
      this.status = make(`<div class="mapp__status">${STATUS}</div>`);
      el.append(this.chrome, this.np, this.toastEl, this.status);
      Kit.glass(this.toastEl.firstElementChild);
      this.bar = this.$('glass-tab-bar');
      this.mini = this.$('glass-mini-player');
      this.nav = this.$('.mapp__nav');

      this.audio = new Audio();
      this.audio.preload = 'none';
      this.bind();
      this.showTrack();
      this.paintChrome();
      this.tick();
      this._clock = setInterval(() => this.tick(), 10000);
    }

    tick() {
      const d = new Date();
      this.status.querySelector('time').textContent = `${d.getHours() % 12 || 12}:${String(d.getMinutes()).padStart(2, '0')}`;
    }

    makeScreen(html, look, cls = '') {
      const s = make(`<div class="mscreen ${cls}"><div class="scroller">${html}</div></div>`);
      s.__look = look || null;
      if (look) paintTone(s, look);
      const sc = s.firstElementChild;
      sc.addEventListener('scroll', () => this.onScroll(s, sc), { passive: true });
      this.fit.appendChild(s);
      this.fillSaved(s);
      return s;
    }

    /* ---------- 화면 옮기기 ---------- */
    showTab(tab, quiet) {
      if (!this.stacks[tab]) this.stacks[tab] = [{ ref: tab, el: this.makeScreen(`<div class="page" ${tab === 'search' ? '' : 'data-queue'}>${PAGES[tab]()}</div>`) }];
      const prev = this.screen;
      this.tab = tab;
      this.el.dataset.tab = tab;
      this.setScreen(this.stack[this.stack.length - 1].el);
      if (!quiet && prev && prev !== this.screen) animate(this.screen, [{ opacity: 0.25 }, { opacity: 1 }], 200, 'ease-out');
    }

    select(tab) {
      if (tab !== this.tab) {
        this.showTab(tab);
        this.minimize(false);
      } else if (this.stack.length > 1) {
        this.pop(true);
      } else {
        this.screen.firstElementChild.scrollTo({ top: 0, behavior: reduced() ? 'auto' : 'smooth' });
      }
      this.emit('app-tab', { tab });
    }

    // 보이는 화면을 하나로 정하고, 조작 층의 색과 거울을 거기에 맞춥니다
    setScreen(s, keep) {
      this.screen = s;
      Array.from(this.fit.children).forEach((n) => { n.hidden = n !== s && n !== keep; });
      if (this.nav) this.paintChrome();
    }

    paintChrome() {
      const s = this.screen;
      const deep = this.stack.length > 1;
      paintTone(this.chrome, s.__look);
      paintTone(this.status, this.now ? this.look : s.__look);
      const key = deep ? (s.__look ? 'full' : 'back') : '';
      if (key !== this._nav) {
        this._nav = key;
        this.nav.innerHTML = !key ? '' : '<glass-button icon="back" label="Back"></glass-button><span class="mapp__navtitle clamp1"></span>' +
          (key === 'full' ? '<span class="right"><glass-button-group icons="person-add:Add People, share:Share"></glass-button-group><glass-button icon="more" label="More"></glass-button></span>' : '');
        this.appear(this.nav.querySelectorAll('glass-button, glass-button-group'));
      }
      if (deep) this.nav.querySelector('.mapp__navtitle').textContent = this.stack[this.stack.length - 1].title || '';
      this.el.classList.toggle('is-deep', deep);
      Kit.retone(this.chrome);
      Kit.remirror(this.el);
      this.onScroll(s, s.firstElementChild, true);
    }

    // 유리 버튼이 나타나는 움직임. 투명도는 부모가 아니라 유리와 아이콘에 따로 겁니다
    appear(list) {
      list.forEach((n) => {
        animate(n, [{ transform: 'scale(.6)' }, { transform: 'none' }], 460, springEase);
        n.querySelectorAll('.gk, button').forEach((k) => animate(k, [{ opacity: 0 }, { opacity: 1 }], 240, 'ease-out'));
      });
    }

    /** quiet: 밀어 넣는 움직임 없이 바로 바꿉니다 */
    open(ref, quiet) {
      const [kind, id] = ref.split(/:(.*)/);
      let html;
      let look = null;
      let title = '';
      if (kind === 'page') html = LISTINGS[id] && LISTINGS[id]();
      else {
        const c = collection(ref);
        if (!c) return;
        html = kind === 'artist' ? artistPage(c) : collectionPage(c);
        look = { tint: c.tint, tone: c.tone, accent: c.accent };
        title = c.title;
      }
      if (!html || this._moving) return;
      this.closeMenu();
      if (this.now) this.closeNow();
      const prev = this.screen;
      const next = this.makeScreen(html, look, 'mscreen--push');
      if (!title) title = next.querySelector('h1').textContent;
      this.stack.push({ ref, title, el: next });
      const hadFocus = this.el.contains(document.activeElement);
      this.setScreen(next, prev);
      this.minimize(false);
      this.markPlaying();
      if (hadFocus) next.querySelector('h1').focus({ preventScroll: true });
      if (quiet) { this.fit.appendChild(next); prev.hidden = true; }
      else this.slide(next, prev, 1, 0).then(() => { if (this.screen === next) prev.hidden = true; });
      this.emit('app-open', { ref });
    }

    pop(all) {
      const st = this.stack;
      if (st.length < 2 || this._moving) return;
      const top = st.pop();
      while (all && st.length > 1) st.pop().el.remove();
      const under = st[st.length - 1].el;
      this.setScreen(under, top.el);
      const from = this._swipe || 0;
      this._swipe = 0;
      this.slide(top.el, under, from, 1).then(() => top.el.remove());
      this.emit('app-back', {});
    }

    // 밀어 넣기: p = 1이면 새 화면이 오른쪽 밖, 0이면 제자리. 아래 화면은 30%만 따라 움직입니다
    slide(top, under, a, b) {
      const run = (this._moving = {});
      const w = this.el.clientWidth;
      const over = (p) => ({ transform: `translateX(${(p * w).toFixed(1)}px)` });
      const below = (p) => ({ transform: `translateX(${(-(1 - p) * w * 0.3).toFixed(1)}px)`, filter: `brightness(${(0.9 + 0.1 * p).toFixed(3)})` });
      top.style.transform = under.style.transform = under.style.filter = '';
      this.fit.appendChild(top);
      return Promise.all([animate(top, [over(a), over(b)], 480, PUSH, 'forwards'), animate(under, [below(a), below(b)], 480)]).then(() => { if (this._moving === run) this._moving = null; });
    }

    go(ref, quiet) {
      this.closeMenu();
      if (ref === 'now') { this.openNow(); return; }
      if (this.now) this.closeNow();
      if (ref in PAGES) {
        this.bar.setAttribute('selected', ref);
        if (ref !== this.tab) this.showTab(ref);
        else if (this.stack.length > 1) this.pop(true);
        this.minimize(false);
        return;
      }
      const top = this.stack[this.stack.length - 1];
      if (top.ref !== ref) this.open(ref, quiet);
    }

    /** 처음 상태로 되돌립니다. */
    reset(tab = 'home') {
      this.closeMenu(true);
      if (this.now) this.closeNow();
      // 밀려 들어오던 중이었으면 거기서 끝냅니다
      this._moving = null;
      this.stack.forEach(({ el }) => el.getAnimations().forEach((a) => a.cancel()));
      Object.values(this.stacks).forEach((st) => { while (st.length > 1) st.pop().el.remove(); });
      this.bar.setAttribute('selected', tab);
      this.showTab(tab, true);
      this.screen.firstElementChild.scrollTop = 0;
      this.minimize(false);
    }

    /** 지금 보고 있는 자리: 탭, 밀어 넣은 화면들, 화면마다의 스크롤 */
    get spot() { return { tab: this.tab, y: this.stack.map((s) => s.el.firstElementChild.scrollTop), refs: this.stack.slice(1).map((s) => s.ref) }; }

    /** 적어 둔 자리(또는 'list:oshi' 같은 화면 이름)를 움직임 없이 바로 폅니다. 노래는 그대로 이어집니다 */
    visit(spot) {
      if (typeof spot === 'string') spot = spot in PAGES ? { tab: spot, refs: [], y: [0] } : { tab: 'home', refs: [spot], y: [0, 0] };
      const now = this.np;
      this.reset(spot.tab);
      now.getAnimations({ subtree: true }).forEach((a) => a.cancel());
      now.hidden = true;
      this._hold = true;
      spot.refs.forEach((r) => this.open(r, true));
      this.stack.forEach((s, i) => { s.el.hidden = false; s.el.firstElementChild.scrollTop = spot.y[i] || 0; s.el.hidden = i < this.stack.length - 1; });
      this._hold = false;
      this.onScroll(this.screen, this.screen.firstElementChild, true);
    }

    /* ---------- 스크롤에 따라 접히는 탭 막대 ---------- */
    onScroll(s, sc, quiet) {
      if (s !== this.screen) return;
      const y = Math.max(0, sc.scrollTop);
      const d = y - (sc.__y || 0);
      sc.__y = y;
      this.el.classList.toggle('is-scrolled', y > 6);
      const h1 = this.stack.length > 1 && sc.querySelector('h1');
      this.el.classList.toggle('is-titled', !!h1 && y > h1.offsetTop - this.nav.offsetTop - 24);
      if (quiet || this._hold || !d) return;
      if (y > sc.scrollHeight - sc.clientHeight - 2) return; // 바닥에서 튕길 때는 그대로 둡니다
      this._run = Math.sign(d) === Math.sign(this._run || 0) ? this._run + d : d;
      if (this._run > 20 && y > 70) this.minimize(true);
      else if (this._run < -20 || y < 10) this.minimize(false);
    }

    minimize(on) {
      if (!this.bar || !!on === this.isMini) return;
      this.isMini = !!on;
      this._run = 0;
      this.bar.setAttribute('state', on ? 'minimized' : 'regular');
      this.mini.setAttribute('placement', on ? 'inline' : 'expanded');
      this.el.classList.toggle('is-mini', !!on);
    }

    /* ---------- 재생 ---------- */
    get look() { return ALBUMS[TRACKS[this.track].album]; }

    /** 곡을 재생합니다. queue를 주면 그 목록을 이어서 재생합니다. */
    play(id, queue, from) {
      if (queue) {
        this.queue = queue.slice();
        this.order = null;
        this.from = from || '';
      }
      const i = this.queue.indexOf(id);
      if (i < 0) this.queue.splice(this.at + 1, 0, id);
      this.at = i < 0 ? this.at + 1 : i;
      this.showTrack();
      this.start();
    }

    start() {
      const a = this.audio;
      const src = Kit.audio(this.track);
      if (this._src !== src) {
        this._src = src;
        a.src = src;
      }
      if (sounding && sounding !== this) sounding.pause();
      sounding = this;
      this.setPlaying(true);
      Kit.roll(a, () => this.toast('volume', 'Playing Without Sound')).catch(() => { this.setPlaying(false); this.toast('play', 'Tap Play to Start'); });
    }
    pause() {
      this.audio.pause();
      this.setPlaying(false);
    }
    toggle() { if (this.playing) this.pause(); else this.start(); }

    step(d, auto) {
      if (d < 0 && this.audio.currentTime > 3) { this.audio.currentTime = 0; return; }
      if (auto && this.repeat) { this.audio.currentTime = 0; this.start(); return; }
      const go = this.playing || auto;
      this.at = (this.at + d + this.queue.length) % this.queue.length;
      this.showTrack();
      if (go) this.start();
      else { this._src = ''; this.audio.removeAttribute('src'); this.paintTime(0); }
    }

    station(id) {
      const [name, list] = STATIONS[id] || STATIONS.all;
      const q = shuffled(list);
      this.play(q[0], q, 'station:' + id);
      this.toast('radio', name);
    }

    shuffle(on = !this.order) {
      const cur = this.track;
      if (on && !this.order) {
        this.order = this.queue.slice();
        this.queue = [cur].concat(shuffled(this.queue.filter((t) => t !== cur)));
        this.at = 0;
      } else if (!on && this.order) {
        this.queue = this.order;
        this.order = null;
        this.at = Math.max(0, this.queue.indexOf(cur));
      }
      this.showTrack();
    }

    setPlaying(on) {
      this.playing = on;
      this.mini.toggleAttribute('playing', on);
      this.np.classList.toggle('is-paused', !on);
      const b = this.np.querySelector('[data-act="toggle"]');
      b.innerHTML = icon(on ? 'pause' : 'play');
      b.setAttribute('aria-label', on ? 'Pause' : 'Play');
      this.markPlaying();
      if ('mediaSession' in navigator) navigator.mediaSession.playbackState = on ? 'playing' : 'paused';
      this.emit('app-play', { playing: on, track: this.track });
    }

    showTrack() {
      const id = this.track;
      const t = TRACKS[id];
      const look = this.look;
      this.mini.setAttribute('song', t.short);
      this.mini.setAttribute('artist', t.artist);
      this.mini.setAttribute('art', t.album);
      const np = this.np;
      paintTone(np, look);
      if (this.now) paintTone(this.status, look);
      np.querySelector('.nowp__art img').src = Kit.cover(t.album);
      np.querySelector('.nowp__meta b').textContent = t.short;
      np.querySelector('.nowp__meta span').textContent = t.artist;
      const fav = np.querySelector('[data-act="fav"]');
      fav.innerHTML = icon(this.favs.has(id) ? 'star-fill' : 'star');
      fav.setAttribute('aria-pressed', String(this.favs.has(id)));
      np.querySelector('[data-act="shuffle"]').setAttribute('aria-pressed', String(!!this.order));
      const next = this.queue.slice(this.at + 1).concat(this.queue.slice(0, this.at));
      np.querySelector('.nowp__queue div').innerHTML = next.slice(0, 11).map((n) => song(n, { plain: true })).join('');
      this.paintTime(0);
      this.markPlaying();
      if ('mediaSession' in navigator && global.MediaMetadata) {
        navigator.mediaSession.metadata = new global.MediaMetadata({ title: t.title, artist: t.artist, album: look.title, artwork: [{ src: Kit.cover(t.album), sizes: '600x600', type: 'image/jpeg' }] });
      }
    }

    markPlaying() {
      const id = this.track;
      this.fit.querySelectorAll('music-song[data-track]').forEach((n) => {
        const on = n.dataset.track === id && !!this._src;
        const v = on ? (this.playing ? 'on' : 'paused') : null;
        if (v === null) n.removeAttribute('playing');
        else if (n.getAttribute('playing') !== v) n.setAttribute('playing', v);
      });
      this.fit.querySelectorAll('music-actions[data-ref]').forEach((n) => {
        n.toggleAttribute('playing', this.playing && this.from === n.dataset.ref);
        n.toggleAttribute('saved', this.saved.has(n.dataset.ref));
        n.toggleAttribute('shuffled', !!this.order && this.from === n.dataset.ref);
      });
    }

    paintTime(cur) {
      const a = this.audio;
      const dur = a.duration > 0 && isFinite(a.duration) ? a.duration : 30;
      const bar = this.np.querySelector('[data-bar="time"]');
      const [l, r] = this.np.querySelectorAll('.nowp__time div:last-child span');
      bar.style.setProperty('--p', clamp(cur / dur, 0, 1).toFixed(4));
      bar.setAttribute('aria-valuenow', String(Math.round(cur)));
      bar.setAttribute('aria-valuetext', `${clock(cur)} of ${clock(dur)}`);
      l.textContent = clock(cur);
      r.textContent = '-' + clock(Math.max(0, dur - cur));
    }

    /* ---------- 지금 재생 중 ---------- */
    // 미니 플레이어의 자리에서 화면 전체로 커집니다
    morphFrom() {
      const pill = this.mini;
      const H = this.el.clientHeight;
      const W = this.el.clientWidth;
      const x = pill.offsetLeft;
      const y = pill.offsetTop;
      return `inset(${y}px ${W - x - pill.offsetWidth}px ${H - y - pill.offsetHeight}px ${x}px round 24px)`;
    }
    openNow() {
      if (this.now) return;
      const np = this.np;
      const clip = this.morphFrom();
      const small = this.mini.querySelector('.mp__art');
      const sx = this.mini.offsetLeft + small.offsetLeft;
      const sy = this.mini.offsetTop + small.offsetTop;
      this.now = true;
      this.toastEl.classList.remove('is-on');
      np.hidden = false;
      np.classList.remove('is-queue');
      np.querySelector('[data-act="queue"]').setAttribute('aria-pressed', 'false');
      this.el.classList.add('is-now');
      this.chrome.querySelectorAll('.mapp__nav, .mapp__bars').forEach((n) => { n.inert = true; });
      this.fit.inert = true;
      setTimeout(() => { if (this.now) paintTone(this.status, this.look); }, reduced() ? 0 : 230); // 화면이 시계까지 올라온 뒤에
      const art = np.querySelector('.nowp__art');
      const k = small.offsetWidth / art.offsetWidth;
      const bx = art.offsetLeft;
      const by = art.offsetTop;
      animate(np, [{ clipPath: clip }, { clipPath: 'inset(0px 0px 0px 0px round 40px)' }], 520, PUSH);
      animate(art, [{ transformOrigin: '0 0', transform: `translate(${sx - bx}px, ${sy - by}px) scale(${k})` }, { transformOrigin: '0 0', transform: 'none' }], 560, springEase);
      np.querySelectorAll('.nowp__meta, .nowp__time, .nowp__ctl, .nowp__vol, .nowp__foot').forEach((n, i) => animate(n, [{ opacity: 0, transform: `translateY(${40 + i * 10}px)` }, { opacity: 1, transform: 'none' }], 460 + i * 30));
      setTimeout(() => this.el.classList.toggle('is-covered', this.now), 600);
      np.querySelector('.nowp__grab').focus({ preventScroll: true });
      this.emit('app-open', { ref: 'now' });
    }
    closeNow(from = 0) {
      if (!this.now) return;
      const np = this.np;
      this.now = false;
      this.closeMenu();
      this.el.classList.remove('is-now', 'is-covered');
      this.chrome.querySelectorAll('.mapp__nav, .mapp__bars').forEach((n) => { n.inert = false; });
      this.fit.inert = false;
      paintTone(this.status, this.screen.__look);
      const hadFocus = np.contains(document.activeElement);
      np.style.transform = '';
      const H = this.el.clientHeight;
      Promise.all([
        animate(np, [{ transform: `translateY(${from}px)`, clipPath: 'inset(0px 0px 0px 0px round 40px)', opacity: 1 }, { opacity: 1, offset: 0.7 }, { transform: 'none', clipPath: this.morphFrom(), opacity: 0 }], Math.max(260, 420 * (1 - from / H)), PUSH),
        animate(np.querySelector('.nowp__body'), [{ opacity: 1 }, { opacity: 0, offset: 0.5 }, { opacity: 0 }], 300),
      ]).then(() => { if (!this.now) np.hidden = true; });
      if (hadFocus) this.mini.querySelector('.mp__open').focus({ preventScroll: true });
    }

    /* ---------- 메뉴 ---------- */
    songItems(id) {
      return [
        { id: 'next', icon: 'queue', label: 'Play Next', quick: true },
        { id: 'save', icon: this.saved.has('album:' + TRACKS[id].album) ? 'check' : 'plus', label: this.saved.has('album:' + TRACKS[id].album) ? 'Added' : 'Add', quick: true },
        { id: 'share', icon: 'share', label: 'Share', quick: true },
        { id: 'play', icon: 'play', label: 'Play' },
        { id: 'fav', icon: this.favs.has(id) ? 'star-fill' : 'star', label: this.favs.has(id) ? 'Undo Favorite' : 'Favorite' },
        { rule: true },
        { id: 'album', icon: 'album', label: 'Go to Album' },
        { id: 'artist', icon: 'person', label: 'Go to Artist' },
        { id: 'full', icon: 'song', label: 'Listen on Apple Music' },
      ];
    }
    songMenu(anchor, id, queue) {
      this.menu(anchor, this.songItems(id), (pick) => {
        const album = 'album:' + TRACKS[id].album;
        if (pick === 'play') this.play(id, queue);
        if (pick === 'next') {
          const cur = this.track;
          if (id !== cur) {
            this.queue = this.queue.filter((t) => t !== id);
            this.at = this.queue.indexOf(cur);
            this.queue.splice(this.at + 1, 0, id);
            this.showTrack();
          }
          this.toast('queue', 'Playing Next');
        }
        if (pick === 'save') this.save(album);
        if (pick === 'fav') this.fav(id);
        if (pick === 'share') this.share(TRACKS[id].title);
        if (pick === 'album') this.open(album);
        if (pick === 'artist') this.open('artist:' + ALBUMS[TRACKS[id].album].artist);
        if (pick === 'full') global.open(Kit.link(id), '_blank', 'noopener');
      });
    }
    listMenu(anchor, ref) {
      const c = collection(ref);
      const has = this.saved.has(ref);
      this.menu(anchor, [
        { id: 'play', icon: 'play', label: 'Play' },
        { id: 'shuffle', icon: 'shuffle', label: 'Shuffle' },
        { rule: true },
        { id: 'save', icon: has ? 'check' : 'plus', label: has ? 'Remove from Library' : 'Add to Library' },
        { id: 'share', icon: 'share', label: 'Share' },
      ], (pick) => {
        if (pick === 'play') this.play(c.tracks[0], c.tracks, ref);
        if (pick === 'shuffle') { this.play(shuffled(c.tracks)[0], c.tracks, ref); this.shuffle(true); }
        if (pick === 'save') this.save(ref);
        if (pick === 'share') this.share(c.title);
      });
    }

    menu(anchor, items, done) {
      this.closeMenu(true);
      const W = this.el.clientWidth;
      const H = this.el.clientHeight;
      const base = this.el.getBoundingClientRect();
      const r = anchor.getBoundingClientRect();
      const k = W / (base.width || W);
      const a = { l: (r.left - base.left) * k, t: (r.top - base.top) * k, r: (r.right - base.left) * k, b: (r.bottom - base.top) * k };
      const box = make('<div class="mapp__menu"><button class="mapp__scrim" type="button" aria-label="Close menu" tabindex="-1"></button></div>');
      const m = document.createElement('glass-menu');
      m.setAttribute('items', JSON.stringify(items));
      paintTone(box, this.now ? this.look : this.screen.__look);
      box.appendChild(m);
      this.el.insertBefore(box, this.toastEl);
      const w = m.offsetWidth;
      const h = m.offsetHeight;
      const x = clamp(a.r > W / 2 ? a.r - w : a.l, 12, W - w - 12);
      const under = a.b + 6 + h < H - 24;
      const y = clamp(under ? a.b + 6 : a.t - 6 - h, this.nav.offsetTop + 8, H - h - 24);
      m.style.left = x + 'px';
      m.style.top = y + 'px';
      const ox = clamp((a.l + a.r) / 2 - x, 24, w - 24);
      m.style.transformOrigin = `${ox}px ${under ? 0 : h}px`;
      animate(m, [{ transform: 'scale(.3)' }, { transform: 'none' }], 460, springEase);
      Array.from(m.children).forEach((n) => animate(n, [{ opacity: 0 }, { opacity: 1 }], 180, 'ease-out'));
      this._menu = { box, m, anchor };
      box.addEventListener('click', (e) => {
        const b = e.target.closest('button');
        if (!b) return;
        const id = b.dataset.id;
        this.closeMenu();
        if (id) done(id);
      });
      box.addEventListener('keydown', (e) => {
        const list = Array.from(m.querySelectorAll('[role="menuitem"]'));
        const d = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key];
        if (!d) return;
        e.preventDefault();
        list[(list.indexOf(document.activeElement) + d + list.length) % list.length].focus();
      });
      m.querySelector('[role="menuitem"]').focus({ preventScroll: true });
    }
    closeMenu(now) {
      const it = this._menu;
      if (!it) return;
      this._menu = null;
      if (it.box.contains(document.activeElement) && it.anchor.isConnected) (it.anchor.querySelector('button') || it.anchor).focus({ preventScroll: true });
      it.box.style.pointerEvents = 'none';
      if (now) it.box.remove();
      else {
        Array.from(it.m.children).forEach((n) => animate(n, [{ opacity: 1 }, { opacity: 0 }], 170, 'ease-in', 'forwards'));
        animate(it.m, [{ transform: 'none' }, { transform: 'scale(.7)' }], 180, 'ease-in', 'forwards').then(() => it.box.remove());
      }
    }

    /* ---------- 담기 · 즐겨찾기 · 공유 ---------- */
    save(ref) {
      const had = this.saved.delete(ref);
      if (!had) this.saved = new Set([ref].concat(Array.from(this.saved)));
      this.fit.querySelectorAll('.mscreen').forEach((s) => this.fillSaved(s));
      this.markPlaying();
      this.toast(had ? 'close' : 'check', had ? 'Removed from Library' : 'Added to Library');
    }
    fillSaved(s) {
      const box = s.querySelector('[data-saved]');
      if (box) box.innerHTML = Array.from(this.saved).map(cell).join('') || '<p>Nothing here yet.</p>';
    }
    fav(id) {
      const had = this.favs.delete(id);
      if (!had) this.favs.add(id);
      this.showTrackState(id);
      this.toast(had ? 'star' : 'star-fill', had ? 'Removed from Favorites' : 'Added to Favorites');
    }
    showTrackState(id) {
      if (id !== this.track) return;
      const b = this.np.querySelector('[data-act="fav"]');
      b.innerHTML = icon(this.favs.has(id) ? 'star-fill' : 'star');
      b.setAttribute('aria-pressed', String(this.favs.has(id)));
    }
    async share(title) {
      const url = location.href.split('#')[0];
      try {
        if (navigator.share) { await navigator.share({ title, url }); return; }
        await navigator.clipboard.writeText(url);
        this.toast('check', 'Link Copied');
      } catch (e) {
        if (!e || e.name !== 'AbortError') this.toast('share', 'Sharing Isn’t Available Here');
      }
    }

    toast(ic, text) {
      const t = this.toastEl;
      paintTone(t, this.now ? this.look : this.screen.__look);
      Kit.retone(t);
      Kit.remirror(this.el);
      t.lastElementChild.innerHTML = icon(ic) + esc(text);
      t.classList.add('is-on');
      clearTimeout(this._toast);
      this._toast = setTimeout(() => t.classList.remove('is-on'), 1900);
    }

    /* ---------- 검색 ---------- */
    search(q) {
      const s = this.stacks.search[0].el;
      const box = s.querySelector('.results');
      const tiles = s.querySelector('.genres');
      const field = s.querySelector('music-search-field');
      field.toggleAttribute('filled', !!q);
      const plain = (v) => v.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
      const words = plain(q.trim()).split(/\s+/).filter(Boolean);
      box.hidden = !words.length;
      tiles.hidden = !!words.length;
      if (!words.length) return;
      const hit = (...v) => { const hay = plain(v.join(' ')); return words.every((w) => hay.includes(w)); };
      const refs = artists().map((n) => 'artist:' + n).concat(Object.keys(LISTS).map((k) => 'list:' + k), Object.keys(ALBUMS).map((k) => 'album:' + k));
      const found = refs.filter((r) => { const c = collection(r); return hit(c.title, c.artist); });
      const songs = ALL.filter((t) => hit(TRACKS[t].title, TRACKS[t].artist, TRACKS[t].by, TRACKS[t].also, ALBUMS[TRACKS[t].album].title));
      const rows = songs.map((id) => song(id)).concat(found.map((r) => {
        const c = collection(r);
        return tag('music-song', { 'data-open': r, art: c.art, name: c.title, artist: r.startsWith('artist') ? 'Artist' : (r.startsWith('list') ? 'Playlist' : 'Album') + ' · ' + c.artist });
      }));
      box.innerHTML = rows.length ? rows.join('') : `<p><b>No Results</b>Nothing matches “${esc(q.trim())}”.<br>Try Ayase, City Pop or 推し.</p>`;
      this.markPlaying();
    }
    dictate(field) {
      const Speech = global.SpeechRecognition || global.webkitSpeechRecognition;
      if (!Speech) return;
      const input = field.querySelector('input');
      const rec = new Speech();
      rec.lang = 'en-US';
      rec.interimResults = true;
      rec.onresult = (e) => {
        input.value = Array.from(e.results).map((r) => r[0].transcript).join('');
        this.search(input.value);
      };
      rec.onerror = () => this.toast('mic', 'Dictation Isn’t Available');
      rec.start();
      this.toast('mic', 'Listening…');
    }

    /* ---------- 입력 ---------- */
    bind() {
      const { el, audio } = this;
      el.addEventListener('tab-select', (e) => this.select(e.detail.id));
      el.addEventListener('tab-expand', () => this.minimize(false));
      el.addEventListener('player-open', () => this.openNow());
      el.addEventListener('player-toggle', () => this.toggle());
      el.addEventListener('player-next', () => this.step(1));

      this.fit.addEventListener('click', (e) => this.onTap(e));
      this.nav.addEventListener('click', (e) => {
        const b = e.target.closest('button');
        if (!b) return;
        const label = b.getAttribute('aria-label');
        const top = this.stack[this.stack.length - 1];
        if (label === 'Back') this.pop();
        if (label === 'Share') this.share(top.title);
        if (label === 'Add People') this.toast('person', 'No Accounts in This Demo');
        if (label === 'More') this.listMenu(b, top.ref);
      });
      this.fit.addEventListener('input', (e) => { if (e.target.matches('music-search-field input')) this.search(e.target.value); });

      const np = this.np;
      np.querySelectorAll('.nowp__ctl button').forEach((b) => pressable(b));
      np.addEventListener('click', (e) => {
        const b = e.target.closest('button');
        if (!b || this._dragged) return;
        const act = b.dataset.act;
        const row = b.closest('music-song');
        if (row) {
          if (act === 'menu') this.songMenu(b, row.dataset.track);
          else this.play(row.dataset.track);
          return;
        }
        if (b.classList.contains('nowp__grab')) this.closeNow();
        if (act === 'toggle') this.toggle();
        if (act === 'next') this.step(1);
        if (act === 'prev') this.step(-1);
        if (act === 'fav') this.fav(this.track);
        if (act === 'menu') this.songMenu(b, this.track);
        if (act === 'shuffle') { this.shuffle(); this.toast('shuffle', this.order ? 'Shuffle On' : 'Shuffle Off'); }
        if (act === 'queue') b.setAttribute('aria-pressed', String(np.classList.toggle('is-queue')));
        if (act === 'airplay') this.airplay();
      });
      this.bindBars();
      this.bindSheet();
      this.bindBack();

      audio.addEventListener('timeupdate', () => { if (!this._scrub) this.paintTime(audio.currentTime); });
      audio.addEventListener('ended', () => this.step(1, true));
      // 이어폰을 빼거나 다른 앱이 소리를 가져가면 브라우저가 스스로 멈춥니다
      audio.addEventListener('pause', () => { if (this.playing && !audio.ended && audio.readyState > 2) this.setPlaying(false); });

      if ('mediaSession' in navigator) {
        const set = (k, f) => { try { navigator.mediaSession.setActionHandler(k, () => { if (sounding === this) f(); }); } catch (e) { /* 지원하지 않는 동작 */ } };
        this._media = () => {
          set('play', () => this.start());
          set('pause', () => this.pause());
          set('nexttrack', () => this.step(1));
          set('previoustrack', () => this.step(-1));
        };
        this._media();
      }

      el.addEventListener('keydown', (e) => {
        if (e.key !== 'Escape') return;
        if (this._menu) this.closeMenu();
        else if (this.now) this.closeNow();
        else if (this.stack.length > 1) this.pop();
        else return;
        e.stopPropagation();
      });
    }

    onTap(e) {
      const b = e.target.closest('button');
      if (!b || this._dragged) return;
      const act = b.dataset.act;
      const host = b.closest('[data-open], [data-track], [data-station], [data-ref], music-search-field, glass-avatar');
      if (!host) return;
      const d = host.dataset;
      if (host.localName === 'glass-avatar') {
        const items = [{ id: 'about', icon: 'song', label: 'About This App' }, { id: 'songs', icon: 'queue', label: 'All Songs' }];
        // 앱이 화면 전체를 쓸 때는 사이트로 돌아가는 길을 여기에 둡니다
        if (this.opts.full) items.push({ rule: true }, { id: 'components.html', icon: 'album', label: 'Components' }, { id: './', icon: 'home', label: 'Liquid Glass Lab' });
        this.menu(host, items, (id) => { if (/\.html$|\/$/.test(id)) location.href = id; else this.open('page:' + id); });
      } else if (host.localName === 'music-search-field') {
        const input = host.querySelector('input');
        if (act === 'mic') this.dictate(host);
        if (act === 'clear') { input.value = ''; this.search(''); input.focus(); }
      } else if (host.localName === 'music-actions') {
        const c = collection(d.ref);
        const mine = this.from === d.ref;
        if (act === 'play') { if (mine) this.toggle(); else this.play(c.tracks[0], c.tracks, d.ref); }
        if (act === 'shuffle') {
          if (mine && this.playing) this.shuffle();
          else { this.play(shuffled(c.tracks)[0], c.tracks, d.ref); this.shuffle(true); }
        }
        if (act === 'save') this.save(d.ref);
      } else if (d.track) {
        const box = host.closest('[data-queue]');
        const queue = box ? Array.from(new Set(Array.from(box.querySelectorAll('[data-track]')).map((n) => n.dataset.track))) : [d.track];
        if (act === 'menu') this.songMenu(b, d.track, queue);
        else if (d.track === this.track && this._src) this.toggle();
        else this.play(d.track, queue, box && box.dataset.ref);
      } else if (d.station) {
        this.station(d.station);
      } else if (d.open) {
        if (act === 'menu') this.listMenu(b, d.open);
        else this.open(d.open);
      }
    }

    airplay() {
      const a = this.audio;
      if (a.webkitShowPlaybackTargetPicker) a.webkitShowPlaybackTargetPicker();
      else if (a.remote && a.remote.prompt) a.remote.prompt().catch(() => this.toast('airplay', 'No Speakers Found'));
      else this.toast('airplay', 'No Speakers Found');
    }

    // 재생 위치와 소리 크기 막대
    bindBars() {
      const a = this.audio;
      a.volume = 0.7;
      const canVolume = Math.abs(a.volume - 0.7) < 0.01; // iPhone은 기기 버튼으로만 바꿀 수 있습니다
      const vol = this.np.querySelector('.nowp__vol');
      if (!canVolume) vol.hidden = true;
      this.np.querySelectorAll('.bar').forEach((bar) => {
        const time = bar.dataset.bar === 'time';
        const dur = () => (a.duration > 0 && isFinite(a.duration) ? a.duration : 30);
        const set = (p, done) => {
          p = clamp(p, 0, 1);
          bar.style.setProperty('--p', p.toFixed(4));
          if (!time) { a.volume = p; bar.setAttribute('aria-valuenow', String(Math.round(p * 100))); return; }
          this.paintTime(p * dur());
          if (done && this._src) a.currentTime = p * dur();
        };
        if (!time) set(0.7);
        const at = (e) => { const r = bar.getBoundingClientRect(); return (e.clientX - r.left) / (r.width || 1); };
        bar.addEventListener('pointerdown', (e) => {
          if (e.button > 0) return;
          e.stopPropagation();
          try { bar.setPointerCapture(e.pointerId); } catch (_) { /* 합성 이벤트 */ }
          const p0 = parseFloat(bar.style.getPropertyValue('--p')) || 0;
          const x0 = at(e);
          let p = p0;
          bar.classList.add('is-held');
          this._scrub = time;
          const move = (ev) => { p = p0 + at(ev) - x0; set(p); };
          const up = (ev) => {
            // 끌지 않고 누르기만 하면 누른 자리로 갑니다
            if (Math.abs(at(ev) - x0) < 0.01) p = x0;
            set(p, true);
            this._scrub = false;
            bar.classList.remove('is-held');
            bar.removeEventListener('pointermove', move);
          };
          bar.addEventListener('pointermove', move);
          bar.addEventListener('pointerup', up, { once: true });
          bar.addEventListener('pointercancel', up, { once: true });
        });
        bar.addEventListener('keydown', (e) => {
          const d = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key];
          if (!d) return;
          e.preventDefault();
          set((parseFloat(bar.style.getPropertyValue('--p')) || 0) + d * (time ? 5 / dur() : 0.05), true);
        });
      });
    }

    // 지금 재생 중 화면을 아래로 끌어 닫기
    bindSheet() {
      const np = this.np;
      let g = null;
      np.addEventListener('pointerdown', (e) => {
        if (e.button > 0 || e.target.closest('.nowp__queue, .bar')) return;
        g = { id: e.pointerId, y: e.clientY, t: performance.now(), dy: 0, on: false };
      });
      np.addEventListener('pointermove', (e) => {
        if (!g || g.id !== e.pointerId) return;
        const k = this.el.clientWidth / (this.el.getBoundingClientRect().width || 1);
        g.dy = (e.clientY - g.y) * k;
        if (!g.on && g.dy > 8) {
          g.on = true;
          this.el.classList.remove('is-covered');
          this._dragged = true;
          try { np.setPointerCapture(e.pointerId); } catch (_) { /* 합성 이벤트 */ }
          np.style.borderRadius = '40px';
        }
        if (!g.on) return;
        np.style.transform = `translateY(${Math.max(0, g.dy)}px)`;
        paintTone(this.status, g.dy > 26 ? this.screen.__look : this.look); // 뒤 화면이 드러나면 시계도 그 색을 따릅니다
      });
      const end = () => {
        if (!g) return;
        const { on, dy, t } = g;
        g = null;
        if (!on) return;
        setTimeout(() => { this._dragged = false; }, 40);
        const fast = dy / Math.max(1, performance.now() - t) > 0.5;
        np.style.borderRadius = '';
        if (dy > 150 || (fast && dy > 30)) this.closeNow(Math.max(0, dy));
        else {
          np.style.transform = '';
          paintTone(this.status, this.look);
          animate(np, [{ transform: `translateY(${Math.max(0, dy)}px)` }, { transform: 'none' }], 460, springEase).then(() => this.el.classList.toggle('is-covered', this.now));
        }
      };
      np.addEventListener('pointerup', end);
      np.addEventListener('pointercancel', end);
    }

    // 왼쪽 가장자리에서 끌어 뒤로 가기
    bindBack() {
      const edge = this.$('.mapp__back');
      let g = null;
      edge.addEventListener('pointerdown', (e) => {
        if (e.button > 0 || this.stack.length < 2 || this._moving) return;
        const st = this.stack;
        g = { x: e.clientX, t: performance.now(), top: st[st.length - 1].el, under: st[st.length - 2].el, p: 0 };
        g.under.hidden = false;
        try { edge.setPointerCapture(e.pointerId); } catch (_) { /* 합성 이벤트 */ }
      });
      edge.addEventListener('pointermove', (e) => {
        if (!g) return;
        const box = this.el.getBoundingClientRect();
        const w = this.el.clientWidth;
        g.p = clamp((e.clientX - g.x) / (box.width || 1), 0, 1);
        g.top.style.transform = `translateX(${g.p * w}px)`;
        g.under.style.transform = `translateX(${-(1 - g.p) * w * 0.3}px)`;
      });
      const end = () => {
        if (!g) return;
        const { p, top, under, t } = g;
        g = null;
        const fast = p / Math.max(1, performance.now() - t) > 0.0011;
        if (p > 0.4 || (fast && p > 0.05)) {
          this._swipe = p;
          this.pop();
        } else {
          this.slide(top, under, p, 0).then(() => { if (this.screen === top) under.hidden = true; });
        }
      };
      edge.addEventListener('pointerup', end);
      edge.addEventListener('pointercancel', end);
    }

    destroy() {
      clearInterval(this._clock);
      this.audio.pause();
      this.audio.removeAttribute('src');
      if (sounding === this) sounding = null;
      this.el.querySelectorAll('.gk').forEach((g) => { if (g.__glass) g.__glass.destroy(); });
      this.el.replaceChildren();
    }
  }

  global.MusicApp = { App, mount: (el, opts) => new App(el, opts || {}) };
})(window);
