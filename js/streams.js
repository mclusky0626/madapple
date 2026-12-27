/* =====================================================================
   Pro Display XDR에 띄우는 편집 화면. 영상 여섯 줄이 한꺼번에 흐릅니다 (mac-pro.html).

     const film = await new Streams().load();
     film.map                               화면에 거는 그림
     film.draw(gl, n, t)                    n줄(2 – 6)을 t만큼 흐른 모습으로 그립니다. 달라진 것이 없으면 그리지 않습니다

   여섯 장면은 assets/macpro/streams.webp 한 장에 세 칸씩 두 줄로 담겨 있습니다(tools/macpro/streams.py).
   ===================================================================== */
import { T, picture, texture } from './stage.js';

const FRAG = `
  uniform sampler2D uSheet; uniform float uMany, uTime; varying vec2 vS;
  void main() {
    vec3 c = vec3(.0025);
    vec2 px = fwidth(vS);
    for (int i = 0; i < 6; i++) {
      float f = float(i), k = clamp(uMany - f, 0., 1.), grow = clamp((uMany - 2.) / 4., 0., 1.);
      vec2 cell = vec2(mod(f, 3.), floor(f / 3.));
      vec4 six = vec4(vec2(1., 1.) / 6. * vec2(2. * cell.x + 1., 0.) + vec2(0., .25 + .5 * cell.y), .3302, .4942);   // 가운데와 크기
      vec4 two = vec4(.2494 + .5012 * f, .5, .4971, 1.);
      vec4 r = i < 2 ? mix(two, six, grow * grow * (3. - 2. * grow)) : vec4(six.xy, six.zw * (.86 + .14 * k));
      vec2 p = (vS - r.xy) / r.zw + .5, e = px / r.zw;
      vec2 in2 = smoothstep(vec2(0.), e, p) * smoothstep(vec2(0.), e, 1. - p);
      float drift = sin(uTime * .9 + f * 2.1), zoom = .9 + .05 * sin(uTime * .6 + f);
      vec2 q = clamp((p - .5) * vec2(r.z / r.w, 1.) * zoom + .5 + vec2(.045 * drift, .02 * sin(uTime * .7 + f * 1.3)), .004, .996);
      c = mix(c, texture2D(uSheet, (cell + q) / vec2(3., 2.)).rgb, in2.x * in2.y * k);
    }
    gl_FragColor = vec4(c, 1.);
  }`;

export class Streams {
  constructor() {
    this.rt = new T.WebGLRenderTarget(1920, 1080, { depthBuffer: false, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter });
    this.map = this.rt.texture;
    this.map.colorSpace = T.SRGBColorSpace;
    this.map.anisotropy = 4;
    this.map.image = { width: 1920, height: 1080 };
    this.u = { uSheet: { value: null }, uMany: { value: 0 }, uTime: { value: 0 } };
    this.scene = new T.Scene();
    this.cam = new T.PerspectiveCamera();
    const m = new T.ShaderMaterial({ uniforms: this.u, fragmentShader: FRAG, vertexShader: 'varying vec2 vS; void main() { vS = uv; gl_Position = vec4(position.xy * 2., 0., 1.); }', depthTest: false });
    m.toneMapped = false;
    const quad = new T.Mesh(new T.PlaneGeometry(1, 1), m);
    quad.frustumCulled = false;
    this.scene.add(quad);
  }
  async load() {
    const sheet = texture(await picture('assets/macpro/streams.webp'));
    // 평면에 합칠 때는 기본 필터를 씁니다. WebKit에서 각 칸의 가장자리를 고정한 UV에
    // 이방성 필터를 적용하면 영상 일부가 검게 잘립니다. 비스듬히 보는 최종 화면에만 적용합니다.
    sheet.anisotropy = 1;
    this.u.uSheet.value = sheet;
    return this;
  }
  draw(gl, many, time) {
    if (this.key === `${many} ${time}`) return;
    this.key = `${many} ${time}`;
    this.u.uMany.value = many;
    this.u.uTime.value = time;
    const was = gl.getRenderTarget();
    gl.setRenderTarget(this.rt);
    gl.render(this.scene, this.cam);
    gl.setRenderTarget(was);
  }
}
