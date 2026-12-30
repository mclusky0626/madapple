/* =====================================================================
   첫 페이지에 서는 기기들의 자리와, 장면마다의 구도. 길이는 미터, 각도는 도입니다.
   장면의 차례와 머무는 길이, 이름과 글은 index.html에 있습니다.
   ===================================================================== */

/** 기기: [무리, x, z, 돌아선 각도]. 0도면 앞을 봅니다. 탑의 맨 밑에 있던 맥북 프로는 한가운데에 그대로 있고, 나머지가 그 둘레에 모입니다 */
export const PLACE = {
  pdx: ['desk', 0, -1, 0], sd: ['desk', -0.64, -0.8, 14], sdx: ['desk', 0.64, -0.8, -14], imac: ['desk', -1.1, -0.42, 24], pro: ['desk', 1.12, -0.42, -34],
  macstudio: ['note', 0.7, 0.1, -12], macmini: ['note', 0.93, 0.2, -18],
  mba15: ['note', -0.77, 0.06, 13], neo: ['note', -0.37, 0.03, 6], mbp: ['note', 0, 0, 0], mba13: ['note', 0.36, 0.03, -6],
  ipadpro: ['ipad', -0.8, 0.78, 16], ipadair: ['ipad', -0.42, 0.84, 8], ipad: ['ipad', -0.09, 0.8, 5], mini: ['ipad', 0.11, 0.86, -3],
  // 18 Pro 네 대는 뒷모습으로 겹쳐 서고, 에어는 옆날을, 17은 화면을, 17e는 카메라 하나뿐인 뒷면을 보입니다. Duo는 반쯤 펼칩니다
  'i18-burgundy': ['iphone', 0.346, 0.8, 166], 'i18-glacier': ['iphone', 0.408, 0.845, 174], 'i18-silver': ['iphone', 0.47, 0.89, 182], 'i18-black': ['iphone', 0.532, 0.935, 190],
  air: ['iphone', 0.622, 0.93, -66], i17: ['iphone', 0.706, 0.94, -14], i17e: ['iphone', 0.805, 0.93, 164], duo: ['iphone', 0.934, 0.93, -18],
  vision: ['airpods', -0.223, 1.055, 29],
  airpods: ['airpods', -0.025, 1.13, 0], airtag: ['airpods', 0.05, 1.16, 0], max: ['airpods', 0.235, 1.1, 208],
};
/** 불이 꺼지면 등을 보이던 아이폰이 돌아서서 화면을 보입니다. 그때 돌아선 각도 */
export const FRONT = { 'i18-burgundy': 346, 'i18-glacier': 354, 'i18-silver': 362, 'i18-black': 370, air: -10, i17: -12, i17e: 344, duo: -14 };
/** 탑만 서 있을 때 물러나 있는 거리 [x, z]. 첫 화면의 바깥입니다. 뒷줄은 뒤에서, 가운데 줄은 옆에서, 앞줄은 앞에서 모여듭니다 */
export const AWAY = ([, x, z]) => (z < -0.3 ? [x * 1.6, -2.4] : z > 0.5 ? [x * 0.5, 0.55] : [x * 0.6 + Math.sign(x) * 0.5, 0]);

/** 장면마다 보이는 무리 */
export const SEEN = { family: 'iphone ipad note desk airpods', iphone: 'iphone', ipad: 'ipad', mac: 'note desk', desk: 'desk', airpods: 'airpods', night: 'iphone ipad note desk airpods' };

/** 구도: 보는 곳, 담을 너비와 높이, 고도와 방위, 보는 곳이 놓일 화면의 자리 (0 – 1). to에 적은 것은 떠날 때의 값입니다 */
export const SHOT = {
  family: { at: [-0.03, 0.2, -0.1], w: 2.92, h: 1.77, el: 15, az: 0, cy: 0.554 },
  iphone: { at: [0.655, 0.075, 0.9], w: 0.79, h: 0.48, el: 10, az: 10, cy: 0.6, to: { az: 2 } },
  ipad: { at: [-0.42, 0.1, 0.8], w: 1.3, h: 0.76, el: 13, az: -12, cy: 0.63, to: { az: -4 } },
  mac: { at: [-0.01, 0.2, -0.2], w: 2.86, h: 1.42, el: 11, az: 0, cy: 0.605 },
  desk: { at: [-0.72, 0.25, -0.6], w: 1.74, h: 1.06, el: 7, az: 14, cy: 0.6, to: { at: [0.72, 0.25, -0.6], az: -14 } },
  airpods: { at: [0, 0.085, 1.11], w: 0.77, h: 0.38, el: 12, az: 0, cy: 0.542 },
  night: { at: [-0.03, 0.2, -0.1], w: 2.78, h: 1.71, el: 12, az: -2, cy: 0.572, to: { az: 2 } },
};

/** 바닥에 닿는 넓이 [너비, 깊이]. 왼쪽 아래의 한마디 가까이에 서는 기기들입니다. 그 글에 닿는 창에서는 카메라가 물러납니다 (js/home.js의 room) */
export const FOOT = { vision: [0.182, 0.257], ipadpro: [0.282, 0.23], mba15: [0.341, 0.321], imac: [0.13, 0.147], sd: [0.152, 0.168], pdx: [0.181, 0.236], sdx: [0.152, 0.214], pro: [0.22, 0.45] };

/** 화면에 걸 사진. 열여섯 장이 모두 다릅니다: [그림, 가운데로 삼을 자리 x, y (0 – 1)] */
export const PHOTO = {
  ipadpro: ['home/lavender.webp', 0.5, 0.5], ipadair: ['home/salt.webp', 0.5, 0.5], ipad: ['display/jelly.webp', 0.5, 0.5], mini: ['home/peak.webp', 0.5, 0.5],
  air: ['home/clouds.webp', 0.5, 0.5], i17: ['home/dune.webp', 0.5, 0.5], i17e: ['home/glacier.webp', 0.5, 0.5], duo: ['home/tiles.webp', 0.5, 0.5],
  mba15: ['display/aurora.webp', 0.5, 0.5], neo: ['duo/balloons.webp', 0.3, 0.5], mbp: ['home/river.webp', 0.5, 0.5], mba13: ['display/lake.webp', 0.5, 0.5],
  imac: ['home/island.webp', 0.5, 0.5], sd: ['display/storm.webp', 0.5, 0.5], sdx: ['duo/cliffs.webp', 0.5, 0.5], pdx: ['display/canyon.webp', 0.5, 0.5],
};
