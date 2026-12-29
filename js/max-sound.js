/* =====================================================================
   AirPods Max 페이지의 소리. 쉬지 않고 지나가는 열차(rush), 서고 떠나는 열차(station), 모드가 바뀔 때의 두 음(tones), 노래.

   화면의 열차는 이 소리와 같은 시계를 봅니다. 소리가 꺼져 있어도 시계는 가므로 열차는 똑같이 지나갑니다.
   녹음과 음을 만든 방법은 tools/airpods-max/의 sound.py와 tones.py에 있습니다.
   ===================================================================== */
import { asset, clamp, lerp, smooth, span } from './stage.js';
import { Score, Line, Bands } from './score.js';

const UNIT = 30.51;                                      // 두 량을 이은 한 대의 길이 (m)
const HERE = 7.2;                                        // 서 있을 때 두 량의 이음매가 놓이는 자리 (m)

export class Platform extends Score {
  constructor() { super('airpods-max'); this.wanted = ['tones', 'rush', 'station']; }
  async load() {
    const { rush, station } = this.note = await (await fetch(asset('assets/airpods-max/sound.json'))).json();
    this.rush = new Line(this, { from: rush.pre, lead: rush.come, loop: rush.loop });
    this.station = new Line(this, { from: station.pre, loop: station.loop });
    this.rush.bands = new Bands(rush.bands);
    this.station.bands = new Bands(station.bands);
    return this.note;
  }
  get lines() { return [this.rush, this.station, this.song].filter(Boolean); }
  async file(name) {
    if (name !== 'tones') return super.file(name);
    try {
      const b = this.files.tones = await this.decode(asset('assets/airpods-max/tones.m4a'));
      // 압축을 푸는 방식에 따라 앞에 붙는 짧은 침묵이 다릅니다. 첫 음이 솟는 자리로 그 차이를 잽니다
      const d = b.getChannelData(0), n = Math.floor(b.sampleRate * 0.4);
      let top = 0, at = 0;
      for (let i = 0; i < n; i++) top = Math.max(top, Math.abs(d[i]));
      while (at < n && Math.abs(d[at]) < top * 0.2) at++;
      this.lead = at / b.sampleRate - this.note.tones.quiet - 0.003;
    } catch (e) { console.warn('소리를 받지 못했습니다', name, e); }
  }
  /** 모드가 바뀔 때의 음. quiet 노이즈 캔슬링, open 주변음 허용. 바깥 소리와 달리 귀 바로 곁에서 들립니다 */
  tone(kind, after = 0, gain = 0.62) {
    if (!this.on || !this.files.tones) return;
    const { ctx } = this, s = ctx.createBufferSource(), g = ctx.createGain();
    s.buffer = this.files.tones;
    g.gain.value = gain;
    s.connect(g).connect(this.bus);
    s.start(ctx.currentTime + after, Math.max(0, this.note.tones[kind] + this.lead - 0.012), kind === 'quiet' ? 0.62 : 0.8);
  }

  /* ---------- 열차 ----------
     선로는 하나입니다. near와 far는 헤드폰 옆에서 선로를 따라 잰 열차의 두 끝(m, 저편이 +), way는 나아가는 쪽(1 저편으로, -1 이쪽으로),
     speed는 빠르기(m/s), open은 문이 열린 정도입니다. 선로가 비어 있으면 null */
  /** 쉬지 않고 지나가는 열차. 저편에서 와서 헤드폰 곁을 지나 뒤로 사라집니다 */
  passing() {
    const { rush } = this, { speed, at, units, loop, come } = this.note.rush, long = units * UNIT;
    if (!rush.live) return null;
    let p = rush.t - come - at;                                        // 머리가 헤드폰 옆을 지난 지 몇 초인지
    if (p * speed > long + 1) p -= loop;                               // 꼬리까지 지나갔으면 다음 열차를 봅니다
    return { near: -p * speed, far: long - p * speed, speed, way: -1, open: 0 };
  }
  /** 서고 떠나는 열차. 이쪽에서 들어와 저편으로 떠납니다 */
  standing() {
    const { station } = this, { loop, doors, shut, go, speedup, stop, slow, units } = this.note.station;
    if (!station.live) return null;
    const { t } = station, near = HERE - UNIT / 2, far = near + units * UNIT, gone = t - go;
    let move = 0, speed = 0;
    if (gone > 0 && gone < 17.5) { move = 0.5 * speedup * gone * gone; speed = speedup * gone; } else if (gone > 0 || t < stop - loop) {
      const to = (gone > 0 ? stop : stop - loop) - t;                  // 다음 열차가 설 때까지 남은 시간
      if (far - 0.5 * slow * to * to < -4) return null;
      move = -0.5 * slow * to * to; speed = slow * to;
    }
    return { near: near + move, far: far + move, speed, way: 1, open: smooth(span(t, doors, doors + 1.7)) * (1 - smooth(span(t, shut, shut + 1.7))) };
  }

  /** 지금 바깥에서 들리는 네 음역의 세기 */
  outside(out) {
    out.fill(0);
    for (const l of [this.rush, this.station]) {
      if (!l || !l.live) continue;
      const t = l.t - l.lead;
      l.bands.read(t < 0 ? t + l.loop : t, SIP);
      const k = (t < 0 ? 0.25 + 0.75 * smooth(span(t, -1.2, 0.6)) : 1) * clamp(l.mass ?? 1);
      for (let i = 0; i < 4; i++) out[i] = Math.max(out[i], SIP[i] * k);
    }
    return out;
  }
  /** 바깥 소리의 크기. open이 0이면 노이즈 캔슬링, 1이면 다 들립니다. 닫힐 때는 높은 소리부터 사라지고, 다 닫혀도 아주 낮은 울림은 실낱같이 남습니다 */
  shut(line, level, open, ease = 0.04) {
    line.mass = level;
    line.set(level * (line === this.rush ? 0.64 : 0.8) * lerp(0.07, 1, smooth(span(open, 0, 0.92)) ** 1.35), 180 * 111 ** smooth(span(open, 0.05, 1)), ease);
  }
}
const SIP = new Float32Array(4);
