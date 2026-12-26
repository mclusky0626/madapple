/* =====================================================================
   iPad의 윤곽 너머로 뜨는 해.

     const sun = new Sun(kin.cut);
     stage.scene.add(sun.behind, sun.front);
     sun.size(w, h);                              캔버스의 크기 (픽셀)
     sun.set({ x, y, light, limb, warm });        무대에서의 자리 (0 – 1, 왼쪽 아래가 0), 해의 세기, 가장자리에 번지는 공기의 빛, 노을빛
     sun.draw(gl, cam);                           본 장면을 그리기 직전에

   먼저 iPad의 윤곽만 작은 그림에 찍고, 그것을 차례로 줄인 그림에서 '가장자리까지의 거리'를 읽습니다.
   가까운 데는 희고 멀어질수록 파랗게 번지게 하면, 우주에서 본 지구의 대기처럼 얇은 선이 윤곽을 감쌉니다.
   해에서 뻗는 빛살은 픽셀마다 해 쪽으로 되짚어 가며 윤곽에 막히지 않은 빛을 더한 것입니다.
   ===================================================================== */
import { T } from './stage.js';

const flat = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }';
const quad = (m) => { const q = new T.Mesh(new T.PlaneGeometry(2, 2), m); q.frustumCulled = false; return q; };
const COMMON = /* glsl */`
  varying vec2 vUv; uniform sampler2D uCut, uGlow, uRays; uniform vec2 uAt, uPx; uniform float uAsp, uLight, uLimb, uWarm, uWhite, uLow;
  float cut(vec2 p, float l) { vec2 o = uPx * exp2(l) * .5; return (textureLod(uCut, p + o, l).r + textureLod(uCut, p - o, l).r + textureLod(uCut, p + vec2(o.x, -o.y), l).r + textureLod(uCut, p + vec2(-o.x, o.y), l).r) * .25; }
  float far(vec2 p) { return length((p - uAt) * vec2(uAsp, 1.)); }
  float grain(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
  vec3 tone(vec3 c) { return pow(1. - exp(-max(c, 0.)), vec3(1. / 2.2)); }`;

export class Sun {
  constructor(cut) {
    this.cut = cut;
    const rt = (more) => new T.WebGLRenderTarget(4, 4, { depthBuffer: false, minFilter: T.LinearFilter, magFilter: T.LinearFilter, ...more });
    this.mask = rt({ samples: 4, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter });
    this.glow = rt({ type: T.HalfFloatType });
    this.rays = rt({ type: T.HalfFloatType });
    this.u = { uCut: { value: this.mask.texture }, uGlow: { value: this.glow.texture }, uRays: { value: this.rays.texture }, uAt: { value: new T.Vector2(0.5, 0.5) }, uPx: { value: new T.Vector2(1, 1) }, uAsp: { value: 1 }, uLight: { value: 0 }, uLimb: { value: 0 }, uWarm: { value: 0 }, uWhite: { value: 0 }, uLow: { value: 0 } };
    this.eye = new T.PerspectiveCamera();
    const pass = (body) => new T.Scene().add(quad(new T.ShaderMaterial({ uniforms: this.u, depthTest: false, depthWrite: false, blending: T.NoBlending, vertexShader: flat, fragmentShader: `${COMMON} void main() { ${body} }` })));
    this.limb = pass(`
      float d = far(vUv), a = cut(vUv, 1.), b = cut(vUv, 2.4), c = cut(vUv, 3.8), e = cut(vUv, 5.2), f = cut(vUv, 6.4);
      vec2 k = uPx * 5., n = vec2(cut(vUv - vec2(k.x, 0.), 2.4) - cut(vUv + vec2(k.x, 0.), 2.4), cut(vUv - vec2(0., k.y), 2.4) - cut(vUv + vec2(0., k.y), 2.4));
      float up = mix(.3, 1., smoothstep(-.5, .5, n.y / max(length(n), .02)));                                         // 해가 뜨는 위쪽 가장자리가 지평선입니다
      float lit = (.05 + exp(-d * 2.3) * 1.15) * up + exp(-d * 9.) * 3.;
      float dusk = exp(-d * 3.2) * uWarm;
      vec3 s = mix(vec3(.8, .95, 1.), vec3(1., .8, .52), dusk) * (a * a * 3. + b * b * 1.6) + mix(vec3(.2, .56, 1.), vec3(1., .42, .08), dusk) * (b * .5 + c * c * 1.5) + mix(vec3(.04, .2, .95), vec3(.7, .16, .06), dusk * .7) * e * e * 1.05 + vec3(.015, .06, .45) * f * f * .8;
      s *= lit * uLimb;
      float under = smoothstep(0., .12, uAt.y - vUv.y) * uLow;                                                        // 해가 지평선에 걸린 동안 그 아래는 어둡습니다
      // 해 둘레의 넓은 빛무리. 안쪽은 노을, 바깥은 푸른 공기
      vec3 g = mix(vec3(.75, .88, 1.), vec3(1., .52, .14), uWarm) * exp(-d * 11.) * .75 + mix(vec3(.9, .95, 1.), vec3(1., .7, .36), uWarm) * .0011 / (d * d + .0016) * exp(-d * 6.5) + mix(vec3(.02, .1, .5), vec3(.16, .05, .16), uWarm * .5) * exp(-d * 3.4) * .085;
      gl_FragColor = vec4(s * (1. - under * .75) + g * uLight * (1. - under), 1.);`);
    this.shafts = pass(`
      vec2 go = uAt - vUv; float j = grain(gl_FragCoord.xy), all = 0., k = 1.;
      for (int i = 0; i < 44; i++) { vec2 p = vUv + go * (float(i) + j) / 44. * .97; float d = far(p); all += (1. - textureLod(uCut, p, 1.5).r) * exp(-d * 9.) * k; k *= .985; }
      float d = far(vUv);
      gl_FragColor = vec4(mix(vec3(.3, .55, 1.), vec3(1., .5, .18), clamp(uWarm * (.45 + exp(-d * 4.)), 0., 1.)) * all / 44. * exp(-d * 2.6) * uLight * (1. - smoothstep(0., .12, uAt.y - vUv.y) * uLow * .8), 1.);`);
    const over = (body, order) => { const q = quad(new T.ShaderMaterial({ uniforms: this.u, transparent: order > 0, depthTest: false, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneFactor, vertexShader: flat, fragmentShader: `${COMMON} void main() { ${body} }` })); q.renderOrder = order; return q; };
    // 먼저 그려 두면 iPad가 그 위를 덮습니다 (투명한 것으로 두면 맨 나중에 그려집니다)
    this.behind = over(`
      float d = far(vUv);
      vec3 c = texture2D(uGlow, vUv).rgb + mix(vec3(1.), vec3(1., .86, .66), uWarm) * smoothstep(.017, .013, d) * 9. * smoothstep(.02, .5, uLight);
      gl_FragColor = vec4(tone(c) + (grain(gl_FragCoord.xy) - .5) / 255., 0.);`, -20);
    this.front = over(`
      vec2 q = (vUv - uAt) * vec2(uAsp, 1.); float d = length(q), open = 0.;
      for (int i = 0; i < 9; i++) { float a = float(i) * 2.4, r = sqrt(float(i) / 9.) * .016; open += 1. - textureLod(uCut, uAt + vec2(cos(a) / uAsp, sin(a)) * r, 0.).r; }
      open = open / 9. * uLight; float under = 1. - smoothstep(0., .1, -q.y) * uLow * .7;
      vec3 c = texture2D(uRays, vUv).rgb * .8;
      float a = atan(q.y, q.x);
      float star = pow(abs(cos(a * 7. + .3)), 60.) * exp(-d * 9.) + pow(abs(cos(a * 7. + .3 + 1.57)), 160.) * exp(-d * 15.) * .6;   // 조리개 날이 만드는 빛갈래
      c += vec3(1., .95, .88) * star * open * under * 1.3 * smoothstep(0., .02, d);
      c += vec3(.24, .5, 1.) * exp(-abs(q.y) * 230.) * exp(-abs(q.x) * 1.9) * open * .9 + vec3(.2, .42, 1.) * exp(-abs(q.y) * 40.) * exp(-abs(q.x) * 2.6) * open * .1;
      c += mix(vec3(1.), vec3(1., .74, .42), uWarm) * exp(-d * 17.) * open * .55;
      vec2 m = (vUv - .5) * vec2(uAsp, 1.), s = (uAt - .5) * vec2(uAsp, 1.);                                                              // 렌즈 속에서 되튄 빛
      c += (vec3(.1, .5, .32) * smoothstep(.05, .035, length(m + s * .55)) + vec3(.5, .2, .1) * smoothstep(.022, .012, length(m + s * .9)) + vec3(.1, .2, .5) * smoothstep(.1, .085, length(m + s * 1.35))) * open * .035;
      gl_FragColor = vec4(max(tone(c) - .012, 0.) + (grain(gl_FragCoord.xy) - .5) / 255., 0.);`, 60);
    // 아침: 해에서 번진 흰빛이 화면을 덮습니다
    this.flood = quad(new T.ShaderMaterial({ uniforms: this.u, transparent: true, depthTest: false, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, vertexShader: flat,
      fragmentShader: `${COMMON} void main() { float a = smoothstep(0., 1., uWhite * 3.4 - far(vUv) * 1.1); gl_FragColor = vec4(vec3(245., 245., 247.) / 255. * a, a); }` }));
    this.flood.renderOrder = 70;
    this.on = 0;
  }
  size(w, h) {
    const px = (t, k) => t.setSize(Math.max(4, Math.ceil(w / k)), Math.max(4, Math.ceil(h / k)));
    px(this.mask, 2); px(this.glow, 2); px(this.rays, 4);
    this.u.uPx.value.set(2 / w, 2 / h);
    this.u.uAsp.value = w / h;
  }
  set({ x, y, light, limb, warm, low = 0, white = 0 }) {
    const { u } = this;
    u.uAt.value.set(x, y);
    u.uLight.value = light * Math.min(1, light / 0.4);                             // 갓 켜진 해는 빛갈래 없이 옅게 시작합니다
    u.uLimb.value = limb;
    u.uWarm.value = warm;
    u.uWhite.value = white;
    u.uLow.value = low;
    this.on = light + limb > 0.0005;
    this.behind.visible = this.front.visible = this.on;
    this.flood.visible = white > 0;
  }
  draw(gl, cam) {
    if (!this.on) return;
    const { toneMapping } = gl;
    gl.toneMapping = T.NoToneMapping;
    for (const [to, scene, eye] of [[this.mask, this.cut, cam], [this.glow, this.limb, this.eye], [this.rays, this.shafts, this.eye]]) { gl.setRenderTarget(to); gl.clear(); gl.render(scene, eye); }
    gl.setRenderTarget(null);
    gl.toneMapping = toneMapping;
  }
}
