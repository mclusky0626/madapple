/* =====================================================================
   첫 페이지에 서는 AirTag와 열쇠. 다른 기기(js/family.js)와 같은 이름으로 다룹니다.

     const tag = await homeTag();
     scene.add(tag.root); tag.fade.value = 1;       원점은 바닥에 누운 AirTag의 한가운데
     tag.shade(x, y, z, yaw, lift, k)               바닥의 그늘
   ===================================================================== */
import { T, picture, texture } from './stage.js';
import { tag as parts, shade } from './airtag-parts.js';

const PAPER = 0.84;                                          // 밝은 방에서 하얀 면이 날아가지 않을 만큼
export async function homeTag() {
  const [{ body, cover, keys }, img] = await Promise.all([parts(), picture('assets/airtag/shade-set.webp')]);
  const root = new T.Group();
  const all = [body, cover, keys];
  for (const p of all) { p.gain.value = PAPER; root.add(p); }
  const under = shade(texture(img, false), 0.16);
  under.geometry.translate(0.025, 0, 0.012);                 // 그림의 한가운데는 AirTag와 열쇠 사이입니다
  let shown = 1;
  return {
    root, under, size: [0.0962, 0.05, 0.05], keep: 1, prop: { value: 1 }, detail() {},
    fade: { get value() { return shown; }, set value(v) { shown = v; for (const p of all) p.look(v); } },
    shade(x, y, z, yaw, lift, k) { under.position.set(x, y, z); under.rotation.y = yaw; under.look(0.62 * k * Math.exp(-Math.max(0, lift) / 0.03)); },
  };
}
