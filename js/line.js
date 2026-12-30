/* =====================================================================
   기기가 제 페이지로 건너갈 때 눕는 자리. 어느 기기나 옆에서 보면 가로선이 됩니다.
   카메라가 그 선을 다음 페이지가 열리는 선(css/site.css의 .seam)에 맞추고 나면, 다음 페이지가 같은 자리에서 이어집니다 (js/cross.js).

     LINE.ipadpro.at([x, y, z])          선의 한가운데가 될 자리 (m). 받는 값은 기기의 발밑입니다
     LINE.ipadpro.w                      다음 페이지의 선 전체에 맞출 너비 (m)
     LINE.ipadpro.put(out, [x, y, z], i) 선으로 누운 기기의 행렬. 제 받침 위에서 도는 기기에는 없습니다
     LINE.i18.thick                      누운 두께 (m). 다음 페이지의 선이 이보다 가늘면 그만큼 눌러 둡니다
     LINE.imac.el, yaw                   옆이 아니라 위에서 보아야 선이 되는 것. 내려다보는 각도와 돌아선 각도 (도)
     LINE.i18.part                       선 전체에서 이 기기가 차지하는 토막 [왼쪽 끝, 오른쪽 끝] (0 – 1). 선은 여기서 양옆으로 뻗습니다
     LINE.ipadpro.night                  어두운 방으로 건너갑니다
     LINE.max.flat                       눕지 않고 제자리에서 납작해집니다. at은 그때 남을 높이입니다

   이름은 js/cast.js의 이름이며, 여기 없는 기기는 제자리에서 납작해집니다.
   ===================================================================== */
import { T } from './stage.js';
import { PHONE } from './fleet.js';
import { BODY as PAD } from './tablet.js';
import { BODY as MAC } from './laptop.js';

/** 등을 바닥으로 하고 눕힙니다. 아래쪽 옆날이 앞을 봅니다 */
const lie = (out, x, y, z) => out.makeRotationX(-Math.PI / 2).setPosition(x, y, z);
const flat = (out, [x, y, z]) => out.makeTranslation(x, y, z);

/** 긴 옆날이 앞을, 뒷면이 위를 보고 카메라는 왼쪽에 놓입니다. 렌즈 돌출부만큼 치우친 본체 중심을 선에 맞춥니다. */
const side = (w, thick, offset, edge = 0) => ({
  w, thick, at: ([x, y, z]) => [x, y + w / 2, z + edge],
  put: (out, [x, y, z]) => out.set(0, -1, 0, x + w / 2, 0, 0, -1, y + w / 2 + offset, 1, 0, 0, z, 0, 0, 0, 1),
});

/** 높이 y를 가운데로 위아래를 k배로 누릅니다 */
const M = new T.Matrix4();
export const press = (m, y, k) => m.premultiply(M.makeScale(1, k, 1).setPosition(0, y * (1 - k), 0));

export const LINE = {
  /* 네 대가 나란히 누우면 다음 페이지에 누워 있는 열두 대의 한가운데 토막이 됩니다 */
  i18: { w: 12 * PHONE.w, thick: PHONE.d, part: [1 / 3, 2 / 3], at: ([x, y, z]) => [x, y + 0.075, z], put: (out, [x, y, z], i) => lie(out, x + (i - 1.5) * PHONE.w, y + 0.075, z) },
  air: side(.15664, .00564, .00284),
  i17: side(.1498, .008, .0017, .024),  // 가까운 옆날의 둥근 모서리가 시작되는 곳에서 선의 길이를 잽니다
  i17e: { w: .0724, thick: .0078, at: ([x, y, z]) => [x, y + .075, z], put: (out, [x, y, z]) => lie(out, x, y + .075, z) },
  /* 접힌 채 옆으로 눕습니다. 등뼈는 왼쪽, 위쪽 옆날이 앞을 봅니다 */
  duo: { w: 0.083, at: ([x, y, z]) => [x - 0.0019, y + 0.056, z], put: (out, [x, y, z]) => out.set(0, 0, 1, x - 0.0415, 1, 0, 0, y + 0.056, 0, 1, 0, z - 0.1188, 0, 0, 0, 1) },
  ipadpro: { w: PAD.w, at: ([x, y, z]) => [x, y - PAD.d / 2, z + PAD.h / 2 - 0.0125], put: (out, [x, y, z]) => lie(out, x, y, z) },
  ipad: { w: .2489, thick: .007, at: ([x, y, z]) => [x, y + .13, z], put: (out, [x, y, z]) => out.set(0, 1, 0, x - .12445, 0, 0, 1, y + .13, 1, 0, 0, z, 0, 0, 0, 1) },
  ipadair: { w: 0.2814, at: ([x, y, z]) => [x, y + 0.134, z + 0.1815] },
  /* 닫으면 옆모습이 그대로 다음 페이지의 선이 됩니다 */
  mba13: { w: 0.3036, at: ([x, y, z]) => [x, y + 0.0057, z + 0.1075] },
  mba15: { w: 0.3404, at: ([x, y, z]) => [x, y + 0.0058, z + 0.1185] },
  neo: { w: 0.2975, at: ([x, y, z]) => [x, y + 0.0063, z + 0.103] },
  /* 덮개와 몸통 사이의 틈 */
  mbp: { w: MAC.w * 0.975, at: ([x, y, z]) => [x, y + 0.0038 - MAC.foot, z + MAC.d / 2], put: flat, night: true },
  /* 다음 페이지에는 일곱 색이 등을 보이며 60cm마다 한 대씩 서 있습니다. 화면이 8도 누워 있어, 이만큼 내려다보면 옆날만 남습니다. 여기 있는 것은 맨 왼쪽의 파란색입니다 */
  imac: { w: 4.2, el: 82, yaw: 180, part: [0, 0.131], at: ([x, y, z], { face: { o } }) => [x + 1.8255, y + 0.46, z + 0.0076 - o[2]] },
  sdx: { w: 0.5952, at: ([x, y, z], { face: { o, v, h } }) => [x, y + o[1] + v[1] * h * (0.5 + 0.5 / 36), z + o[2]], night: true },
  /* 뚜껑과 케이스의 이음새 */
  airpods: { w: 0.062, at: ([x, y, z]) => [x, y + 0.0324, z], put: flat },
  /* 누운 AirTag와 고리, 열쇠. 원점은 AirTag의 한가운데라 선의 가운데는 그 오른쪽이고, 너비는 앞으로 나온 열쇠가 크게 보이는 만큼 넓습니다 */
  /* 옆에서 보아도 가로로 눕지 않는 것이라, 불이 꺼진 방에서 한 줄로 납작해집니다 */
  vision: { w: .27, part: [.19, .81], flat: true, at: ([x, y, z]) => [x, y + .073, z], night: true },
  max: { w: 0.42, part: [0.29, 0.71], yaw: 180, flat: true, at: ([x, y, z]) => [x, y + 0.1018, z], night: true },
  airtag: { w: 0.1085, thick: 0.008, at: ([x, y, z]) => [x + 0.0352, y + 0.004, z], put: flat },
};
