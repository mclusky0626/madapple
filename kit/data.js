/* 두 음악 앱에 들어가는 음악과 글.
   노래: Ado. 소리는 Apple이 공개하는 30초 미리듣기를, 표지는 공식 표지를 그때그때 Apple 서버에서 불러옵니다.
   저장소에는 음원도 표지도 두지 않습니다. 재생 목록 표지와 라디오 그림만 직접 만들었습니다. */
(function (global) {
  'use strict';
  const Kit = (global.Kit = global.Kit || {});

  // tint: 표지에서 고른 바탕색. tone: 그 위에 놓이는 글자가 밝은지(dark 바탕) 어두운지(light 바탕)
  const ALBUMS = {
    kyougen: { title: 'Kyougen', year: '2022', tint: '#1b2745', tone: 'dark', accent: '#9db9ff', id: 1603820296, pic: '126/v4/24/e9/c2/24e9c269-bee0-62e0-6de6-257db163ee5a/21UM1IM54074.rgb.jpg' },
    odo: { title: 'Odo - Single', year: '2021', tint: '#8f1746', tone: 'dark', accent: '#ffd84a', id: 1562772199, pic: '124/v4/44/a8/97/44a897a0-b0bf-c539-a699-e070ebf4726a/21UMGIM28348.rgb.jpg' },
    ashura: { title: 'Ashura-chan - Single', year: '2021', tint: '#d5160f', tone: 'dark', accent: '#ffd9cf', id: 1590781509, pic: '115/v4/6d/38/ae/6d38ae1d-fe70-c64c-fca4-5d4043cf9270/21UM1IM28583.rgb.jpg' },
    uta: { title: 'UTA’S SONGS ONE PIECE FILM RED', year: '2022', tint: '#b9426a', tone: 'dark', accent: '#ffe9a8', id: 1636446787, pic: '122/v4/42/a3/cc/42a3cc35-fdb7-2ae7-02f3-e5a90f32eb8e/22UMGIM74128.rgb.jpg' },
    show: { title: 'Show - Single', year: '2023', tint: '#2b1c12', tone: 'dark', accent: '#ff8a4a', id: 1704093802, pic: '126/v4/80/e8/82/80e8826c-f877-9a74-0e7b-a142108feda0/23UMGIM92958.rgb.jpg' },
    kura: { title: 'Kura Kura - Single', year: '2023', tint: '#ecd3ea', tone: 'light', accent: '#c4207c', id: 1708177122, pic: '116/v4/b0/cb/ad/b0cbad88-e4ad-d171-2bff-522798da6565/23UM1IM05243.rgb.jpg' },
    utattemita: { title: 'Ado’s Utattemita Album', year: '2023', tint: '#3a2c2a', tone: 'dark', accent: '#f0bf8a', id: 1718531990, pic: '116/v4/fa/e9/42/fae942a7-dca5-6cc0-9e49-4a4f2da6b81e/23UM1IM45777.rgb.jpg' },
    value: { title: 'Value - Single', year: '2024', tint: '#4a4c58', tone: 'dark', accent: '#a9d2ff', id: 1731265565, pic: '112/v4/b7/60/c6/b760c697-7afe-27ce-6b53-d50967fbf664/24UMGIM02873.rgb.jpg' },
    mirror: { title: 'MIRROR - Single', year: '2024', tint: '#1b1560', tone: 'dark', accent: '#ff7d95', id: 1746901884, pic: '221/v4/41/9e/05/419e0537-c476-ea3d-3260-5c1f8b9c2f5d/24UMGIM53505.rgb.jpg' },
    rule: { title: 'RuLe - Single', year: '2024', tint: '#2b5590', tone: 'dark', accent: '#ffc3b5', id: 1753644115, pic: '221/v4/98/49/cf/9849cf3b-7c93-c86c-edd7-bfa0c83eb65f/24UMGIM65725.rgb.jpg' },
    zanmu: { title: 'Zanmu', year: '2024', tint: '#3b3546', tone: 'dark', accent: '#e2c4ff', id: 1754263364, pic: '221/v4/c9/3d/3e/c93d3e8a-cce6-aac8-c544-bead75a03cbc/24UMGIM62188.rgb.jpg' },
    shoka: { title: 'Shoka - Single', year: '2024', tint: '#a30b0e', tone: 'dark', accent: '#ffc4b0', id: 1771805210, pic: '221/v4/43/bc/c5/43bcc5e0-0c87-0116-7edf-f268efd6d648/24UM1IM06707.rgb.jpg' },
    elf: { title: 'Elf - Single', year: '2025', tint: '#5a2319', tone: 'dark', accent: '#ffcf7a', id: 1789478391, pic: '221/v4/60/60/a8/6060a8ff-20af-af89-c875-8c796800e7cc/24UM1IM43438.rgb.jpg' },
    magic: { title: 'MAGIC - Single', year: '2025', tint: '#c2260a', tone: 'dark', accent: '#ffd9a0', id: 1845132013, pic: '221/v4/15/e4/0b/15e40bd6-541b-0b58-8efa-2cdcdd80d160/25UM1IM36507.rgb.jpg' },
    vivarium: { title: 'Vivarium - Single', year: '2026', tint: '#171a2c', tone: 'dark', accent: '#b9c6ff', id: 1876761745, pic: '211/v4/9b/eb/f0/9bebf048-a1af-4489-f75a-e943b09d83b5/26UMGIM06978.rgb.jpg' },
    aiaia: { title: 'AiAiA - Single', year: '2026', tint: '#e8d2ae', tone: 'light', accent: '#a8321e', id: 1883638582, pic: '211/v4/60/68/a9/6068a939-a1de-f661-c027-ee51752dff66/26UMGIM22590.rgb.jpg' },
    kira: { title: 'KIRA - Single', year: '2026', tint: '#2450a0', tone: 'dark', accent: '#7fe6ff', id: 1891928911, pic: '211/v4/72/6e/c9/726ec907-d29b-7336-c20d-ec471e737ee7/26UMGIM31573.rgb.jpg' },
    utattemita2: { title: 'Ado’s Utattemita Album 2', year: '2026', tint: '#2a2470', tone: 'dark', accent: '#e6a8ff', id: 6842235308, pic: '211/v4/c1/84/ff/c184ff11-df0f-1b6d-85c2-939443a3ea4b/26UM1IM45525.rgb.jpg' },
  };

  // by: 곡을 쓴 사람. also: 일본어 제목과 한국에서 부르는 이름 (검색에 씁니다)
  const TRACKS = {
    usseewa: { title: 'Usseewa', album: 'kyougen', by: 'syudou', also: 'うっせぇわ 우센와 웃세와 시끄러워', pre: '211/v4/ce/9e/a0/ce9ea059-496d-5896-89c6-67201a9abc5e/mzaf_17225474952266671383' },
    giragira: { title: 'Gira Gira', album: 'kyougen', by: 'Teniwoha', also: 'ギラギラ 기라기라 테니오하', pre: '221/v4/e9/76/17/e9761718-1d69-b44c-1854-30607bafcfbe/mzaf_9718584473442135094' },
    odo: { title: 'Odo', album: 'odo', by: 'Giga, TeddyLoid, DECO*27', also: '踊 오도 춤', pre: '221/v4/4b/54/2f/4b542f87-93f1-6aca-f7fe-8de81f5677a6/mzaf_12839391637581824166' },
    ashura: { title: 'Ashura-chan', album: 'ashura', by: 'Neru', also: '阿修羅ちゃん 아수라짱 닥터X', pre: '221/v4/5e/16/37/5e163730-b98b-f420-0b2b-58131abca65c/mzaf_16358391245027962058' },
    newgenesis: { title: 'New Genesis', album: 'uta', by: 'Yasutaka Nakata', also: '新時代 신시대 우타 원피스 나카타 야스타카', pre: '221/v4/ba/99/c7/ba99c7c7-e89f-925f-3a40-6b078f3dd182/mzaf_9096013844103066202' },
    invincible: { title: 'I’m invincible', album: 'uta', by: 'Mrs. GREEN APPLE', also: '私は最強 나는 최강 우타 원피스 미세스 그린 애플', pre: '221/v4/7c/c6/af/7cc6af79-91a0-477c-e2fd-357d590d66b3/mzaf_4446807511761732671' },
    backlight: { title: 'Backlight', album: 'uta', by: 'Vaundy', also: '逆光 역광 우타 원피스 바운디', pre: '221/v4/81/23/0d/81230da3-c765-7294-010d-933bcf84f951/mzaf_9632608710399869009' },
    totmusica: { title: 'Tot Musica', album: 'uta', by: 'Hiroyuki Sawano, cAnON.', also: '토트 무지카 우타 원피스 사와노 히로유키', pre: '221/v4/00/d8/42/00d84225-3c00-20bc-bbc5-6668de64305d/mzaf_14164959674282725536' },
    show: { title: 'Show', album: 'show', by: 'Giga, TeddyLoid, TOPHAMHAT-KYO', also: '唱 쇼 창', pre: '211/v4/cb/3c/81/cb3c81aa-7e19-61a3-5aaa-fc521b81d27a/mzaf_11772413152923766264' },
    kura: { title: 'Kura Kura', album: 'kura', by: 'meiyo', also: 'クラクラ 쿠라쿠라 스파이 패밀리 SPY×FAMILY 칸노 요코', pre: '211/v4/1f/f5/7c/1ff57c55-c4fb-b3f9-5c47-c30113eae7b0/mzaf_4586119715915097532' },
    unravel: { title: 'unravel', album: 'utattemita', by: 'TK from Ling tosite sigure', also: '언래블 도쿄 구울 Tokyo Ghoul', pre: '221/v4/c5/c4/1e/c5c41e44-cbd4-a04b-2068-456b7695ef0d/mzaf_12163331443986790985' },
    aishite: { title: 'Aishite Aishite Aishite', album: 'utattemita', by: 'Kikuo', also: '愛して愛して愛して 아이시테 키쿠오', pre: '221/v4/f1/13/0e/f1130e9d-ddeb-7a7e-3604-45c4e5ae1baa/mzaf_15255893531059963284' },
    value: { title: 'Value', album: 'value', by: 'Police Piccadilly', also: '밸류', pre: '221/v4/36/84/ba/3684bab8-8adc-eaa7-008b-e14e385f3b21/mzaf_11675973815017219558' },
    mirror: { title: 'MIRROR', album: 'mirror', by: 'Natori', also: 'なとり 나토리 미러', pre: '211/v4/8d/b0/a7/8db0a76f-546a-5364-106a-71c750ab1838/mzaf_5082546230014284375' },
    rule: { title: 'RuLe', album: 'rule', by: 'MARETU', also: 'ルル 루루 룰', pre: '221/v4/c6/5a/3d/c65a3d99-7f09-73c8-cd87-16c0f2daa64e/mzaf_16519808206670186253' },
    missing: { title: 'missing', album: 'zanmu', by: 'Ringo Sheena', also: '行方知れず 행방불명 시이나 링고 椎名林檎', pre: '221/v4/75/24/0f/75240f35-700a-3442-4107-097bacf82f32/mzaf_9470297576333149393' },
    zero: { title: '0', album: 'zanmu', by: 'Sheeno Mirin', also: '제로 영 zero 椎乃味醂', pre: '221/v4/1a/e2/ad/1ae2ad2e-6609-f666-c9c5-934331110989/mzaf_11243893196429428609' },
    shoka: { title: 'Shoka', album: 'shoka', by: 'Ado', also: '初夏 쇼카 초여름', pre: '221/v4/c4/76/f5/c476f5af-1b2f-d9ba-8764-4eff19c27f81/mzaf_15043260259263594266' },
    elf: { title: 'Elf', album: 'elf', by: 'Teniwoha', also: 'エルフ 엘프 테니오하', pre: '221/v4/49/d3/ae/49d3ae06-e3fc-6558-9634-888126916af4/mzaf_11920217055945111432' },
    magic: { title: 'MAGIC', album: 'magic', by: 'Tsumiki', also: '매직 캣츠아이 CAT’S EYE ツミキ 츠미키', pre: '211/v4/90/2a/82/902a82f2-e2ff-286f-1943-6cfcbe1aac10/mzaf_9452582827350408966' },
    vivarium: { title: 'Vivarium', album: 'vivarium', by: 'Ado', also: 'ビバリウム 비바리움', pre: '211/v4/fa/75/82/fa7582cf-73e2-37c3-64ee-a1c722d12cae/mzaf_5881888358243091653' },
    aiaia: { title: 'AiAiA', album: 'aiaia', by: 'Kikuo', also: 'アイ・アイ・ア 아이아이아 키쿠오', pre: '221/v4/96/b0/26/96b02695-a9ce-0830-28a1-9e101176bd81/mzaf_9673956774271947785' },
    kira: { title: 'KIRA', album: 'kira', by: 'Tatsuya Kitani', also: '綺羅 키라 축구 키타니 타츠야', pre: '221/v4/1c/0b/5b/1c0b5b8c-2e95-1955-2411-745271c166e3/mzaf_4639681417610972592' },
    mothergoose: { title: 'Unknown Mother-Goose', album: 'utattemita2', by: 'wowaka', also: 'アンノウン・マザーグース 언노운 마더구스 와우와카', pre: '221/v4/44/a5/1e/44a51ec9-d53b-1479-3873-4a2b3d611caf/mzaf_1276367217265837720' },
    sandman: { title: 'Enter Sandman', album: 'utattemita2', by: 'Metallica', also: '엔터 샌드맨 메탈리카', pre: '211/v4/59/a3/24/59a324ae-3cf5-1c84-850c-e85fddf22271/mzaf_867328505402312781' },
  };
  for (const list of [ALBUMS, TRACKS]) for (const v of Object.values(list)) v.artist = 'Ado';
  for (const t of Object.values(TRACKS)) t.short = t.title;

  // 재생 목록과 장르. 앨범과 같은 화면(재생 목록 화면)을 함께 씁니다
  const LISTS = {
    roar: { title: 'Full Volume', artist: 'madapple', note: 'Updated today', art: 'roar', tint: '#e2230d', tone: 'dark', accent: '#ffe0d6', tracks: ['usseewa', 'rule', 'show', 'backlight', 'odo', 'totmusica', 'ashura', 'kira'] },
    stage: { title: 'Uta on Stage', artist: 'madapple', note: 'Updated 3d ago', art: 'stage', tint: '#ffd9e4', tone: 'light', accent: '#c9163e', tracks: ['newgenesis', 'invincible', 'backlight', 'totmusica'] },
    night: { title: '2 a.m. Headphones', artist: 'madapple', note: 'Updated yesterday', art: 'night', tint: '#14183a', tone: 'dark', accent: '#c9d0ff', tracks: ['elf', 'vivarium', 'shoka', 'mirror', 'zero', 'aiaia', 'giragira'] },
    borrow: { title: 'Borrowed Songs', artist: 'madapple', note: 'Updated today', art: 'borrow', tint: '#0b5f55', tone: 'dark', accent: '#ffe2a6', tracks: ['unravel', 'aishite', 'mothergoose', 'sandman'] },
  };

  // 검색 화면의 타일
  const GENRES = [
    ['rock', 'Rock', '#c3201a', 'shoka', ['shoka', 'backlight', 'sandman', 'missing', 'unravel', 'kira']],
    ['dance', 'Dance', '#c81f6b', 'odo', ['odo', 'show', 'kura', 'rule', 'ashura']],
    ['anime', 'Anime', '#3f7bd8', 'uta', ['newgenesis', 'kura', 'magic', 'unravel', 'invincible', 'backlight', 'totmusica']],
    ['screen', 'TV & Film', '#9a4a1c', 'elf', ['elf', 'ashura', 'missing', 'newgenesis', 'magic']],
    ['vocaloid', 'Vocaloid Writers', '#5a37d6', 'mirror', ['usseewa', 'giragira', 'odo', 'rule', 'value', 'zero', 'aiaia', 'magic']],
    ['covers', 'Covers', '#8a5f3c', 'utattemita', ['unravel', 'aishite', 'mothergoose', 'sandman']],
    ['stadium', 'Stadium', '#1683d8', 'kira', ['kira', 'invincible', 'newgenesis', 'show']],
    ['debut', 'Debut Years', '#33456f', 'kyougen', ['usseewa', 'giragira', 'odo', 'ashura']],
    ['pen', 'Written by Ado', '#4b5388', 'vivarium', ['vivarium', 'shoka']],
    ['single', 'One-Letter Titles', '#a8741a', 'show', ['odo', 'show', 'zero']],
    ['halloween', 'Halloween', '#d8480f', 'magic', ['show', 'magic', 'totmusica', 'rule']],
    ['year', '2026', '#6a3fc0', 'utattemita2', ['vivarium', 'aiaia', 'kira', 'mothergoose', 'sandman']],
  ].map(([id, title, tint, art, tracks]) => ({ id, title, tint, art, tracks, accent: '#fff', tone: 'dark', tile: id, artist: 'Genre', note: `${tracks.length} songs` }));

  const EPISODES = [
    { art: 'kyougen', eyebrow: 'Origins', title: 'A Studio in the Closet', text: 'Foam on the walls, the door shut, one voice.', track: 'usseewa' },
    { art: 'uta', eyebrow: 'Number One', title: 'The Summer of New Genesis', text: 'The first Japanese song to top the global chart.', track: 'newgenesis' },
    { art: 'show', eyebrow: 'Halloween', title: 'Dancing with Zombies', text: 'A one-letter title for a theme park in Osaka.', track: 'show' },
    { art: 'vivarium', eyebrow: 'Self-Portrait', title: 'Inside the Glass Box', text: 'A song released beside the novel of her life.', track: 'vivarium' },
    { art: 'zanmu', eyebrow: 'On Stage', title: 'Two Nights at the National Stadium', text: 'April 2024, the first woman to headline it solo.', track: 'missing' },
    { art: 'kira', eyebrow: 'Kick-Off', title: 'A Song for a Uniform', text: 'Japan’s national team, 2026.', track: 'kira' },
  ];

  const base = (() => {
    const s = document.currentScript && document.currentScript.src;
    return s ? s.replace(/kit\/data\.js.*$/, '') : '';
  })();

  /** 'album:kyougen' · 'list:roar' · 'genre:rock' → 화면 하나를 그리는 데 필요한 정보 */
  function collection(ref) {
    const [kind, id] = ref.split(':');
    if (kind === 'album') {
      const a = ALBUMS[id];
      return a && Object.assign({}, a, { ref, art: id, note: `J-Pop · ${a.year}`, tracks: Object.keys(TRACKS).filter((t) => TRACKS[t].album === id) });
    }
    if (kind === 'list') return LISTS[id] && Object.assign({ ref }, LISTS[id]);
    // 장르 화면은 타일보다 한 단계 짙은 바탕을 깔아 타일이 표지처럼 떠 보이게 합니다
    const g = GENRES.find((x) => x.id === id);
    return g && Object.assign({}, g, { ref, tint: `color-mix(in srgb, ${g.tint} 82%, #000)` });
  }

  const ART = 'https://is1-ssl.mzstatic.com/image/thumb/';
  const AUDIO = 'https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview';
  Kit.base = base;
  Kit.data = { ALBUMS, TRACKS, LISTS, GENRES, EPISODES, collection };
  Kit.img = (path) => `${base}assets/music/${path}`;
  /** 앨범이면 공식 표지, 재생 목록이면 직접 만든 표지. small은 목록 한 줄에 놓이는 작은 그림 */
  Kit.cover = (id, small) => (ALBUMS[id] ? `${ART}Music${ALBUMS[id].pic}/${small ? '120x120' : '600x600'}bb.jpg` : Kit.img(`covers/${small ? 'sm/' : ''}${id}.jpg`));
  /** 앨범이나 재생 목록의 이름이면 그 표지를, 아니면 dir 안의 그림을 */
  Kit.pic = (id, dir) => (ALBUMS[id] || LISTS[id] ? Kit.cover(id) : Kit.img(`${dir}/${id}.jpg`));
  Kit.audio = (track) => `${AUDIO}${TRACKS[track].pre}.plus.aac.p.m4a`;
  /* 학교처럼 Apple 서버가 막힌 곳에서도 장면은 이어집니다.
     소리를 못 받으면 같은 길이의 침묵을, 표지를 못 받으면 앨범 색으로 만든 음반을 끼웁니다 */
  let silence = '';
  const hush = () => {
    if (silence) return silence;
    const n = 8000 * 30;
    const b = new DataView(new ArrayBuffer(44 + n));
    const put = (at, s) => { for (let i = 0; i < s.length; i++) b.setUint8(at + i, s.charCodeAt(i)); };
    put(0, 'RIFF'); b.setUint32(4, 36 + n, true); put(8, 'WAVEfmt '); b.setUint32(16, 16, true); b.setUint16(20, 1, true); b.setUint16(22, 1, true);
    b.setUint32(24, 8000, true); b.setUint32(28, 8000, true); b.setUint16(32, 1, true); b.setUint16(34, 8, true); put(36, 'data'); b.setUint32(40, n, true);
    new Uint8Array(b.buffer, 44).fill(128);
    return (silence = URL.createObjectURL(new Blob([b], { type: 'audio/wav' })));
  };
  let patience = 7000;
  /** 소리를 틉니다. 못 받으면 침묵으로 바꿔 이어 가며 lost를 부르고, 누름이 더 필요하면 거절합니다 */
  Kit.roll = (audio, lost) => {
    const src = audio.src;
    const go = async () => {
      if (audio.src !== src) return;
      patience = 1500;
      audio.src = hush();
      lost();
      await audio.play().catch((e) => { if (e.name !== 'AbortError') throw e; });
    };
    clearTimeout(audio.__wait);
    audio.__wait = setTimeout(() => { if (!audio.paused && audio.readyState < 2) go().catch(() => {}); else if (audio.src === src && src !== silence) patience = 7000; }, patience);
    return (audio.play() || Promise.resolve()).catch((e) => { if (e.name === 'AbortError') return undefined; if (e.name === 'NotAllowedError') throw e; return go(); });
  };
  document.addEventListener('error', (e) => {
    const n = e.target;
    const a = n.tagName === 'IMG' && Object.values(ALBUMS).find((x) => n.src.includes(x.pic));
    if (a) n.src = `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><path fill="${a.tint}" d="M0 0h100v100H0z"/><circle cx="50" cy="50" r="31" fill="${a.accent}"/><circle cx="50" cy="50" r="4" fill="${a.tint}"/></svg>`)}`;
  }, true);
  /** 곡이나 앨범의 Apple Music 주소 */
  Kit.link = (track) => `https://music.apple.com/kr/album/${ALBUMS[TRACKS[track] ? TRACKS[track].album : track].id}`;
})(window);
