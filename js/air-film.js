/* 그래픽 장면에서만 iPad 유리에 비치는 무음 컷입니다. 한 번 움직인 뒤 마지막 프레임에 멈춥니다. */
import { T, asset, texture, picture, reduced } from './stage.js';

export class Film {
  constructor(light) {
    this.light = light;
    this.active = false;
    this.frame = -1;
    this.tint = [235, 143, 164];
    const v = this.video = document.createElement('video');
    v.playsInline = v.muted = v.disablePictureInPicture = true;
    // WebKit은 문서와 떨어진 video에서 프레임을 보내지 않을 수 있습니다.
    v.className = 'texture-source';
    v.setAttribute('aria-hidden', 'true');
    v.tabIndex = -1;
    document.body.append(v);
    this.live = new T.VideoTexture(v);
    document.addEventListener('visibilitychange', () => this.sync());
    matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change', () => this.sync());
  }

  load() {
    if (this.loading) return;
    this.loading = true;
    picture('assets/air/graphics.webp').then((img) => {
      this.poster = texture(img, false);
      this.poster.flipY = true;
    }).catch(() => {}); // 네트워크가 느려도 기기의 배경화면은 남습니다
    fetch(asset('assets/air/graphics.rgb')).then(async (r) => {
      if (r.ok) this.palette = new Uint8Array(await r.arrayBuffer());
    }).catch(() => {});
  }

  sync() {
    const v = this.video;
    if (!this.active || reduced() || document.hidden) v.pause();
    else if (!v.ended && !v.error) {
      if (!v.src) v.src = asset('assets/air/graphics.mp4');
      v.play().catch(() => {}); // 자동 재생 제한 시 정지 화면을 씁니다
    }
  }

  step(active) {
    const v = this.video;
    if (active !== this.active) {
      this.active = active;
      if (active && v.readyState >= 1) v.currentTime = 0;
      this.sync();
    }
    if (!active || reduced() || v.error || v.readyState < 2 || v.currentTime <= 0) {
      this.frame = this.poster ? -1 : -2;
      return this.poster;
    }
    this.frame = Math.floor(v.currentTime * 24);
    const i = 3 * Math.floor(v.currentTime * 6);
    if (this.palette && i + 2 < this.palette.length && this.sampled !== i) {
      this.sampled = i;
      this.tint = this.palette.subarray(i, i + 3);
      this.light.style.backgroundColor = 'rgb(' + this.tint.join(',') + ')';
    }
    return this.live;
  }
}
