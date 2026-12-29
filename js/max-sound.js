/* =====================================================================
   AirPods Max 페이지의 소리. 쉬지 않고 지나가는 열차(rush), 서고 떠나는 열차(station), 모드가 바뀔 때의 두 음(tones), 노래.

   화면의 열차는 이 소리와 같은 시계를 봅니다. 소리가 꺼져 있어도 시계는 가므로 열차는 똑같이 지나갑니다.
   녹음과 음을 만든 방법은 tools/airpods-max/의 sound.py와 tones.py에 있습니다.
   ===================================================================== */
import { asset, clamp, lerp, smooth, span } from './stage.js';
import { Score, Line, Bands } from './score.js';
import { CAR } from './max-world.js';

const METRE = 1 / 1.6;                                   // 눈높이 1.6m를 1로 셉니다

export class Platform extends Score {
  constructor() { super('airpods-max'); this.wanted = ['tones', 'rush', 'station']; }
  async load() {
    const { rush, station, train } = this.note = await (await fetch(asset('assets/airpods-max/sound.json'))).json();
    this.rush = new Line(this, { from: rush.pre, lead: rush.come, loop: rush.loop });
    this.station = new Line(this, { from: station.pre, loop: station.loop });
    this.rush.bands = new Bands(rush.bands);
    this.station.bands = new Bands(station.bands);
    this.long = train.cars * CAR;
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
     앞머리와 꼬리가 헤드폰 옆에서 얼마나 떨어져 있는지(눈높이의 배), 얼마나 빠른지(m/s)를 돌려줍니다 */
  /** 지나가는 열차 두 대. 0은 첫 번째로 지나가는 쪽 */
  passing(side) {
    const { rush } = this, { speed, passes, loop, come } = this.note.rush;
    if (!rush.live) return null;
    const t = rush.t - come, first = this.now - rush.zero < loop;       // 처음 다가올 때는 앞서 지나간 열차가 없습니다
    let p = t - passes[side].at;
    if (p > 11) p -= loop; else if (p < -5 && !first) p += loop;
    if (p < -5) return null;
    return { head: p * speed * METRE, speed };
  }
  /** 서고 떠나는 열차. 문이 열린 동안에는 헤드폰이 열차의 한가운데에 있습니다 */
  standing() {
    const { station } = this, { loop, go, speedup, stop, slow } = this.note.station;
    if (!station.live) return null;
    const { t } = station, half = this.long / 2, gone = t - go;
    if (gone > 0 && gone < 14) return { head: half + 0.5 * speedup * gone * gone * METRE, speed: speedup * gone };
    const to = (gone > 0 ? stop : stop - loop) - t, far = to > 0 ? 0.5 * slow * to * to * METRE : 0;                      // 다음에 설 때까지 남은 시간과 거리
    return far > 130 ? null : { head: half - far, speed: slow * Math.max(to, 0) };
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
