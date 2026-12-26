/* =====================================================================
   디스플레이에 나오는 그림. 영상 세 편과, 낮의 배경화면입니다.

     const film = new Reel(await stills(), wall);
     film.set(1.4, 0);             몇 번째 영상인지 (사이의 값이면 두 편이 겹쳐 넘어갑니다), 배경화면으로 바뀐 정도
     film.play(true);              화면이 보이는 동안에만 틉니다
     film.look();                  영상이 다음 장으로 넘어갔는지 봅니다. 프레임마다 부릅니다
     film.render(gl);              새 장면이 왔거나 달라졌을 때만 다시 그립니다
     film.map                      그림. 밝기는 빛의 양으로 풀어 둡니다
     film.turn                     새 장면이 올 때마다 하나씩 늘어나는 수

   영상은 차례가 가까워져야 받아 옵니다. 받는 동안이나, 저전력 모드처럼 저절로 틀 수 없을 때는 같은 장면의 사진이 그 자리를 지킵니다.
   그림은 작아지는 그림(mipmap)까지 함께 만들어 둡니다. 가로 64, 세로 36칸짜리가 곧 조명판의 밝기입니다(js/panel.js).
   영상은 「Sol Levante」(Netflix · Production I.G, CC BY 4.0)에서 가져왔습니다(tools/display/reel.sh).
   ===================================================================== */
import { T, picture, texture, reduced } from './stage.js';

const [W, H] = [1600, 900];
export const LOD = Math.log2(W / 64);                    // 가로 64칸이 되는 단계
const NAMES = ['fire', 'star', 'hue'];
const path = (n, ext) => new URL(`../assets/display/${n}.${ext}`, import.meta.url).href;

export const stills = () => Promise.all(NAMES.map((n) => picture(`assets/display/${n}.webp`)));

export class Reel {
  constructor(pictures, wall) {
    this.turn = 0;
    this.on = false;
    this.rt = new T.WebGLRenderTarget(W, H, { type: T.HalfFloatType, depthBuffer: false, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter });
    this.map = this.rt.texture;
    this.reels = pictures.map((img, i) => ({ name: NAMES[i], still: texture(img, false), video: null, map: null }));
    this.u = { uA: { value: null }, uB: { value: null }, uFlip: { value: new T.Vector2() }, uMix: { value: 0 }, uWall: { value: wall }, uDay: { value: 0 } };
    this.eye = new T.PerspectiveCamera();
    const m = new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({
      uniforms: this.u, depthTest: false, depthWrite: false, blending: T.NoBlending,
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }',
      fragmentShader: `
        varying vec2 vUv; uniform sampler2D uA, uB, uWall; uniform vec2 uFlip; uniform float uMix, uDay;
        /** 화면에 낼 때 누르는 만큼(js/panel.js의 tone) 미리 풀어, 검정은 0으로 남고 밝은 곳은 빛이 됩니다 */
        vec3 open(vec3 c) { return -log(1. - min(c, .97)); }
        vec3 film(sampler2D t, float flip) { vec3 c = texture2D(t, vec2(vUv.x, mix(vUv.y, 1. - vUv.y, flip))).rgb; return pow(max(c - .012, 0.) / .988, vec3(2.2)); }
        void main() {
          vec3 c = vec3(0.);
          if (uDay < 1.) { c = film(uA, uFlip.x); if (uMix > 0.) c = mix(c, film(uB, uFlip.y), uMix); }
          if (uDay > 0.) c = mix(c, texture2D(uWall, vec2(vUv.x, 1. - vUv.y)).rgb, uDay);
          gl_FragColor = vec4(open(c), 1.);
        }`,
    }));
    m.frustumCulled = false;
    this.scene = new T.Scene().add(m);
    // 저절로 틀지 못했으면 첫 손길에 다시 틉니다
    addEventListener('pointerup', () => { if (this.on) for (const r of this.reels) if (r.want && r.video.paused) this.roll(r); });
    this.set(0, 0);
  }

  /** 받아 오기 시작합니다 */
  load(r) {
    if (r.video || reduced()) return;
    const v = r.video = document.createElement('video');
    Object.assign(v, { muted: true, loop: true, playsInline: true, preload: 'auto', src: path(r.name, 'mp4') });
    v.setAttribute('playsinline', '');
    v.setAttribute('muted', '');
    // Safari는 문서 밖의 영상을 멈춰 두기도 하므로, 보이지 않는 점 하나로 붙여 둡니다
    v.setAttribute('aria-hidden', 'true');
    v.tabIndex = -1;
    v.style.cssText = 'position:fixed;left:0;top:0;width:1px;height:1px;opacity:.01;pointer-events:none;z-index:-1';
    document.body.append(v);
  }
  /** 영상이 다음 장으로 넘어갔는지 봅니다 (1초에 24장) */
  look() {
    for (const r of [this.a, this.b]) {
      if (r && r.map && r.video.error) { r.map = null; this.stale = true; this.turn++; }          // 받다가 끊기면 사진으로 돌아갑니다
      if (!r || !r.video || r.video.error || r.video.readyState < 2 || (!r.map && r.video.paused)) continue;
      const n = Math.floor(r.video.currentTime * 24);
      if (r.map && n === r.at) continue;
      r.at = n;
      if (!r.map) { r.map = new T.VideoTexture(r.video); r.map.generateMipmaps = false; }
      r.map.needsUpdate = true;
      this.stale = true;
      this.turn++;
    }
  }
  roll(r) { r.video.play().catch(() => {}); }

  /** at: 0 – 2 */
  set(at, day) {
    if (this.at === at && this.day === day) return;
    this.at = at;
    this.day = day;
    this.stale = true;
    const i = Math.min(Math.floor(at), this.reels.length - 1);
    this.a = this.reels[i];
    this.b = at > i ? this.reels[i + 1] : null;
    this.u.uMix.value = at - i;
    this.u.uDay.value = day;
    this.cue();
  }
  play(on) { if (on !== this.on) { this.on = on; this.cue(); } }
  cue() {
    for (const r of this.reels) {
      const want = this.on && this.day < 1 && (r === this.a || r === this.b);
      if (want) this.load(r);
      if (!r.video || r.want === want) continue;
      r.want = want;
      if (want) this.roll(r); else r.video.pause();
    }
  }
  /** 다음 차례의 영상을 미리 받습니다 */
  ready(i) { const r = this.reels[i]; if (r && this.on) this.load(r); }

  render(gl) {
    if (!this.stale) return;
    this.stale = false;
    const { u } = this;
    const { toneMapping } = gl;
    u.uA.value = this.a.map || this.a.still;
    u.uB.value = this.b ? this.b.map || this.b.still : u.uA.value;
    u.uFlip.value.set(this.a.map ? 0 : 1, this.b && !this.b.map ? 1 : 0);
    gl.toneMapping = T.NoToneMapping;
    gl.setRenderTarget(this.rt);
    gl.render(this.scene, this.eye);
    gl.setRenderTarget(null);
    gl.toneMapping = toneMapping;
  }
}
