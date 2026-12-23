/* 가사가 없는 곡들이라, 가사 자리에는 직접 쓴 감상 노트가 한 줄씩 지나갑니다.
   곡과 앨범, 작곡가의 한국어 이름도 여기 모았습니다 */
export const NOTES = {
  raindrop: ['같은 음이 빗방울처럼 이어집니다', '오른손은 천천히 노래하고', '왼손은 쉬지 않고 떨어집니다', '내림 라, 단 한 음', '곡이 끝날 때까지 멈추지 않습니다', '마요르카섬에서 겨울을 나던 쇼팽', '그날 창밖에는 정말 비가 왔을까요'],
  nocturne: ['왼손이 셋씩 걷습니다', '노래는 높은 곳에서 내려오고', '돌아올 때마다 장식이 늘어납니다', '같은 말을 조금 다르게', '스무 살 무렵의 쇼팽이 썼습니다', '밤에 혼자 듣기 좋은 곡'],
  'goldberg-aria': ['변주 서른 개가 여기서 시작합니다', '노래보다 낮은 음을 들어 보세요', '서른두 마디의 느린 걸음', '모든 변주가 이 길을 따라갑니다', '그리고 맨 마지막에', '처음의 아리아로 돌아옵니다'],
  'wtc-prelude-c': ['화음을 하나씩 풀어 놓습니다', '왼손이 둘, 오른손이 셋', '마디마다 같은 무늬가 두 번', '바뀌는 것은 화음뿐입니다', '건반 위를 걷는 산책', '스물네 조성의 첫걸음'],
  impromptu: ['오른손은 넷, 왼손은 셋', '서로 다른 걸음으로 달립니다', '어긋난 박자가 물결이 됩니다', '쇼팽은 이 곡을 서랍에 넣어 두었습니다', '세상에 나온 것은', '그가 떠난 뒤였습니다'],
  valse: ['팡파르가 문을 엽니다', '왼손은 쿵 짝 짝', '오른손은 빙글빙글', '1834년 무도회의 공기', '쇼팽이 처음으로 출판한 왈츠입니다', '구두 굽 소리가 들리나요'],
  morning: ['플루트가 먼저 해를 부르고', '오보에가 대답합니다', '다섯 음으로 만든 아침', '악기가 하나씩 눈을 뜹니다', '해가 오르면 현이 활짝 열립니다', '무대는 사실 모로코입니다'],
  'mountain-king': ['산속 마왕의 궁전', '같은 가락이 자꾸 돌아옵니다', '조금씩 빨라지고', '조금씩 커집니다', '트롤들이 모두 깨어났습니다', '이제 뛰어야 합니다'],
  hebrides: ['파도가 밀려왔다 물러갑니다', '비올라와 첼로와 바순이 물결을 만들고', '그 위로 바람이 붑니다', '스코틀랜드 서쪽 바다', '핑갈의 동굴 앞에서', '스무 살 멘델스존이 적어 보낸 가락'],
  american: ['비올라가 먼저 말을 꺼냅니다', '바이올린이 이어받고', '첼로가 밑을 받칩니다', '1893년 여름, 아이오와의 작은 마을', '체코에서 온 작곡가가', '보름 남짓 만에 썼습니다'],
  vltava: ['작은 샘 두 줄기가 만나', '시내가 되고', '강이 됩니다', '숲을 지나고 마을을 지나', '프라하까지 흘러갑니다', '귀가 들리지 않을 때 쓴 강입니다'],
  figaro: ['소곤소곤 시작해서', '한꺼번에 터집니다', '쉬지 않고 달리는 4분', '오페라에 나오는 가락은 하나도 없습니다', '들뜬 기분만 미리 들려줍니다', '이제 막이 오릅니다'],
};
export const TITLES = {
  raindrop: '빗방울 전주곡', nocturne: '녹턴 2번', 'goldberg-aria': '골드베르크 변주곡: 아리아', 'wtc-prelude-c': '전주곡 1번 다장조', impromptu: '즉흥 환상곡', valse: '화려한 대왈츠',
  morning: '아침의 기분', 'mountain-king': '산속 마왕의 궁전에서', hebrides: '핑갈의 동굴', american: '아메리카 사중주: 1악장', vltava: '몰다우', figaro: '피가로의 결혼: 서곡',
};
export const NAMES = {
  preludes: '전주곡집, Op. 28', nocturnes: '녹턴', valses: '왈츠', impromptu: '즉흥 환상곡', goldberg: '골드베르크 변주곡', wtc: '평균율 클라비어곡집 1권', peergynt: '페르 귄트 모음곡 1번',
  hebrides: '핑갈의 동굴', american: '아메리카 사중주', mavlast: '나의 조국', figaro: '피가로의 결혼',
  vocal: '성악', baroque: '바로크', cabaret: '카바레', piano: '피아노', opera: '오페라', ballet: '발레', chanson: '샹송', chamber: '실내악', brass: '금관', folk: '민속 음악', guitar: '기타', orchestra: '합창',
};
export const ARTISTS = {
  'Frédéric Chopin': '쇼팽', 'Kimiko Ishizaka': '이시자카 키미코', 'Edvard Grieg': '그리그', 'Felix Mendelssohn': '멘델스존', 'Antonín Dvořák': '드보르자크', 'Bedřich Smetana': '스메타나', 'W. A. Mozart': '모차르트', 'Liquid Glass Lab': 'Liquid Glass Lab',
};
export const UPDATED = { quiet: '1주 전 업데이트', strings: '3일 전 업데이트', ballet: '오늘 업데이트', cabaret: '어제 업데이트' };
export const EPISODES = [
  ['american', '아이오와에서 쓴 사중주', '드보르자크가 스필빌에서 보낸 1893년 여름', 'american'],
  ['nocturnes', '녹턴은 어쩌다 녹턴이 되었나', '존 필드에서 쇼팽까지', 'nocturne'],
  ['hebrides', '핑갈의 동굴 안으로', '스코틀랜드 여행길에 적은 가락', 'hebrides'],
  ['figaro', '피가로의 4분', '1786년 5월 1일, 빈', 'figaro'],
  ['goldberg', '변주 서른 개, 베이스 하나', '아리아로 시작해 아리아로 끝납니다', 'goldberg-aria'],
  ['valses', '처음으로 내놓은 왈츠', '1834년, 쇼팽 Op. 18', 'valse'],
];
/* 앨범마다 자판에 켤 두 빛깔: [왼쪽, 오른쪽] */
export const LIGHTS = {
  preludes: ['#3f86e8', '#e0563a'], nocturnes: ['#1fa58a', '#f0a84a'], valses: ['#f29a2e', '#3f86ff'], impromptu: ['#e6b92a', '#4a7de0'], goldberg: ['#ff3f24', '#ffd9a0'], wtc: ['#ffab00', '#ffe08a'],
  peergynt: ['#2f95ff', '#8fe04a'], hebrides: ['#1b63e0', '#7fe0f0'], american: ['#ff4f1f', '#58a6ff'], mavlast: ['#1f86e0', '#7fe0a8'], figaro: ['#ff2020', '#ff9f80'],
};

/* 연주자 이름으로 실린 앨범의 작곡가. 검색에서 작곡가 이름으로도 찾게 합니다 */
export const COMPOSER = { goldberg: '바흐 Johann Sebastian Bach', wtc: '바흐 Johann Sebastian Bach' };
