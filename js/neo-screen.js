/* =====================================================================
   MacBook Neo 성능 페이지의 화면 (neo.html).

     const film = await new NeoScreen().load();
     film.map                               화면에 거는 그림
     film.draw(gl, { scene, colour, web, edit, soft })     달라진 것이 없으면 그리지 않습니다

   scene은 0 배경화면, 1 웹 페이지, 2 사진 편집, 3 배경 흐림, 4 무지개 튤립밭, 5 해 질 녘. 사이값이면 두 장면이 섞입니다.
   colour는 몸의 색과 짝인 배경화면(0 – 3, 사이값이면 섞입니다), 나머지는 장면마다의 진행 (0 – 1).
   사진은 모두 tools/neo/screens.py가 만듭니다.
   ===================================================================== */
import { T, picture, texture } from './stage.js';

const PICS = ['wall-0', 'wall-1', 'wall-2', 'wall-3', 'web', 'edit', 'poppy', 'poppy-soft', 'rainbow', 'dusk'];
const TILE = { web: [1200, 4200] };
const FRAG = `
  uniform sampler2D uA, uB, uWeb, uEdit, uSharp, uSoft, uRainbow, uDusk;
  uniform float uScene, uTint, uScroll, uSplit, uBlur; varying vec2 vS;
  vec3 page(vec2 p) {                                     // 긴 웹 페이지를 훑어 내립니다
    float tall = ${(TILE.web[1] / TILE.web[0]).toFixed(3)} * 1.6;
    return texture2D(uWeb, vec2(p.x, (p.y + uScroll * (tall - 1.)) / tall)).rgb;
  }
  vec3 edit(vec2 p) {                                     // 손대기 전의 밋밋한 사진이 선을 따라 살아납니다
    vec3 c = texture2D(uEdit, p).rgb;
    vec3 flat_ = mix(vec3(dot(c, vec3(.3, .59, .11))), c, .34) * .52 + .085;
    vec3 done = mix(vec3(dot(c, vec3(.3, .59, .11))), c, 1.22);
    float x = uSplit * 1.02 - .01, w = fwidth(p.x);
    vec3 o = mix(done, flat_, smoothstep(x - w, x + w, p.x));
    return mix(o, vec3(1.), smoothstep(.0016 + w, .0016, abs(p.x - x)));
  }
  vec3 bloom(vec2 p) {                                    // 먼 산부터 흐려지며 앞의 꽃만 남습니다
    return mix(texture2D(uSharp, p).rgb, texture2D(uSoft, p).rgb, smoothstep(0., .5, uBlur * 1.5 - p.y));
  }
  vec3 scene(float n, vec2 p) {
    if (n < .5) return mix(texture2D(uA, p).rgb, texture2D(uB, p).rgb, uTint);
    if (n < 1.5) return page(p);
    if (n < 2.5) return edit(p);
    if (n < 3.5) return bloom(p);
    if (n < 4.5) return texture2D(uRainbow, p).rgb;
    return texture2D(uDusk, p).rgb;
  }
  void main() {
    float a = floor(uScene), k = uScene - a;
    vec3 c = scene(a, vS);
    if (k > 0.) c = mix(c, scene(a + 1., vS), k);
    gl_FragColor = vec4(c, 1.);
  }`;

export class NeoScreen {
  constructor() {
    this.rt = new T.WebGLRenderTarget(1600, 1000, { depthBuffer: false, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter });
    this.map = this.rt.texture;
    this.map.colorSpace = T.SRGBColorSpace;
    this.map.anisotropy = 4;
    this.map.image = { width: 1600, height: 1000 };
    this.u = Object.fromEntries(['uA', 'uB', 'uWeb', 'uEdit', 'uSharp', 'uSoft', 'uRainbow', 'uDusk'].map((k) => [k, { value: null }]));
    for (const k of ['uScene', 'uTint', 'uScroll', 'uSplit', 'uBlur']) this.u[k] = { value: 0 };
    this.scene = new T.Scene();
    this.cam = new T.PerspectiveCamera();
    const m = new T.ShaderMaterial({ uniforms: this.u, fragmentShader: FRAG, vertexShader: 'varying vec2 vS; void main() { vS = uv; gl_Position = vec4(position.xy * 2., 0., 1.); }', depthTest: false });
    m.toneMapped = false;
    const quad = new T.Mesh(new T.PlaneGeometry(1, 1), m);
    quad.frustumCulled = false;
    this.scene.add(quad);
  }
  async load() {
    const maps = (await Promise.all(PICS.map((n) => picture(`assets/neo/${n}.webp`)))).map((img) => { const t = texture(img); t.anisotropy = 1; return t; });
    this.walls = maps.slice(0, 4);
    ['uWeb', 'uEdit', 'uSharp', 'uSoft', 'uRainbow', 'uDusk'].forEach((k, i) => { this.u[k].value = maps[i + 4]; });
    return this;
  }
  draw(gl, { scene = 0, colour = 0, web = 0, edit = 0, soft = 0 }) {
    const key = [scene, colour, web, edit, soft].map((v) => v.toFixed(4)).join();
    if (this.key === key) return;
    this.key = key;
    const { u, walls } = this, i = Math.floor(colour);
    u.uA.value = walls[i % 4];
    u.uB.value = walls[(i + 1) % 4];
    u.uTint.value = colour - i;
    u.uScene.value = scene;
    u.uScroll.value = web;
    u.uSplit.value = edit;
    u.uBlur.value = soft;
    const was = gl.getRenderTarget();
    gl.setRenderTarget(this.rt);
    gl.render(this.scene, this.cam);
    gl.setRenderTarget(was);
  }
}
