# madapple
Yee

웹에서 3D로 만든 iPhone과 iPad입니다. 기기마다 페이지가 하나씩 있고, 화면 속 앱은 그림이 아니라 진짜 HTML이라 누르고 치고 들을 수 있습니다.

| 페이지 | 볼 것 |
| --- | --- |
| `index.html` | madapple이 타자로 찍히고, iPhone 네 대가 누운 iPad 위로 떨어질 때마다 두 글자씩 큰 글자로 조판됩니다. 세게 돌리면 휴대폰이 꽃잎처럼 벌어지고 방의 불이 꺼지면서 배경화면의 빛이 솟습니다. |
| `iphone.html` | 네 가지 색 iPhone 18 Pro 열두 대입니다. 노래를 틀면 화면 열두 장이 앨범의 빛깔로 한 폭처럼 이어집니다. 음악 앱을 든 iPhone 뒤의 다른 iPhone을 누르면 앞으로 걸어 나와 앱을 넘겨받고, 조리개처럼 닫히는 색 벽을 지나면 조리개를 조이는 만큼 밤 사진이 또렷해집니다. |
| `ipad.html` | iPad Pro의 옆모습인 5.1mm 수평선에서 시작해 Magic Keyboard와 Pencil이 자석처럼 붙습니다. 음악 앱에서는 키보드가 춤추고, Numbers에서는 숫자를 치는 대로 3D 막대가 화면 밖으로 자랍니다. |

## 켜기

빌드 과정이 없습니다. 폴더를 정적 서버로 열면 됩니다.

```
npx serve .
```

`main`에 올리면 `.github/workflows/pages.yml`이 https://mclusky0626.github.io/madapple/ 에 배포합니다.

## 만든 방법

- **화면 속 진짜 앱.** 3D 캔버스는 페이지 위를 덮고, 기기의 화면 자리에만 구멍이 뚫려 있습니다. 그 밑에 앱(DOM)을 깔고 three.js 카메라와 같은 행렬을 CSS `matrix3d`로 옮겨 겹칩니다. 앞을 지나는 다른 기기가 앱을 가리고 유리의 반사도 앱 위에 얹힙니다. (`js/stage.js`)
- **열두 대를 한 번에.** 휴대폰은 부품마다 인스턴스로 묶어 몇 대를 놓아도 그리는 횟수가 같습니다. 색, 화면, 조리개, 서로에게 드리우는 그림자를 셰이더에서 휴대폰별로 정합니다. (`js/fleet.js`)
- **조리개로 닫히는 색 벽.** 색이 바뀔 때 조리개 날 여섯 장이 돌면서 닫히고, 큰 글자가 날에 실려 들어옵니다. 휴대폰 두 대는 한 바퀴 휘돌다가 옆모습이 되어 앞뒤가 안 보이는 순간에 색을 갈아입습니다. 빠르게 넘기면 여러 색이 겹쳐 돌고, 되돌아가면 거꾸로 열립니다. (`js/walls.js`)
- **화면 열두 장이 한 폭으로.** 앨범 표지에서 뽑은 네 빛깔이 비단처럼 흐르는 그림을 셰이더로 그립니다. 휴대폰마다 따로 그리지 않고 화면 위의 자리로 계산하므로, 떨어져 있는 화면들이 한 그림의 조각이 됩니다. 소리에는 빛의 폭만 천천히 숨 쉽니다. (`js/flow.js`)
- **앞으로 나오는 iPhone.** 뒤의 휴대폰을 부르면 회전문처럼 서로 비켜 돌며 자리를 바꿉니다. 앱은 앞에 있던 휴대폰이 등을 돌리는 순간에 옮겨 타고, 휴대폰마다 보던 화면을 기억합니다. (`js/iphone.js`)
- **조리개를 따라 맺히는 밤.** 같은 자리에서 조리개만 바꿔 찍은 여덟 장으로는 겹쳐 흐릴 때 불빛이 두 겹이 됩니다. 사진마다 번지기 전의 빛을 되찾아 그 사이 크기의 구멍으로 다시 번지게 한 장면 마흔 장을 미리 만들어, 빛망울이 끊기지 않고 줄어듭니다. (`js/night.js`)
- **배경화면에서 솟는 빛.** 배경화면의 밝은 자리를 읽어 그 위로 빛의 커튼을 세웁니다. 픽셀마다 광선을 마흔 번 짚어 더합니다. (`js/aurora.js`)
- **춤추는 키보드.** 곡을 네 음역으로 나눠 세기를 미리 재 두고(`assets/music/bands.json`), 소리가 나는 자리에 맞춰 키 78개를 들어 올립니다. (`js/tablet.js`)
- **Numbers.** 두벌식 한글 조합(`apps/hangul.js`)과 수식 계산(`apps/formula.js`)을 직접 만들었습니다. 진짜 키보드를 쳐도, 3D 키를 눌러도 같은 표에 글자가 들어갑니다.
- **막힌 네트워크.** 노래와 표지는 Apple 서버에서 바로 받습니다. 받지 못하면 같은 길이의 침묵과 앨범 색 음반으로 바꿔 끼워, 소리만 빠지고 장면은 이어집니다. (`kit/data.js`)
- **느린 기기.** 달라진 것이 없으면 그리지 않습니다. 프레임이 계속 늦으면 3D의 해상도만 한 단계씩 낮추고, 앱은 DOM이라 언제나 선명합니다. 움직임 줄이기 설정을 따릅니다.

```
js/       3D 무대와 페이지 스크립트
apps/     iPad 화면 속 앱 (홈 화면, 음악, Numbers)
kit/      iPhone 화면 속 음악 앱과 유리 부품 (Liquid Glass Lab에서 가져옴)
vendor/   three.js에서 쓰는 부분만 묶은 파일
assets/   3D 모델, 배경화면, 조리개별 밤 사진, 곡마다 잰 소리의 세기, 3D를 못 켤 때 보일 그림
```

## 출처

**기기 모델과 배경화면.** iPhone 18 Pro, iPad Pro, Magic Keyboard, Apple Pencil Pro의 3D 모델과 배경화면은 저작권이 Apple에 있습니다. 모델은 Apple의 AR용 USDZ를 웹에서 쓸 수 있도록 GLB로 바꾼 것입니다.

**노래와 앨범 표지, 아티스트 사진.** 「최애의 아이」의 노래들을 비롯한 J-팝 마흔네 곡을 iTunes가 제공하는 30초 미리듣기로 들려줍니다(provided courtesy of iTunes). 표지와 아티스트 사진은 Apple Music에 공개된 공식 이미지입니다. 노래와 이미지 파일은 저장소에 담지 않았고, 화면에 나올 때 Apple 서버에서 바로 불러옵니다. 주소는 [iTunes Search API](https://developer.apple.com/library/archive/documentation/AudioVideo/Conceptual/iTuneSearchAPI/index.html)와 Apple Music의 아티스트 페이지에서 얻었습니다. 저작권은 각 아티스트와 음반사에 있습니다.

**밤 사진.** 조리개 장면은 F1.8부터 F16까지 같은 자리에서 찍은 비교 사진 여덟 장으로 만들었습니다. 사진의 저작권은 찍은 사람에게 있습니다.

**곡 해설.** 앱에 적은 곡 이야기에서 만든 사람과 날짜 같은 사실은 아래 글에서 확인했습니다. 가사는 싣지 않았습니다.

- 최애의 아이: Idol은 [Billboard JAPAN](https://www.billboard-japan.com/d_news/detail/132100/2)과 [KAI-YOU](https://kai-you.net/article/86939), Mephisto는 [UtaTen](https://utaten.com/specialArticle/index/8189)과 [ファミ通](https://www.famitsu.com/news/202307/16307856.html), Sign wa B는 [UtaTen](https://utaten.com/lyric/tt23060701/)과 [Uta-Net](https://www.uta-net.com/song/365610/), Fatal은 [クランクイン！](https://www.crank-in.net/news/148908)과 [ORICON NEWS](https://www.oricon.co.jp/news/2330871/full/), Burning은 [AV Watch](https://av.watch.impress.co.jp/docs/news/1604515.html), TEST ME는 [アニメハック](https://anime.eiga.com/news/125525/)과 [アニメ！アニメ！](https://animeanime.jp/article/2025/12/28/94792.html), Serenade는 [音楽ナタリー](https://natalie.mu/music/news/646885)
- YOASOBI: Yoru ni Kakeru는 [財経新聞](https://www.zaikei.co.jp/releases/2185944/)과 [THE FIRST TIMES](https://www.thefirsttimes.jp/?p=325067), Yuusha는 [ORICON NEWS](https://www.oricon.co.jp/news/2293229/full/)
- 요네즈 켄시: KICK BACK은 [Wikipedia](https://en.wikipedia.org/wiki/Kick_Back_(song))와 [音楽ナタリー](https://natalie.mu/music/news/640675), IRIS OUT은 [ピクシブ百科事典](https://dic.pixiv.net/a/IRISOUT), [Weblio](https://www.weblio.jp/content/iris-out)와 [Billboard JAPAN](https://www.billboard-japan.com/special/detail/4982), Lemon은 [Billboard](https://www.billboard.com/music/music-news/japan-lemon-singer-kenshi-yonezu-2019-recap-analysis-8546104)
- 애니메이션과 영화: Gurenge [Sony Music](https://www.sonymusic.co.jp/artist/lisa/info/506392), Zankyosanka [Billboard JAPAN](https://www.billboard-japan.com/d_news/detail/119622/2), SPECIALZ [ORICON NEWS](https://www.oricon.co.jp/news/2289636/full/), Kaikai Kitan [HMV](https://www.hmv.co.jp/news/article/2012141001/), Bling-Bang-Bang-Born [Billboard JAPAN](https://www.billboard-japan.com/d_news/detail/138187/2), Sunny [FASHION PRESS](https://www.fashion-press.net/news/113282), Lilac [ORICON NEWS](https://www.oricon.co.jp/news/2362012/full/), Dai Zero Kan [HYPEBEAST](https://hypebeast.com/jp/2023/2/the-first-slam-dunk-korea-trend)와 [THE FIRST TIMES](https://www.thefirsttimes.jp/?p=305371), Suzume [THE FIRST TIMES](https://www.thefirsttimes.jp/?p=189155)와 [Real Sound](https://realsound.jp/movie/2022/09/post-1133935.html), Pretender [Billboard JAPAN](https://www.billboard-japan.com/d_news/detail/160987/2)
- 새벽의 노래: Overdose [Wikipedia](https://en.wikipedia.org/wiki/Natori_(musician))와 [Billboard JAPAN](https://www.billboard-japan.com/special/detail/4479), Byoushinwo Kamu [Wikipedia](https://en.wikipedia.org/wiki/Zutomayo), Shinunoga E-Wa [Forbes JAPAN](https://forbesjapan.com/articles/detail/50744), Kaiju no Hanauta [ORICON NEWS](https://www.oricon.co.jp/news/2364111/full/), Bansanka [Real Sound](https://realsound.jp/2024/02/post-1570579.html), NIGHT DANCER [THE FIRST TIMES](https://www.thefirsttimes.jp/?p=250707), Otona Blue [THE FIRST TIMES](https://www.thefirsttimes.jp/?p=250560)
- 옛 노래: Mayonaka no Door [THE FIRST TIMES](https://www.thefirsttimes.jp/?p=849606), [現代ビジネス](https://gendai.media/articles/-/81352), [Wikipedia](https://en.wikipedia.org/wiki/Mayonaka_no_Door), Plastic Love [Wikipedia](https://en.wikipedia.org/wiki/Plastic_Love), Robinson [J-Lyric.net](https://j-lyric.net/artist/a000603/l006df0.html)과 [ORICON](https://www.oricon.co.jp/prof/96133/rank/single/), First Love [ORICON NEWS](https://www.oricon.co.jp/news/2034862/full/), [ORICON NEWS](https://www.oricon.co.jp/news/2133352/full/)
- Ado: Usseewa와 Odo [Wikipedia 「Kyōgen」](https://en.wikipedia.org/wiki/Ky%C5%8Dgen_(album)), New Genesis [iPhone Mania](https://iphone-mania.jp/news-477398/), Show [TOWER RECORDS ONLINE](https://tower.jp/article/news/2023/08/30/tg003), Kura Kura [AV Watch](https://av.watch.impress.co.jp/docs/news/1534119.html), Value [iPhone Mania](https://iphone-mania.jp/news-576335/)와 [THE FIRST TIMES](https://www.thefirsttimes.jp/?p=389314), RuLe [Wikipedia 「Zanmu」](https://en.wikipedia.org/wiki/Zanmu), Elf [音楽ナタリー](https://natalie.mu/music/news/608082), KIRA [Real Sound](https://realsound.jp/2026/04/post-2361510.html), Unravel [KAI-YOU](https://kai-you.net/article/96735), 옷장 녹음 이야기 [ORICON NEWS](https://www.oricon.co.jp/special/56000/2/)

**코드와 글꼴.** [three.js](https://threejs.org)(MIT)를 씁니다. Apple 기기에서는 시스템 글꼴을, 그 밖에서는 [Inter](https://github.com/rsms/inter)와 [Noto Sans KR](https://fonts.google.com/noto/specimen/Noto+Sans+KR)(SIL Open Font License 1.1)을 씁니다. 색 벽에 놓인 색 이름의 윤곽(`assets/iphone/names.json`)은 Noto Sans KR에서 뽑았습니다.

Apple, iPhone, iPad, Magic Keyboard, Apple Pencil, Apple Music, Numbers는 Apple Inc.의 상표입니다. 이 저장소는 Apple과 관련이 없는 개인 작업입니다.
