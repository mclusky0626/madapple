/* 덮개를 여는 한 대에서 출발한다. 한 장의 튤립 사진을 실제 화면과 주변
   인스턴스에 같은 카메라로 투영해, 정해진 각도에서 한 장으로 이어지게 한다. */
import { T, RAD, clamp, lerp, smooth, smoother, span, course, picture, texture } from './stage.js';
import { Meadow } from './meadow.js';
import { tint } from './site.js';

const nav = document.getElementById('nav');
const GLOW = [[.62, .74, .2], [1, .42, .55], [.23, .36, .86], [.72, .75, .8]];
const joined = !!document.getElementById('morning');
const captions = [
  ['.dawn', -1, 0, .5, .9],
  ['.asleep', 2.1, 2.45, 2.95, 3.25],
  ['.whole', 6.35, 6.6, 7.25, 7.5],
  ['.end', 9.55, 9.9, 99, 100],
].filter(([q]) => !joined || q !== '.dawn').map(([q, ...times]) => [document.querySelector('.morning ' + q), ...times]);
const tan = (deg) => Math.tan((deg / 2) * RAD);
const LENS = 30;
const SPOT = [0, .74, 2.35];                           // 사진이 하나로 이어지는 자리
const SHEET = { ratio: 1.5, skyline: .5315, middle: .52 };   // 사진의 비율과 지평선의 높이, 이랑이 모이는 자리
const ramp = (s, a, b) => smooth(span(s, a, b));
const within = (s, a, b, c, d) => ramp(s, a, b) * (1 - ramp(s, c, d));

export async function meadow() {
  const [paint, all, tulips] = await Promise.all(['paint', 'walls', 'tulips'].map((n) => picture(`assets/neo/${n}.webp`)));
  const smoothly = (t) => { t.generateMipmaps = true; t.minFilter = T.LinearMipmapLinearFilter; return t; };
  const photo = smoothly(texture(tulips, false));
  const field = new Meadow({ paint: smoothly(texture(paint)), walls: smoothly(texture(all, false)), photo });
  field.root.visible = false;
  return { field, photo: texture(tulips) };
}

export function morning(stage, neo, cross, { field, photo }, walls) {
  const sun = new T.DirectionalLight(0xffffff, 0), rim = new T.DirectionalLight(0xdfe6ff, 0);
  sun.position.set(-.35, .62, -1);
  rim.position.set(-.5, .9, .25);
  stage.cam.far = 90;
  stage.scene.add(field.root, sun, rim);
  const at = {};
  let road;

  function reset() {
    field.root.visible = false;
    sun.intensity = rim.intensity = 0;
    at.map = null;
    for (const [node] of captions) {
      node.inert = true;
      node.style.opacity = 0;
    }
  }

  function layout(line) {
    const { w, h } = stage;
    const asp = w / h, tall = w <= h;
    /** 너비 a와 높이 b가 다 담기는 거리 */
    const fit = (a, b, lens = 22) => Math.max(b / (2 * tan(lens)), a / (2 * tan(lens) * asp));
    const one = fit(tall ? .36 : .52, tall ? .5 : .38);
    // 이어지는 자리: 지평선을 화면의 sky에 둡니다
    const sky = tall ? .4 : .42;
    const [x, y, z] = SPOT;
    const dip = (.5 - sky) * 2 * tan(LENS);
    const spot = [x, y, z, x, y - dip * 3, z - 3, LENS];
    const big = Math.max(1 / SHEET.ratio * asp, sky / SHEET.skyline, (1 - sky) / (1 - SHEET.skyline)) * 1.01;   // 화면 높이를 1로 센 사진의 높이
    const wide = big * SHEET.ratio / asp;
    at.window = [clamp(.5 - SHEET.middle * wide, 1 - wide, 0), sky - SHEET.skyline * big, wide, big];
    // 본문은 펼쳐 둔 화면을 계속 비추고, 단독 보기는 닫힌 덮개에서 시작한다.
    const z0 = joined ? one * 1.2 : (.2968 * h) / line.w / (2 * tan(22)) + .1402;
    const ty = joined ? .092 : .0066 + (line.y - .5) * (z0 - .1402) * 2 * tan(22);
    const y0 = joined ? .24 : ty;
    // 스크롤, 카메라의 자리, 보는 곳, 화각
    road = [
      [0, 0, y0, z0, 0, ty, 0, 22],
      [.2, 0, joined ? .23 : y0 + .0054, joined ? z0 * .98 : z0, 0, ty, 0, 22],
      [1.05, 0, .17, one, 0, tall ? .1 : .088, 0, 22],
      [1.4, .02, .2, one * 1.05, 0, .085, 0, 22],
      [2.6, -.5, 1.55, 2.6, 0, .02, -1.3, 34],
      [3.7, -1.1, 1.35, .6, -.1, -.2, -3.4, 38],
      [4.7, -1.5, .95, .9, -.2, .1, -3.6, 36],
      [5.6, -1.25, .82, 2, -.1, .5, -2.4, 32],
      [6.5, ...spot],
      [7.3, ...spot],
      [8.2, 1.15, 1.1, 2.2, .1, .33, -1.6, 32],
      [9.3, .6, .5, 1.6, .02, .2, -.35, 30],
      [10.2, .42, .4, tall ? 1.9 : 1.35, 0, .225, -.35, 30],
    ];
    // 사진을 비출 카메라
    const eye = at.eye ||= new T.PerspectiveCamera();
    Object.assign(eye, { fov: LENS, aspect: asp, near: .1, far: 100 });
    eye.position.set(x, y, z);
    eye.lookAt(...spot.slice(3, 6));
    eye.updateProjectionMatrix();
    eye.updateMatrixWorld();
    field.sow(Math.max(asp, 1.3), tan(LENS), z);
    field.aim(eye, at.window);
    at.map = null; // 첫 화면이 맡을 사진 영역도 다시 계산한다.
    return { az: 0, el: Math.atan2(y0 - ty, z0) / RAD, tall: Math.log(2 * tan(22) * Math.hypot(z0, y0 - ty)),
      tx: 0, ty, tz: 0, cx: .5, cy: .5, lid: 108 };
  }

  function approach(k, colour) {
    rim.intensity = .55 * k;
    neo.gain.value = lerp(.84, 1, k);
    neo.glare.value = lerp(1, .25, k);
    neo.glow.value.setRGB(...GLOW[colour]).multiplyScalar(1.5 * k);
  }

  /** 진짜 모델의 화면에도 이어진 사진의 제 몫을 겁니다 */
  const V = new T.Vector3();
  function share(neo) {
    const { o, v, w, h } = neo.face;
    const see = (u, t) => {
      V.set(o[0] + u * w, o[1] + v[1] * h * t, o[2] + v[2] * h * t).project(at.eye);
      const [wx, wy, ww, wh] = at.window;
      return [((V.x + 1) / 2 - wx) / ww, ((1 - V.y) / 2 - wy) / wh];
    };
    const [a, b, c] = [see(.5, 0), see(.5, 1), see(1, .5)], l = see(0, .5);
    neo.view.uCut.value.set(l[0], a[1], c[0] - l[0], b[1] - a[1]);
  }

  function render(s, colour = 0) {
    const [x, y, z, tx, ty, tz, fov] = course(road, s);
    Object.assign(stage.view, { x, y, z, tx, ty, tz, fov, near: .05, sx: 0, sy: 0 });
    const leave = ramp(cross.out, .1, .8);
    if (cross.line) cross.show(cross.out > 0 ? ramp(cross.out, .5, .8) : 1 - ramp(cross.in, .1, .3));
    stage.canvas.style.opacity = 1 - ramp(cross.out, .5, .9);

    const dawn = lerp(.0, 1, smoother(span(s, 2.3, 5.6)));
    const wake = ramp(s, 1.15, 2.3);
    const whole = smoother(span(s, 5.1, 6.1)) * (1 - ramp(s, 8.3, 8.8));
    const { u } = field;
    u.uDawn.value = dawn;
    u.uOpen.value = span(s, 3.7, 5.5);
    u.uShut.value = span(s, 8.1, 9.6);
    u.uWhole.value = whole;
    u.uFade.value = lerp(.0, 1, ramp(s, .75, 1.8));
    field.root.visible = s > .7;

    const lid = joined ? 1 : smoother(span(s, .12, 1.02));
    neo.open(lerp(0, 108, lid));
    const own = whole < .5;
    const map = own ? walls[colour] : photo;
    if (at.map !== map) {
      at.map = map;
      neo.wear(colour);
      neo.show(map);
      if (!own) share(neo);
    }
    const swap = 1 - Math.sin(Math.PI * clamp((whole - .3) / .4)) * .9;     // 제 배경과 이어진 사진을 갈아 거는 동안 잠깐 어두워집니다
    neo.view.uOn.value = ramp(lid, .02, .3) * swap;
    neo.glow.value.setRGB(...GLOW[colour]).multiplyScalar(1.5 * lid * (1 - .85 * dawn));
    u.uPool.value = lid * (1 - dawn);
    neo.glare.value = lerp(.25, .5, dawn) * (1 - whole);
    neo.gain.value = lerp(1, .82, dawn);

    sun.intensity = 1.15 * ramp(dawn, .1, .9);
    sun.color.setRGB(1, lerp(.55, .93, dawn), lerp(.35, .86, dawn));
    rim.intensity = (.55 * smooth(cross.in) * (1 - wake) + .2 * wake) * (1 - dawn) * (1 - leave);
    stage.scene.environmentIntensity = lerp(lerp(.05, .085, wake) * smooth(cross.in), .44, dawn) + .0001;

    const enter = joined ? ramp(s, 0, .28) : ramp(cross.in, .45, 1);
    for (const [node, ...times] of captions) {
      const opacity = within(s, ...times) * enter * (1 - ramp(cross.out, 0, .3));
      node.style.opacity = opacity.toFixed(3);
      node.inert = opacity < .02;
    }
    nav.classList.toggle('is-light', s < 4.3);
    tint(s < 4.3 ? '#000000' : '#e7f0f7');
    return true;
  }

  // 동작 줄이기에서는 장면마다의 정지 구도로 바로 건너갑니다
  function still(s) {
    const c = captions.find(([, , , e, l]) => s < (e + l) / 2) ?? captions.at(-1);
    return !joined && c === captions[0] ? .65 : c === captions.at(-1) ? 10.2 : (c[2] + c[3]) / 2;
  }

  return { layout, render, still, reset, approach, field };
}
