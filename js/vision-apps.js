/* 실제 페이지를 가리는 것은 작은 창뿐이다. 창 밖은 언제든지 스크롤할 수 있다. */
import { clamp, lerp, smooth, span } from './stage.js';

const ease = (v, a, b) => smooth(span(v, a, b));
const arrows = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };

export function workspace(stage, environment) {
  const desk = document.querySelector('.workspace');
  const dial = desk.querySelector('.crown input');
  const photo = desk.querySelector('#photo');
  const strip = [...desk.querySelectorAll('.gallery__strip button')];
  const descriptions = ['매서슨 호수에 비친 새벽 산봉우리', '해가 뜨며 피어오르는 물안개', '아오라키가 보이는 매서슨 호숫가'];
  const apps = [...desk.querySelectorAll('.floating')].map((el, i) => ({
    el, gallery: !i, open: true, ratio: i === 0 ? 1.5 : .96,
    icon: desk.querySelector('[data-open="' + el.dataset.app + '"]')
  }));
  let front = apps[0], single, width, height, limit, drag;
  let showing = false, dialValue, last = 0;
  let look = [0, 0], amount = 0, expand = 0, revision = 0;
  const narrow = () => width < 795 || height > width * 1.04;

  function paint(app) {
    const { el, x, y, w, ratio, gallery } = app;
    const shown = app.open && (!single || front === app);
    app.icon.setAttribute('aria-pressed', String(shown));
    el.hidden = !shown;
    if (!shown) return;
    const z = app === front ? 2 : 1;
    const size = w / ratio;
    const dx = drag ? 0 : look[0] * (gallery ? -7 : -12);
    const dy = drag ? 0 : look[1] * (gallery ? 5 : 8);
    const left = clamp(x + dx, w / 2 + 16, width - w / 2 - 16);
    const top = clamp(y + dy, size / 2 + 14, limit - size / 2);
    // 사진의 중심과 확대율은 vision-view.js의 호수와 같다. 화면을 채운 뒤에만 창을 거둔다.
    const zoom = gallery ? expand : 0;
    const sky = Math.max(width, stage.h * 1.5) / .89;
    const tx = width * .5 - look[0] * sky * .026;
    const ty = stage.h * .5 + (.02 + look[1] * .021) * sky / 1.5;
    el.style.zIndex = zoom ? 3 : z;
    el.style.width = lerp(w, sky, zoom) + 'px';
    el.style.height = lerp(size, sky / 1.5, zoom) + 'px';
    el.style.left = lerp(left, tx, zoom) + 'px';
    el.style.top = lerp(top, ty, zoom) + 'px';
    el.style.setProperty('--corner', clamp(w * .07, 18, 34) + 'px');
    el.style.setProperty('--tilt', ((.5 - left / width) * 24 * (1 - zoom)) + 'deg');
    el.style.setProperty('--zoom', .82 + .18 * amount);
  }

  function render() {
    for (const app of apps) paint(app);
  }

  function layout() {
    width = stage.w;
    height = stage.low;
    limit = height - (height <= 520 ? 102 : Math.max(height * .04, 16) + 123);
    single = narrow();
    const short = height <= 520;
    for (const app of apps) {
      const { gallery, ratio } = app;
      app.max = Math.min(width - 36, (limit - 22) * ratio);
      app.min = Math.min(app.max, gallery ? 278 : short ? 190 : 276);
      const w = single ? Math.min(width - 40, gallery ? 680 : 405)
        : gallery ? Math.min(width * .504, height * .79) : Math.min(width * .273, height * .44);
      app.w = clamp(w, app.min, app.max);
      app.x = single ? width * .5 : width * (gallery ? .342 : .765);
      app.y = height * (short ? .36 : single ? .433 : .449);
    }
    render();
  }

  function bring(app) {
    app.open = true;
    front = app;
    render();
  }

  function close(app) {
    app.open = false;
    front = apps.find(other => other.open) || app;
    render();
    app.icon.focus({ preventScroll: true });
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
    app.y = clamp(app.y, app.w / app.ratio / 2 + 14, limit - app.w / app.ratio / 2);
    paint(app);
  }

  for (const app of apps) {
    const { el, icon } = app;
    el.addEventListener('pointerdown', () => bring(app));
    el.addEventListener('focusin', () => bring(app));
    el.querySelector('.close').addEventListener('click', () => close(app));
    icon.addEventListener('click', () => {
      if (front === app && app.open) close(app);
      else bring(app);
    });
    for (const grip of el.querySelectorAll('.move, .size')) {
      const size = grip.classList.contains('size');
      grip.addEventListener('pointerdown', event => {
        if (event.button !== 0 || drag) return;
        grip.setPointerCapture(event.pointerId);
        drag = { id: event.pointerId, left: event.clientX, top: event.clientY, ...app };
      });
      grip.addEventListener('pointermove', event => {
        if (drag?.id !== event.pointerId) return;
        adjust(app, size, drag, event.clientX - drag.left, event.clientY - drag.top);
      });
      grip.addEventListener('lostpointercapture', () => { drag = null; });
      grip.addEventListener('keydown', event => {
        const d = arrows[event.key];
        if (!d) return;
        event.preventDefault();
        const scale = event.shiftKey ? 40 : 12;
        adjust(app, size, { ...app }, scale * d[0], scale * d[1]);
      });
    }
  }

  strip.forEach((button, i) => {
    button.addEventListener('click', async () => {
      const image = button.querySelector('img');
      try { await image.decode(); } catch { return; }
      for (const other of strip) other.setAttribute('aria-pressed', String(button === other));
      photo.src = image.src;
      photo.alt = descriptions[i];
      environment.select(image);
      revision++;
    });
  });
  dial.addEventListener('input', () => {
    dialValue = dial.valueAsNumber / 100;
    revision++;
  });

  return {
    layout,
    get revision() { return revision; },
    get dragging() { return !!drag; },
    show(s, x, y) {
      const photoOpen = apps[0].open && (!single || front === apps[0]);
      const appFade = 1 - ease(s, 10.03, 10.49);
      expand = photoOpen ? ease(s, 10.13, 11.14) : 0;
      amount = ease(s, 8.68, 9.21);
      const opacity = amount * (photoOpen ? 1 - ease(s, 11.05, 11.25) : appFade);
      if (opacity || showing) {
        desk.inert = amount * appFade < .55;
        desk.style.setProperty('--tools', appFade);
        desk.style.setProperty('--edge', (1 - expand) * 6 + 'px');
        desk.style.opacity = opacity;
        desk.style.visibility = opacity ? 'visible' : 'hidden';
        look = [x, y];
        if (opacity) render();
      }
      if (!opacity && showing) drag = null;
      if (s <= 8.68 || s >= 11.25) dialValue = null;
      showing = opacity > 0;
      const auto = photoOpen ? ease(s, 10.8, 11.05) : ease(s, 10.06, 11.14);
      // 창이 사라져도 직접 고른 몰입도부터 남은 만큼만 풍경을 넓힌다.
      const manual = (dialValue ?? 0) * ease(amount, 0, .55);
      const level = lerp(manual, 1, auto);
      if (last !== level) {
        dial.value = Math.round(level * 100);
        dial.style.setProperty('--fill', dial.value + '%');
        last = level;
      }
      return level;
    }
  };
}
