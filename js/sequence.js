/* 단독으로도 열 수 있는 뒷부분에서 장면만 가져온다. 두 구간이 같은 카메라와
   스크롤을 쓰도록 무대, 내비게이션, 모듈은 한 번만 만든다. */
const main = document.getElementById('main');
const link = main.querySelector('[data-continue]');
const url = new URL(link.href);
const phone = main.dataset.chapter === 'iphone';

// Safari가 빠르게 스크롤한 직후 한 장면 전 위치를 복원할 수 있다.
// 이 방문 기록에만 마지막 자리를 남긴다. 뒤로 가기와 링크 이동은 브라우저에 맡긴다.
const reload = performance.getEntriesByType('navigation')[0]?.type === 'reload';
const saved = reload && history.state?.chapterY;
addEventListener('pagehide', (e) => {
  if (!e.persisted && main.classList.contains('show')) {
    try { history.replaceState({ ...history.state, chapterY: scrollY }, ''); } catch { /* 자동 복원 */ }
  }
});

function readOnly() {
  main.className = 'flat';
  main.querySelectorAll(':scope > section, .seam, .show__stage, .light, .room').forEach((node) => node.remove());
  main.querySelectorAll('[inert], .words section').forEach((node) => {
    node.inert = false;
    node.style.opacity = '';
  });
  document.getElementById('sound')?.setAttribute('hidden', '');
  const nav = document.getElementById('nav');
  nav.classList.remove('is-light', 'is-away');
  nav.classList.add('nav--flat');
  link.href = url;
  const label = document.getElementById('colour');
  if (label) label.textContent = [...main.querySelectorAll('.swatches button')].map((b) => b.getAttribute('aria-label')).join(' · ');
}

async function join() {
  const response = await fetch(url);
  if (!response.ok) throw new Error(response.statusText);
  const doc = new DOMParser().parseFromString(await response.text(), 'text/html');
  const scenes = [...doc.querySelectorAll('main > section')];
  if (!scenes.length || !doc.getElementById('sound')) throw new Error('장면을 불러올 수 없습니다.');
  document.getElementById('nav').append(doc.getElementById('sound'));
  const foot = document.querySelector('.foot');
  if (foot) foot.append(...doc.querySelector('.foot').childNodes);
  else main.after(doc.querySelector('.foot'));

  if (phone) {
    const hero = scenes[0];
    hero.id = 'wave';
    const heading = document.createElement('h2');
    heading.className = 'bridge';
    const title = hero.querySelector('h1');
    title.querySelector('br')?.replaceWith(' ');
    heading.textContent = title.textContent;
    title.replaceWith(heading);
    hero.querySelector('.hero__side').classList.remove('over');
    hero.inert = true;
  } else {
    // 올려다보는 옆면은 단독 재생의 첫 장면이다. OLED 뒤에는 화면에서 바로 이어진다.
    scenes.shift();
  }
  main.append(...scenes);
  link.href = phone ? '#wave' : '#light';
  await import('./credits.js');
  if (Number.isFinite(saved)) scrollTo({ top: saved, behavior: 'instant' });
  else if (!scrollY && location.hash === link.hash) scenes[0].scrollIntoView();
}

main.addEventListener('stage-lost', readOnly, { once: true, capture: true });
join().then(() => phone ? import('./iphone.js') : import('./ipad.js')).catch((err) => { console.warn(err); readOnly(); });
