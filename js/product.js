/* 모듈을 받지 못해도 처음부터 문서 순서로 읽을 수 있다.
   페이지의 의존성을 모두 읽은 뒤에만 3D용 배치와 초점 제어를 켠다. */
const main = document.getElementById('main');
main.classList.remove('reading', 'flat');
main.classList.add('show');
for (const node of main.querySelectorAll('[data-later]')) node.inert = true;

/* 빠르게 스크롤한 직후 Safari가 이전 장면을 복원하는 경우가 있다.
   새로고침에만 이 방문 기록의 마지막 위치를 쓰고, 뒤로 가기는 브라우저에 맡긴다. */
const reload = performance.getEntriesByType('navigation')[0]?.type === 'reload';
export const savedY = reload && history.state?.chapterY;

addEventListener('pagehide', (e) => {
  if (!e.persisted && main.classList.contains('show')) {
    try { history.replaceState({ ...history.state, chapterY: scrollY }, ''); } catch { /* 자동 복원 */ }
  }
});

// 뒤의 장면을 더 붙이는 제품은 문서 높이가 확정될 때 직접 복원한다.
if (!main.dataset.chapter && Number.isFinite(savedY)) scrollTo({ top: savedY, behavior: 'instant' });

// 동작 줄이기를 바꾸면 긴 카메라 이동 구간만 짧아지고 무대의 크기는 그대로다.
// 이때는 무대의 ResizeObserver가 동작하지 않으므로 장면의 시작과 끝을 다시 잰다.
export function watchMotion(stage, at) {
  new ResizeObserver(() => {
    if (!stage.gl || !stage.onresize || !main.classList.contains('show')) return;
    if (at.H !== stage.h || at.end === main.offsetHeight - stage.h) return;
    const wasLast = Math.abs(scrollY - at.end) <= 1;
    stage.onresize();
    if (wasLast) scrollTo({ top: at.end, behavior: 'instant' });
  }).observe(main);
}

// 단독 시네마틱의 경우에도 3D 없이 사진과 설명, 다음 기기 링크를 남긴다.
export function readStory(name, width, height) {
  main.className = 'flat reading';
  main.querySelectorAll('[inert]').forEach((node) => { node.inert = false; });
  const nav = document.getElementById('nav');
  nav.classList.remove('is-light', 'is-away');
  document.getElementById('sound')?.setAttribute('hidden', '');
  const still = new Image(width, height);
  still.alt = '';
  still.addEventListener('error', () => still.remove(), { once: true });
  still.src = `assets/still/${name}.jpg`;
  main.querySelector('h1').after(still);
}
