/* =====================================================================
   글쇠 틈에서 솟는 빛. 글쇠 밑의 불빛이 틈으로 새어 나와, 공연장에 깐 옅은 안개 속에서 커튼처럼 섭니다.

     const haze = new Haze(set);
     stage.scene.add(haze.mesh);
     haze.size(w, h);                        캔버스의 크기 (픽셀)
     haze.draw(gl, cam, on, time, slab);     본 장면을 그리기 직전에. slab은 앞을 가리는 상자의 행렬(m → 상자)과 크기의 절반입니다

   글쇠마다의 불빛과 높이를 위에서 내려다본 작은 그림 한 장(1mm에 한 칸)에 찍고, 픽셀마다 광선을 짚으며 그 그림을 높이만큼 흐리게 읽어 더합니다.
   불빛이 밝은 자리일수록 높이 솟습니다. 떠오른 글쇠에 닿은 광선은 거기서 멈추므로 글쇠 뒤에 숨은 빛은 보이지 않습니다.
   흐린 그림이라 캔버스의 절반 해상도로 그린 뒤 펼칩니다.
   ===================================================================== */
import { T } from './stage.js';
import { shared, HUE, WELL, KEY_TOP } from './tablet.js';

const TALL = 0.078;                         // 빛이 솟을 수 있는 높이 (m)
const STEPS = 34;
const [X, Z, W, D] = WELL;
const f = (v) => v.toFixed(5);
const FULL = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }';

export class Haze {
  constructor(set) {
    const grain = new Uint8Array(64 * 64 * 4).map(() => Math.random() * 256);
    const noise = new T.DataTexture(grain, 64, 64);
    noise.wrapS = noise.wrapT = T.RepeatWrapping;
    noise.magFilter = noise.minFilter = T.LinearFilter;
    noise.needsUpdate = true;
    const sheet = (o) => { const m = new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({ vertexShader: FULL, depthTest: false, depthWrite: false, ...o })); m.frustumCulled = false; return m; };
    this.low = new T.WebGLRenderTarget(W * 1000, D * 1000, { type: T.HalfFloatType, depthBuffer: false, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter });
    this.print = new T.Scene().add(sheet({
      uniforms: { uPit: { value: set.pit }, ...shared }, blending: T.NoBlending,
      fragmentShader: `uniform sampler2D uPit; uniform vec2 uKey[80]; varying vec2 vUv; ${HUE}
        void main() {
          vec4 m = texture2D(uPit, vUv) * 255.; vec2 a = uKey[int(m.r + .5)]; float cap = step(254.5, m.g);
          float g = a.y * m.g / 255. + uKey[int(m.b + .5)].y * m.a / 255.;
          gl_FragColor = vec4(hue(vec2(${f(X)}, ${f(Z)}) + vUv * vec2(${f(W)}, ${f(D)})) * g * (1. - cap), cap * max(a.x, 0.) * 100.);
        }`,
    }));
    this.u = { uLow: { value: this.low.texture }, uNoise: { value: noise }, uCam: { value: new T.Vector3() }, uOn: { value: 0 }, uT: { value: 0 }, uJ: { value: 0 }, uSlab: { value: new T.Matrix4() }, uHalf: { value: new T.Vector3() } };
    this.box = new T.Mesh(new T.BoxGeometry(W, TALL, D), new T.ShaderMaterial({
      uniforms: this.u, side: T.BackSide, depthTest: false, depthWrite: false, blending: T.NoBlending,
      vertexShader: 'varying vec3 vP; void main() { vP = (modelMatrix * vec4(position, 1.)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); }',
      fragmentShader: `
        varying vec3 vP; uniform sampler2D uLow, uNoise; uniform vec3 uCam, uHalf; uniform float uOn, uT, uJ; uniform mat4 uSlab;
        const vec3 LO = vec3(${f(X)}, ${f(KEY_TOP)}, ${f(Z)}), HI = vec3(${f(X + W)}, ${f(KEY_TOP + TALL)}, ${f(Z + D)});
        vec2 cross2(vec3 o, vec3 d, vec3 lo, vec3 hi) { vec3 a = (lo - o) / d, b = (hi - o) / d, n = min(a, b), x = max(a, b); return vec2(max(n.x, max(n.y, n.z)), min(x.x, min(x.y, x.z))); }
        void main() {
          vec3 d = normalize(vP - uCam); vec2 t = cross2(uCam, d, LO, HI); t.x = max(t.x, 0.);
          if (uHalf.x > 0.) { vec2 s = cross2((uSlab * vec4(uCam, 1.)).xyz, mat3(uSlab) * d, -uHalf, uHalf); if (s.x > 0. && s.x < s.y) t.y = min(t.y, s.x); }
          if (t.y <= t.x) discard;
          float dt = (t.y - t.x) / float(${STEPS}), j = fract(uJ + 52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))); // 프레임마다 다른 자리를 짚어, 이어 보면 고르게 섞입니다
          vec3 sum = vec3(0.);
          for (int i = 0; i < ${STEPS}; i++) {
            vec3 p = uCam + d * (t.x + (float(i) + j) * dt); float up = p.y - LO.y, z = up / ${f(TALL)};
            // 위로 갈수록 천천히 일렁입니다
            vec2 q = p.xz + z * z * .02 * vec2(sin(p.z * 48. + uT * .7 + z * 2.6), sin(p.x * 37. - uT * .55 + z * 3.1)), uv = (q - LO.xz) / (HI.xz - LO.xz);
            if (up < .009 && textureLod(uLow, uv, 0.).a * .01 > up) break;
            vec3 c = textureLod(uLow, uv, .3 + z * 4.4).rgb; float l = max(c.r, max(c.g, c.b));
            float fine = texture2D(uNoise, q * 13. + vec2(uT * .011, -uT * .008)).r * .75 + texture2D(uNoise, q * 47. - vec2(uT * .017, uT * .013)).g * .65;
            float reach = .035 + .62 * smoothstep(.04, .9, l) * fine * fine;
            // 렌즈 바로 앞의 안개는 걷어 냅니다
            sum += c * exp(-z / reach) * (.25 + 1.1 * fine) * (1. - smoothstep(.5, 1., z)) * smoothstep(.004, .075, t.x + (float(i) + j) * dt);
          }
          gl_FragColor = vec4(sum * dt * 95. * uOn, 1.);
        }`,
    }));
    this.box.position.set(X + W / 2, KEY_TOP + TALL / 2, Z + D / 2);
    this.box.frustumCulled = false;
    this.scene = new T.Scene().add(this.box);
    this.rt = new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType, depthBuffer: false });
    this.mesh = sheet({
      uniforms: { uMap: { value: this.rt.texture }, uPx: { value: new T.Vector2() } }, transparent: true, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor,
      fragmentShader: `uniform sampler2D uMap; uniform vec2 uPx; varying vec2 vUv;
        void main() {
          // 광선을 흩뜨린 무늬는 가로세로 세 칸을 고르게 섞으면 사라집니다
          vec3 c = vec3(0.);
          for (int i = -1; i < 2; i++) for (int j = -1; j < 2; j++) c += texture2D(uMap, vUv + uPx * vec2(i, j)).rgb;
          c = pow(1. - exp(-c / 9. * 1.2), vec3(1. / 2.2));
          c += (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) - .5) / 255. * step(.002, max(c.r, max(c.g, c.b)));
          gl_FragColor = vec4(max(c, 0.), max(c.r, max(c.g, c.b)) * .85);
        }`,
    });
    this.mesh.renderOrder = 41;
    this.mesh.visible = false;
  }
  size(w, h) { this.rt.setSize(Math.ceil(w / 2), Math.ceil(h / 2)); this.mesh.material.uniforms.uPx.value.set(1 / this.rt.width, 1 / this.rt.height); }
  draw(gl, cam, on, time, slab) {
    this.mesh.visible = on > 0.004;
    if (!this.mesh.visible) return;
    const { u } = this;
    u.uOn.value = on;
    u.uT.value = time;
    u.uJ.value = (u.uJ.value + 0.618034) % 1;
    u.uCam.value.copy(cam.position);
    if (slab) { u.uSlab.value.copy(slab.inverse); u.uHalf.value.copy(slab.half); } else u.uHalf.value.set(0, 0, 0);
    gl.setRenderTarget(this.low);
    gl.render(this.print, cam);
    gl.setRenderTarget(this.rt);
    gl.clear();
    gl.render(this.scene, cam);
    gl.setRenderTarget(null);
  }
}
