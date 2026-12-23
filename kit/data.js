/* 두 음악 앱에 들어가는 음악과 글.
   소리는 Apple이 공개하는 30초 미리듣기를, 표지와 아티스트 사진은 Apple Music에 걸린 공식 그림을 그때그때 Apple 서버에서 불러옵니다.
   저장소에는 음원도 표지도 두지 않습니다. */
(function (global) {
  'use strict';
  const Kit = (global.Kit = global.Kit || {});

  // tint: 표지에서 고른 바탕색. tone: 그 위에 놓이는 글자가 밝은지(dark 바탕) 어두운지(light 바탕)
  // tones: 노래가 나올 때 켜지는 빛 [깊은 곳, 왼쪽, 오른쪽, 반짝임]. iPhone의 화면과 iPad의 자판이 함께 씁니다
  // store: 한국에 나오지 않은 앨범은 일본 Apple Music으로 잇습니다
  const ALBUMS = {
    mayonaka: { title: 'Miki Matsubara Best Collection', artist: 'Miki Matsubara', year: '1979', tint: '#3d4a52', tone: 'dark', accent: '#ffd2b4', tones: ['#10283a', '#3fa0b8', '#ffb890', '#ff5a7a'], id: 1858846278, pic: '211/v4/4e/96/c5/4e96c53f-0e15-e1f6-e21e-86b85f52e389/PA00204088_0_234545_jacket.jpg' },
    expressions: { title: 'Expressions', artist: 'Mariya Takeuchi', year: '1984', tint: '#1f1f21', tone: 'dark', accent: '#ff8a80', tones: ['#2a0a1a', '#ff4a5a', '#ffd0b0', '#5a7aff'], id: 1541673202, pic: '115/v4/1b/bf/7d/1bbf7d0d-fe41-4e4b-29d0-7feb373a9e4c/190295078515.jpg' },
    hachimitsu: { title: 'Hachimitsu', artist: 'Spitz', year: '1995', tint: '#66772f', tone: 'dark', accent: '#fff0b0', tones: ['#2a5a14', '#b8d83a', '#ffe06a', '#ff4a3a'], id: 1440745865, pic: '115/v4/d2/b2/da/d2b2dadb-068a-6641-ee96-9a3150906cbe/00600406212184.rgb.jpg' },
    firstlove: { title: 'First Love - EP', artist: 'Hikaru Utada', year: '1999', tint: '#2c282f', tone: 'dark', accent: '#e9d9d2', tones: ['#241a30', '#8a7ab0', '#ffe0d0', '#e0607a'], id: 1445054986, pic: '128/v4/d1/a6/81/d1a681b9-aa68-6148-5a50-69fd4c95cc37/00602567241966.rgb.jpg' },
    lemon: { title: 'Lemon - Single', artist: 'Kenshi Yonezu', year: '2018', tint: '#c5dedf', tone: 'light', accent: '#1f6a78', tones: ['#2f7a8a', '#8fe0e0', '#ffd84a', '#d8c8ff'], id: 1537460610, pic: '115/v4/86/b0/9d/86b09d63-367a-563a-1e24-d5d62c220ac8/jacket_SRCL09749B00Z_550.jpg' },
    byoushin: { title: 'Byoushinwo Kamu - Single', artist: 'ZUTOMAYO', year: '2018', tint: '#7d6a40', tone: 'dark', accent: '#fff0c2', tones: ['#5a4010', '#ffb04a', '#fff0b0', '#5aa8a0'], id: 1428083643, pic: '118/v4/38/2c/03/382c0375-11db-242e-4bf0-4e2e31380d74/00602567952343.rgb.jpg' },
    marigold: { title: 'Marigold - Single', artist: 'Aimyon', year: '2018', tint: '#d3d8d4', tone: 'light', accent: '#a34a22', tones: ['#0a4a6a', '#ff8a2a', '#8fd0f0', '#ffd8a0'], id: 1402042886, pic: '125/v4/67/34/90/67349087-0609-2be4-4963-fd4682ae8c46/190295600341.jpg' },
    pretender: { title: 'Pretender - Single', artist: 'OFFICIAL HIGE DANDISM', year: '2019', tint: '#2a1026', tone: 'dark', accent: '#ff8f6a', tones: ['#2a0a3a', '#ff2a3a', '#ff8a3a', '#4a3cff'], id: 1459216693, pic: '124/v4/1f/b6/36/1fb6364f-77fc-7653-3750-811631832ee9/PCCA_04785.jpg' },
    gurenge: { title: 'Gurenge - EP', artist: 'LiSA', year: '2019', tint: '#6b4630', tone: 'dark', accent: '#ffd7bd', tones: ['#5a2012', '#ff5a4a', '#b8e0c0', '#ffd0b0'], id: 1538286722, pic: '124/v4/b3/ae/3b/b3ae3bd0-47cc-6349-1d0d-a01928796a62/jacket_VVXX00432B00Z_550.jpg' },
    yoruni: { title: 'Yoru ni Kakeru - Single', artist: 'YOASOBI', year: '2019', tint: '#b93a54', tone: 'dark', accent: '#ffd9de', tones: ['#123f5a', '#ff5070', '#3fb0c8', '#ffb0b8'], id: 1490256978, pic: '115/v4/fe/58/79/fe58795c-1628-230a-9ffe-300c04b6627c/194491717186.jpg' },
    help: { title: 'HELP EVER HURT NEVER', artist: 'Fujii Kaze', year: '2020', tint: '#1c1c1e', tone: 'dark', accent: '#e6e6ea', tones: ['#20202a', '#8a8a9a', '#f2ece0', '#c85a4a'], id: 1505498769, pic: '124/v4/96/4e/5b/964e5b6e-4766-63ba-7e50-9f8a5bd0569e/20UMGIM17280.rgb.jpg' },
    kaiju: { title: 'Kaiju no Hanauta - Single', artist: 'Vaundy', year: '2020', tint: '#c400ae', tone: 'dark', accent: '#ffe3fb', tones: ['#8a0078', '#ff1adf', '#ff9af2', '#fff0fd'], id: 1706831732, store: 'jp', pic: '116/v4/09/89/00/09890002-b2de-3637-39b2-f6c2d34d0e93/197189854859.jpg' },
    otona: { title: 'OTONABLUE - Single', artist: 'ATARASHII GAKKO!', year: '2020', tint: '#4a2a20', tone: 'dark', accent: '#ffcfae', tones: ['#4a1a12', '#ff5a3a', '#ffd0a0', '#5a8ab8'], id: 1498880489, store: 'jp', pic: '113/v4/89/71/34/89713499-c35d-3f88-a190-af95a4092a7d/ATRS-00001-T01.jpg' },
    kaikai: { title: 'Kaikai Kitan - Single', artist: 'Eve', year: '2020', tint: '#0d0d0f', tone: 'dark', accent: '#dcdce4', tones: ['#14142a', '#6a6a90', '#ffffff', '#4a3cff'], id: 1533208084, store: 'jp', pic: '114/v4/0b/81/ae/0b81aee7-d566-06c1-bb6c-70a36ffe5e29/TFDS-00621WW.jpg' },
    odo: { title: 'Odo - Single', artist: 'Ado', year: '2021', tint: '#8f1746', tone: 'dark', accent: '#ffd84a', tones: ['#6b0a3a', '#ff1f6b', '#ffd21f', '#ff7a3a'], id: 1562772199, pic: '124/v4/44/a8/97/44a897a0-b0bf-c539-a699-e070ebf4726a/21UMGIM28348.rgb.jpg' },
    zankyo: { title: 'Zankyosanka / Asa ga Kuru - EP', artist: 'Aimer', year: '2021', tint: '#2c1c18', tone: 'dark', accent: '#ffcf4a', tones: ['#3a0a12', '#ff2f4a', '#ffc81f', '#4fd0a0'], id: 1594814582, pic: '126/v4/c9/40/9e/c9409e84-c0ea-c389-3be3-2343ec3dfb3b/4547366539806.jpg' },
    kyougen: { title: 'Kyougen', artist: 'Ado', year: '2022', tint: '#1b2745', tone: 'dark', accent: '#9db9ff', tones: ['#0d1c6b', '#2f62ff', '#8fd0ff', '#c9b8ff'], id: 1603820296, pic: '126/v4/24/e9/c2/24e9c269-bee0-62e0-6de6-257db163ee5a/21UM1IM54074.rgb.jpg' },
    uta: { title: 'UTA’S SONGS ONE PIECE FILM RED', artist: 'Ado', year: '2022', tint: '#b9426a', tone: 'dark', accent: '#ffe9a8', tones: ['#7a0f3a', '#ff2f5a', '#fff0d8', '#ff9ab8'], id: 1636446787, pic: '122/v4/42/a3/cc/42a3cc35-fdb7-2ae7-02f3-e5a90f32eb8e/22UMGIM74128.rgb.jpg' },
    overdose: { title: 'Overdose - Single', artist: 'natori', year: '2022', tint: '#101a33', tone: 'dark', accent: '#b89aff', tones: ['#0a1a4a', '#2a7aff', '#b070ff', '#ff4a6a'], id: 1640410312, pic: '112/v4/63/fb/14/63fb149b-4b27-ac16-3029-e815083e16e2/196925612890.jpg' },
    kickback: { title: 'KICK BACK - Single', artist: 'Kenshi Yonezu', year: '2022', tint: '#b8120b', tone: 'dark', accent: '#ffd2c2', tones: ['#6a0504', '#ff1a10', '#ff9a3a', '#3f9a5a'], id: 1648272179, pic: '122/v4/4e/a8/75/4ea875d1-bdb6-9b83-185a-646391cbffbd/4547366589849.jpg' },
    nightdancer: { title: 'NIGHT DANCER - Single', artist: 'imase', year: '2022', tint: '#0c0d0d', tone: 'dark', accent: '#eaff3a', tones: ['#0a3a3a', '#f4ff0a', '#0af0f0', '#ffffff'], id: 1639023911, pic: '122/v4/c2/49/87/c249873f-fa61-9d61-52aa-a7e1d780c8b3/22UMGIM81500.rgb.jpg' },
    suzume: { title: 'Suzume - Single', artist: 'RADWIMPS', year: '2022', tint: '#2c6f92', tone: 'dark', accent: '#cdf0ff', tones: ['#0a4a7a', '#3ab8ff', '#a8f0ff', '#ffd0a0'], id: 1646939421, store: 'jp', pic: '122/v4/9e/5b/f4/9e5bf443-7f1c-cc7a-6773-68e49248a387/22UM1IM07363.rgb.jpg' },
    collins: { title: 'Collins', artist: '10-FEET', year: '2022', tint: '#26282c', tone: 'dark', accent: '#ff9a7a', tones: ['#14161c', '#ff4a2a', '#f2f0ea', '#ffb03a'], id: 1657617491, store: 'jp', pic: '122/v4/bf/6d/49/bf6d4998-ce18-3a31-ab66-2fe77e824a0f/22UM1IM37952.rgb.jpg' },
    idol: { title: 'Idol - Single', artist: 'YOASOBI', year: '2023', tint: '#2a2468', tone: 'dark', accent: '#ff9ad8', tones: ['#2a1a8a', '#ff2fa8', '#8fa0ff', '#ffe0f6'], id: 1679278166, pic: '126/v4/3a/17/eb/3a17eb30-eacb-82eb-51df-d1321dbb55bc/197188492205.jpg' },
    mephisto: { title: 'Mephisto - Single', artist: 'QUEEN BEE', year: '2023', tint: '#12256e', tone: 'dark', accent: '#ffa8bd', tones: ['#0a1f8a', '#2a5cff', '#ff2f5a', '#d9a8ff'], id: 1681043085, pic: '116/v4/e6/85/26/e6852650-01bb-9b32-30a7-ae6c87576732/4547366617566.jpg' },
    bkomachi: { title: 'Oshi no Ko Character Songs, Vol. 1', artist: 'B Komachi', year: '2023', tint: '#fbeef5', tone: 'light', accent: '#d0177a', tones: ['#a01a6a', '#ff2f9a', '#ffb0da', '#ffe6f4'], id: 1692697520, pic: '126/v4/11/28/e1/1128e117-382a-6bb3-26d2-59152b58a389/JK_ZMCZ-16721.jpg' },
    specialz: { title: 'SPECIALZ - Single', artist: 'King Gnu', year: '2023', tint: '#a32218', tone: 'dark', accent: '#ffd6c4', tones: ['#6a0f0a', '#ff3a20', '#ffb070', '#5a8ab8'], id: 1702823577, pic: '116/v4/aa/33/55/aa335541-9932-d73c-6b1e-62bd484fc83d/4547366642308.jpg' },
    show: { title: 'Show - Single', artist: 'Ado', year: '2023', tint: '#2b1c12', tone: 'dark', accent: '#ff8a4a', tones: ['#5a1a05', '#ff6a1f', '#ffd24a', '#ff3a2a'], id: 1704093802, pic: '126/v4/80/e8/82/80e8826c-f877-9a74-0e7b-a142108feda0/23UMGIM92958.rgb.jpg' },
    yusha: { title: 'Yuusha - Single', artist: 'YOASOBI', year: '2023', tint: '#eceaf6', tone: 'light', accent: '#5a62b8', tones: ['#3a4ab0', '#8fa4ff', '#e6ecff', '#c8b0ff'], id: 1707001460, pic: '116/v4/d5/fb/70/d5fb7086-9fbe-feca-215e-da448bcf4596/197189862939.jpg' },
    bansanka: { title: 'Bansanka - Single', artist: 'tuki.', year: '2023', tint: '#56325a', tone: 'dark', accent: '#ffc2e2', tones: ['#3a1040', '#ff6ab0', '#c890ff', '#ff3a4a'], id: 1705678977, pic: '126/v4/67/03/c9/6703c973-c9da-1bd8-cc81-fe315b951231/4582649065306.jpg' },
    kura: { title: 'Kura Kura - Single', artist: 'Ado', year: '2023', tint: '#ecd3ea', tone: 'light', accent: '#c4207c', tones: ['#7a2a8a', '#ff5ac8', '#6ad8ff', '#ffe0f4'], id: 1708177122, pic: '116/v4/b0/cb/ad/b0cbad88-e4ad-d171-2bff-522798da6565/23UM1IM05243.rgb.jpg' },
    utattemita: { title: 'Ado’s Utattemita Album', artist: 'Ado', year: '2023', tint: '#3a2c2a', tone: 'dark', accent: '#f0bf8a', tones: ['#5a2a10', '#ff9a3c', '#ffe0b0', '#e0553a'], id: 1718531990, pic: '116/v4/fa/e9/42/fae942a7-dca5-6cc0-9e49-4a4f2da6b81e/23UM1IM45777.rgb.jpg' },
    haru: { title: 'Sunny - Single', artist: 'Yorushika', year: '2024', tint: '#ccd8d5', tone: 'light', accent: '#8a3c2c', tones: ['#2a5a5a', '#8fd0c8', '#f4fbf4', '#ff8a6a'], id: 1721450220, pic: '116/v4/9e/e4/3d/9ee43dd8-818c-c085-899c-c27a1e3b82cc/23UM1IM53496.rgb.jpg' },
    bling: { title: 'Bling-Bang-Bang-Born - Single', artist: 'Creepy Nuts', year: '2024', tint: '#8c4f22', tone: 'dark', accent: '#ffdca0', tones: ['#5a2a0a', '#ff8a2a', '#ffe08a', '#3fa8a0'], id: 1720332180, pic: '116/v4/12/81/dc/1281dc28-48e6-5ff7-642d-6cf4d487d9e0/4547366660890.jpg' },
    value: { title: 'Value - Single', artist: 'Ado', year: '2024', tint: '#4a4c58', tone: 'dark', accent: '#a9d2ff', tones: ['#1f3a8a', '#5fa8ff', '#e8ecff', '#9a7bff'], id: 1731265565, pic: '112/v4/b7/60/c6/b760c697-7afe-27ce-6b53-d50967fbf664/24UMGIM02873.rgb.jpg' },
    lilac: { title: 'Lilac - Single', artist: 'Mrs. GREEN APPLE', year: '2024', tint: '#6f5bab', tone: 'dark', accent: '#f0e6ff', tones: ['#3a2f8a', '#a98aff', '#7fd8b0', '#ecd8ff'], id: 1739088465, pic: '211/v4/4c/3b/b2/4c3bb247-3be8-0c57-aa9a-7f1775a7b7a8/24UMGIM32931.rgb.jpg' },
    burning: { title: 'Burning - EP', artist: 'Hitsujibungaku', year: '2024', tint: '#141c1d', tone: 'dark', accent: '#a9c8cc', tones: ['#12262a', '#3f8a8e', '#e8d49a', '#8fb4ff'], id: 1753851097, pic: '221/v4/ed/78/c8/ed78c8ce-7982-912a-12e4-8d7d049049f0/4547366693959.jpg' },
    fatal: { title: 'Fatal - Single', artist: 'GEMN', year: '2024', tint: '#4a3206', tone: 'dark', accent: '#ffc53a', tones: ['#123a08', '#ffae12', '#2fd04a', '#ff6a1a'], id: 1754483688, pic: '221/v4/f6/50/0e/f6500ed2-3b50-b4ba-37c6-5632fabba148/4547366693607.jpg' },
    rule: { title: 'RuLe - Single', artist: 'Ado', year: '2024', tint: '#2b5590', tone: 'dark', accent: '#ffc3b5', tones: ['#123a8a', '#2f86ff', '#ff6a4a', '#ffd0c0'], id: 1753644115, pic: '221/v4/98/49/cf/9849cf3b-7c93-c86c-edd7-bfa0c83eb65f/24UMGIM65725.rgb.jpg' },
    elf: { title: 'Elf - Single', artist: 'Ado', year: '2025', tint: '#5a2319', tone: 'dark', accent: '#ffcf7a', tones: ['#5a120a', '#ff3a2a', '#4fc8ff', '#ffcf7a'], id: 1789478391, pic: '221/v4/60/60/a8/6060a8ff-20af-af89-c875-8c796800e7cc/24UM1IM43438.rgb.jpg' },
    irisout: { title: 'IRIS OUT - Single', artist: 'Kenshi Yonezu', year: '2025', tint: '#1d0a0e', tone: 'dark', accent: '#ff6a62', tones: ['#4a0508', '#ff1414', '#12d0d8', '#8a5cff'], id: 1837658528, pic: '221/v4/e0/f9/f1/e0f9f1f3-a088-b28d-6760-a28accabc705/4547366775181.jpg' },
    testme: { title: 'TEST ME - Single', artist: 'CHANMINA', year: '2026', tint: '#7d6c26', tone: 'dark', accent: '#e6ffd0', tones: ['#5a4a0a', '#d8c84a', '#a8ffe0', '#ff8a7a'], id: 1866862251, pic: '221/v4/5e/6e/3b/5e6e3bb0-91ae-1443-1195-96b8b74b9985/4547366799163.jpg' },
    serenade: { title: 'Serenade - Single', artist: 'natori', year: '2026', tint: '#2a1a12', tone: 'dark', accent: '#ff9a5e', tones: ['#5a1f0a', '#ff6a2a', '#ffc46a', '#6a8ab0'], id: 1871971722, pic: '211/v4/10/13/14/101314ec-9f43-cf79-88df-6e1fcce7e979/4547366801668.jpg' },
    kira: { title: 'KIRA - Single', artist: 'Ado', year: '2026', tint: '#2450a0', tone: 'dark', accent: '#7fe6ff', tones: ['#0a2f8a', '#1f8aff', '#ffd23a', '#7fe6ff'], id: 1891928911, pic: '211/v4/72/6e/c9/726ec907-d29b-7336-c20d-ec471e737ee7/26UMGIM31573.rgb.jpg' },
  };

  // by: 곡을 쓴 사람. also: 일본어 제목과 한국에서 부르는 이름 (검색에 씁니다)
  const TRACKS = {
    idol: { title: 'Idol', album: 'idol', by: 'Ayase', also: '최애의 아이 推しの子 Oshi no Ko アイドル 아이도루 아이돌 요아소비', pre: '221/v4/f0/db/16/f0db16be-457e-f10f-98b6-f30b11de34e4/mzaf_5189430943078523093' },
    mephisto: { title: 'Mephisto', album: 'mephisto', by: 'Avu-chan', also: '최애의 아이 推しの子 Oshi no Ko メフィスト 메피스토 女王蜂 여왕벌 죠오바치', pre: '221/v4/62/c9/be/62c9be11-750a-7d84-6ad0-ac5723833663/mzaf_620703418254369578' },
    signisb: { title: 'Sign wa B', album: 'bkomachi', by: 'Masayoshi Oishi', also: '최애의 아이 推しの子 Oshi no Ko サインはB 사인은 B B小町 B코마치 호시노 아이 타카하시 리에 高橋李依 오이시 마사요시', pre: '211/v4/82/b1/96/82b19645-6bcf-4a05-9d39-8f378146e4a2/mzaf_5039174590361975919' },
    fatal: { title: 'Fatal', album: 'fatal', by: 'GEMN', also: '최애의 아이 推しの子 Oshi no Ko ファタール 파탈 中島健人 나카지마 켄토 キタニタツヤ 키타니 타츠야', pre: '221/v4/19/5f/a0/195fa0a8-5f36-1f01-fefc-ab45ddb203ba/mzaf_1909407659469478863' },
    burning: { title: 'Burning', album: 'burning', by: 'Moeka Shiotsuka', also: '최애의 아이 推しの子 Oshi no Ko 羊文学 히츠지분가쿠 양문학 버닝', pre: '221/v4/2a/7b/4e/2a7b4e34-cf34-4c6c-c227-51ab881413dc/mzaf_11933565659885023259' },
    testme: { title: 'TEST ME', album: 'testme', by: 'CHANMINA', also: '최애의 아이 推しの子 Oshi no Ko ちゃんみな 챤미나 찬미나 테스트 미', pre: '221/v4/a8/68/29/a8682985-dd6d-64cd-8332-82ae106d4189/mzaf_3854554072934137608' },
    serenade: { title: 'Serenade', album: 'serenade', by: 'natori', also: '최애의 아이 推しの子 Oshi no Ko セレナーデ なとり 나토리 세레나데', pre: '221/v4/fe/7f/fe/fe7ffe91-42de-972d-5fcb-407fca7c5e18/mzaf_5124428982590593874' },
    yoruni: { title: 'Yoru ni Kakeru', album: 'yoruni', by: 'Ayase', also: '夜に駆ける Racing into the Night 밤을 달리다 요루니카케루 요아소비', pre: '211/v4/4e/73/ae/4e73ae7f-96d6-5100-d3d3-3c50c28a1f19/mzaf_6031201848020469124' },
    yusha: { title: 'Yuusha', album: 'yusha', by: 'Ayase', also: '勇者 The Brave 용사 요아소비 葬送のフリーレン 장송의 프리렌 Frieren', pre: '221/v4/61/86/50/618650a6-af0f-600a-95ef-e1dcfbf00408/mzaf_8571805456869798591' },
    kickback: { title: 'KICK BACK', album: 'kickback', by: 'Kenshi Yonezu', also: '킥백 米津玄師 요네즈 켄시 チェンソーマン 체인소 맨 전기톱맨 Chainsaw Man', pre: '221/v4/86/2d/45/862d4572-805c-3a72-49a4-905a8c327888/mzaf_14805576631717868964' },
    irisout: { title: 'IRIS OUT', album: 'irisout', by: 'Kenshi Yonezu', also: '아이리스 아웃 조리개 米津玄師 요네즈 켄시 チェンソーマン レゼ篇 체인소 맨 레제편 Chainsaw Man', pre: '211/v4/90/85/cb/9085cb94-33c8-78bc-b8a6-4750232a210d/mzaf_5526054165895597852' },
    lemon: { title: 'Lemon', album: 'lemon', by: 'Kenshi Yonezu', also: '레몬 レモン 米津玄師 요네즈 켄시 アンナチュラル 언내추럴 Unnatural', pre: '211/v4/27/17/9b/27179b15-2153-25e8-d035-35fdb4d059d8/mzaf_757024838235216109' },
    shinunoga: { title: 'Shinunoga E-Wa', album: 'help', by: 'Fujii Kaze', also: '死ぬのがいいわ 시누노가 이이와 藤井風 후지이 카제', pre: '221/v4/b1/27/a4/b127a427-710b-e65f-e734-ead910b94cbc/mzaf_692825803667967327' },
    kaiju: { title: 'Kaiju no Hanauta', album: 'kaiju', by: 'Vaundy', also: '怪獣の花唄 괴수의 꽃노래 카이주노 하나우타 바운디', pre: '221/v4/55/25/9c/55259cca-cefc-96d8-a72e-5d9998679324/mzaf_4745698241765053590' },
    lilac: { title: 'Lilac', album: 'lilac', by: 'Motoki Ohmori', also: 'ライラック 라일락 미세스 그린 애플 大森元貴 忘却バッテリー 망각 배터리', pre: '221/v4/0a/c4/5d/0ac45d4d-62ad-9609-4528-78c849392f49/mzaf_15781851599354670952' },
    specialz: { title: 'SPECIALZ', album: 'specialz', by: 'Daiki Tsuneta', also: '스페셜즈 킹누 常田大希 呪術廻戦 주술회전 시부야 사변 Jujutsu Kaisen', pre: '221/v4/04/5d/57/045d57fb-d1c4-2979-31ef-485662a97783/mzaf_7661994685536659402' },
    kaikai: { title: 'Kaikai Kitan', album: 'kaikai', by: 'Eve', also: '廻廻奇譚 회회기담 카이카이키탄 이브 呪術廻戦 주술회전 Jujutsu Kaisen', pre: '211/v4/17/47/ca/1747ca2b-1ab8-a43f-35d5-e0d01d9be305/mzaf_17560760129565806208' },
    bling: { title: 'Bling-Bang-Bang-Born', album: 'bling', by: 'R-Shitei, DJ Matsunaga', also: '크리피 넛츠 블링뱅뱅본 BBBB R-指定 DJ松永 マッシュル 마슐 MASHLE', pre: '211/v4/5c/54/5e/5c545e9a-c8ca-c673-f85d-a74b14c2c882/mzaf_2313943576213161760' },
    gurenge: { title: 'Gurenge', album: 'gurenge', by: 'LiSA, Kayoko Kusano', also: '紅蓮華 홍련화 구렌게 리사 鬼滅の刃 귀멸의 칼날 Demon Slayer', pre: '221/v4/d7/45/22/d7452274-6107-7ace-420b-1b509d55d067/mzaf_15546458713313472040' },
    zankyosanka: { title: 'Zankyosanka', album: 'zankyo', by: 'aimerrhythm, Masahiro Tobinai', also: '残響散歌 잔향산가 에메 鬼滅の刃 遊郭編 귀멸의 칼날 유곽 Demon Slayer', pre: '221/v4/e7/65/bc/e765bc4b-7710-5c13-c35d-8cd30d7bcacd/mzaf_5473058310448658183' },
    haru: { title: 'Sunny', album: 'haru', by: 'n-buna', also: '晴る 개다 하루 요루시카 ヨルシカ 葬送のフリーレン 장송의 프리렌 Frieren', pre: '221/v4/67/f1/7a/67f17aa9-2909-5a14-a949-31959c1d4d80/mzaf_13425942078361372642' },
    zerokan: { title: 'Dai Zero Kan', album: 'collins', by: 'TAKUMA', also: '第ゼロ感 제로감 텐피트 스램덩크 슬램덩크 THE FIRST SLAM DUNK', pre: '221/v4/4b/40/79/4b407914-5e28-fefa-ab34-5e30933f0e28/mzaf_11259834245995733268' },
    suzume: { title: 'Suzume (feat. Toaka)', album: 'suzume', by: 'Yojiro Noda', also: 'すずめ 스즈메의 문단속 래드윔프스 十明 토아카 신카이 마코토 新海誠', pre: '211/v4/80/87/00/80870064-7c81-8ecb-fbf3-d7ce7d5d973c/mzaf_16030670600666092245' },
    pretender: { title: 'Pretender', album: 'pretender', by: 'Satoshi Fujihara', also: '프리텐더 髭男 히게단 오피셜히게단디즘 藤原聡 コンフィデンスマンJP 컨피던스 맨', pre: '221/v4/95/8d/6b/958d6b1a-b4f1-0c72-039b-ddb2fbf6489b/mzaf_170812766685279849' },
    overdose: { title: 'Overdose', album: 'overdose', by: 'natori', also: 'オーバードーズ 오버도즈 なとり 나토리', pre: '211/v4/0a/8c/19/0a8c196b-5257-d55a-5f69-723ce7fe2355/mzaf_794029774251610782' },
    byoushin: { title: 'Byoushinwo Kamu', album: 'byoushin', by: 'ACAne, Nulut', also: '秒針を噛む 초침을 깨물다 뵤신오 카무 ずっと真夜中でいいのに。 즛토마요 계속 한밤중이면 좋을 텐데 ぬゆり 누유리', pre: '211/v4/ba/1a/f1/ba1af111-218a-2c6f-414c-5fca4223ca63/mzaf_4582653201022565967' },
    bansanka: { title: 'Bansanka', album: 'bansanka', by: 'tuki.', also: '晩餐歌 만찬가 반산카 츠키', pre: '211/v4/9c/fc/b3/9cfcb377-3b90-d2ff-c9c9-7305d9a0090d/mzaf_8407642499488424263' },
    nightdancer: { title: 'NIGHT DANCER', album: 'nightdancer', by: 'imase', also: '나이트 댄서 이마세 멜론', pre: '221/v4/b3/d4/05/b3d40599-79fe-8ae8-030b-c534dcbc2564/mzaf_13850105976352284754' },
    marigold: { title: 'Marigold', album: 'marigold', by: 'Aimyon', also: 'マリーゴールド 마리골드 매리골드 あいみょん 아이묭', pre: '221/v4/fb/c3/0e/fbc30e54-8e82-8a7d-e3b7-aebefe322b9b/mzaf_1812139024199870103' },
    otona: { title: 'OTONABLUE', album: 'otona', by: 'ATARASHII GAKKO!, yonkey', also: 'オトナブルー 오토나블루 新しい学校のリーダーズ 새로운 학교의 리더즈 목 춤', pre: '221/v4/6b/13/a4/6b13a4e3-3f72-0e36-4ac2-f32f3c203e88/mzaf_15266725567438706438' },
    mayonaka: { title: 'Mayonaka no Door', album: 'mayonaka', by: 'Yoshiko Miura, Tetsuji Hayashi', also: '真夜中のドア stay with me 松原みき 한밤중의 문 마츠바라 미키 시티팝 City Pop', pre: '211/v4/e1/28/78/e1287879-74f1-660b-34b7-ad323a612056/mzaf_16413173230631267645' },
    plastic: { title: 'Plastic Love', album: 'expressions', by: 'Mariya Takeuchi', also: 'プラスティック・ラブ 플라스틱 러브 竹内まりや 타케우치 마리야 시티팝 City Pop', pre: '221/v4/9d/de/a8/9ddea8ea-2ba4-c29b-2bdc-d411239fe80c/mzaf_15077054009562163230' },
    robinson: { title: 'Robinson', album: 'hachimitsu', by: 'Masamune Kusano', also: 'ロビンソン 로빈슨 スピッツ 스피츠', pre: '211/v4/6a/fe/29/6afe298b-8dcd-4142-5ca2-eedbeace514d/mzaf_6732696813081328689' },
    firstlove: { title: 'First Love', album: 'firstlove', by: 'Hikaru Utada', also: '퍼스트 러브 첫사랑 宇多田ヒカル 우타다 히카루', pre: '221/v4/8a/ef/99/8aef99aa-02e7-a0ed-62c2-52b8b7e0c438/mzaf_18106053477060712364' },
    usseewa: { title: 'Usseewa', album: 'kyougen', by: 'syudou', also: '아도 うっせぇわ 우센와 웃세와 시끄러워', pre: '211/v4/ce/9e/a0/ce9ea059-496d-5896-89c6-67201a9abc5e/mzaf_17225474952266671383' },
    odo: { title: 'Odo', album: 'odo', by: 'Giga, TeddyLoid, DECO*27', also: '아도 踊 오도 춤', pre: '221/v4/4b/54/2f/4b542f87-93f1-6aca-f7fe-8de81f5677a6/mzaf_12839391637581824166' },
    newgenesis: { title: 'New Genesis', album: 'uta', by: 'Yasutaka Nakata', also: '아도 新時代 신시대 우타 원피스 나카타 야스타카', pre: '221/v4/ba/99/c7/ba99c7c7-e89f-925f-3a40-6b078f3dd182/mzaf_9096013844103066202' },
    show: { title: 'Show', album: 'show', by: 'Giga, TeddyLoid, TOPHAMHAT-KYO', also: '아도 唱 쇼 창', pre: '211/v4/cb/3c/81/cb3c81aa-7e19-61a3-5aaa-fc521b81d27a/mzaf_11772413152923766264' },
    kura: { title: 'Kura Kura', album: 'kura', by: 'meiyo', also: '아도 クラクラ 쿠라쿠라 스파이 패밀리 SPY×FAMILY 칸노 요코', pre: '211/v4/1f/f5/7c/1ff57c55-c4fb-b3f9-5c47-c30113eae7b0/mzaf_4586119715915097532' },
    rule: { title: 'RuLe', album: 'rule', by: 'MARETU', also: '아도 ルル 루루 룰', pre: '221/v4/c6/5a/3d/c65a3d99-7f09-73c8-cd87-16c0f2daa64e/mzaf_16519808206670186253' },
    value: { title: 'Value', album: 'value', by: 'Police Piccadilly', also: '아도 밸류', pre: '221/v4/36/84/ba/3684bab8-8adc-eaa7-008b-e14e385f3b21/mzaf_11675973815017219558' },
    unravel: { title: 'unravel', album: 'utattemita', by: 'TK from Ling tosite sigure', also: '아도 언래블 도쿄 구울 Tokyo Ghoul', pre: '221/v4/c5/c4/1e/c5c41e44-cbd4-a04b-2068-456b7695ef0d/mzaf_12163331443986790985' },
    elf: { title: 'Elf', album: 'elf', by: 'Teniwoha', also: '아도 エルフ 엘프 테니오하', pre: '221/v4/49/d3/ae/49d3ae06-e3fc-6558-9634-888126916af4/mzaf_11920217055945111432' },
    kira: { title: 'KIRA', album: 'kira', by: 'Tatsuya Kitani', also: '아도 綺羅 키라 축구 키타니 타츠야', pre: '221/v4/1c/0b/5b/1c0b5b8c-2e95-1955-2411-745271c166e3/mzaf_4639681417610972592' },
  };
  for (const t of Object.values(TRACKS)) { t.artist = ALBUMS[t.album].artist; t.short = t.title; }

  // 아티스트마다 Apple Music에 걸린 공식 사진과, 그 사진에서 고른 화면 색
  const FACES = {
    'YOASOBI': { pic: 'AMCArtistImages211/v4/36/61/28/366128da-852f-a13e-6ce6-72c95d2379d2/ami-identity-7a3111cd73233592a654e69a49e76f75-2026-07-15T09-36-28.404Z_cropped.png', tint: '#dfe7ec', tone: 'light', accent: '#c2187a' },
    'QUEEN BEE': { pic: 'Features221/v4/dc/1b/c0/dc1bc0ee-99d0-d442-877b-2ea01f5bfec5/mzl.jirvcatr.jpg', tint: '#161616', tone: 'dark', accent: '#e8d9b0' },
    'GEMN': { pic: 'Features221/v4/89/61/84/89618458-50ed-3e36-3398-3f73c15b8537/mzl.jvtsgldt.png', tint: '#e9d3a3', tone: 'light', accent: '#8a3d00' },
    'Hitsujibungaku': { pic: 'AMCArtistImages221/v4/06/4b/09/064b09f6-900c-d90e-4a3c-e965236a2c03/file_cropped.png', tint: '#e9e3dc', tone: 'light', accent: '#8a3a1c' },
    'CHANMINA': { pic: 'AMCArtistImages221/v4/79/63/9e/79639e9e-3942-ab3d-3662-c787ac3c6db1/ami_U003aidentity_U003a873b66ee3717cf382744b7a515a63526-2026-10-30T02-18-14.670Z_cropped.png', tint: '#0e0e0e', tone: 'dark', accent: '#e79fb8' },
    'natori': { pic: 'Features221/v4/de/d2/cb/ded2cbd0-8f3f-e815-d131-7efc0ce412c0/mzl.ugfzvucd.jpg', tint: '#081d27', tone: 'dark', accent: '#8fd0f0' },
    'B Komachi': { pic: 'Music221/v4/df/e5/c3/dfe5c3f2-ec3e-9876-3429-175ff2ea01c1/PA00209489_3_237273_jacket.jpg', tint: '#ffe3ea', tone: 'light', accent: '#c01f5a' },
    'Kenshi Yonezu': { pic: 'Features221/v4/d7/b9/fa/d7b9fa07-6211-4fab-2b7f-28b8a2f52d37/mzl.shrmtcrh.jpg', tint: '#0c1415', tone: 'dark', accent: '#ff8a66' },
    'Fujii Kaze': { pic: 'AMCArtistImages211/v4/80/9c/37/809c3710-7420-fead-1907-9df640e124e4/ami-identity-3535bf7389b1a8b65d0e43bf0a1142a5-2025-06-13T17-00-20.799Z_cropped.png', tint: '#4f3218', tone: 'dark', accent: '#ffd87a' },
    'Vaundy': { pic: 'AMCArtistImages211/v4/fd/8d/87/fd8d87b6-094c-f377-a3a3-da8e25fd9a98/ami-identity-e49a18916cabcd58424be6c4be1f6de4-2026-02-15T12-13-55.951Z_cropped.png', tint: '#a81200', tone: 'dark', accent: '#ffd9cf' },
    'Mrs. GREEN APPLE': { pic: 'Features211/v4/ea/51/ac/ea51ac3b-2ef3-4873-0851-15df672ca014/mzl.klkhgdjh.jpg', tint: '#4a3432', tone: 'dark', accent: '#ffb3c0' },
    'King Gnu': { pic: 'AMCArtistImages211/v4/c0/37/31/c037317d-4110-aa1e-01cd-7652839779f2/ami-identity-ba2916044fd3b488994b028ed5ed2b8e-2025-12-20T05-05-24.194Z_cropped.png', tint: '#f4f4f4', tone: 'light', accent: '#b3261e' },
    'Eve': { pic: 'AMCArtistImages221/v4/1f/dd/f5/1fddf58e-d47f-758f-9d74-a96c219a58f2/file_cropped.png', tint: '#cfd9e6', tone: 'light', accent: '#8e1f2b' },
    'Creepy Nuts': { pic: 'AMCArtistImages211/v4/54/dd/73/54dd73f8-0b63-d902-06ea-c0351b1216be/file_cropped.png', tint: '#232a1c', tone: 'dark', accent: '#bfe0ee' },
    'OFFICIAL HIGE DANDISM': { pic: 'AMCArtistImages221/v4/0a/59/ad/0a59ad06-1f5c-618d-3b15-d052ce993dd0/ami_U003aidentity_U003a5dd7e8ab9c68d25738a5acba342f25a5-2026-12-21T11-32-12.260Z_cropped.png', tint: '#1a2127', tone: 'dark', accent: '#ffb877' },
    'LiSA': { pic: 'AMCArtistImages221/v4/f5/7b/11/f57b1143-52d7-16f4-b2e2-5c8dc6f661c3/ami_U003aidentity_U003af7fe5397d193305ef7f645abb56cd90b-2026-10-05T04-08-53.946Z_cropped.png', tint: '#fff0f7', tone: 'light', accent: '#c0137f' },
    'Aimer': { pic: 'AMCArtistImages211/v4/d8/15/23/d8152345-7d8b-226e-79e0-3599da275c6e/ami-identity-54f701b8b197c76a0b9fa55ea5989664-2025-06-28T14-13-25.583Z_cropped.png', tint: '#e6ebe6', tone: 'light', accent: '#a12a3c' },
    'ZUTOMAYO': { pic: 'Features115/v4/e5/6d/27/e56d27a0-eba3-acfd-18c8-78f58eb909d0/mzl.bijgxavd.jpg', tint: '#5c3a86', tone: 'dark', accent: '#ffc4f7' },
    'Yorushika': { pic: 'AMCArtistImages221/v4/1d/2c/3f/1d2c3fcc-ffcb-dd0d-81c6-09dccb5de91b/ami-identity-3a87417c56193f318c67fb3ad31a7528-2026-03-04T13-25-17.297Z_cropped.png', tint: '#2e3134', tone: 'dark', accent: '#f0dc8c' },
    'tuki.': { pic: 'Features126/v4/94/6e/ac/946eace6-19bd-50fb-47e3-11d1e6069308/mzl.lbazlcoq.jpg', tint: '#3a2226', tone: 'dark', accent: '#ffb88a' },
    'imase': { pic: 'AMCArtistImages221/v4/44/b4/e8/44b4e87e-738c-9e0a-e70a-89591ae06a17/ami-identity-d0f1e8e9d24c0dda8665a65fb02ae677-2026-09-03T14-58-57.242Z_cropped.png', tint: '#d9dee6', tone: 'light', accent: '#2f4f86' },
    'Aimyon': { pic: 'AMCArtistImages221/v4/03/e1/60/03e1608a-71d7-76d1-82ab-ffa28afa5da4/file_cropped.png', tint: '#4a1118', tone: 'dark', accent: '#ffc3b0' },
    'RADWIMPS': { pic: 'AMCArtistImages211/v4/ff/3c/d9/ff3cd9e6-3a21-bd12-39bc-7d24547a664c/ami_U003aidentity_U003a60e298455bd895221b74629334666db7-2026-09-25T08-59-05.858Z_cropped.png', tint: '#f7efb4', tone: 'light', accent: '#6b4e00' },
    '10-FEET': { pic: 'AMCArtistImages211/v4/07/72/b7/0772b73d-bdeb-1046-0e5a-61ad3e3494bb/ami_U003aidentity_U003a94c0a97dbf2f26a0c52c231caa33bf41-2026-10-02T11-03-08.345Z_cropped.png', tint: '#073350', tone: 'dark', accent: '#8fdcff' },
    'Hikaru Utada': { pic: 'AMCArtistImages211/v4/cf/55/43/cf554320-e033-532e-879d-894c8d6260e5/ami_U003aidentity_U003ae515d0261ef40f57193a77881b22b13f-2026-11-24T17-23-11.519Z_cropped.png', tint: '#3a2a22', tone: 'dark', accent: '#ffd08a' },
    'Miki Matsubara': { pic: 'Music112/v4/18/6b/28/186b28fa-a71c-3999-95f7-872048825c3c/pr_source.png', tint: '#e6e3e6', tone: 'light', accent: '#a3402a' },
    'Mariya Takeuchi': { pic: 'Features116/v4/6b/5e/4a/6b5e4a27-7f5d-64e0-baa2-f53e19c0fd71/mzl.xafvgoaq.jpg', tint: '#ead9c4', tone: 'light', accent: '#1f6a3c' },
    'ATARASHII GAKKO!': { pic: 'AMCArtistImages221/v4/39/ec/9b/39ec9b6b-3275-821d-9e5f-0270e3127aea/ami-identity-8a2e01a1613ea3137097d55427b3d334-2026-06-24T01-23-53.682Z_cropped.png', tint: '#f0d1b7', tone: 'light', accent: '#96300a' },
    'Spitz': { pic: 'AMCArtistImages221/v4/10/a6/a0/10a6a0d6-9df0-99ef-290a-68334fe92b1a/ami_U003aidentity_U003a6bfd825a4017564a2e060fb879817c7e-2026-09-11T03-11-54.132Z_cropped.png', tint: '#d2dcb0', tone: 'light', accent: '#46510a' },
    'Ado': { pic: 'AMCArtistImages221/v4/cc/19/c9/cc19c998-8c2a-b278-d0ed-d85c5a04fedc/ami-identity-75a97779b1fcac49bfafa6c4b7a6a78f-2025-01-10T01-04-23.725Z_cropped.png', tint: '#0b2740', tone: 'dark', accent: '#8fd6ff' },
  };

  // 재생 목록과 장르. 앨범과 같은 화면(재생 목록 화면)을 함께 씁니다. pic은 표지, live는 같은 곡을 트는 라디오의 그림
  const LISTS = {
    oshi: { title: 'Oshi no Ko, Front Row', artist: 'madapple', note: 'Updated today', art: 'oshi', pic: 'Music116/v4/a0/9d/b8/a09db80c-9292-804f-8fbc-dc1acfd1da65/dj.adppordp.jpg', live: 'Music211/v4/c1/05/fb/c105fba1-b91a-1b97-b673-a5c06c4b1ef0/PA00215061_1_242922_jacket.jpg', tint: '#a3126a', tone: 'dark', accent: '#fff04a', also: '최애의 아이 推しの子 Oshi no Ko', tracks: ['idol', 'mephisto', 'signisb', 'fatal', 'burning', 'testme', 'serenade'] },
    roar: { title: 'Full Volume', artist: 'madapple', note: 'Updated today', art: 'roar', pic: FACES['10-FEET'].pic, live: FACES['King Gnu'].pic, tint: '#073350', tone: 'dark', accent: '#8fdcff', tracks: ['kickback', 'usseewa', 'specialz', 'bling', 'show', 'kaikai', 'rule', 'irisout', 'zerokan'] },
    night: { title: '2 a.m. Headphones', artist: 'madapple', note: 'Updated yesterday', art: 'night', pic: FACES.ZUTOMAYO.pic, live: FACES.natori.pic, tint: '#5c3a86', tone: 'dark', accent: '#ffc4f7', tracks: ['overdose', 'yoruni', 'shinunoga', 'byoushin', 'nightdancer', 'elf', 'bansanka', 'serenade'] },
    anime: { title: 'Don’t Skip Intro', artist: 'madapple', note: 'Updated 2d ago', art: 'anime', pic: FACES.LiSA.pic, live: FACES.Eve.pic, tint: '#fff0f7', tone: 'light', accent: '#c0137f', tracks: ['gurenge', 'yusha', 'kickback', 'kaikai', 'lilac', 'haru', 'specialz', 'bling', 'zankyosanka', 'kura'] },
    city: { title: 'Rewind', artist: 'madapple', note: 'Updated 3d ago', art: 'city', pic: FACES['Miki Matsubara'].pic, live: FACES['Hikaru Utada'].pic, tint: '#3d2c26', tone: 'dark', accent: '#ffb694', tracks: ['mayonaka', 'plastic', 'robinson', 'firstlove', 'marigold', 'lemon'] },
    ado: { title: 'Ado, Unmuted', artist: 'madapple', note: 'Updated today', art: 'ado', pic: FACES.Ado.pic, live: FACES.Ado.pic, tint: '#0b2740', tone: 'dark', accent: '#8fd6ff', also: '아도', tracks: ['usseewa', 'odo', 'newgenesis', 'show', 'kura', 'rule', 'value', 'unravel', 'elf', 'kira'] },
  };

  // 늘 나오는 방송과 나만의 스테이션
  const SHOTS = { all: FACES.YOASOBI.pic, station: FACES['Kenshi Yonezu'].pic };

  // 검색 화면의 타일
  const GENRES = [
    ['animation', 'Anime', '#3f7bd8', 'yusha', ['idol', 'yusha', 'gurenge', 'kickback', 'specialz', 'kaikai', 'bling', 'lilac', 'haru', 'zankyosanka', 'kura', 'fatal']],
    ['rock', 'Rock', '#c3201a', 'specialz', ['specialz', 'kickback', 'zerokan', 'kira', 'burning', 'lilac', 'unravel']],
    ['dance', 'Dance', '#c81f6b', 'odo', ['bling', 'show', 'odo', 'nightdancer', 'otona', 'idol']],
    ['ballad', 'Ballads', '#3d8f9c', 'lemon', ['lemon', 'firstlove', 'bansanka', 'marigold', 'pretender']],
    ['band', 'Bands', '#5b53c4', 'lilac', ['specialz', 'lilac', 'pretender', 'burning', 'robinson', 'zerokan', 'suzume', 'mephisto']],
    ['vocaloid', 'Vocaloid Writers', '#7a2fc4', 'overdose', ['usseewa', 'odo', 'rule', 'value', 'elf', 'idol', 'yoruni', 'kickback', 'lemon', 'haru', 'byoushin']],
    ['screen', 'TV & Film', '#2f7fa8', 'suzume', ['suzume', 'newgenesis', 'zerokan', 'irisout', 'lemon', 'pretender', 'elf']],
    ['rap', 'Rap', '#a8641a', 'bling', ['bling', 'testme', 'show', 'fatal', 'idol']],
    ['citypop', 'City Pop', '#e0602a', 'mayonaka', ['mayonaka', 'plastic', 'nightdancer']],
    ['debut', 'First Singles', '#33456f', 'yoruni', ['yoruni', 'usseewa', 'mayonaka', 'byoushin', 'bansanka', 'overdose']],
    ['nineties', 'Before 2000', '#6d7f34', 'hachimitsu', ['mayonaka', 'plastic', 'robinson', 'firstlove']],
    ['year', '2026', '#8d7a2c', 'testme', ['testme', 'serenade', 'kira']],
  ].map(([id, title, tint, art, tracks]) => ({ id, title, tint, art, tracks, accent: '#fff', tone: 'dark', tile: id, artist: 'Genre', note: `${tracks.length} songs` }));

  const EPISODES = [
    { art: 'idol', eyebrow: 'Number One', title: 'The Song That Left Japan', text: 'First in Japanese to top the Global Excl. U.S. chart.', track: 'idol' },
    { art: 'mayonaka', eyebrow: 'Rewind', title: 'Forty-One Years to a Hit', text: 'A debut from 1979, first on the viral chart in 2020.', track: 'mayonaka' },
    { art: 'kickback', eyebrow: 'Certified', title: 'No Translation Needed', text: 'The first song in Japanese to go gold in America.', track: 'kickback' },
    { art: 'kyougen', eyebrow: 'Origins', title: 'A Studio in the Closet', text: 'Foam on the walls, the door shut, one voice.', track: 'usseewa' },
    { art: 'nightdancer', eyebrow: 'Seoul', title: 'The Night Melon Let One In', text: 'First J-pop song on Korea’s biggest chart.', track: 'nightdancer' },
    { art: 'suzume', eyebrow: 'Casting Call', title: 'The Voice Behind the Door', text: 'From a phone video to the end credits.', track: 'suzume' },
  ];

  const base = (() => {
    const s = document.currentScript && document.currentScript.src;
    return s ? s.replace(/kit\/data\.js.*$/, '') : '';
  })();

  /** 'album:idol' · 'list:oshi' · 'genre:rock' · 'artist:Ado' → 화면 하나를 그리는 데 필요한 정보 */
  function collection(ref) {
    const [kind, id] = ref.split(':');
    if (kind === 'album') {
      const a = ALBUMS[id];
      return a && Object.assign({}, a, { ref, art: id, note: `J-Pop · ${a.year}`, tracks: Object.keys(TRACKS).filter((t) => TRACKS[t].album === id) });
    }
    if (kind === 'list') return LISTS[id] && Object.assign({ ref }, LISTS[id]);
    if (kind === 'artist') {
      const tracks = Object.keys(TRACKS).filter((t) => TRACKS[t].artist === id);
      return FACES[id] && Object.assign({ ref, title: id, artist: 'Artist', art: id, note: `${tracks.length} songs`, tracks }, FACES[id]);
    }
    // 장르 화면은 타일보다 한 단계 짙은 바탕을 깔아 타일이 표지처럼 떠 보이게 합니다
    const g = GENRES.find((x) => x.id === id);
    return g && Object.assign({}, g, { ref, tint: `color-mix(in srgb, ${g.tint} 82%, #000)` });
  }

  const ART = 'https://is1-ssl.mzstatic.com/image/thumb/';
  const AUDIO = 'https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview';
  Kit.base = base;
  Kit.data = { ALBUMS, TRACKS, LISTS, FACES, GENRES, EPISODES, collection };
  Kit.img = (path) => `${base}assets/music/${path}`;
  const shot = (pic, n) => `${ART}${pic}/${n}x${n}bb.jpg`;
  /** 앨범, 재생 목록, 아티스트의 그림. small은 목록 한 줄에 놓이는 작은 그림 */
  Kit.cover = (id, small) => shot(ALBUMS[id] ? `Music${ALBUMS[id].pic}` : (LISTS[id] || FACES[id]).pic, small ? 120 : 600);
  /** 라디오와 추천 카드의 그림. 앨범이나 재생 목록의 이름이면 그 표지 */
  Kit.pic = (id, dir) => (SHOTS[id] ? shot(SHOTS[id], 900) : dir === 'radio' && LISTS[id] ? shot(LISTS[id].live, 600) : Kit.cover(id));
  Kit.audio = (track) => `${AUDIO}${TRACKS[track].pre}.plus.aac.p.m4a`;
  /* 학교처럼 Apple 서버가 막힌 곳에서도 장면은 이어집니다.
     소리를 못 받으면 같은 길이의 침묵을, 그림을 못 받으면 그 앨범이나 아티스트의 색으로 만든 음반을 끼웁니다 */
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
    if (n.tagName !== 'IMG' || !n.src.startsWith(ART)) return;
    const a = [ALBUMS, LISTS, FACES].flatMap(Object.values).find((x) => n.src.includes(x.pic)) || LISTS.oshi;
    n.src = `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><path fill="${a.tint}" d="M0 0h100v100H0z"/><circle cx="50" cy="50" r="31" fill="${a.accent}"/><circle cx="50" cy="50" r="4" fill="${a.tint}"/></svg>`)}`;
  }, true);
  /** 곡이나 앨범의 Apple Music 주소 */
  Kit.link = (track) => { const a = ALBUMS[TRACKS[track] ? TRACKS[track].album : track]; return `https://music.apple.com/${a.store || 'kr'}/album/${a.id}`; };
})(window);
