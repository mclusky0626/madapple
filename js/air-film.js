/* 화면을 벗어날 때도 같은 영상의 같은 프레임을 씁니다. 정면에서는 브라우저가 직접 재생합니다. */
import { T, texture, reduced, asset } from './stage.js';

const clock = (t) => `0:${String(Math.floor(t)).padStart(2, '0')}`;

export class Film {
  constructor(poster, cinema, light) {
    const v = this.video = cinema.querySelector('video');
    cinema.style.setProperty('--poster', `url("${v.poster}")`);
    this.still = texture(poster, false);
    this.still.flipY = true;
    this.live = new T.VideoTexture(v);
    this.light = light;
    this.active = false;
    this.first = true;
    this.manual = null;
    this.tint = [238, 140, 166];
    fetch(asset('assets/air/pop-in-2.rgb')).then(async (r) => {
      if (r.ok) this.palette = new Uint8Array(await r.arrayBuffer());
    }).catch(() => {}); // 색상표가 없어도 영상은 재생합니다
    this.toggle = cinema.querySelector('#toggle');
    this.seek = cinema.querySelector('#seek');
    this.clock = cinema.querySelector('#clock');
    this.toggle.addEventListener('click', () => {
      this.manual = v.paused;
      this.play(this.manual);
    });
    this.seek.addEventListener('input', () => {
      v.currentTime = this.seek.valueAsNumber;
      this.showTime();
    });
    v.addEventListener('loadedmetadata', () => {
      this.seek.max = v.duration;
      this.seek.disabled = false;
      this.showTime();
    });
    for (const type of ['play', 'pause']) v.addEventListener(type, () => {
      this.toggle.setAttribute('aria-label', v.paused ? '영상 재생' : '영상 일시 정지');
      this.toggle.classList.toggle('playing', !v.paused);
    });
    const failed = () => {
      cinema.querySelector('.controls').hidden = true;
      cinema.querySelector('#error').hidden = false;
    };
    v.addEventListener('error', failed);
    if (v.error) failed();
    document.addEventListener('visibilitychange', () => this.sync());
    matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change', () => this.sync());
  }

  play(on) {
    const v = this.video;
    if (!on) v.pause();
    else if (v.paused && !v.error) v.play().catch(() => {}); // 절전 모드에서는 재생 단추를 기다립니다
  }

  sync() { this.play(this.active && !document.hidden && (this.manual ?? !reduced())); }

  enter(active) {
    if (active === this.active) return;
    this.active = active;
    if (active && this.first && !this.video.error) {
      this.first = false;
      // 스크롤로 들어가면 첫 화면의 장면이 이어지고, 보기 단추로 들어가면 처음부터 봅니다.
      if (this.manual === null && !reduced()) this.video.currentTime = 5.32;
      this.video.preload = 'auto';
    }
    this.sync();
  }

  showTime() {
    const t = this.video.currentTime;
    this.seek.value = t;
    this.seek.style.setProperty('--elapsed', 100 * t / this.seek.max + '%');
    this.seek.setAttribute('aria-valuetext', `${clock(t)} / ${clock(this.seek.max)}`);
    this.clock.textContent = clock(t) + ' / ' + clock(Math.ceil(this.video.duration));
  }

  sample() {
    const v = this.video;
    if (!this.active || v.error || v.readyState < 2) return;
    const time = Math.floor(v.currentTime * 24);
    if (this.time === time) return;
    this.time = time;
    this.showTime();
    const i = Math.floor(v.currentTime * 6) * 3;
    if (!this.palette || i + 2 >= this.palette.length || this.sampled === i) return;
    this.sampled = i;
    this.tint = this.palette.subarray(i, i + 3);
    this.light.style.backgroundColor = 'rgb(' + this.tint.join(',') + ')';
  }
}
