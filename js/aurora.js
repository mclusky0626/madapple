/* =====================================================================
   배경화면에서 솟는 빛. 사진의 밝은 자리를 읽어, 밝은 만큼 화면 위로 빛의 커튼을 세웁니다.

   화면 위에 보이지 않는 상자를 두고, 픽셀마다 광선을 마흔 번 짚으며 그 높이의 빛을 더합니다.
   흐린 그림이라 캔버스의 절반 해상도로 그린 뒤 펼칩니다.
   ===================================================================== */
import { T } from './stage.js';
import { PAD } from './tablet.js';
import { MIRRORED, UNDO } from './mirror.js';

const H = 0.15;
const FULL = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }';

export class Aurora {
  /** posts: 화면 위에 세운 상자(휴대폰)의 수. 그 뒤의 빛은 가려집니다 */
  constructor(picture, posts = 0, half = [0, 0, 0]) {
    const n = 64;
    const grain = new Uint8Array(n * n * 4);
    for (let i = 0; i < grain.length; i++) grain[i] = Math.random() * 256;
    const noise = new T.DataTexture(grain, n, n);
    noise.wrapS = noise.wrapT = T.RepeatWrapping;
    noise.magFilter = noise.minFilter = T.LinearFilter;
    noise.needsUpdate = true;
    this.u = { uPic: { value: picture }, uNoise: { value: noise }, uCam: { value: new T.Vector3() }, uOn: { value: 0 }, uT: { value: 0 }, uPost: { value: Array.from({ length: Math.max(1, posts) }, () => new T.Matrix4()) } };
    this.scene = new T.Scene();
    this.box = new T.Mesh(new T.BoxGeometry(PAD.w * 1.12, PAD.h * 1.12, H), new T.ShaderMaterial({
      uniforms: this.u, side: T.BackSide, depthTest: false, depthWrite: false, blending: T.NoBlending,
      vertexShader: 'varying vec3 vP; void main() { vP = position + vec3(0., 0., ' + (H / 2).toFixed(4) + '); gl_Position = projectionMatrix * modelViewMatrix * vec4(vP, 1.); }',
      fragmentShader: `
        varying vec3 vP; uniform sampler2D uPic, uNoise; uniform vec3 uCam; uniform float uOn, uT; uniform mat4 uPost[${Math.max(1, posts)}];
        const vec3 B = vec3(${(PAD.w * 0.56).toFixed(5)}, ${(PAD.h * 0.56).toFixed(5)}, ${H.toFixed(4)});
        void main() {
          vec3 d = normalize(vP - uCam);
          vec3 a = (vec3(-B.x, -B.y, 0.) - uCam) / d, b = (vec3(B.x, B.y, B.z) - uCam) / d;
          vec3 lo = min(a, b), hi = max(a, b);
          float t0 = max(max(lo.x, max(lo.y, lo.z)), 0.), t1 = min(hi.x, min(hi.y, hi.z));
          for (int k = 0; k < ${posts}; k++) {
            vec3 o = (uPost[k] * vec4(uCam, 1.)).xyz, r = mat3(uPost[k]) * d, m = vec3(${half.map((v) => v.toFixed(5)).join(', ')});
            vec3 p = (-m - o) / r, q = (m - o) / r, n = min(p, q), f = max(p, q);
            float s = max(n.x, max(n.y, n.z));
            if (s > 0. && s < min(f.x, min(f.y, f.z))) t1 = min(t1, s);
          }
          if (t1 <= t0) discard;
          const int N = 40;
          float dt = (t1 - t0) / float(N);
          float j = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
          vec3 sum = vec3(0.);
          for (int i = 0; i < N; i++) {
            vec3 p = uCam + d * (t0 + (float(i) + j) * dt);
            float z = p.z / B.z;
            // 위로 갈수록 천천히 흔들립니다
            vec2 q = p.xy + z * z * .026 * vec2(sin(p.y * 27. + uT * .5 + z * 2.6), sin(p.x * 21. - uT * .43 + z * 3.1));
            vec2 uv = vec2(q.x - (${PAD.x.toFixed(5)}), ${PAD.y.toFixed(5)} - q.y) / vec2(${PAD.w.toFixed(5)}, ${PAD.h.toFixed(5)});
            vec2 edge = smoothstep(vec2(-.02), vec2(.03), uv) * (1. - smoothstep(vec2(.97), vec2(1.02), uv));
            vec3 c = textureLod(uPic, uv, 1.5 + z * 3.4).rgb;
            float l = max(c.r, max(c.g, c.b));
            float sat = l - min(c.r, min(c.g, c.b));
            // 결: 가는 빛줄기와, 넓게 일렁이는 높낮이
            float fine = texture2D(uNoise, q * 15. + vec2(uT * .007, -uT * .005)).r * .7 + texture2D(uNoise, q * 52. - vec2(uT * .013, uT * .01)).g * .6;
            float wide = texture2D(uNoise, q * .95 + vec2(uT * .0042, uT * .0031)).b * .6 + texture2D(uNoise, q * 2.6 - vec2(uT * .006, -uT * .004)).r * .5;
            float reach = smoothstep(.02, .8, l) * (.05 + .62 * wide * wide * wide) * (.6 + .6 * fine);
            float tall = exp(-z / max(.012, reach * .5));
            c = mix(vec3(l), c, 1.5);
            float top = 1. - smoothstep(.35, 1., z);
            sum += max(c, 0.) * (.1 + 2.6 * sat) * l * tall * (.25 + 1.1 * fine) * edge.x * edge.y * top * smoothstep(0., .025, z);
          }
          gl_FragColor = vec4(sum * dt * 130. * uOn, 1.);
        }`,
    }));
    this.box.frustumCulled = false;
    this.box.matrixAutoUpdate = false;
    this.scene.add(this.box);
    this.rt = new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType, depthBuffer: false });
    this.low = this.rt.clone();
    this.mesh = new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({
      uniforms: { uMap: { value: this.rt.texture }, uPx: { value: new T.Vector2() }, uMirrored: MIRRORED }, vertexShader: FULL,
      fragmentShader: `uniform sampler2D uMap; uniform vec2 uPx; uniform float uMirrored; varying vec2 vUv;
        void main() {
          // 광선을 흩뜨린 무늬는 가로세로 세 칸을 고르게 섞으면 사라집니다
          vec3 c = vec3(0.);
          for (int i = -1; i < 2; i++) for (int j = -1; j < 2; j++) c += texture2D(uMap, vUv + uPx * vec2(i, j)).rgb;
          c /= 9.;
          c = 1. - exp(-c * 1.25);
          c = pow(c, vec3(1. / 2.2));
          c += (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) - .5) / 255.;
          gl_FragColor = vec4(c, max(c.r, max(c.g, c.b)) * .92);
          ${UNDO}
        }`,
      transparent: true, depthTest: false, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor,
    }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 40;
  }
  size(w, h) { this.rt.setSize(Math.ceil(w / 2), Math.ceil(h / 2)); this.low.setSize(Math.ceil(w / 5), Math.ceil(h / 5)); this.of(this.rt); }
  of(rt) { const u = this.mesh.material.uniforms; u.uMap.value = rt.texture; u.uPx.value.set(1 / rt.width, 1 / rt.height); }
  /** 본 장면을 그리기 직전에 부릅니다. rt가 this.low이면 바닥에 비칠 모습입니다 */
  render(gl, cam, matrix, stand = [], rt = this.rt) {
    this.mesh.visible = this.u.uOn.value > 0.002;
    if (!this.mesh.visible) return;
    this.box.matrix.copy(matrix);
    this.box.matrixWorld.copy(matrix);
    this.u.uCam.value.copy(cam.position).applyMatrix4(new T.Matrix4().copy(matrix).invert());
    for (let i = 0; i < stand.length; i++) this.u.uPost.value[i].copy(stand[i]).invert().multiply(matrix);
    this.of(rt);
    gl.setRenderTarget(rt);
    gl.clear();
    gl.render(this.scene, cam);
    gl.setRenderTarget(null);
  }
}
