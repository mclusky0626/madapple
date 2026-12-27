import { T, RAD, span, smooth, lerp } from './stage.js';
import { path } from './shots.js';
import { paperPlane } from './basic-fold.js';
import { sparks } from './basic-sparks.js';

const ramp = (s, a, b) => smooth(span(s, a, b));

/* 종이 길이를 기준으로 한 기울기와 화면 위의 경로. 이륙한 뒤에는 카메라 쪽으로
   선회해 날개를 보이고, 불꽃을 지나 다시 유리 속으로 작아진다. */
export function flight(scene, book, sky) {
  const plane = paperPlane(book.map);
  const fire = sparks();
  const glow = new T.PointLight(0xff6a3e, 0, 2);
  scene.add(plane.root, fire.root, glow);
  const [day, coast, night] = sky.children;
  let route;
  function layout(a, start) {
    const reach = Math.min(1, a * 1.16);
    const page = Math.min(.8, a * 1.04);
    route = path([
      [9,    { x: .5, y: .5, size: start * book.height, pitch: 0, yaw: 0, roll: 0 }],
      [9.64, { x: .5, y: .5, size: page, pitch: -9, yaw: -12, roll: -4 }],
      [10.2, { pitch: -16, yaw: 21, roll: 8 }],
      [10.9, { pitch: -29, yaw: -16, roll: -12 }],
      [11.36,{ pitch: -39, yaw: 40, roll: -39, size: .86 * reach }],
      [11.9, { x: .39, y: .55, size: .78 * reach, pitch: -57, yaw: 8, roll: -49 }],
      [12.52,{ x: .63, y: .34, size: .38 * reach, pitch: -72, yaw: -18, roll: -25 }],
      [13,   { x: .56, y: .46, size: .46 * reach, pitch: -56, yaw: -32, roll: 28 }],
      [13.61,{ x: .31, y: .56, size: .72 * reach, pitch: -38, yaw: -5, roll: 54 }],
      [14.21,{ x: .4, y: .33, size: .48 * reach, pitch: -68, yaw: 34, roll: 20 }],
      [14.77,{ x: .59, y: .44, size: .29 * reach, pitch: -83, yaw: 15, roll: -23 }],
      [15.45,{ x: .65, y: .62, size: .69 * reach, pitch: -48, yaw: -19, roll: -61 }],
      [15.92,{ x: .43, y: .55, size: .48 * reach, pitch: -64, yaw: -22, roll: 53 }],
      [16.5, { x: .52, y: .47, size: .001, pitch: -74, yaw: 12, roll: -18 }],
    ], { x: 0, y: 0, size: 0, pitch: 0, yaw: 0, roll: 0 });
  }
  function update(s, aspect) {
    const root = plane.root;
    const air = ramp(s, 11.27, 11.98) * (1 - ramp(s, 15.98, 16.24));
    const rail = ramp(s, 12.78, 13.34), dark = ramp(s, 14.14, 14.85);
    sky.style.opacity = air;
    if (air) {
      // 건물과 수평선의 이동량을 비행 속도에 맞춘다. 세로 화면에서도 비행기 뒤로 하늘을 확보한다.
      const city = span(s, 11.25, 13.36), sea = span(s, 12.75, 14.86), end = span(s, 14.12, 16.26);
      day.style.transform = `scale(${1.28 + city * .32}) translate(${6 - city * 12}%,${city * 11}%)`;
      coast.style.opacity = rail;
      coast.style.transform = `scale(${1.41 - sea * .23}) translate(${sea * 12 - 6}%,${5 - sea * 6}%)`;
      night.style.opacity = dark;
      night.style.transform = `scale(${1.16 - .16 * end})`;
    }
    const t = span(s, 14.39, 16.32);
    fire.update(t, aspect);
    glow.intensity = Math.sin(t * Math.PI) * .88;
    glow.position.set(.44 * Math.cos(2 * Math.PI * t), .36, .17);
    root.visible = s > 9 && s < 16.5;
    if (!root.visible) return;
    plane.fold(span(s, 9.63, 11.74));
    const p = route(s);
    const lift = ramp(s, 9, 9.61);
    const z = .002 + .24 * lift + .17 * air * Math.sin((s - 11.3) * 3);
    const depth = 1 - z * 2 * Math.tan(11 * RAD);
    root.position.set((p.x - .5) * Math.min(1,aspect*1.2) * aspect * depth, (.5 - p.y) * depth, z);
    root.scale.setScalar(p.size * depth);
    root.rotation.set(p.pitch * RAD, p.yaw * RAD, p.roll * RAD);
    plane.root.children[0].material.color.setRGB(lerp(.85, .53, dark), lerp(.85, .4, dark), lerp(.85, .52, dark));
  }
  return { layout, update };
}
