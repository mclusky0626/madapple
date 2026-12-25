/* =====================================================================
   밤의 도시를 바꿔 끼웁니다. AirPods 페이지의 도시 자리에 넣어 보는 시안들입니다.

     rain    공중에 멈춘 비 (js/rain.js). 처음에는 이것이 나옵니다
     river   강물에 비친 도시 (js/river.js)
     city    원래 있던, 핀으로 세운 도시 (js/pins.js). 이때 이 파일은 아무것도 하지 않습니다

   장면마다 카메라와 이어버드의 길, 조명을 따로 가지고 있고, 도시가 시작되는 자리(그물 속의 어둠)와
   끝나는 자리(노래의 첫 박자)는 셋이 같습니다. 고른 것은 이 브라우저에 남습니다. 주소에 ?town=rain처럼 적어도 됩니다.
   ===================================================================== */
import { breath, clamp, lerp, smooth, span, wait } from './stage.js';

const MADE = { river: () => import('./river.js').then((m) => m.River), rain: () => import('./rain.js').then((m) => m.Rain) };
const KEY = 'madapple.town';
const kept = () => { try { return localStorage.getItem(KEY); } catch (e) { return null; } };
const keep = (v) => { try { localStorage.setItem(KEY, v); } catch (e) { /* 저장을 막은 브라우저에서는 이번에만 */ } };
/** 첫 장면이 다 열릴 때까지, 또는 near가 참이 될 때까지 기다립니다 */
const later = (ms, near) => new Promise((go) => {
  const done = () => { clearTimeout(timer); removeEventListener('scroll', look); go(); };
  const look = () => near() && done();
  const timer = setTimeout(done, ms);
  addEventListener('scroll', look, { passive: true });
  look();
});

export class Towns {
  /** form: 고르는 단추들(fieldset), relayout: 길을 다시 잡는 함수 */
  constructor(stage, pods, score, form, relayout) {
    Object.assign(this, { stage, pods, score, form, relayout });
    this.made = {};           // 다 만든 장면
    this.making = {};         // 만들고 있는 장면
    this.loading = true;
    this.drawn = 0;           // 마지막으로 그린 때
    this.lit = 0;             // 그림을 다 받은 뒤 떠오르는 정도
    this.front = { t: 9, back: false };
    this.sung = false;        // 노래가 시작되었는지
    this.loud = new Float32Array(4);
    this.old = () => null;    // 원래 도시를 만드는 함수. 바닥이 맡습니다 (js/airpods.js)
    this.names = [...form.querySelectorAll('input')].map((i) => i.value);
    const want = new URLSearchParams(location.search).get('town') || kept();
    this.name = this.names.includes(want) ? want : this.names[0];      // 처음 온 사람에게는 맨 앞 단추의 도시를 보여 줍니다
    form.querySelector(`[value="${this.name}"]`).checked = true;
    form.addEventListener('change', (e) => this.pick(e.target.value));
    this.veil = Object.assign(document.createElement('div'), { className: 'veil' });
    stage.front.append(this.veil);
    document.documentElement.dataset.town = this.name;
  }
  /** 지금 켜진 시안. 원래 도시면 null */
  get alt() { return this.name === 'city' ? null : this.made[this.name] || null; }
  get hushed() { return this.name === 'city' ? 1.3 : 2.4; }        // 고요가 다 번지기까지 (초)
  /** 서둘러야 하는지: 단추를 눌러 기다리는 중이거나, 도시에 이르렀을 때 */
  get hurry() { const { at } = this; return !!this.busy || !at || (scrollY > at.T0 - 0.5 * at.H && scrollY < at.S0 + 0.6 * at.H); }

  /** 그림을 받고 셰이더까지 만들어 둡니다. 서두를 때가 아니면, 넘기고 있는 화면이 멈추지 않도록 한 화면에 조금씩만 합니다 */
  make(name) {
    if (name === 'rain') this.score.need('rain');
    if (name === 'city') return this.old();
    return (this.making[name] ||= this.build(name).catch((e) => { delete this.making[name]; throw e; }));
  }
  async build(name) {
    const { stage, stage: { gl } } = this;
    const scene = new (await MADE[name]())(stage, this.pods);
    await scene.load(this.hurry);
    scene.size(stage.canvas.width, stage.canvas.height);
    for (const t of scene.textures) { gl.initTexture(t); if (!this.hurry) await breath(); }
    // 셰이더. 그릴 곳을 정해 두고 만들어야, 나중에 그릴 때와 같은 셰이더가 됩니다
    const parts = scene.shots.flatMap(([root, eye, into]) => root.children.map((part) => [part, eye, into]));
    const compile = ([part, eye, into]) => { gl.setRenderTarget(into); const made = gl.compileAsync(part, eye); gl.setRenderTarget(null); return made; };
    const all = [];
    for (const part of parts) { all.push(compile(part)); if (!this.hurry) { await all.at(-1); await breath(); } }
    await Promise.all(all);
    // 그래픽카드는 셰이더를 처음 쓰는 순간에야 마저 다듬느라 멈춥니다. 화면이 쉴 때 구석의 몇 점에 하나씩 그려 두어, 도시가 나올 때 멈추지 않게 합니다
    for (let i = 0; i < 25 && performance.now() - this.drawn < 200 && !this.hurry; i++) await wait(100);
    while (parts.length) {
      this.fresh = parts.splice(0, this.hurry ? parts.length : 1);
      await breath();
      if (this.fresh) stage.draw();        // 넘기는 중이면 그 화면에 얹혀 벌써 그려졌습니다
    }
    scene.group.renderOrder = 5;
    stage.scene.add(scene.group);
    this.made[name] = scene;
    return scene;
  }
  /** 여는 장면을 방해하지 않도록 조금 있다가 받습니다. 도시 가까이에서 새로 고쳤으면 곧바로 */
  async start() {
    await later(2600, () => !this.at || scrollY > this.at.T0 - 2.5 * this.at.H);
    const { name } = this;
    const failed = await Promise.resolve(this.make(name)).then(() => false, (e) => e);
    this.loading = false;
    if (failed && this.name === name) { console.warn('도시를 받지 못해 원래 도시를 씁니다', name, failed); this.settle('city'); }
    this.relayout();
    this.shade();
    this.stage.wake();
  }
  /** 지금 켜진 시안의 이름을 단추와 문서에 맞춥니다 */
  settle(name) {
    if (name === 'city') this.old();
    this.name = name;
    this.form.querySelector(`[value="${name}"]`).checked = true;
    document.documentElement.dataset.town = name;
  }
  /** 바꾸는 동안, 그리고 도시에 이르렀는데 아직 받는 중이면 검은 막을 내려 둡니다 */
  shade() {
    const down = !!this.busy || (this.loading && this.name !== 'city' && this.inside);
    if (down !== this.down) { this.down = down; this.veil.classList.toggle('is-down', down); }
  }
  /** 검은 막을 잠깐 내리고 그 뒤에서 바꿉니다 */
  async pick(name) {
    if (name === this.name || this.busy) return;
    this.busy = true;
    this.shade();
    this.form.setAttribute('aria-busy', 'true');
    await Promise.all([Promise.resolve(this.make(name)).catch((e) => console.warn('도시를 받지 못했습니다', name, e)), wait(260)]);
    const next = this.form.querySelector('input:checked').value;       // 받는 사이에 또 골랐으면 이어서
    this.lend(false);
    this.settle(name === 'city' || this.made[name] ? name : 'city');
    keep(this.name);
    this.relayout();
    this.form.removeAttribute('aria-busy');
    this.busy = false;
    this.shade();
    this.stage.wake();
    if (next !== name) { this.form.querySelector(`[value="${next}"]`).checked = true; this.pick(next); }
  }
  keys(at) { this.at = at; return this.alt ? this.alt.keys(at) : null; }
  size(w, h) { for (const k in this.made) this.made[k].size(w, h); }

  /** 도시의 소리에서 눈에 보일 것을 고릅니다: 크기, 경적이 난 자리와 나이, 구급차의 자리 */
  hear() {
    const { city, note } = this.score;
    city.bands.read(city.t, this.loud);
    const [rings, siren] = [[], [0, 0, 0]];
    note.city.events.forEach((e) => {
      const age = (city.t - e.t + 20) % 20;
      if (e.n === 'horn' && age < 3 && rings.length < 4) rings.push([e.at[0], e.at[1], age, e.g]);
      if (e.n === 'siren' && age < e.s) { const x = age / e.s; siren.splice(0, 3, lerp(e.at[0], e.to[0], x), Math.sin(age * 11) > 0 ? 1 : 0, Math.sin(Math.PI * x) ** 0.5 * (0.45 + 0.55 * Math.abs(Math.sin(age * 11)))); }
    });
    return { loud: clamp(0.5 * this.loud[0] + 0.3 * this.loud[1] + 0.3 * this.loud[2]), rings, siren };
  }
  /** 비가 내리는 도시에서는 거리의 소리를 반으로 낮추고 빗소리를 얹습니다. 소리의 빠르기는 비의 시계와 같습니다 */
  get share() { return this.name === 'rain' ? 0.5 : 1; }
  pour(s) {
    const { alt, at, score: { rain } } = this;
    const live = this.name === 'rain' && !!alt && s > at.T0 - 0.6 * at.H && s < at.S0 + 0.6 * at.H && !(this.sung && this.front.t > 1.3);
    if (live !== rain.live) { if (live) rain.play(0); else rain.stop(0.3); }
    if (!live) return;
    const rate = clamp(alt.rate < 0.9 ? alt.rate : lerp(0.68, 1, span(alt.rate, 0.9, 2.1)), 0.02, 1);      // 이어버드 곁에서 시간이 느려지면 빗소리도 낮고 무거워집니다
    rain.pace(rate);
    rain.set(0.95 * smooth(span(s, at.T0 - 0.6 * at.H, at.T0 + 0.5 * at.H)) * rate ** 0.7 * smooth(span(rate, 0.02, 0.15)) * (alt.drop > 0 ? 0 : 1), 320 * 62.5 ** Math.min(span(s, at.T0 - 0.4 * at.H, at.T0 + 0.4 * at.H), 0.12 + rate));
  }
  /** 노래가 시작되거나 되돌아갈 때, 가운데에서 바깥으로 번지며 장면을 여닫습니다 */
  turn(back, leap) { this.front = { t: leap ? 9 : 0, back }; this.sung = !back; }
  /** 시안을 화면에 올리거나 내립니다. 화면을 다 채우는 배경이므로, 그동안 이어버드는 그보다 나중에 그립니다 */
  lend(on) {
    const { alt } = this;
    if (alt && alt.group.visible !== on) { alt.group.visible = on; this.pods.root.traverse((o) => { if (o.isGroup) o.renderOrder = on ? 10 : 0; }); }
    return on;
  }
  /** 매 프레임. 시안이 화면에 있으면 true */
  frame(dt, s, { still, calm }) {
    const { alt, at, front } = this;
    front.t += dt;
    if (!at) return false;
    this.inside = s > at.cutTo - 0.2 * at.H && s < at.S0 + 0.6 * at.H && !(this.sung && front.t >= 1.3);
    this.shade();
    this.pour(s);
    if (!alt) return false;
    if (!this.lend(this.inside && s > at.cutTo + 0.4)) return false;
    this.lit = calm ? 1 : Math.min(1, this.lit + dt * 2.5);
    const t = front.t;
    const passing = t < 1.3;
    const open = passing ? 48 * ((1.5 * (t * 1.08 + 0.05)) / 1.35 - 0.1) + 900 * span(t, 0.55, 1.3) ** 3 : 0;
    const gone = passing ? (front.back ? 1 - smooth(span(t, 0.5, 1.25)) : smooth(span(t, 0.3, 1.1))) : 0;
    alt.step(calm ? 0 : dt, { ...this.hear(), s, still, calm, fade: this.lit * smooth(span(s, at.cutTo, at.T0 + 0.32 * at.H)), open: passing ? Math.max(open, 0.01) : 0, back: front.back, gone });
    return true;
  }
  /** 본 장면을 그리기 직전에 */
  render(gl, cam) {
    const { alt, fresh, stage } = this;
    this.drawn = performance.now();
    if (fresh) {
      this.fresh = null;
      for (const [part, eye, into] of fresh) {
        gl.setRenderTarget(into);
        if (!into) gl.setViewport(0, 0, 4, 4);
        gl.render(part, eye);
      }
      gl.setRenderTarget(null);
      gl.setViewport(0, 0, stage.w, stage.h);
    }
    if (alt && alt.group.visible) alt.render(gl, cam);
  }
}
