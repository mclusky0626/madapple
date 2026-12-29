/* 확장 슬롯에서 앞면을 돌아 격자를 통과한다. 같은 Mac Pro, 같은 렌더러를 계속 쓴다.
   mac-pro-wind.html로 바로 열었을 때만 조명 한 줄에서 시작한다. */
import { T, RAD, lerp, smooth, smoother, span, course } from './stage.js';
import { SIZE } from './macpro.js';
import { Flow } from './wind.js';

const HOLE = [.0351, .3039];                           // 카메라가 지나는 구멍 (x, y). 앞뒤 반구가 겹친 자리의 한가운데입니다
const FACE = .2251;                                    // 격자의 앞면 (z)
const captions = [
  ['.grille', -1, 0, .5, .95],
  ['.in', 2.2, 2.36, 2.7, 2.86],
  ['.heat', 5, 5.35, 6.1, 6.4],
  ['.pull', 7.35, 7.7, 8.3, 8.6],
  ['.apart', 9.45, 9.75, 10.25, 10.5],
  ['.end', 12.1, 12.5, 99, 100],
].map(([q, ...times]) => [document.querySelector('.airflow ' + q), ...times]);
/* 부품이 흩어지는 자리 (m) */
const APART = {
  cooler: [.5, .13, .02], 'card-b': [.56, .02, 0], 'card-a': [.52, -.06, .02], io: [.3, .06, -.24], power: [.34, -.03, -.2],
  fans: [0, 0, .12], fan0: [0, 0, .23], fan1: [0, 0, .23], fan2: [0, 0, .23],
  'cover-a': [-.46, .14, .06], 'cover-b': [-.46, .05, .06], middle: [-.42, -.02, .1], 'dimm-a': [-.27, .13, .06], 'dimm-b': [-.27, .04, .06],
  'blower-box': [-.24, -.09, -.12], blower: [-.4, -.1, -.14], shell: [-.13, 0, -.02], board: [0, 0, 0], rear: [.03, .02, -.32],
};
const tan = Math.tan(11 * RAD);
const ramp = (s, a, b) => smooth(span(s, a, b));
const within = (s, a, b, c, d) => ramp(s, a, b) * (1 - ramp(s, c, d));

export function airflow(stage, pro, cross, phase = 0) {
  const joined = !!document.getElementById('wind');
  let road, barStart;
  pro.hole = pro.case.part.grille.material.userData.open;
  const wind = new Flow();
  const strip = [0, 1].map(() => new T.PointLight(0xffffff, 0, 0, 2));
  const key = new T.PointLight(0xcfe0ff, 0, 0, 2), warm = new T.PointLight(0xffa066, 0, 0, 2);
  const rim = new T.DirectionalLight(0xdfe8ff, 0);
  const bar = new T.Mesh(new T.BoxGeometry(SIZE.w, .0014, .0014), new T.MeshBasicMaterial({ toneMapped: false }));
  stage.scene.add(wind.root, bar, ...strip, key, warm, rim, rim.target);
  warm.position.set(.075, .3, .06);                      // 팬 너머에서 새어 나오는 빛

  // 바람길에서 바로 메모리나 그래픽 카드로 돌아와도 부품이 공중에 남지 않게 한다.
  function reset() {
    bar.visible = false;
    wind.at(0, 0, 0, 0);
    key.intensity = warm.intensity = 0;
    pro.hole.value = 0;
    for (const name in APART) {
      pro.part[name].position.set(0, 0, 0);
      pro.bare(name, 0);
    }
    for (const [node] of captions) {
      node.inert = true;
      node.style.opacity = 0;
    }
  }

  // 스튜디오 조명이 꺼지는 동안 격자에 비스듬히 닿는 빛을 먼저 켠다.
  function approach(k) {
    pro.dim.value = lerp(pro.dim.value, .7, k);
    strip.forEach((l, i) => { l.position.set((i - .5) * .13, barStart, FACE + .075); l.intensity = .055 * k; });
    const d = road[0][3], y = SIZE.h / 2;
    rim.position.set(d * .9, y + 1.1, -d * .7);
    rim.target.position.set(0, y, 0);
    rim.target.updateMatrixWorld();
    rim.intensity = .5 * k;
    stage.scene.environmentIntensity = lerp(1, .0351, k);
  }

  function layout(line) {
    const { w, h } = stage;
    const asp = w / h, tall = w <= h;
    /** 너비 a와 높이 b가 다 담기는 거리 */
    const fit = (a, b) => Math.max(b / (2 * tan), a / (2 * tan * asp));
    // 단독 페이지는 여는 선의 너비에 맞추고, 이어서 볼 때는 격자 전체와 손잡이를 담는다.
    const near = joined ? fit(.4, .73) + FACE : (SIZE.w * h) / line.w / (2 * tan) + FACE;
    barStart = SIZE.h / 2 - (line.y - .5) * (near - FACE) * 2 * tan;
    const orbit = (az, el, d, x = 0, y = .26, z = 0) => { const [a, e] = [az * RAD, el * RAD]; return [x + d * Math.sin(a) * Math.cos(e), y + d * Math.sin(e), z + d * Math.cos(a) * Math.cos(e), x, y, z]; };
    const side = fit(tall ? .62 : .98, .86), wide = fit(tall ? 1.24 : 1.5, .98), last = fit(tall ? .5 : .5, .9);
    const [hx, hy] = HOLE;
    const drop = .07;                                      // 글이 아래에 놓이므로 보는 곳을 낮춰 본체를 위로 올립니다
    // 스크롤, 카메라의 자리, 보는 곳, 화각
    road = [
      [0, 0, SIZE.h / 2, near, 0, SIZE.h / 2, 0, 22],
      [.7, 0, SIZE.h / 2, near, 0, SIZE.h / 2, 0, 22],
      [1.5, hx * .8, .3, .52, hx * .8, .3, 0, 30],
      [1.85, hx, hy, .285, hx, hy, 0, 44],
      [2.12, hx, hy, .222, hx, hy, 0, 62],
      [2.7, hx + .004, hy - .002, .2, hx, hy - .012, 0, 66],
      [3.15, hx + .01, .297, .13, .035, .294, -.1, 66],
      [3.75, .045, .2945, .02, .02, .294, -.2, 64],
      [4.25, .16, .3, -.015, .0, .29, -.05, 60],
      [4.75, .62, .33, .16, 0, .27, 0, 42],
      [5.5, ...orbit(72, 9, side, 0, .27 - drop, -.02), 22],
      [6.2, ...orbit(58, 9, side, 0, .27 - drop, -.02), 22],
      [6.7, ...orbit(12, 14, side * .96, 0, .27 - drop, 0), 22],
      [7.2, ...orbit(-40, 11, side, 0, .27 - drop, 0), 22],
      [7.8, ...orbit(-66, 8, side, 0, .27 - drop, -.02), 22],
      [8.4, ...orbit(-74, 9, side, 0, .27 - drop, -.02), 22],
      [9.6, ...orbit(-38, 14, wide, 0, .235, 0), 22],
      [10.4, ...orbit(-22, 12, wide, 0, .235, 0), 22],
      [11.6, ...orbit(32, 7, last, 0, .19, 0), 22],
      [12.8, ...orbit(36, 7, last * .97, 0, .19, 0), 22],
    ];
    return Math.log(2 * tan * near);
  }

  function render(s) {
    const { h } = stage;
    const [x, y, z, tx, ty, tz, fov] = course(road, s);
    Object.assign(stage.view, { x, y, z, tx, ty, tz, fov, near: s > 1.4 && s < 4.8 ? .0016 : .04, sx: 0, sy: 0 });

    const leave = ramp(cross.out, .1, .75);
    if (cross.line) cross.show(cross.out > 0 ? ramp(cross.out, .5, .8) : 1 - ramp(cross.in, .1, .3));
    stage.canvas.style.opacity = 1 - ramp(cross.out, .5, .9);

    // 케이스는 격자를 지나는 순간 등 뒤로 사라지고, 마지막에 위에서 내려옵니다
    const gone = s > 2.3 && s < 10.6;
    const down = smoother(span(s, 10.7, 11.9));
    pro.lift(s < 5 ? 0 : 1.15 * (1 - down));
    pro.case.root.visible = !gone;
    pro.dim.value = s < 5 ? lerp(.7, 1, ramp(s, 1.6, 2.6)) : lerp(1, .55, down);
    pro.hole.value = +(s < 5);
    pro.spin(phase + s * 520);

    const out = smoother(span(s, 8.75, 9.75)) * (1 - smoother(span(s, 10.25, 11.05)));
    for (const n in APART) {
      const [dx, dy, dz] = APART[n];
      pro.part[n].position.set(dx * out, dy * out, dz * out);
      pro.bare(n, out * 1.5);
    }

    const outside = ramp(s, 4.4, 5.2);
    wind.at(s * 1.15, ramp(s, .9, 1.5) * (1 - ramp(s, 6.5, 7.2)), ramp(s, 6.7, 7.5) * (1 - ramp(s, 8.5, 9)), (2 * Math.tan(fov * RAD / 2)) / h);

    // 조명: 앞에서 오르내리는 한 줄, 카메라를 따라가는 빛, 뒤에서 모서리만 긋는 빛
    const rise = smoother(span(s, .05, 1.15));
    const barY = s < 5 ? lerp(barStart, .62, rise) : lerp(.75, .5, down);
    const glow = (s < 5 ? cross.in * (1 - ramp(s, 1.2, 1.9)) : ramp(s, 11.2, 12)) * (1 - leave);
    bar.position.set(0, barY, FACE + .06);
    bar.scale.x = 1 - .06 / (road[0][3] - FACE);         // 격자보다 가까이 떠 있는 만큼 짧아야 여는 선과 겹칩니다
    bar.material.color.setScalar(3 * (1 - leave));
    bar.visible = !joined && s < 1.6;
    strip.forEach((l, i) => { l.position.set((i - .5) * .13, barY, FACE + .075); l.intensity = .055 * glow; });
    const inside = within(s, 1.2, 2, 4.2, 5);
    key.position.set(x + .03, y + .05, z + .03);
    key.intensity = .05 * inside;
    warm.intensity = .035 * inside;
    rim.position.set(tx - (x - tx) * .7 + (z - tz) * .9, ty + 1.1, tz - (z - tz) * .7 - (x - tx) * .9);
    rim.target.position.set(tx, ty, tz);
    rim.target.updateMatrixWorld();
    rim.intensity = (lerp(.5, 3, outside) + 1.5 * out) * (s < 5 ? smooth(cross.in) : 1) * (1 - leave);
    stage.scene.environmentIntensity = (s < 5 ? lerp(.035, .3, outside) * smooth(cross.in) + .12 * inside : .3 + .75 * out + .14 * down) * (1 - leave) + .0001;

    const enter = joined ? ramp(s, 0, .24) : ramp(cross.in, .45, 1);
    for (const [node, ...times] of captions) {
      const opacity = within(s, ...times) * enter * (1 - ramp(cross.out, 0, .3));
      node.style.opacity = opacity.toFixed(3);
      node.inert = opacity < .02;
    }
    document.getElementById('nav').classList.toggle('is-away', s > 1.3 && s < 4.7);
    return true;
  }

  // 동작 줄이기에서는 장면마다의 정지 구도로 바로 건너갑니다
  function still(s) {
    const c = captions.find(([, , , e, l]) => s < (e + l) / 2) ?? captions.at(-1);
    return c === captions[0] ? .4 : c === captions.at(-1) ? 12.7 : (c[2] + c[3]) / 2;
  }

  reset();
  return { layout, render, still, reset, approach, wind, strip, key, warm, rim, bar };
}
