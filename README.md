# madapple
Yee

웹에서 3D로 만든 iPhone과 iPad입니다. 기기마다 페이지가 하나씩 있고, 화면 속 앱은 그림이 아니라 진짜 HTML이라 누르고 치고 들을 수 있습니다.

| 페이지 | 볼 것 |
| --- | --- |
| `index.html` | 누운 iPad 위에 iPhone 네 대가 서서 돕니다. 세게 돌리면 휴대폰이 꽃잎처럼 벌어지고 방의 불이 꺼지면서 배경화면의 빛이 솟습니다. |
| `iphone.html` | 네 가지 색 iPhone 18 Pro 열두 대가 음악에 맞춰 움직입니다. 음악 앱, 떠 있는 유리 막대, 색마다 바뀌는 벽, 실제로 조여지는 조리개가 이어집니다. |
| `ipad.html` | iPad Pro의 옆모습인 선 하나에서 시작해 Magic Keyboard와 Pencil이 자석처럼 붙습니다. 음악 앱에서는 자판이 춤추고, Numbers에서는 숫자를 치는 대로 3D 막대가 화면 밖으로 자랍니다. |

## 켜기

빌드 과정이 없습니다. 폴더를 정적 서버로 열면 됩니다.

```
npx serve .
```

`main`에 올리면 `.github/workflows/pages.yml`이 GitHub Pages로 배포합니다. 저장소 설정의 Pages에서 Source를 GitHub Actions로 한 번 골라 두어야 합니다.

## 만든 방법

- **화면 속 진짜 앱.** 3D 캔버스는 페이지 위를 덮고, 기기의 화면 자리에만 구멍이 뚫려 있습니다. 그 밑에 앱(DOM)을 깔고 three.js 카메라와 같은 행렬을 CSS `matrix3d`로 옮겨 겹칩니다. 앞을 지나는 다른 기기가 앱을 가리고 유리의 반사도 앱 위에 얹힙니다. (`js/stage.js`)
- **열두 대를 한 번에.** 휴대폰은 부품마다 인스턴스로 묶어 몇 대를 놓아도 그리는 횟수가 같습니다. 색, 화면, 조리개, 서로에게 드리우는 그림자를 셰이더에서 휴대폰별로 정합니다. (`js/fleet.js`)
- **두 색이 갈리는 이음매.** 색 벽이 지나갈 때 휴대폰은 벽의 이음매와 같은 높이에서 위아래로 다른 색을 띱니다.
- **배경화면에서 솟는 빛.** 배경화면의 밝은 자리를 읽어 그 위로 빛의 커튼을 세웁니다. 픽셀마다 광선을 마흔 번 짚어 더합니다. (`js/aurora.js`)
- **춤추는 자판.** 곡을 네 음역으로 나눠 세기를 미리 재 두고(`assets/music/bands.json`), 소리가 나는 자리에 맞춰 글쇠 78개를 들어 올립니다. (`js/tablet.js`)
- **Numbers.** 두벌식 한글 조합(`apps/hangul.js`)과 수식 계산(`apps/formula.js`)을 직접 만들었습니다. 진짜 자판을 쳐도, 3D 글쇠를 눌러도 같은 표에 글자가 들어갑니다.
- **느린 기기.** 달라진 것이 없으면 그리지 않습니다. 프레임이 계속 늦으면 3D의 해상도만 한 단계씩 낮추고, 앱은 DOM이라 언제나 선명합니다. 움직임 줄이기 설정을 따릅니다.

```
js/       3D 무대와 페이지 스크립트
apps/     iPad 화면 속 앱 (홈 화면, 음악, Numbers)
kit/      iPhone 화면 속 음악 앱과 유리 부품 (Liquid Glass Lab에서 가져옴)
vendor/   three.js에서 쓰는 부분만 묶은 파일
assets/   3D 모델, 배경화면, 음악, 3D를 못 켤 때 보일 그림
```

## 출처

**기기 모델과 배경화면.** iPhone 18 Pro, iPad Pro, Magic Keyboard, Apple Pencil Pro의 3D 모델과 배경화면은 저작권이 Apple에 있습니다. 모델은 Apple의 AR용 USDZ를 웹에서 쓸 수 있도록 GLB로 바꾼 것입니다.

**음악.** 곡마다 40초씩 잘라 담았습니다.

| 곡 | 녹음 | 이용 조건 |
| --- | --- | --- |
| 쇼팽 전주곡 「빗방울」, 녹턴, 왈츠, 환상 즉흥곡 | Musopen, [`musopen-chopin`](https://archive.org/details/musopen-chopin) | CC0 |
| 바흐 「골드베르크 변주곡」 아리아 | Kimiko Ishizaka, [`OpenGoldbergVariations`](https://archive.org/details/OpenGoldbergVariations) | CC0 |
| 바흐 「평균율 클라비어곡집」 1권 전주곡 1번 | Kimiko Ishizaka, [`bach-well-tempered-clavier-book-1`](https://archive.org/details/bach-well-tempered-clavier-book-1) | CC0 |
| 그리그 「페르 귄트」, 멘델스존 「헤브리디스」, 드보르자크 「아메리카」, 스메타나 「몰다우」, 모차르트 「피가로의 결혼」 | Musopen, [`MusopenCollectionAsFlac`](https://archive.org/details/MusopenCollectionAsFlac) | 퍼블릭 도메인 |

**앨범 커버.** 실제 음반의 커버나 음악가의 사진은 쓰지 않았습니다. 새로 디자인한 커버이고, 바탕에 쓴 그림은 Art Institute of Chicago가 CC0으로 공개한 소장품입니다.

- 르누아르 [「피아노 치는 여인」](https://www.artic.edu/artworks/25825), 휘슬러 [「녹턴: 푸른색과 금색」](https://www.artic.edu/artworks/56905)·[「기타 연주자」](https://www.artic.edu/artworks/19757), 드가 [「카페 가수」](https://www.artic.edu/artworks/84076)·[「스타」](https://www.artic.edu/artworks/60656), 롱기 [「음악가의 초상」](https://www.artic.edu/artworks/88374)
- 툴루즈로트레크 [「잔 아브릴」](https://www.artic.edu/artworks/67181)·[「물랭루주에서」](https://www.artic.edu/artworks/61128)·「디방 자포네」·「앙바사되르: 아리스티드 브뤼앙」, 셰레 「팔레 드 글라스」, 포랭 [「오케스트라」](https://www.artic.edu/artworks/133504)
- 몽티셀리 [「메피스토」](https://www.artic.edu/artworks/103391), 르그로 [「더블베이스 연주자」](https://www.artic.edu/artworks/70), 빈 자기 [「트럼펫 연주자」](https://www.artic.edu/artworks/19146), 사다히데 [「아코디언을 켜는 미국 여인」](https://www.artic.edu/artworks/32286), 하넷 [「낡은 바이올린」](https://www.artic.edu/artworks/135454)
- 카유보트 「파리의 거리, 비 오는 날」, 호쿠사이 「가나가와 앞바다의 높은 파도 아래」, 모네 「수련」

**코드와 글꼴.** [three.js](https://threejs.org)(MIT)를 씁니다. Apple 기기에서는 시스템 글꼴을, 그 밖에서는 [Inter](https://github.com/rsms/inter)와 [Noto Sans KR](https://fonts.google.com/noto/specimen/Noto+Sans+KR)(SIL Open Font License 1.1)을 씁니다.

Apple, iPhone, iPad, Magic Keyboard, Apple Pencil, Apple Music, Numbers는 Apple Inc.의 상표입니다. 이 저장소는 Apple과 관련이 없는 개인 작업입니다.
