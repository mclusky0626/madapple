/* =====================================================================
   기기마다의 몸짓. 누르면 앞으로 나와 한 번씩 합니다. 제 페이지가 있는 기기는 몸짓을 마친 다음 선으로 누워 그 페이지로 이어집니다 (js/line.js).

     ACTS.air = { long: 초, to: (t, device, star) => ({ yaw, pitch, roll, lift, mid, shut, near, shot }), rest }
       yaw·pitch·roll   더 돌아간 각도. pitch와 roll은 mid 높이(m)를 축으로 돕니다
       lift             떠오른 높이 (m). 그늘은 rise를 따로 적으면 그 높이로 셈합니다
       wide, deep, shade  그늘을 가로와 앞뒤로 늘인 배수와 진하기
       foot             그늘이 기기의 한가운데에서 옆으로 옮겨 간 거리 (m)
       shut             덮개를 닫은 정도 (0 – 1)
       near, shot       카메라가 shot의 구도로 더 다가간 정도와 그 구도. at은 기기의 발밑에서 잰 자리입니다
       own              손으로 돌린 만큼을 기기 대신 떨어져 나온 부품이 넘겨받은 정도
       hush             뒤에 선 큰 이름을 한 자씩 지운 정도 (0 – 1)
       along, flat      도는 축을 원점에서 앞으로 옮긴 거리 (m)와 위아래로 눌린 정도
       dusk             방의 불이 꺼진 정도
       haze             위쪽 막대 뒤를 안개처럼 흐린 정도. 가까이 다가간 기기가 막대의 글자와 겹칠 때 적습니다
       ajar, fold, off·out, seat      맥북 프로의 덮개가 벌어진 각도, Duo가 접힌 정도, iPad Pro가 자판에서 떨어지고 누운 정도, AirPods가 떠오른 정도
       rest(device)     제자리로 돌아간 다음에 한 번 부릅니다
       home             제자리로 돌아가는 데 걸리는 시간 (초). 적지 않으면 0.8초입니다
       loop             끝난 모습이 첫 모습과 같은 것. 다시 누르면 되감지 않고 곧장 이어 합니다
       whole            돌아가는 동안의 모습도 스스로 셈하는 것. 적지 않으면 각도와 높이를 고르게 줄이며 돌아갑니다

   FACE는 앞으로 나왔을 때 돌아서는 각도, NEAR는 [너비의 몇 배, 높이의 몇 배를 담을지, 내려다보는 각도, 놓일 높이 (0 – 1), 넓은 창에서 물러날지 (0 또는 1. 적지 않으면 옆으로 넓은 것만)]입니다.
   ===================================================================== */
import { T, RAD, lerp, smooth, smoother, span } from './stage.js';
import { LENS, PHONE as I18 } from './fleet.js';

/** 렌즈의 높이. 이름이 반쯤 걸쳐 보이지 않게, 네모난 창에서는 이름 아래로 내려서고 넓은 창에서는 이름을 다 가립니다 */
const lens = (asp) => (asp < 1.45 ? 0.52 + 0.095 * span(asp, 0.9, 1.33) : 0.455 + 0.065 * span(asp, 1.65, 2.2));
const go = (t, a, b) => smoother(span(t, a, b));

/** iPhone Duo가 가족사진에서 접혀 있는 정도 */
export const FOLD = 0.36;
export const FACE = { i18: 158, air: 0, i17: 180, i17e: 0, duo: -18, ipadpro: -22, ipadair: -24, ipad: 0, mini: -24, mba15: -18, neo: -24, mbp: -16, mba13: -30, imac: -20, macmini: -24, macstudio: -20, sd: -58, sdx: -16, pdx: 0, pro: -34, airpods: 0, airtag: 0, vision: 12, max: 222 };
const PHONE = [2.5, 1.62, 5, 0.61];
const BOOK = [2.05, 1.85, 9, 0.57];
export const NEAR = { i18: PHONE, air: PHONE, i17: PHONE, i17e: PHONE, macmini: [2.6, 3, 16], macstudio: [2.3, 2.6, 13], mba13: BOOK, mba15: BOOK, neo: BOOK, mbp: BOOK, ipadair: BOOK, ipadpro: BOOK, airpods: [3, 3.1, 9, 0.67, 0], airtag: [2.6, 2.4, 18, 0.62, 0], vision: [1.85, 1.94, 7, .59, 0], max: [2.4, 1.6, 9, 0.59, 0], pdx: [1.9, 1.95, 6, 0.6] };

/* 부품 묶음을 한 점 p를 축으로 돌리고 옮깁니다 */
const E = new T.Euler(0, 0, 0, 'YXZ');
const P = new T.Vector3();
function swing(group, p, [pitch = 0, yaw = 0, roll = 0], [x, y, z] = [0, 0, 0]) {
  group.quaternion.setFromEuler(E.set(pitch * RAD, yaw * RAD, roll * RAD));
  group.position.copy(P.set(-p[0], -p[1], -p[2]).applyQuaternion(group.quaternion)).add(P.set(p[0] + x, p[1] + y, p[2] + z));
}
const AIR = [0, 0.137, 0.074];          // 자판에서 떨어진 iPad Air의 한가운데 (m)
const middle = ({ lo, hi }) => lo.map((v, i) => (v + hi[i]) / 2);
/** 네모를 왼쪽으로 deg만큼 굴릴 때, 모서리가 바닥에 닿은 채로 한가운데가 놓이는 높이 */
const tumble = (w, h, deg) => (h * Math.abs(Math.cos(deg * RAD)) + w * Math.abs(Math.sin(deg * RAD))) / 2;

export const ACTS = {
  /* 조리개를 f/1.48에서 f/4까지 조였다가 풉니다 */
  i18: {
    long: 2.6,
    to: (t, d, { k, touch, asp }) => {
      d.iris(lerp(1.48, 4, (go(t, 0.95, 1.5) - go(t, 1.95, 2.6)) * k));
      return { yaw: 13 * go(t, 0.1, 1.2), near: go(t, 0.1, 1.3) * (1 - smooth(touch)), shot: { at: [0, LENS.y + I18.h / 2, 0], w: 0.178, h: 0.062, el: 3, cy: lens(asp) } };
    },
  },
  /* 다 펼쳐 보였다가 접습니다. 접히면 등뼈가 왼쪽으로 가고 바깥 화면이 앞을 봅니다 */
  duo: {
    long: 2.5,
    to: (t, d, { k }) => {
      const shut = go(t, 1.25, 2.4);
      const fold = lerp(FOLD, lerp(lerp(FOLD, 0, go(t, 0.1, 1)), 1, shut), k);
      return { fold, yaw: 18 * go(t, 0.1, 1) + 74 * shut, along: 0.0415 * Math.sin(fold * 90 * RAD) * k };           // 접힌 다음에는 경첩이 아니라 기기의 한가운데를 축으로 돕니다
    },
  },
  /* 자판에서 떨어져 나와 허공에 누우면 5.1mm */
  ipadpro: { long: 2.3, home: 1.1, to: (t, d, { k }) => ({ off: go(t, 0.2, 0.9) * k, out: go(t, 0.6, 2.1) * k, own: go(t, 1.6, 2.1) }) },
  /* 덮개가 방의 조명 스위치입니다. 덮으면 불이 꺼지고 틈으로 빛이 샙니다 */
  mbp: { long: 2.3, to: (t) => ({ shut: go(t, 0.2, 1.6), dusk: go(t, 0.4, 1.7), ajar: 2.6 * smooth(span(t, 0.9, 1.7)), yaw: 16 * go(t, 0.3, 2), near: go(t, 0.7, 2.1), shot: { at: [0, 0.02, 0.05], w: 0.37, h: 0.17, el: 7, cy: 0.62 } }) },
  /* 조명을 한가운데 한 줄만 남기고 끕니다 */
  sdx: { long: 2.4, to: (t, d, { k }) => { d.view.uRows.value = 36 * (1 - smooth(span(t, 0.35, 2.2)) * k); return { yaw: 16 * go(t, 0.2, 2), dusk: go(t, 0.35, 2) }; } },
  /* 두 쪽이 떠올랐다가 돌아오고 뚜껑이 닫힙니다 */
  airpods: { long: 2.6, to: (t) => ({ seat: go(t, 0, 0.9) * (1 - go(t, 1.3, 2.5)), down: go(t, 1.3, 2.5), near: go(t, 1.3, 2.6), shot: { at: [0, 0.0237, 0], w: 0.187, h: 0.112, el: 9, cy: 0.58 } }) },
  /* 열쇠를 단 채 떠올라 로고를 보였다가, 바닥에 떨어집니다 */
  airtag: {
    long: 2.8,
    to: (t) => {
      const up = go(t, 0.1, 1.2) * (1 - span(t, 1.9, 2.35) ** 2);
      return { pitch: 30 * up, yaw: -14 * up, lift: 0.036 * up, near: go(t, 0, 1.3), shot: { at: [0.0295, 0.026, 0], w: 0.21, h: 0.125, el: 18, cy: 0.59 } };
    },
  },
  // 몸체가 들리고, 곡면을 따라 한 줄의 빛이 건너간다.
  vision: {
    long: 2.55,
    to(t) {
      const float = go(t, .1, 1.8);
      return {
        yaw: -39 * go(t, .4, 2.3), lift: .036 * float, roll: -5 * float,
        near: go(t, .47, 2.45), dusk: go(t, 1.25, 2.43), hush: span(t, 1.22, 2.08),
        shot: { at: [0, .105, .037], w: .331, h: .232, el: 3, cy: .515 },
      };
    },
  },
  /* 버튼을 누르면 방이 어두워지고, 뒤에 선 이름이 지워집니다 */
  max: {
    long: 2.9,
    to: (t, d, { k }) => {
      d.press(smooth(span(t, 1.25, 1.37)) * (1 - smooth(span(t, 1.5, 1.75))) * k);
      return { yaw: -14 * go(t, 0, 1.4), near: go(t, 0.7, 2.5), dusk: go(t, 1.36, 2.6), hush: span(t, 1.4, 2.1), shot: { at: [-0.004, 0.104, 0], w: 0.27, h: 0.24, el: 8, cy: 0.52 } };
    },
  },

  /* 옆으로 서면 5.64mm */
  air: { long: 2, to: (t) => ({ yaw: -90 * go(t, 0.35, 1.9) }) },
  /* 한 바퀴마다 다른 색. 손으로 돌려도 바뀝니다. 앞을 보는 동안 등 뒤에서 갈아입습니다 */
  i17: {
    long: 7.4, loop: true,
    to: (t, d, star) => {
      // 회전 도중 눌러도 그 각도에서 바로 눕고, 옆날에 빛이 비칠 때 라벤더로 돌아옵니다.
      if (star.lie) {
        star.wheel.w = 0;
        const n = d.clothes.length, from = d.worn ?? 0;
        d.wear(lerp(from, Math.round(from / n) * n, go(star.lie, 0.45, 0.8)));
        if (star.lie >= 0.8) d.worn = 0;
        return { yaw: star.yaw };
      }
      const yaw = 1800 * go(t, -0.6, 7.6);
      if (star.on) {
        const u = ((star.free ? 0 : yaw) + star.wheel.a) / 360;
        const i = Math.floor(u);
        d.worn = (d.first || 0) + i + smooth(span(u - i, 0.42, 0.58));
        d.wear(d.worn);
      }
      return { yaw };
    },
    rest: (d) => { d.first = Math.round(d.worn); },
  },
  /* 뒤집으면 카메라가 하나 */
  i17e: { long: 1.9, to: (t) => ({ yaw: 180 * go(t, 0.35, 1.8) }) },

  /* 자판에서 앞으로 떨어져 나와 옆으로 서면 6.1mm. 떨어진 다음에는 손을 따라 iPad만 돕니다.
     덮개보다 앞에 나와 있어야 도는 동안 모서리가 덮개에 닿지 않습니다. 돌아갈 때는 몸을 먼저 돌려 세우고 물러납니다 */
  ipadair: {
    long: 3, home: 1.1,
    to: (t, d, { k, wheel, lie }) => {
      d.pad ||= d.bundle('body', 'screen', 'glass:body', 'pencil');
      const { o, v, w, h } = d.face;
      const c = [o[0] + w / 2, o[1] + (v[1] * h) / 2, o[2] + (v[2] * h) / 2];
      const [far, face] = [smooth(span(k, 0, 0.6)), smooth(span(k, 0.45, 1))];
      const off = go(t, 0.2, 0.95) * far;                                            // 자석이 떨어지며 화면이 보는 쪽으로 물러난 정도
      const out = go(t, 0.6, 1.8) * far;                                             // 자판 위로 나와 똑바로 선 정도
      const own = go(t, 1.5, 2.1);
      const at = [0, v[2], -v[1]].map((n, i) => c[i] + 0.028 * n * off);
      const down = go(lie, 0, 0.76);                                                 // 제 페이지로 건너가며 허공에 누운 정도
      swing(d.pad, c, [(Math.atan2(v[2], -v[1]) / RAD) * out - 90 * down, (-66 * go(t, 1.5, 2.9) + wheel.a * own) * face * (1 - down)], at.map((p, i) => lerp(p, AIR[i], Math.max(out, down)) - c[i]));
      d.apart.value = smooth(off);
      d.pad.updateMatrix();
      d.plate.forEach((p, i) => p.set(c[0] + (i % 3 ? 0.1407 : -0.1407), c[1] + (i < 2 ? -1 : 1) * v[1] * 0.1075, c[2] + (i < 2 ? -1 : 1) * v[2] * 0.1075).applyMatrix4(d.pad.matrix));
      return { own };
    },
  },
  /* 눕히면 화면도 눕습니다 */
  ipad: {
    long: 2.3, whole: true,
    to: (t, d, { k }) => {
      const [w, h] = d.size;
      const roll = -90 * go(t, 0.3, 1.5) * k;
      d.spin(roll * go(t, 1.4, 2.15));
      const flat = -roll / 90;
      const [tip, turn] = [smooth(span(Math.sin(flat * Math.PI), 0, 0.6)), -roll * RAD];     // 모서리 하나로 선 정도. 그늘은 그 모서리 밑으로 모이고, 밑면이 들린 만큼 번집니다
      return { roll, mid: h / 2, lift: tumble(w, h, roll) - h / 2, rise: 0.04 * tip, wide: lerp(1, h / w, flat) * (1 - 0.5 * tip), foot: ((w * Math.cos(turn) - h * Math.sin(turn)) / 2) * 0.8 * tip };
    },
    rest: (d) => d.spin(0),
  },
  /* 펜슬이 화면 앞으로 나와 한 획을 긋고, 자석에 이끌려 찰칵 붙습니다 */
  mini: {
    long: 3.6, loop: true,
    to: (t, d, { k }) => {
      const home = 1 - span(t, 2.42, 2.7) ** 2;
      const [out, over] = [go(t, 0.25, 0.95) * home * k, go(t, 0.6, 1.5) * home * k];     // 옆으로 떨어진 다음 화면 앞으로 옵니다
      const draw = Math.sin(span(t, 1.4, 2.4) * Math.PI * 2) * over;
      d.apart.value = smooth(span(out, 0, 0.6));
      swing(d.part.pencil, middle(d.nodes.pencil), [16 * over, 0, -34 * over], [0.035 * out - 0.085 * over + 0.02 * draw, 0.012 * over, 0.012 * out + 0.034 * over]);
      const hit = Math.max(0, t - 2.7);
      return { yaw: hit ? -1.6 * Math.sin(hit * 34) * Math.exp(-hit * 7) : 0 };
    },
  },

  /* 닫으면 1.13cm. 닫힌 채로 떠올라 옆을 보입니다 */
  mba13: { long: 2.8, to: (t, { nodes }, { asp }) => { const u = go(t, 1, 2.7); return { shut: go(t, 0.25, 1.35), yaw: -60 * u, along: middle(nodes.body)[2] * u, lift: 0.1 * u, near: u, shot: { at: [0, 0.078, 0], w: 0.44, h: 0.2, el: 1.2, cy: 0.6 + 0.07 * span(asp, 1.5, 2.1) } }; } },
  /* 닫힌 채로 나와서 열리면 대각선 38.9cm */
  mba15: { long: 2, to: (t, d, { f }) => ({ shut: smooth(span(f, 0, 0.7)) * (1 - go(t, 0.35, 1.8)), yaw: 18 * go(t, 0.6, 2) }) },
  /* 닫았다 열 때마다 다른 색 */
  neo: {
    long: 7.2, loop: true,
    to: (t, d, { on }) => {
      const beat = Math.min(3.9999, t / 1.8);
      const u = beat % 1;
      if (on) { d.worn = (d.first || 0) + Math.floor(beat) + (t >= 7.2 ? 1 : smooth(span(u, 0.38, 0.5))); d.wear(d.worn); }
      return { shut: go(u, 0, 0.4) - go(u, 0.46, 0.92), yaw: 48 * go(t, 0, 7.2) };
    },
    rest: (d) => { d.first = Math.round(d.worn); },
  },
  /* 옆에서 보면 11.5mm */
  imac: { long: 2, to: (t, d, { k }) => ({ yaw: -70 * go(t, 0.3, 1.9), along: -0.015 * k }) },
  /* 뒤집으면 전원 버튼. 바닥의 왼쪽 뒤 모서리에 있습니다. 반 바퀴 돌며 뒤집혀 바닥에 새긴 이름이 바로 읽힙니다. 바닥은 검어서, 뒤집는 동안 빛을 더합니다 */
  macmini: {
    long: 2.6,
    to: (t, d, { k, asp }) => {
      const u = go(t, 0.3, 1.7);
      d.gain.value = lerp(0.78, 1.7, u * k);
      return { pitch: 78 * u, yaw: 204 * u, lift: 0.056 * smooth(span(t, 0.15, 1.2)), mid: 0.0249, deep: lerp(1, 0.5, u), hush: asp > 1.1 ? span(t, 0.5, 1.1) : 0, near: go(t, 0.8, 2.6), shot: { at: [-0.004, 0.066, 0.015], w: 0.25, h: 0.185, el: 5, cy: 0.52 } };
    },
  },
  /* 뒤로 돌리면 꽂을 곳이 아홉 */
  macstudio: { long: 2, to: (t) => ({ yaw: 180 * go(t, 0.3, 1.9) }) },
  /* 들면 25도, 숙이면 5도 */
  sd: { long: 3.9, loop: true, to: (t, d, { k }) => { swing(d.body, [0, 0.212, -0.002], [(-25 * (go(t, 0.3, 1.5) - go(t, 1.7, 3)) + 5 * (go(t, 1.7, 3) - go(t, 3.1, 3.8))) * k]); return {}; } },
  /* 돌리면 세로로 섭니다 */
  pdx: {
    long: 2.6,
    to: (t, d, { k }) => {
      const roll = 90 * go(t, 0.3, 1.8) * k;
      swing(d.body, [0, 0.3854, 0.06], [0, 0, roll], [0, Math.max(0, tumble(0.72, 0.4106, roll) + 0.014 - 0.3854), 0]);    // 모서리가 바닥에 닿지 않게 스탠드를 올렸다가 내립니다
      d.spin(roll * go(t, 1.6, 2.4));
      return {};
    },
  },
  /* 가까이 보면 반구가 맞물려 있습니다. 손으로 돌리기 시작하면 다시 물러나 통째로 보입니다 */
  pro: {
    long: 5.6,
    to: (t, d, star) => {
      const yaw = -11 * go(t, 1.4, 5.6);                                                  // 왼쪽 옆판의 로고가 비스듬히 늘어져 보이지 않는 쪽으로 돕니다
      const a = (FACE.pro + (star.free ? 0 : yaw) + star.wheel.a) * RAD;
      const [x, z] = [-0.093, 0.225];                                                    // 앞판 격자의 왼쪽 끝. 카메라는 이 끝을 화면의 3분의 1쯤에 둡니다. 그 왼쪽에 글이 섭니다
      const near = go(t, 0.3, 2.6) * (1 - smooth(star.touch));
      return { yaw, near, haze: near, hush: span(t, 0.5, 1.2) * (1 - smooth(star.touch)), shot: { at: [x * Math.cos(a) + z * Math.sin(a) + 0.022, 0.31, z * Math.cos(a) - x * Math.sin(a)], w: 0.15, h: 0.1, el: 5, az: -34, cy: 0.5 } };
    },
  },
};
