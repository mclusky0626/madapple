/* 앱에 들어가는 음악과 글.
   녹음: 퍼블릭 도메인 · CC0 (Musopen, Kimiko Ishizaka의 Open Goldberg / Open Well-Tempered Clavier)에서 40초씩 잘라 왔습니다.
   커버: 공개 도메인 그림·사진·포스터와 직접 만든 타이포그래피. 출처는 README에 적었습니다. */
(function (global) {
  'use strict';
  const Kit = (global.Kit = global.Kit || {});

  // tint: 커버에서 고른 바탕색. tone: 그 위에 놓이는 글자가 밝은지(dark 바탕) 어두운지(light 바탕)
  const ALBUMS = {
    preludes: { title: 'Préludes, Op. 28', artist: 'Frédéric Chopin', year: '1839', tint: '#4d5b66', tone: 'dark', accent: '#c9e2f2' },
    nocturnes: { title: 'Nocturnes', artist: 'Frédéric Chopin', year: '1832', tint: '#4b534c', tone: 'dark', accent: '#e8c98a' },
    valses: { title: 'Grande valse brillante', artist: 'Frédéric Chopin', year: '1834', tint: '#3c7f92', tone: 'dark', accent: '#ffcf8f' },
    impromptu: { title: 'Fantaisie-Impromptu', artist: 'Frédéric Chopin', year: '1855', tint: '#6d7059', tone: 'dark', accent: '#f4e27c' },
    goldberg: { title: 'Goldberg Variations', artist: 'Kimiko Ishizaka', year: '2012', tint: '#ece6d8', tone: 'light', accent: '#d8371f' },
    wtc: { title: 'Well-Tempered Clavier I', artist: 'Kimiko Ishizaka', year: '2015', tint: '#f2b51d', tone: 'light', accent: '#7a3b00' },
    peergynt: { title: 'Peer Gynt Suite No. 1', artist: 'Edvard Grieg', year: '1888', tint: '#4f7fb0', tone: 'dark', accent: '#ffe27a' },
    hebrides: { title: 'The Hebrides', artist: 'Felix Mendelssohn', year: '1830', tint: '#1f4a7c', tone: 'dark', accent: '#f0dcb8' },
    american: { title: 'American Quartet', artist: 'Antonín Dvořák', year: '1893', tint: '#7a3a2e', tone: 'dark', accent: '#ffb28f' },
    mavlast: { title: 'Má vlast', artist: 'Bedřich Smetana', year: '1874', tint: '#2f6f8c', tone: 'dark', accent: '#a9f0d2' },
    figaro: { title: 'The Marriage of Figaro', artist: 'W. A. Mozart', year: '1786', tint: '#d5342a', tone: 'dark', accent: '#ffd9a8' },
  };

  const TRACKS = {
    raindrop: { title: 'Prelude No. 15, “Raindrop”', short: 'Raindrop', artist: 'Frédéric Chopin', album: 'preludes', by: 'Musopen' },
    nocturne: { title: 'Nocturne in E-flat, Op. 9 No. 2', short: 'Nocturne in E-flat', artist: 'Frédéric Chopin', album: 'nocturnes', by: 'Musopen' },
    'goldberg-aria': { title: 'Aria', short: 'Aria', artist: 'Kimiko Ishizaka', album: 'goldberg', by: 'Kimiko Ishizaka' },
    'wtc-prelude-c': { title: 'Prelude No. 1 in C', short: 'Prelude No. 1 in C', artist: 'Kimiko Ishizaka', album: 'wtc', by: 'Kimiko Ishizaka' },
    impromptu: { title: 'Fantaisie-Impromptu', short: 'Fantaisie-Impromptu', artist: 'Frédéric Chopin', album: 'impromptu', by: 'Musopen' },
    valse: { title: 'Grande valse brillante', short: 'Grande valse', artist: 'Frédéric Chopin', album: 'valses', by: 'Musopen' },
    morning: { title: 'Morning Mood', short: 'Morning Mood', artist: 'Edvard Grieg', album: 'peergynt', by: 'Musopen' },
    'mountain-king': { title: 'In the Hall of the Mountain King', short: 'Mountain King', artist: 'Edvard Grieg', album: 'peergynt', by: 'Musopen' },
    hebrides: { title: 'The Hebrides', short: 'The Hebrides', artist: 'Felix Mendelssohn', album: 'hebrides', by: 'Musopen' },
    american: { title: 'American Quartet: I. Allegro', short: 'American Quartet', artist: 'Antonín Dvořák', album: 'american', by: 'Musopen' },
    vltava: { title: 'The Moldau', short: 'The Moldau', artist: 'Bedřich Smetana', album: 'mavlast', by: 'Musopen' },
    figaro: { title: 'Figaro: Overture', short: 'Figaro Overture', artist: 'W. A. Mozart', album: 'figaro', by: 'Musopen' },
  };

  // 재생 목록과 장르. 앨범과 같은 화면(재생 목록 화면)을 함께 씁니다
  const LISTS = {
    quiet: { title: 'Quiet Piano', artist: 'Liquid Glass Lab', note: 'Updated 1w ago', art: 'quiet', tint: '#0089b3', tone: 'dark', accent: '#5cf2ff', tracks: ['raindrop', 'goldberg-aria', 'nocturne', 'wtc-prelude-c', 'impromptu', 'valse', 'morning', 'vltava'] },
    strings: { title: 'Strings, Unplugged', artist: 'Liquid Glass Lab', note: 'Updated 3d ago', art: 'strings', tint: '#3a4a22', tone: 'dark', accent: '#ffc56b', tracks: ['american', 'figaro', 'hebrides', 'morning', 'vltava'] },
    ballet: { title: 'On Pointe', artist: 'Liquid Glass Lab', note: 'Updated today', art: 'ballet', tint: '#7d6a62', tone: 'dark', accent: '#ffc9b0', tracks: ['valse', 'mountain-king', 'morning', 'nocturne', 'figaro'] },
    cabaret: { title: 'Paris, After Dark', artist: 'Liquid Glass Lab', note: 'Updated yesterday', art: 'cabaret', tint: '#d6b7a1', tone: 'light', accent: '#b3261e', tracks: ['valse', 'impromptu', 'figaro', 'nocturne', 'mountain-king'] },
  };

  // 검색 화면의 장르 타일
  const GENRES = [
    ['vocal', 'Vocal', '#e60a35', '#fff', ['figaro', 'nocturne', 'morning']],
    ['baroque', 'Baroque', '#d8501e', '#fff', ['goldberg-aria', 'wtc-prelude-c', 'figaro']],
    ['cabaret', 'Cabaret', '#e33e6c', '#fff', ['valse', 'impromptu', 'mountain-king']],
    ['piano', 'Piano', '#a24fd0', '#fff', ['raindrop', 'nocturne', 'impromptu', 'valse', 'goldberg-aria', 'wtc-prelude-c']],
    ['opera', 'Opera', '#b8283f', '#fff', ['figaro', 'mountain-king', 'hebrides']],
    ['ballet', 'Ballet', '#e0457c', '#fff', ['valse', 'mountain-king', 'morning']],
    ['chanson', 'Chanson', '#4878de', '#fff', ['nocturne', 'valse', 'raindrop']],
    ['chamber', 'Chamber', '#7f5bd0', '#fff', ['american', 'goldberg-aria', 'figaro']],
    ['brass', 'Brass', '#cf3a68', '#fff', ['mountain-king', 'hebrides', 'vltava']],
    ['folk', 'Folk', '#008db1', '#fff', ['american', 'morning', 'vltava']],
    ['guitar', 'Guitar', '#b26f14', '#fff', ['raindrop', 'american', 'nocturne']],
    ['orchestra', 'Choral', '#4a66cc', '#fff', ['hebrides', 'vltava', 'figaro']],
  ].map(([id, title, tint, accent, tracks]) => ({ id, title, tint, accent, tracks, tone: 'dark', art: null, tile: id, artist: 'Genre', note: `${tracks.length} songs` }));

  const EPISODES = [
    { art: 'american', eyebrow: 'Chamber Hour', title: 'A Quartet Written in Iowa', text: 'Dvořák’s summer in Spillville, 1893.', track: 'american' },
    { art: 'nocturnes', eyebrow: 'Night Piano', title: 'How the Nocturne Got Its Name', text: 'From John Field to Chopin.', track: 'nocturne' },
    { art: 'hebrides', eyebrow: 'Sea & Storm', title: 'Inside Fingal’s Cave', text: 'A tune sketched on a trip to Scotland.', track: 'hebrides' },
    { art: 'figaro', eyebrow: 'The Overture', title: 'Four Minutes of Figaro', text: 'Vienna, 1 May 1786.', track: 'figaro' },
    { art: 'goldberg', eyebrow: 'Bach Daily', title: 'Thirty Variations, One Bass Line', text: 'It starts and ends with the Aria.', track: 'goldberg-aria' },
    { art: 'valses', eyebrow: 'Dance Hall', title: 'The First Waltz He Published', text: 'Chopin’s Op. 18, from 1834.', track: 'valse' },
  ];

  const base = (() => {
    const s = document.currentScript && document.currentScript.src;
    return s ? s.replace(/kit\/data\.js.*$/, '') : '';
  })();

  /** 'album:hebrides' · 'list:quiet' · 'genre:piano' → 화면 하나를 그리는 데 필요한 정보 */
  function collection(ref) {
    const [kind, id] = ref.split(':');
    if (kind === 'album') {
      const a = ALBUMS[id];
      return a && Object.assign({ ref, art: id, note: `Classical · ${a.year}`, tracks: Object.keys(TRACKS).filter((t) => TRACKS[t].album === id) }, a);
    }
    if (kind === 'list') return LISTS[id] && Object.assign({ ref }, LISTS[id]);
    // 장르 화면은 타일보다 한 단계 짙은 바탕을 깔아 타일이 표지처럼 떠 보이게 합니다
    const g = GENRES.find((x) => x.id === id);
    return g && Object.assign({ ref }, g, { tint: `color-mix(in srgb, ${g.tint} 82%, #000)` });
  }

  Kit.base = base;
  Kit.data = { ALBUMS, TRACKS, LISTS, GENRES, EPISODES, collection };
  Kit.cover = (id, small) => `${base}assets/music/covers/${small ? 'sm/' : ''}${id}.jpg`;
  Kit.img = (path) => `${base}assets/music/${path}`;
  Kit.audio = (track) => `${base}assets/music/audio/${track}.mp3`;
})(window);
