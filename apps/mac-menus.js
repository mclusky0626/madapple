/* =====================================================================
   메뉴 막대. 앱마다 제 메뉴가 있고, 열 때마다 지금 상태로 새로 씁니다.
   한 줄은 [이름, 할 일, 값, 단축키, 체크]이고, 할 일이 없으면 흐리게 보입니다. 실제로 듣는 단축키만 적습니다.
   ===================================================================== */
import { NAMES } from './mac-icons.js';

/** 앱 이름 뒤에 오는 메뉴들 */
export const TITLES = {
  finder: ['파일', '편집', '보기', '이동', '윈도우', '도움말'],
  music: ['파일', '편집', '노래', '보기', '제어', '계정', '윈도우', '도움말'],
  pages: ['파일', '편집', '삽입', '포맷', '정렬', '보기', '윈도우', '도움말'],
  photo: ['파일', '편집', '이미지', '보기', '윈도우', '도움말'],
  code: ['File', 'Edit', 'View', 'Navigate', 'Editor', 'Product', 'Window', 'Help'],
  phone: ['편집', '보기', '윈도우', '도움말'],
};
const GUIDE = { finder: 'mac-help', music: 'music', pages: 'pages', photo: 'photos', phone: 'mac-help' };
const EN = { File: '파일', Edit: '편집', View: '보기', Window: '윈도우', Help: '도움말' };
const off = (...names) => names.map((n) => (n === '-' ? n : [n]));

const OWN = {
  music: {
    파일: () => off('새로 만들기', '새로운 윈도우', '-', '보관함'),
    노래: (d, m) => [['비슷한 음악으로 스테이션 만들기', 'music:radio'], [m.favs.has(m.track) ? '즐겨찾기 해제' : '즐겨찾기', 'music:fav', '', '', m.favs.has(m.track)], '-', ['앨범 보기', 'music:album'], ['Apple Music에서 보기', 'music:store']],
    보기: (d, m) => [...[['home', '홈'], ['new', '새로운 음악'], ['radio', '라디오'], ['recent', '최근 추가된 항목'], ['artist', '아티스트'], ['album', '앨범'], ['song', '노래']].map(([k, t]) => [t, 'music:go', k, '', m.ref === k]), '-', ['감상 노트 보기', 'music:notes', '', '', m.panel === 'notes'], ['다음에 재생 보기', 'music:queue', '', '', m.panel === 'queue'], '-', [m.now ? '전체 화면 플레이어 닫기' : '전체 화면 플레이어 보기', 'music:now']],
    제어: (d, m) => [[m.playing ? '일시 정지' : '재생', 'music:toggle', '', '스페이스'], ['다음', 'music:next', '', '→'], ['이전', 'music:prev', '', '←'], '-', ['임의 재생', 'music:shuffle', '', '', !!m.order], ['한 곡 반복', 'music:repeat', '', '', m.repeat]],
    계정: () => [['madapple'], '-', ...off('추천 관리…', '계정 설정…')],
  },
  pages: {
    파일: () => [['신규…', 'pages:new'], ...off('열기…', '-', '공유…', 'PDF로 보내기…')],
    편집: (d, p) => [['실행 취소', p.open && 'pages:undo', '', '⌘Z'], ['실행 복귀', p.open && 'pages:redo', '', '⇧⌘Z'], '-', ['전체 선택', p.open && 'pages:all', '', '⌘A']],
    삽입: (d, p) => [['오늘 날짜', p.open && 'pages:date'], ['구분선', p.open && 'pages:line'], ['맥에서 듣는 노래', p.open && 'pages:song']],
    포맷: (d, p) => [['볼드체', p.open && 'pages:bold', '', '⌘B'], ['이탤릭체', p.open && 'pages:italic', '', '⌘I'], ['밑줄', p.open && 'pages:underline', '', '⌘U'], '-', ['왼쪽 정렬', p.open && 'pages:left'], ['가운데 정렬', p.open && 'pages:center'], ['오른쪽 정렬', p.open && 'pages:right']],
    정렬: () => off('앞으로 가져오기', '뒤로 보내기', '-', '그룹'),
    보기: (d, p) => [[p.side ? '포맷 사이드바 가리기' : '포맷 사이드바 보기', p.open && 'pages:side'], ['단어 수 보기', p.open && 'pages:count', '', '', p.count], '-', ...[75, 100, 125].map((z) => [`${z}%`, p.open && 'pages:zoom', z, '', p.zoom === z])],
  },
  photo: {
    파일: () => off('가져오기…', '보내기…'),
    이미지: (d, p) => [['조리개 활짝 열기', 'photo:set', 0, '', p.u < 0.01], ['조리개 다 조이기', 'photo:set', 3, '', p.u > 2.99], '-', ['시계 반대 방향으로 회전', 'photo:turn'], ...off('수평으로 뒤집기')],
    보기: (d, p) => [['원본 보기', 'photo:set', 0], '-', [p.tight ? '화면에 맞춤' : '크게 보기', 'photo:fit']],
  },
  finder: {
    파일: () => off('새로운 Finder 윈도우', '새로운 폴더', '-', '정보 가져오기'),
    보기: (d, f) => [['아이콘', 'finder:view', 'icons', '', f.view !== 'list'], ['목록', 'finder:view', 'list', '', f.view === 'list']],
    이동: (d, f) => [['최근 항목', 'recent'], ['문서', 'docs'], ['데스크탑', 'desktop'], ['다운로드', 'loads'], ['응용 프로그램', 'apps']].map(([t, k]) => [t, 'finder:go', k, '', f.place === k]),
  },
  phone: {
    보기: (d) => [['홈 화면'], ['앱 전환기'], '-', [d.apps.phone && d.apps.phone.out ? 'iPhone 집어넣기' : 'iPhone 꺼내기', 'pull']],
  },
  code: {
    File: () => off('New', 'Open…', '-', 'Save'),
    View: () => off('Navigators', 'Debug Area', 'Inspectors'),
    Navigate: () => [['lid', 'code:jump', 'lid'], ['turn', 'code:jump', 'turn'], ['color', 'code:jump', 'color'], ['gravity', 'code:jump', 'gravity']],
    Editor: () => off('Show Completions', 'Format to Fit'),
    Product: (d, c) => [[c.v.play ? 'Stop' : 'Run', 'code:run'], '-', ...off('Test', 'Profile', 'Analyze')],
  },
};
const ANY = {
  편집: () => off('실행 취소', '실행 복귀', '-', '오려두기', '복사하기', '붙여넣기'),
  윈도우: (d) => [['최소화', 'hide', d.app], ['가까이 보기', 'near', d.app], '-', [d.state.out ? '창 모두 제자리로' : '창 모두 꺼내기', 'spill'], [d.state.heavy ? '중력 끄기' : '중력 켜기', 'gravity'], '-', ...[...d.on].map((k) => [NAMES[k], 'open', k, '', k === d.app])],
  도움말: (d) => (d.app === 'code' ? [['Xcode Help', 'link', 'https://developer.apple.com/documentation/xcode']] : [[`${NAMES[d.app]} 도움말`, 'link', `https://support.apple.com/ko-kr/guide/${GUIDE[d.app]}/welcome/mac`]]),
};

/** 열 메뉴의 줄들 */
export function MENUS(d, title) {
  if (title === 'apple') return [['이 Mac에 관하여', 'about'], '-', ['시스템 설정…', 'settings'], '-', [d.state.black ? '실버로 바꾸기' : '스페이스 블랙으로 바꾸기', 'paint'], '-', ['잠자기', 'shut']];
  if (title === 'app') return [[`${NAMES[d.app]} 가리기`, 'hide', d.app], ['기타 가리기', 'only', d.app], '-', [`${NAMES[d.app]} 종료`, 'hide', d.app]];
  const own = (OWN[d.app] || {})[title];
  if (own) return own(d, d.apps[d.app] || {});
  return ANY[EN[title] || title](d);
}
