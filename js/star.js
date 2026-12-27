/* =====================================================================
   앞으로 나온 한 대. 누른 기기로 카메라가 다가가고 나머지는 바탕으로 스며듭니다.
   뒤에는 그 기기의 이름이 크게 다시 쳐지고, 왼쪽 아래에 한마디가 섭니다. 다 나오면 기기마다의 몸짓(js/acts.js)을 한 번 합니다.

     const star = new Star(letters);
     star.call('air', tag, size, place, 자리);      앞으로 부릅니다. 자리는 부른 때의 스크롤입니다. 탑에서 부를 때는 끝에 나오는 시간(초)을 더 적습니다
     star.again(); star.back();                     몸짓을 다시 하거나 제자리로 돌려놓습니다
     star.step(dt);
     star.over(state, blend, aim, 1.6);             장면의 상태에 앞으로 나온 만큼을 더해 돌려줍니다. 끝의 수는 창의 비율입니다
     star.leave(name), star.turn(name), star.act(name, device)      기기마다의 보이는 정도, 돌아선 각도, 몸짓
     star.wheel                                     옆으로 끌어 돌린 각도와 빠르기
     star.ondone = () => …                          제 페이지가 있는 기기가 몸짓을 마치고 잠깐 선 다음에 부릅니다. 손으로 돌리면 부르지 않습니다
     star.lie                                       선으로 누운 정도 (js/line.js). 부르는 쪽에서 적습니다
   ===================================================================== */
import { clamp, lerp, smooth, smoother, span } from './stage.js';
import { ACTS, FACE, NEAR } from './acts.js';

const NONE = { yaw: 0, pitch: 0, roll: 0, lift: 0, mid: 0, shut: 0, shade: 1, wide: 1, deep: 1, near: 0, own: 0, along: 0, flat: 0 };
const near = (a) => a - 360 * Math.round(a / 360);
const kind = (name) => name.split('-')[0];
const HOLD = 0.7;                         // 몸짓을 마치고 건너가기 전에 서 있는 시간 (초)
export class Star {
  constructor(letters) {
    this.letters = letters;
    this.keys = document.querySelector('.home__keys');
    this.button = document.querySelector('.home__back');
    this.door = document.querySelector('.home__go');
    this.name = '';                       // 앞에 나와 있거나 돌아가고 있는 기기
    this.on = false;
    this.f = 0;                           // 나온 정도 (0 – 1)
    this.rise = 1.05;                     // 다 나오기까지 걸리는 시간 (초)
    this.straight = false;                // 카메라가 물러나지 않고 곧장 다가갑니다. 멀리서 오므로 몸짓은 다 온 다음에 시작합니다
    this.time = 0;                        // 다 나온 다음 흐른 시간. 몸짓은 이때부터 셉니다
    this.from = 0;
    this.wheel = { a: 0, w: 0, held: false };
    this.free = false;                    // 손으로 돌린 다음에는 몸짓이 기기를 돌리지 않습니다
    this.touch = 0;                       // 손으로 돌리기 시작한 다음 흐른 정도 (0 – 1)
    this.undo = null;                     // 몸짓을 다시 하려고 첫 모습으로 되돌리는 중: { a: 손으로 돌려 둔 각도, t }
    this.yaw = 0;                         // 몸짓이 기기를 돌려 둔 각도
    this.pose = NONE;
    this.k = 0;                           // 몸짓이 남아 있는 정도. 돌아갈 때 함께 풀립니다
    this.device = null;
    this.lie = 0;
    this.asp = 1.6;                       // 창의 비율. 넓은 창과 네모난 창에서 구도를 달리할 때 씁니다
    this.wait = 0;                        // 몸짓을 마치고 서 있은 시간
    this.auto = false;                    // 다 보이고 나면 저절로 건너갑니다
    this.marks = [0, 0, 0, 0, 0];
  }
  call(name, tag, size, place, from, rise) {
    this.end();
    Object.assign(this, { name, tag, size, place, from, rise: rise || 1.05, straight: !!rise, on: true, f: 0, time: 0, free: false, touch: 0, undo: null, yaw: 0, pose: NONE, lie: 0, wait: 0, auto: !!tag.el.href });
    this.wheel.a = this.wheel.w = 0;
    this.word = this.letters.word(tag.word);
    this.keys.hidden = false;
    this.door.hidden = !this.auto;
    if (this.auto) { this.door.href = tag.el.href; this.door.textContent = `${tag.el.textContent} 보러 가기`; this.fill(0); }
  }
  /** 몸짓을 다시 합니다. 끝난 모습에서 첫 모습으로 되감은 다음에 이어 합니다 */
  again() {
    const act = ACTS[kind(this.name)];
    if (this.f < 1 || !act || this.undo || this.time < act.long) return;
    const { wheel } = this;
    if (this.free) wheel.a -= this.yaw;                                                                 // 손이 넘겨받았던 만큼을 몸짓에 돌려줍니다
    if (act.loop) { wheel.a += this.yaw; this.time = 0; act.rest?.(this.device); }
    wheel.a = near(wheel.a);
    wheel.w = 0;
    this.free = false;
    this.undo = { a: wheel.a, t: 0 };
  }
  back(now = false) {
    if (now) this.f = 0;
    if (this.on) { this.wheel.a = near(this.wheel.a); this.wheel.w = 0; }
    this.on = this.auto = false;
    this.keys.hidden = true;
    if (now) this.end();
  }
  /** 단추에 차오르는 만큼. 다 차면 건너갑니다 */
  fill(p) { if (this._p !== p) { this._p = p; this.door.style.setProperty('--p', p.toFixed(3)); } }
  end() {
    if (!this.name) return;
    const { line } = this.tag;
    if (line) { line.style.opacity = 0; line.style.visibility = 'hidden'; }
    this.letters.type(this.word, 0);
    const act = ACTS[kind(this.name)];
    if (this.device) { this.k = 0; act?.to(0, this.device, this); act?.rest?.(this.device); }
    this.device = null;
    this.name = '';
  }
  step(dt, calm) {
    if (!this.name) return;
    const { long = 0, home = 0.8, loop } = ACTS[kind(this.name)] || {};
    const { wheel, undo } = this;
    this.f = calm ? +this.on : clamp(this.f + (this.on ? dt / this.rise : -dt / home));
    if (calm) { this.undo = null; if (this.on) this.time = long; } else if (undo && this.on) {
      undo.t = clamp(undo.t + dt / 0.8);
      if (!this.free) wheel.a = undo.a * (1 - smooth(undo.t));
      this.time = loop ? Math.min(this.time + dt, long) : long * (1 - smooth(undo.t));
      if (undo.t === 1) this.undo = null;
    } else if (this.on && this.f >= (this.straight ? 1 : 0.72)) this.time = Math.min(this.time + dt, long);
    if (wheel.held && !this.free) { this.free = true; wheel.a += this.pose.yaw; }                       // 몸짓이 돌려 둔 만큼을 손이 넘겨받습니다
    if (wheel.held) this.auto = false;
    if (this.auto && this.time >= long) { this.wait += dt; if (this.wait >= HOLD) { this.auto = false; this.ondone?.(); } }
    if (this.on && !this.door.hidden) this.fill(this.auto ? clamp((this.time + this.wait) / (long + HOLD)) : 1);
    this.touch = calm ? +this.free : clamp(this.touch + (this.free ? dt : -dt) / 0.6);
    if (!wheel.held) { wheel.a += wheel.w * dt; wheel.w *= Math.exp(-dt * 1.6); if (Math.abs(wheel.w) < 0.05) wheel.w = 0; }
    this.keys.style.setProperty('--o', span(this.f, 0.2, 0.45).toFixed(2));                             // 탑의 글이 비킨 다음에 섭니다
    this.marks = [this.f, wheel.a, this.time, this.touch, this.wait];
    if (!this.f && !this.on) this.end();
  }
  /** 다른 기기가 비켜 주는 정도 */
  leave(name) { return !this.name || name === this.name ? 1 : 1 - smooth(span(this.f, 0, 0.55)); }
  /** 앞으로 나오며 보는 이를 향해 돌아서는 각도 */
  turn(name) {
    if (!this.name || name !== this.name) return 0;
    return (near((FACE[kind(name)] ?? -20) - this.place[3]) + this.wheel.a * (1 - this.pose.own)) * smoother(this.f);
  }
  act(name, device) {
    const go = this.name && name === this.name && ACTS[kind(name)];
    if (!go || !device) return NONE;
    this.device = device;
    const k = this.k = this.on ? 1 : smoother(this.f);
    const pose = { ...NONE, ...go.to(this.time, device, this) };
    this.yaw = pose.yaw;
    if (this.free) pose.yaw = 0;
    this.pose = pose;
    if (this.on || go.whole) return pose;
    return { ...pose, wide: lerp(1, pose.wide, k), deep: lerp(1, pose.deep, k), yaw: near(pose.yaw) * k, pitch: pose.pitch * k, roll: pose.roll * k, lift: pose.lift * k, shut: pose.shut * k, ajar: (pose.ajar || 0) * k, seat: (pose.seat || 0) * k };
  }
  over(st, blend, aim, asp) {
    this.asp = asp;
    if (!this.name) return st;
    const { f, size: [w, h, d], place: [, x, z], tag, word, pose } = this;
    const [wide = 2, tall = 1.75, el = 7, cy = 0.58, step = +(w > h)] = NEAR[kind(this.name)] || [];
    const low = step * span(asp, 1.5, 2.2);                                                         // 낮고 넓은 창에서는 이름이 커지므로, 옆으로 넓은 기기는 이름이 읽힐 만큼 물러나 낮게 섭니다
    const gone = 1 - span(f, 0, 0.3);
    const out = 1 - smooth(span(f, 0, 0.7));                                                        // 불 꺼진 방에서 부르면 불을 켜고 봅니다
    const less = (v) => v * gone;
    let to = aim({ at: [x, h / 2, z], w: Math.max(w, d) * wide * (step ? Math.max(1, asp / 1.6) : 1), h: h * tall * (1 + 0.12 * low), el, az: 0, cy: cy + 0.035 * low });
    if (pose.near) to = blend(to, aim({ el, az: 0, cy: 0.55, ...pose.shot, at: [x + pose.shot.at[0], pose.shot.at[1], z + pose.shot.at[2]] }), pose.near);
    const words = Object.fromEntries(Object.entries(st.words).map(([i, n]) => [i, +i === word ? n : n * gone]));
    words[word] = Math.max(words[word] || 0, tag.word.length * span(f, 0.4, 0.85) * (1 - (pose.hush || 0)));
    if (tag.line) { const o = (this.straight ? span(f, 0.86, 1) : span(f, 0.55, 0.9)) * (1 - span(this.lie, 0, 0.2)); tag.line.style.opacity = o; tag.line.style.visibility = o > 0 ? 'visible' : 'hidden'; }
    return { ...st, dusk: (pose.dusk || 0) * (this.on ? 1 : smoother(f)), haze: (pose.haze || 0) * (this.on ? 1 : smoother(f)), night: st.night * out, raise: st.raise * out, cam: blend(st.cam, to, smoother(f), +!this.straight), words, says: st.says.map(less), names: st.names.map(less) };
  }
}
