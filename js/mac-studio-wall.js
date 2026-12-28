/* =====================================================================
   Mac Studio에서 솟아 나와 허공에 서는 영상 서른세 개 (mac-studio.html).

     const wall = new Wall();
     scene.add(wall.root);
     await wall.load();                          첫 그림을 받습니다. 영상은 play(true)를 처음 부를 때 받습니다
     wall.lay(from, spots, out, glow, h);        from  나오는 자리. spots는 영상마다 다 나왔을 때의 [왼쪽 위 모서리, 오른쪽으로, 아래로]
                                                 out   0 모두 상자 속 – 1 모두 제자리. glow는 진하기, h는 옆으로 돌아가는 거리 (m)
     wall.count(out)                             지금까지 나온 영상의 수
     wall.look()                                 영상이 다음 장으로 넘어갔으면 true

   영상은 한 파일에 가로 여섯, 세로 여섯 칸으로 모여 있습니다(tools/studio/streams.py). 틀지 못하면 첫 그림으로 남습니다.
   ===================================================================== */
import { T, picture, texture, asset, clamp, lerp, smoother, reduced } from './stage.js';

export const COUNT = 33;
const LONG = .42;                                          // 하나가 나오는 데 걸리는 몫. 나머지 동안 차례로 떠납니다
/* 가운데 것부터 나오게 섞은 차례는 부르는 쪽의 spots가 정합니다 */
const start = (i) => (i / (COUNT - 1)) * (1 - LONG);

export class Wall {
  constructor() {
    const g = this.g = new T.InstancedBufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], 3));
    g.setAttribute('uv', new T.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 1, 1], 2));
    g.setIndex([0, 2, 1, 1, 2, 3]);
    g.instanceCount = COUNT;
    this.own = Object.fromEntries([['aO', 3], ['aU', 3], ['aV', 3], ['aCell', 3]].map(([k, n]) => {
      const a = new T.InstancedBufferAttribute(new Float32Array(COUNT * n), n);
      a.setUsage(T.DynamicDrawUsage);
      g.setAttribute(k, a);
      return [k, a];
    }));
    this.u = { uMap: { value: null }, uShow: { value: 0 } };
    this.root = new T.Mesh(g, new T.ShaderMaterial({
      uniforms: this.u, transparent: true, premultipliedAlpha: true, depthWrite: false, side: T.DoubleSide,
      vertexShader: `
        attribute vec3 aO, aU, aV, aCell; varying vec2 vP; varying vec3 vCell;
        void main() { vP = uv; vCell = aCell; gl_Position = projectionMatrix * viewMatrix * vec4(aO + aU * uv.x + aV * uv.y, 1.); }`,
      fragmentShader: `
        varying vec2 vP; varying vec3 vCell; uniform sampler2D uMap; uniform float uShow;
        void main() {
          vec2 size = vec2(16. / 9., 1.), q = abs(vP - .5) * size - size * .5 + .055;
          float edge = length(max(q, 0.)) + min(max(q.x, q.y), 0.) - .055, w = fwidth(edge);
          vec2 at = (vCell.xy + clamp(vP, .004, .996)) / 6.;
          vec3 c = texture2D(uMap, vec2(at.x, 1. - at.y)).rgb;   // 영상과 첫 그림 모두 아래에서 위로 읽습니다
          c += vec3(.5, .56, 1.) * (1. - vCell.z) * .5;          // 막 나온 것은 아직 빛에 가깝습니다
          gl_FragColor = vec4(c, 1.) * (1. - smoothstep(-w, w * .3, edge)) * uShow;
        }`,
    }));
    this.root.frustumCulled = false;
    this.root.renderOrder = 5;
    this.root.visible = false;
    this.at = -1;
  }
  async load() {
    this.still = texture(await picture('assets/studio/streams.webp'), false);
    this.still.flipY = true;
    this.u.uMap.value = this.still;
  }
  play(on) {
    if (on && !this.video && !reduced()) {
      const v = this.video = document.createElement('video');
      Object.assign(v, { muted: true, loop: true, playsInline: true, preload: 'auto', src: asset('assets/studio/streams.mp4') });
      v.setAttribute('playsinline', '');
      v.setAttribute('muted', '');
      // Safari는 문서 밖의 영상을 멈춰 두기도 하므로, 보이지 않는 점 하나로 붙여 둡니다
      v.setAttribute('aria-hidden', 'true');
      v.tabIndex = -1;
      v.style.cssText = 'position:fixed;left:0;top:0;width:1px;height:1px;opacity:.01;pointer-events:none;z-index:-1';
      document.body.append(v);
      // 저절로 틀지 못했으면 첫 손길에 다시 틉니다
      addEventListener('pointerup', () => { if (this.on && v.paused) v.play().catch(() => {}); });
    }
    if (on === this.on) return;
    this.on = on;
    if (on) this.video?.play().catch(() => {}); else this.video?.pause();
  }
  look() {
    const v = this.video;
    if (!v || !this.on || v.readyState < 2) return false;
    if (v.error) { this.u.uMap.value = this.still; return false; }
    const n = Math.floor(v.currentTime * 24);
    if (n === this.at || (!this.live && v.paused)) return false;
    this.at = n;
    if (!this.live) { this.live = new T.VideoTexture(v); this.live.generateMipmaps = false; this.u.uMap.value = this.live; }
    this.live.needsUpdate = true;
    return true;
  }
  count(out) {
    let n = 0;
    for (let i = 0; i < COUNT; i++) if (out > start(i) + LONG * .3) n++;
    return n;
  }
  lay(from, spots, out, glow, h) {
    this.root.visible = out > 0 && glow > 0;
    if (!this.root.visible) return;
    this.u.uShow.value = glow;
    const { aO, aU, aV, aCell } = this.own;
    spots.forEach(([o, u, v], i) => {
      const t = clamp((out - start(i)) / LONG), k = smoother(t), size = .02 + .98 * smoother(clamp(t * 1.15));
      // 가운데의 글을 가리지 않게, 상자에서 옆으로 퍼져 나와 바깥으로 돌아 올라갑니다
      const mid = (c) => o[c] + (u[c] + v[c]) / 2;
      const x = mid('x') - from.x, side = Math.sign(x) || (i % 2 ? 1 : -1);
      const wide = side * Math.max(0, h * 1.25 - Math.abs(x)) * Math.sin(Math.PI * k), away = smoother(clamp(t * 1.5));
      const at = [from.x + x * away + wide, lerp(from.y, mid('y'), k), lerp(from.z, mid('z'), k)];
      const s = t > 0 ? size : 0;
      aU.setXYZ(i, u.x * s, u.y * s, u.z * s);
      aV.setXYZ(i, v.x * s, v.y * s, v.z * s);
      aO.setXYZ(i, at[0] - (u.x + v.x) * s / 2, at[1] - (u.y + v.y) * s / 2, at[2] - (u.z + v.z) * s / 2);
      aCell.setXYZ(i, i % 6, Math.floor(i / 6), clamp((t - .35) / .5));
    });
    for (const a of Object.values(this.own)) a.needsUpdate = true;
  }
}
