/* 빠르게 스크롤한 직후 Safari가 이전 장면을 복원하는 경우가 있다.
   새로고침에만 이 방문 기록의 마지막 위치를 쓰고, 뒤로 가기는 브라우저에 맡긴다. */
const main = document.getElementById('main');
const reload = performance.getEntriesByType('navigation')[0]?.type === 'reload';
export const savedY = reload && history.state?.chapterY;

addEventListener('pagehide', (e) => {
  if (!e.persisted && main.classList.contains('show')) {
    try { history.replaceState({ ...history.state, chapterY: scrollY }, ''); } catch { /* 자동 복원 */ }
  }
});

// 뒤의 장면을 더 붙이는 제품은 문서 높이가 확정될 때 직접 복원한다.
if (!main.dataset.chapter && Number.isFinite(savedY)) scrollTo({ top: savedY, behavior: 'instant' });
