/* =====================================================================
   앞으로 나온 한 대. 누른 기기로 카메라가 다가가고 나머지는 바탕으로 스며듭니다.
   뒤에는 그 기기의 이름이 크게 다시 쳐지고, 왼쪽 아래에 한마디가 섭니다. 다 나오면 기기마다의 몸짓(js/acts.js)을 한 번 합니다.

     const star = new Star(letters);
     star.call('air', tag, size, place, 자리);      앞으로 부릅니다. 자리는 부른 때의 스크롤입니다
     star.again(); star.back();                     몸짓을 다시 하거나 제자리로 돌려놓습니다
     star.step(dt);
     star.over(state, blend, aim);                  장면의 상태에 앞으로 나온 만큼을 더해 돌려줍니다
     star.leave(name), star.turn(name), star.act(name, device)      기기마다의 보이는 정도, 돌아선 각도, 몸짓
     star.wheel                                     옆으로 끌어 돌린 각도와 빠르기
   ===================================================================== */
import { clamp, smooth, smoother, span } from './stage.js';
import { ACTS, FACE, NEAR } from './acts.js';

const NONE = { yaw: 0, pitch: 0, roll: 0, lift: 0, mid: 0, shut: 0, shade: 1, wide: 1, near: 0 };
const near = (a) => a - 360 * Math.round(a / 360);
const kind = (name) => name.split('-')[0];
export class Star {
  constructor(letters) {
    this.letters = letters;
    this.button = document.querySelector('.home__back');
    this.name = '';                       // 앞에 나와 있거나 돌아가고 있는 기기
    this.on = false;
    this.f = 0;                           // 나온 정도 (0 – 1)
    this.time = 0;                        // 다 나온 다음 흐른 시간. 몸짓은 이때부터 셉니다
    this.from = 0;
    this.wheel = { a: 0, w: 0, held: false };
    this.free = false;                    // 손으로 돌린 다음에는 몸짓이 기기를 돌리지 않습니다
    this.pose = NONE;
    this.k = 0;                           // 몸짓이 남아 있는 정도. 돌아갈 때 함께 풀립니다
    this.device = null;
    this.marks = [0, 0, 0];
  }
  call(name, tag, size, place, from) {
    this.end();
    Object.assign(this, { name, tag, size, place, from, on: true, f: 0, time: 0, free: false, pose: NONE });
    this.wheel.a = this.wheel.w = 0;
    this.word = this.letters.word(tag.word);
    this.button.hidden = !!tag.el.href;
  }
  again() { if (this.f < 1 || !ACTS[this.name] || this.time < ACTS[this.name].long) return; this.time = 0; this.free = false; this.wheel.a = near(this.wheel.a); }
  back(now = false) {
    if (now) this.f = 0;
    if (this.on) { this.wheel.a = near(this.wheel.a); this.wheel.w = 0; }
    this.on = false;
    this.button.hidden = true;
    if (now) this.end();
  }
  end() {
    if (!this.name) return;
    const { line } = this.tag;
    if (line) { line.style.opacity = 0; line.style.visibility = 'hidden'; }
    this.letters.type(this.word, 0);
    if (this.device) { this.k = 0; ACTS[this.name]?.to(0, this.device, this); ACTS[this.name]?.rest?.(this.device); }
    this.device = null;
    this.name = '';
  }
  step(dt, calm) {
    if (!this.name) return;
    this.f = calm ? +this.on : clamp(this.f + (this.on ? dt / 1.05 : -dt / 0.8));
    const long = ACTS[this.name]?.long || 0;
    if (this.on && this.f > 0.72) this.time = calm ? long : Math.min(this.time + dt, long);
    const { wheel } = this;
    if (wheel.held && !this.free) { this.free = true; wheel.a += this.pose.yaw; }                       // 몸짓이 돌려 둔 만큼을 손이 넘겨받습니다
    if (!wheel.held) { wheel.a += wheel.w * dt; wheel.w *= Math.exp(-dt * 1.6); if (Math.abs(wheel.w) < 0.05) wheel.w = 0; }
    this.marks = [this.f, wheel.a, this.time];
    if (!this.f && !this.on) this.end();
  }
  /** 다른 기기가 비켜 주는 정도 */
  leave(name) { return !this.name || name === this.name ? 1 : 1 - smooth(span(this.f, 0, 0.55)); }
  /** 앞으로 나오며 보는 이를 향해 돌아서는 각도 */
  turn(name) {
    if (!this.name || name !== this.name) return 0;
    return (near((FACE[kind(name)] ?? -20) - this.place[3]) + this.wheel.a) * smoother(this.f);
  }
  act(name, device) {
    const go = this.name && name === this.name && ACTS[name];
    if (!go || !device) return NONE;
    this.device = device;
    const k = this.k = this.on ? 1 : smoother(this.f);
    const pose = { ...NONE, ...go.to(this.time, device, this) };
    if (this.free) pose.yaw = 0;
    this.pose = pose;
    if (this.on) return pose;
    return { ...pose, yaw: near(pose.yaw) * k, pitch: pose.pitch * k, roll: pose.roll * k, lift: pose.lift * k, shut: pose.shut * k };
  }
  over(st, blend, aim) {
    if (!this.name) return st;
    const { f, size: [w, h, d], place: [, x, z], tag, word, pose } = this;
    const [wide = 2, tall = 1.75, el = 7, cy = 0.58] = NEAR[kind(this.name)] || [];
    const gone = 1 - span(f, 0, 0.3);
    const out = 1 - smooth(span(f, 0, 0.7));                                                        // 불 꺼진 방에서 부르면 불을 켜고 봅니다
    const less = (v) => v * gone;
    let to = aim({ at: [x, h / 2, z], w: Math.max(w, d) * wide, h: h * tall, el, az: 0, cy });
    if (pose.near) to = blend(to, aim({ el, az: 0, cy: 0.55, ...pose.shot, at: [x + pose.shot.at[0], pose.shot.at[1], z + pose.shot.at[2]] }), pose.near);
    const words = Object.fromEntries(Object.entries(st.words).map(([i, n]) => [i, +i === word ? n : n * gone]));
    words[word] = Math.max(words[word] || 0, tag.word.length * span(f, 0.4, 0.85));
    if (tag.line) { const o = span(f, 0.55, 0.9); tag.line.style.opacity = o; tag.line.style.visibility = o > 0 ? 'visible' : 'hidden'; }
    return { ...st, night: st.night * out, raise: st.raise * out, cam: blend(st.cam, to, smoother(f)), words, says: st.says.map(less), names: st.names.map(less) };
  }
}
