import { views } from './vision-photos.js';
import { reduced } from './stage.js';

// 홈 왼쪽의 선택 막대와 환경. 범위를 바꿔도 앱 창의 위치는 그대로 둔다.
export function homeView(desk, album, switchTo, setLevel) {
  const get = selector => desk.querySelector(selector);
  const home = get('.home-view'), key = get('.home-key');
  const apps = get('#apps'), places = get('#places');
  const rail = get('.home-view__rail');
  const fields = [...places.querySelectorAll('.orbit')];
  const titles = ['전망대', '선착장', '물안개', '새벽', '일출', '호숫가', '태즈먼산'];
  const status = places.querySelector('[role=status]');
  const dial = get('.crown input');
  const options = views.map((view, i) => {
    const item = document.createElement('button');
    item.className = 'token';
    item.type = 'button';
    const photo = new Image();
    photo.alt = '';
    photo.draggable = false;
    photo.src = view.thumb;
    const label = document.createElement('span');
    label.textContent = titles[i];
    item.append(photo, label);
    fields[i < 3 ? 0 : 1].append(item);
    item.addEventListener('click', async () => {
      status.textContent = '';
      const ready = await album.select(view);
      if (ready) {
        mark();
        if (dial.valueAsNumber === 0) setLevel(1, true);
      } else if (ready === false) status.textContent = '환경을 불러오지 못했습니다.';
    });
    return item;
  });

  function mark() {
    options.forEach((item, i) => item.setAttribute('aria-pressed', views[i] === album.current));
  }

  function tab(section) {
    const local = section === 'apps';
    apps.hidden = !local;
    places.hidden = local;
    for (const btn of rail.querySelectorAll('[aria-pressed]')) {
      btn.setAttribute('aria-pressed', btn.dataset.view === section);
    }
    if (!local) mark();
  }

  rail.addEventListener('click', event => {
    const choice = event.target.closest('button')?.dataset.view;
    if (choice === 'windows') switchTo(false);
    else if (choice) tab(choice);
  });
  get('[data-open=places]').addEventListener('click', () => {
    tab('places');
    options[views.indexOf(album.current)].focus({ preventScroll: true });
  });
  dial.addEventListener('input', () => setLevel(dial.valueAsNumber / 100));
  key.addEventListener('click', () => switchTo(true));
  home.addEventListener('keydown', event => {
    if (event.key !== 'Escape') return;
    event.stopPropagation();
    if (places.hidden) switchTo(false);
    else {
      tab('apps');
      get('[data-view=apps]').focus({ preventScroll: true });
    }
  });

  return {
    reset: () => tab('apps'),
    show(value, active, x, y, entry, focus) {
      home.style.opacity = value;
      home.hidden = !value;
      home.inert = !active;
      key.hidden = active || value > 0;
      desk.style.setProperty('--shade-home', value);
      desk.classList.toggle('launcher-on', value > 0);
      if (value) {
        const aim = places.hidden ? focus : 0;
        home.style.setProperty('--focus', aim);
        home.style.setProperty('--x', -x * 11 * (1 - aim) + 'px');
        home.style.setProperty('--y', y * 8 * (1 - aim) + 'px');
        home.style.setProperty('--scale', reduced() ? 1 : 1 + .14 * (1 - entry) + .09 * aim);
      }
    },
    level(value) {
      dial.value = Math.round(value * 100);
      dial.style.setProperty('--fill', dial.value + '%');
      dial.setAttribute('aria-valuetext', dial.value + '%');
    }
  };
}
