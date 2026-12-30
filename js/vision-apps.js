/* 실제 페이지를 가리는 것은 작은 창뿐이다. 창 밖은 언제든지 스크롤할 수 있다. */
import { homeView } from './vision-home.js';
import { notes } from './vision-notes.js';
import { photos } from './vision-photos.js';
import { clamp, lerp, smooth, span, reduced, Spring } from './stage.js';

const ease = (v, a, b) => smooth(span(v, a, b));
const arrows = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };

export function workspace(stage, environment) {
  const desk = document.querySelector('.workspace');
  const windows = desk.querySelector('.windows');
  let mode = 'auto', scene = 0;
  const dial = new Spring(0, 46, 14);
  const panorama = desk.querySelector('.panorama');
  const album = photos(desk.querySelector('.gallery'), image => {
    environment.select(image);
    revision++;
  }, () => enlarge(!wide));
  const home = homeView(desk, album, switchTo, (value, animate) => {
    if (animate && !reduced()) dial.to = value;
    else dial.jump(value);
    revision++;
  });
  notes(desk.querySelector('.note'), album);
  const apps = [...desk.querySelectorAll('.floating')].map((el, i) => ({
    el, gallery: !i, open: true, ratio: i === 0 ? 1.5 : 1.33,
    icon: desk.querySelector('[data-open="' + el.dataset.app + '"]')
  }));
  let front = apps[0], single, width, height, drag, wide = false;
  let showing = false, last = 0;
  let look = [0, 0], amount = 0, expand = 0, revision = 0;

  function paint(app) {
    const { el, x, y, w, ratio, gallery } = app;
    const shown = app.open && (!single || front === app) && (!wide || gallery);
    el.hidden = !shown;
    if (!shown) return;
    const z = app === front ? 2 : 1;
    const large = gallery && wide;
    const base = large ? Math.min(width - 32, (height - 130) * ratio) : w;
    const size = base / ratio;
    const dx = drag ? 0 : look[0] * (gallery ? -7 : -12);
    const dy = drag ? 0 : look[1] * (gallery ? 5 : 8);
    const anchor = large ? width * .5 : clamp(x + dx, w / 2 + 16, width - w / 2 - 16);
    const center = large ? height * .5 - 35 : clamp(y + dy, size / 2 + 16, app.bottom - size / 2);
    const travel = ease(amount, .17, 1);
    const left = lerp(width * (gallery ? .5 : .68), anchor, travel);
    const top = lerp(height * .49, center, travel);
    // 사진의 중심과 확대율은 vision-view.js의 호수와 같다. 화면을 채운 뒤에만 창을 거둔다.
    const zoom = gallery ? expand : 0;
    const sky = Math.max(width, stage.h * 1.5) / .89;
    const tx = width * .5 - look[0] * sky * .026;
    const ty = stage.h * .5 + (.02 + look[1] * .021) * sky / 1.5;
    el.style.zIndex = zoom ? 3 : z;
    el.style.width = lerp(base, sky, zoom) + 'px';
    el.style.height = lerp(size, sky / 1.5, zoom) + 'px';
    el.style.left = lerp(left, tx, zoom) + 'px';
    el.style.top = lerp(top, ty, zoom) + 'px';
    el.style.setProperty('--corner', lerp(clamp(base * .05, 17, 38), base / 3, (1 - amount) ** 3) + 'px');
    if (gallery) {
      el.classList.toggle('opening', amount < 1);
      if (amount < 1) el.style.setProperty('--cut', 16.67 * (1 - amount) ** 3 + '%');
    }
    el.style.setProperty('--tilt', ((.5 - left / width) * 35 * (1 - zoom)) + 'deg');
    el.style.setProperty('--zoom', lerp(gallery ? .235 : .76, 1, amount));
  }

  function render() {
    for (const app of apps) paint(app);
  }

  function layout() {
    width = stage.w;
    height = stage.low;
    const short = height <= 520;
    const side = width >= 800 && height <= width * 1.04 && height >= 470;
    const stack = !side && height >= 708;
    single = !side && !stack;
    const reserve = short ? 8 : 25;
    const room = height - reserve;
    const noteWidth = Math.min(width * .39, height * .682);
    const stackHeight = room - 267;
    for (const app of apps) {
      const { gallery } = app;
      const ratio = app.ratio = gallery ? 1.5 : side && noteWidth > 432 ? 1.29 : 1.11;
      app.bottom = room - (gallery ? short ? 94 : 120 : 76);
      app.max = Math.min(width - 36, (app.bottom - 22) * ratio);
      app.min = Math.min(app.max, gallery ? 270 : short ? 200 : stack ? 249 : 276);
      const w = stack ? Math.min(width - 40, stackHeight * (gallery ? .435 : .565) * ratio)
        : single ? Math.min(width - 40, gallery ? 740 : 550)
        : gallery ? Math.min(width * .456, height * .8) : noteWidth;
      app.w = clamp(w, app.min, app.max);
      app.x = side ? width * (gallery ? .29 : .748) : width * .5;
      app.y = height * (short ? .395 : gallery ? .458 : .488);
    }
    // 세로 화면에서 두 창과 그 아래의 손잡이가 서로 가리지 않게 한다.
    if (stack) {
      const [gallery, note] = apps;
      const a = gallery.w / gallery.ratio, b = note.w / note.ratio;
      const start = Math.max(65, (room - a - b - 194) * .5 + 24);
      gallery.y = start + a / 2;
      note.y = start + a + 122 + b / 2;
    }
    render();
  }

  function enlarge(value) {
    wide = value;
    desk.classList.toggle('wide', wide);
    panorama.setAttribute('aria-pressed', wide);
    panorama.title = wide ? '원래 크기로 보기' : '사진 크게 보기';
    panorama.setAttribute('aria-label', panorama.title);
    render();
  }

  // 홈은 스크롤로도, 버튼과 키보드로도 드나든다. 직접 연 창은 다음 장면까지 유지한다.
  function switchTo(toHome, app) {
    if (wide) enlarge(false);
    if (toHome) home.reset();
    else if (app) bring(app);
    else if (!apps.some(other => other.open)) {
      for (const other of apps) other.open = true;
      front = apps[0];
    }
    mode = toHome ? 'home' : 'windows';
    revision++;
    show(scene, ...look);
    const target = toHome ? desk.querySelector('.home-view') : windows;
    if (!reduced()) target.animate([
      { opacity: 0, transform: 'scale(.93)' }, { opacity: 1, transform: 'scale(1)' }
    ], { duration: 300, easing: 'cubic-bezier(.18,.7,.25,1)' });
    if (toHome) front.icon.focus({ preventScroll: true });
    else front.el.querySelector('button, input').focus({ preventScroll: true });
  }

  desk.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || windows.inert) return;
    if (wide) enlarge(false);
    else switchTo(true);
  });
  desk.querySelector('[data-open=library]').addEventListener('click', () => {
    switchTo(false, apps[0]);
    album.browse(true);
  });

  function bring(app) {
    app.open = true;
    front = app;
    render();
  }

  function close(app) {
    if (wide) enlarge(false);
    app.open = false;
    front = apps.find(other => other.open) || app;
    render();
    if (!front.open) switchTo(true);
    else desk.querySelector('.home-key').focus({ preventScroll: true });
  }

  function adjust(app, resize, origin, dx, dy) {
    if (resize) {
      // 오른쪽 아래 모서리를 당길 때 왼쪽 위 모서리를 고정한다.
      const w = clamp(origin.w + dx + dy * app.ratio, app.min, app.max);
      app.w = w;
      app.x = origin.x + (w - origin.w) * .5;
      app.y = origin.y + (w - origin.w) * .5 / app.ratio;
    } else {
      app.x = origin.x + dx;
      app.y = origin.y + dy;
    }
    app.x = clamp(app.x, app.w / 2 + 16, width - app.w / 2 - 16);
    app.y = clamp(app.y, app.w / app.ratio / 2 + 14, app.bottom - app.w / app.ratio / 2);
    paint(app);
  }

  for (const app of apps) {
    const { el, icon } = app;
    el.addEventListener('pointerdown', () => bring(app));
    el.addEventListener('focusin', () => bring(app));
    el.querySelector('.close').addEventListener('click', () => close(app));
    icon.addEventListener('click', () => {
      switchTo(false, app);
      if (app.gallery) album.browse(false);
    });
    for (const grip of el.querySelectorAll('.move, .size')) {
      const size = grip.classList.contains('size');
      grip.addEventListener('pointerdown', event => {
        if (event.button !== 0 || drag) return;
        el.classList.add('held');
        grip.setPointerCapture(event.pointerId);
        drag = { id: event.pointerId, left: event.clientX, top: event.clientY, ...app };
      });
      grip.addEventListener('pointermove', event => {
        if (drag?.id !== event.pointerId) return;
        adjust(app, size, drag, event.clientX - drag.left, event.clientY - drag.top);
      });
      grip.addEventListener('lostpointercapture', () => { el.classList.remove('held'); drag = null; });
      grip.addEventListener('keydown', event => {
        const d = arrows[event.key];
        if (!d) return;
        event.preventDefault();
        const scale = event.shiftKey ? 40 : 12;
        adjust(app, size, { ...app }, scale * d[0], scale * d[1]);
      });
    }
  }

  function show(s, x, y) {
    if (s <= 8.4 || s >= 11.25) {
      if (scene > 8.4 && scene < 11.25) home.reset();
      dial.jump(0);
      mode = 'auto';
    } else if (mode === 'windows' && s >= 9.46) mode = 'auto';

    scene = s;
    const enter = ease(s, 8.45, 8.72);
    const appFade = 1 - ease(s, 10.03, 10.49);
    const landing = mode === 'home' || !apps.some(app => app.open);
    // 다른 아이콘이 먼저 물러난 자리에 사진 한 장이 열린다. 도구와 메모는 나중에 따라온다.
    const guided = !landing && mode === 'auto';
    const homeAmount = landing ? 1 : guided ? 1 - ease(s, 9.10, 9.22) : 0;
    amount = landing ? 0 : guided ? ease(s, 9.08, 9.46) : 1;
    const tools = appFade * (guided ? ease(s, 9.22, 9.46) : 1);
    const photoOpen = !landing && apps[0].open && (!single || front === apps[0]);
    expand = photoOpen ? ease(s, 10.13, 11.14) : 0;
    const opacity = enter * (photoOpen ? 1 - ease(s, 11.05, 11.25) : appFade);
    if (opacity || showing) {
      desk.inert = enter * appFade < .55;
      desk.style.setProperty('--tools', tools);
      desk.style.opacity = opacity;
      desk.style.visibility = opacity ? 'visible' : 'hidden';
      look = [x, y];
      const onHome = homeAmount > .5;
      // 홈과 작업실의 초점을 함께 넘긴다. 유리 뒤의 WebGL을 흐리지 못하는
      // 브라우저에서도 창과 아이콘은 또렷하도록 3D 무대에만 적용한다.
      const depth = opacity * homeAmount;
      stage.host.style.filter = depth ? 'blur(' + 5 * depth + 'px) brightness(' + (1 - .25 * depth) + ')' : '';
      home.show(homeAmount, onHome, x, y, enter, guided ? ease(s, 8.91, 9.11) : 0);
      windows.hidden = !amount;
      windows.inert = tools < .5 || onHome;
      windows.style.opacity = guided ? ease(s, 9.10, 9.19) : amount;
      if (amount && opacity) render();
    }
    if (!opacity && showing) drag = null;
    showing = opacity > 0;
    const auto = photoOpen ? ease(s, 10.8, 11.05) : ease(s, 10.06, 11.14);
    // 창이 사라져도 직접 고른 몰입도부터 남은 만큼만 풍경을 넓힌다.
    const manual = dial.v * ease(enter, 0, .55);
    const level = lerp(manual, 1, auto);
    if (last !== level) {
      home.level(level);
      last = level;
    }
    return level;
  }

  return {
    layout, show,
    step(dt) {
      if (dial.still) return;
      if (reduced()) dial.jump(dial.to);
      else dial.step(dt);
      revision++;
    },
    get revision() { return revision; },
    get dragging() { return !!drag; }
  };
}
