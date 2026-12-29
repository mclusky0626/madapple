/* =====================================================================
   AirPods 페이지의 소리. 케이스의 '탁', 도시, 노래, 부르는 목소리를 한곳에서 섞습니다.

   브라우저는 한 번 누르기 전에는 소리를 내지 못합니다. 그래서 소리와 화면이 시계를 함께 봅니다.
   소리가 꺼져 있어도 시계는 가고, 화면은 미리 재 둔 값으로 똑같이 움직입니다.
   켜는 순간 소리는 화면이 와 있는 바로 그 자리에서 이어집니다.
   ===================================================================== */
import { asset, clamp } from './stage.js';

const ABC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

/** 미리 재 둔 네 음역의 세기 (1초에 20번). 점과 점 사이를 둥글게 이어 물결이 각지지 않게 합니다 */
export class Bands {
  constructor(text) {
    this.n = text.length / 4;
    this.v = new Float32Array(text.length);
    for (let i = 0; i < text.length; i++) this.v[i] = ABC.indexOf(text[i]) / 63;
  }
  get length() { return this.n / 20; }
  /** t초의 세기 넷을 out[at…]에 적습니다. 앞뒤 밖은 고요합니다 */
  read(t, out, at = 0, gain = 1) {
    const x = t * 20;
    const i = Math.floor(x);
    const f = x - i;
    const w = [(1 - f) ** 3 / 6, (3 * f ** 3 - 6 * f * f + 4) / 6, (-3 * f ** 3 + 3 * f * f + 3 * f + 1) / 6, f ** 3 / 6];
    for (let c = 0; c < 4; c++) {
      let s = 0;
      for (let k = 0; k < 4; k++) { const j = i - 1 + k; if (j >= 0 && j < this.n) s += this.v[j * 4 + c] * w[k]; }
      out[at + c] = s * gain;
    }
  }
}

/* snap.m4a 안에서 저마다의 소리가 가장 센 때와, 그 앞뒤로 들려줄 길이 */
const SNAP = { open: [0.1, 0.012, 0.85], shut: [1.1, 0.05, 0.85], out: [2.1, 0.01, 0.4], back: [2.6, 0.02, 0.5] };

/* 줄 하나: 되풀이되는 도시, 노래 한 곡, 한 번 지나가는 목소리 */
export class Line {
  constructor(score, { loop = 0, from = 0, lead = 0 } = {}) {
    this.score = score;
    this.loop = loop;          // 되풀이하는 길이. 0이면 한 번만
    this.from = from;          // 파일에서 시작하는 자리
    this.lead = lead;          // 되풀이하기 전에 한 번만 들려주는 앞부분의 길이
    this.live = false;
    this.level = 0;
    this.cut = 20000;          // 이보다 높은 소리는 막힙니다
    this.rate = 1;
    this.buffer = null;
  }
  get t() { const t = this.score.now - this.zero, { loop, lead } = this; return !loop || t < lead ? t : lead + (((t - lead) % loop) + loop) % loop; }
  play(at = 0) { this.began = at; this.zero = this.score.now - at; this.live = true; this.hush(0.02); this.sound(); return this; }
  stop(fade = 0.25) { this.live = false; this.hush(fade); }
  hush(fade) {
    if (!this.source) return;
    const { ctx } = this.score;
    this.env.gain.cancelScheduledValues(ctx.currentTime);
    this.env.gain.setTargetAtTime(0, ctx.currentTime, fade / 3);
    this.source.stop(ctx.currentTime + fade * 2);
    this.source = null;
  }
  /** 시계가 와 있는 자리부터 소리를 냅니다 */
  sound() {
    const { ctx, on, bus } = this.score;
    if (!on || !this.live || !this.buffer || this.source) return;
    if (!this.out) {
      this.out = ctx.createGain();
      this.out.gain.value = this.level;
      this.wall = ctx.createBiquadFilter();
      this.wall.type = 'lowpass';
      this.wall.Q.value = 0.4;
      this.wall.frequency.value = this.cut;
      this.wall.connect(this.out).connect(bus);
    }
    const t = this.t;
    if (!this.loop && t >= this.buffer.duration - this.from) return;
    const s = ctx.createBufferSource();
    s.buffer = this.buffer;
    s.playbackRate.value = this.rate;
    if (this.loop) { s.loop = true; s.loopStart = this.from + this.lead; s.loopEnd = s.loopStart + this.loop; }
    this.env = ctx.createGain();
    this.env.gain.value = 0;
    this.env.gain.setTargetAtTime(1, ctx.currentTime, t < 0.05 ? 0.004 : 0.06);
    s.connect(this.env).connect(this.wall);
    s.start(ctx.currentTime + Math.max(0, -t), this.from + Math.max(0, t));
    this.source = s;
  }
  /** 빠르기. 느려지면 소리도 낮아집니다 */
  pace(rate) {
    if (Math.abs(rate - this.rate) < 0.004) return;
    this.rate = rate;
    if (this.source) this.source.playbackRate.setTargetAtTime(rate, this.score.ctx.currentTime, 0.03);
  }
  /** 크기와, 막히는 높이. 달라졌을 때만 전합니다 */
  set(level, cut = 20000, ease = 0.05) {
    const moved = Math.abs(level - this.level) > 0.002 || (level === 0 && this.level !== 0) || Math.abs(cut - this.cut) > 1;
    if (!moved) return;
    this.level = level;
    this.cut = cut;
    if (!this.out) return;
    this.out.gain.setTargetAtTime(level, this.score.ctx.currentTime, ease);
    this.wall.frequency.setTargetAtTime(clamp(cut, 60, 20000), this.score.ctx.currentTime, ease);
  }
}

export class Score {
  /** folder: 소리 파일이 있는 곳 (assets 밑) */
  constructor(folder = 'airpods') {
    this.folder = folder;
    this.now = 0;
    this.on = false;
    this.files = {};
    this.songs = {};
    this.city = new Line(this, { loop: 20, from: 0.25 });
    this.voice = new Line(this);
    this.rain = new Line(this, { loop: 12, from: 0.25 });
    this.wanted = ['snap', 'city', 'voice'];
    this.song = null;          // 지금 노래의 줄
    this.old = [];             // 물러나는 노래들
    this.lead = 0;
  }
  /** 때와 자리를 적은 표. 소리 파일은 켤 때 받습니다 */
  async load() {
    this.note = await (await fetch(asset(`assets/${this.folder}/sound.json`))).json();
    this.city.bands = new Bands(this.note.city.bands);
    return this.note;
  }

  /* ---------- 켜고 끄기 ---------- */
  /** 누름 안에서 불러야 합니다 */
  async enable() {
    if (this.on) return true;
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return false;
    if (!this.ctx) {
      if (navigator.audioSession) navigator.audioSession.type = 'playback'; // iPad가 무음이어도 음악 앱처럼 들립니다
      this.ctx = new Ctx({ latencyHint: 'interactive' });
      this.bus = this.ctx.createGain();
      this.bus.gain.value = 0;
      const soft = this.ctx.createDynamicsCompressor(); // 여러 소리가 겹쳐도 찢어지지 않게
      Object.entries({ threshold: -6, knee: 8, ratio: 6, attack: 0.002, release: 0.18 }).forEach(([k, v]) => { soft[k].value = v; });
      this.bus.connect(soft).connect(this.ctx.destination);
      for (const k of this.wanted) this.file(k);
    }
    await this.ctx.resume();
    if (this.ctx.state !== 'running') return false;
    this.on = true;
    this.shift = this.now - this.ctx.currentTime;
    this.bus.gain.cancelScheduledValues(this.ctx.currentTime);
    this.bus.gain.setTargetAtTime(1, this.ctx.currentTime, 0.05);
    for (const l of this.lines) l.sound();
    if (this.song) this.fetchSong(this.song.track);
    return true;
  }
  disable() {
    if (!this.on) return;
    this.on = false;
    const { ctx } = this;
    this.bus.gain.setTargetAtTime(0, ctx.currentTime, 0.04);
    for (const l of [...this.lines, ...this.old]) l.hush(0.12);
    setTimeout(() => { if (!this.on) ctx.suspend(); }, 400);
  }
  /** 비처럼, 그 장면을 고른 사람에게만 필요한 소리 */
  need(name) { if (this.wanted.includes(name)) return; this.wanted.push(name); if (this.ctx) this.file(name); }
  get lines() { return [this.city, this.voice, this.rain, this.song].filter(Boolean); }
  /** 탭을 가리면 소리도 시계도 함께 멈춥니다 */
  rest(hidden) {
    if (!this.on) return;
    if (hidden) this.ctx.suspend(); else this.ctx.resume().catch(() => {});
  }

  async decode(url) {
    const r = await fetch(url);
    if (!r.ok) throw new Error(`${r.status} ${url}`);
    const raw = await r.arrayBuffer();
    return new Promise((ok, no) => { const p = this.ctx.decodeAudioData(raw, ok, no); if (p && p.catch) p.catch(no); });
  }
  async file(name) {
    try {
      const b = this.files[name] = await this.decode(asset(`assets/${this.folder}/${name}.m4a`));
      if (name === 'snap') { // 압축을 푸는 방식에 따라 앞에 붙는 짧은 침묵이 다릅니다. 첫 '탁'의 자리로 그 차이를 잽니다
        const d = b.getChannelData(0);
        let [best, at] = [0, 0];
        for (let i = 0; i < b.sampleRate * 0.3; i++) if (Math.abs(d[i]) > best) { best = Math.abs(d[i]); at = i; }
        this.lead = at / b.sampleRate - 0.1;
      } else { this[name].buffer = b; this[name].sound(); }
    } catch (e) { console.warn('소리를 받지 못했습니다', name, e); }
  }

  /* ---------- 노래 ---------- */
  /** 노래를 바꿉니다. 앞의 노래는 스며 나갑니다. null이면 멈춥니다. at은 새 노래가 시작하는 자리 */
  choose(track, fade = 0.5, at = 0) {
    if ((this.song && this.song.track) === (track || undefined)) return;
    if (this.song) { this.song.stop(fade); this.old = [...this.old.slice(-2), this.song]; this.song = null; }
    if (!track) return;
    const l = this.song = new Line(this, { loop: 0 });
    l.track = track;
    l.bands = this.songs[track] && this.songs[track].bands;
    l.buffer = this.songs[track] && this.songs[track].buffer;
    l.level = 1;
    l.play(at);
    if (this.on) this.fetchSong(track);
  }
  bands(track, text) { (this.songs[track] = this.songs[track] || {}).bands = new Bands(text); if (this.song && this.song.track === track) this.song.bands = this.songs[track].bands; }
  async fetchSong(track) {
    const s = this.songs[track] = this.songs[track] || {};
    if (s.buffer || s.busy || !this.ctx) return;
    s.busy = true;
    try { s.buffer = await this.decode(Kit.audio(track)); } catch (e) { s.busy = false; return; } // 막힌 곳에서는 소리 없이 이어 갑니다
    if (this.song && this.song.track === track) { this.song.buffer = s.buffer; this.song.sound(); }
  }

  /* ---------- 탁 ---------- */
  /** 가장 센 순간이 after초 뒤에 오도록 냅니다 */
  snap(kind, after = 0, gain = 1, rate = 1) {
    if (!this.on || !this.files.snap) return;
    const { ctx } = this;
    const [at, before, long] = SNAP[kind];
    const early = Math.min(before, after);
    const s = ctx.createBufferSource();
    const g = ctx.createGain();
    s.buffer = this.files.snap;
    s.playbackRate.value = rate;
    g.gain.value = gain;
    s.connect(g).connect(this.bus);
    s.start(ctx.currentTime + after - early, at + this.lead - Math.max(early, 0.003), long);
  }

  /* ---------- 매 프레임 ---------- */
  step(dt) {
    this.now += dt;
    if (this.on) { // 소리의 시계를 따르되, 작은 어긋남은 서서히 좁혀 화면이 떨리지 않게 합니다
      const real = this.ctx.currentTime + this.shift;
      const off = real - this.now;
      this.now += Math.abs(off) > 0.15 ? off : off * 0.12;
    }
    const l = this.song;
    if (l && l.bands && l.t > l.bands.length - 0.4) l.play(0); // 30초가 끝나면 처음부터
  }
}
