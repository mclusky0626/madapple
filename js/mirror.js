/* =====================================================================
   젖은 바닥. 불 꺼진 장면에서 기기가 놓인 바닥에 그 모습을 비춥니다.

     const wet = new Mirror({ y: -0.0081 });    y: 바닥의 높이, gain: 비치는 세기 (1)
     stage.scene.add(wet.mesh);
     wet.size(w, h);                            캔버스의 크기 (픽셀)
     wet.foot(x, z, w, d, hover);               기기가 바닥에 드리운 네모
     wet.draw(gl, cam, scene, on, swap);        본 장면을 그리기 직전에. on: 비치는 정도
                                                swap(true, eye)와 swap(false)로 비칠 것과 안 비칠 것을 바꿉니다

   카메라를 바닥 밑으로 뒤집어 같은 장면을 절반 해상도로 한 번 더 그리고, 바닥의 픽셀마다 그 그림에서 제자리를 찾아옵니다.
   비친 것이 바닥에서 멀수록 위아래로 길게 번집니다. 물기가 고르지 않아 어떤 자리는 또렷하고 어떤 자리는 흐립니다.
   ===================================================================== */
import { T } from './stage.js';

/** 비친 모습을 그리는 동안 1. 화면에 맞춰 색을 다듬어 내보내는 셰이더는 이때 빛의 양 그대로 내보내야 합니다 */
export const MIRRORED = { value: 0 };
/** 셰이더 끝에 붙입니다. 화면용 밝기를 빛의 양으로 되돌립니다 */
export const UNDO = 'if (uMirrored > .5) gl_FragColor.rgb = pow(max(gl_FragColor.rgb, 0.), vec3(2.2)) * .77;';

const X = new T.Matrix4().makeScale(-1, 1, 1);
const R = new T.Matrix4();
const [N, O, Q, C] = [new T.Vector3(), new T.Vector3(), new T.Vector4(), new T.Vector4()];

export class Mirror {
  constructor({ y, gain = 1, size = [2.6, 2.2] }) {
    this.y = y;
    this.gain = gain;
    this.eye = new T.PerspectiveCamera();
    this.eye.matrixAutoUpdate = this.eye.matrixWorldAutoUpdate = false;
    this.raw = new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType });
    this.rt = new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType, depthBuffer: false, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter });
    // 흐린 그림은 픽셀을 여럿 섞어 만들므로, 값이 튀는 픽셀이 하나만 있어도 네모난 자국이 남습니다. 섞기 전에 걸러 냅니다
    this.sift = new T.Scene().add(new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({
      uniforms: { uRaw: { value: this.raw.texture } }, depthTest: false, depthWrite: false, blending: T.NoBlending,
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }',
      fragmentShader: 'uniform sampler2D uRaw; varying vec2 vUv; float ok(float v) { return v > 0. ? min(v, 6.) : 0.; } void main() { vec3 c = texture2D(uRaw, vUv).rgb; gl_FragColor = vec4(ok(c.r), ok(c.g), ok(c.b), 1.); }',
    })));
    this.sift.children[0].frustumCulled = false;
    this.u = { uSeen: { value: this.rt.texture }, uRes: { value: new T.Vector2(1, 1) }, uOn: { value: 0 }, uHover: { value: 0 }, uFoot: { value: new T.Vector4() }, uWave: { value: new T.Vector2() }, uGlint: { value: [new T.Color(), new T.Color()] } };
    this.mesh = new T.Mesh(new T.PlaneGeometry(...size, 12, 12), new T.ShaderMaterial({
      uniforms: this.u, transparent: true, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor,
      vertexShader: 'varying vec3 vW; void main() { vW = (modelMatrix * vec4(position, 1.)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.); }',
      fragmentShader: `
        uniform sampler2D uSeen; uniform vec2 uRes; uniform float uOn, uHover; uniform vec4 uFoot; uniform vec2 uWave; uniform vec3 uGlint[2]; varying vec3 vW;
        float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x), mix(hash(i + vec2(0., 1.)), hash(i + vec2(1.)), f.x), f.y); }
        void main() {
          vec2 p = vW.xz, uv = gl_FragCoord.xy / uRes;
          uv.x = 1. - uv.x;
          vec2 off = max(abs(p - uFoot.xy) - uFoot.zw, 0.) * sign(p - uFoot.xy);
          float near = length(off), far = near + uHover, lean = 1. - abs(normalize(vW - cameraPosition).y);
          // 물기: 넓은 얼룩과 잔물결. 멀어서 픽셀보다 잘아진 물결은 지웁니다
          float pool = noise(p * 11. + 3.) * .6 + noise(p * 31.) * .4, fine = 1. - smoothstep(.25, .9, max(fwidth(p.x), fwidth(p.y)) * 160.);
          vec2 wave = vec2(noise(p * vec2(38., 58.)), noise(p * vec2(52., 34.) + 7.)) - .5 + fine * .7 * (vec2(noise(p * vec2(110., 160.) + 3.), noise(p * vec2(150., 100.) + 9.)) - .5);
          float blur = (.0014 + far * mix(.24, .1, smoothstep(.3, .72, pool))) / max(distance(vW, cameraPosition), .1);
          uv += wave * vec2(.3, .9) * blur;
          // 물 위로 솟은 것을 따라 번져 나가는 고리
          float ring = near - uWave.y, swell = uWave.x > 0. ? uWave.x * exp(-ring * ring * 420.) * smoothstep(0., .02, near) : 0., slope = cos(ring * 130.) * swell;
          uv += off / max(near, 1e-4) * vec2(-1., 1.) * slope * .035 / max(distance(vW, cameraPosition), .1);
          vec3 c = vec3(0.); float all = 0., lod = max(0., log2(blur * uRes.y * .34));
          for (int i = -4; i <= 4; i++) {
            float k = float(i) / 4., w = exp(-k * k * 2.6);
            c += textureLod(uSeen, uv + vec2(.16 * sin(float(i) * 2.4), k * 1.6) * blur, lod).rgb * w; all += w;
          }
          c /= all;
          // 물기 밑의 거친 바닥은 빛을 넓게 흩뜨립니다
          vec3 glow = vec3(0.); vec2 cell = vec2(74., 66.) * uRes.y / 900. / uRes; all = 0.;
          for (int i = -3; i <= 3; i++) for (int j = 0; j < 5; j++) {
            float w = exp(-float(i * i) * .2 - float(j * j) * .11) * (j == 0 ? .5 : 1.);
            glow += textureLod(uSeen, uv + vec2(float(i) + (j % 2 == 0 ? .25 : -.25), .5 - float(j)) * cell, log2(uRes.y / 26.)).rgb * w; all += w;
          }
          c = (c * mix(.78, 1.12, pool) + glow / all * .42) * mix(.45, 1.9, lean * lean * lean);
          c += mix(uGlint[0], uGlint[1], smoothstep(-.2, .2, p.x)) * max(slope, 0.) * max(slope, 0.) * swell * (.06 + 1.5 * pool * pool * noise(p * vec2(47., 61.) + uWave.y * 9.));
          c *= exp(-far * 2.6) * (1. - smoothstep(.55, 1.05, length(p))) * uOn;
          c = pow(1. - exp(-c * 1.15), vec3(1. / 2.2));
          float a = max(c.r, max(c.g, c.b));
          c += (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) - .5) / 255. * step(.002, a);
          gl_FragColor = vec4(max(c, 0.), a * .95);
        }`,
    }));
    this.mesh.rotation.x = -Math.PI / 2;
    this.mesh.position.y = y;
    this.mesh.renderOrder = -3;
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    // 바닥 밑에 있는 것은 가립니다. 색은 칠하지 않고 깊이만 적어 둡니다
    this.lid = new T.Mesh(this.mesh.geometry, new T.MeshBasicMaterial({ colorWrite: false }));
    this.lid.renderOrder = -10;
    this.lid.position.z = -0.0006;
    this.lid.frustumCulled = false;
    this.mesh.add(this.lid);
  }
  size(w, h) { for (const t of [this.raw, this.rt]) t.setSize(Math.ceil(w / 2), Math.ceil(h / 2)); this.u.uRes.value.set(w, h); }

  /** 기기가 바닥에 드리운 네모: 한가운데 x·z, 너비와 깊이의 절반, 바닥에서 뜬 높이. 여기서 멀수록 흐리게 비칩니다 */
  foot(x, z, w, d, hover) { this.u.uFoot.value.set(x, z, w, d); this.u.uHover.value = Math.max(0, hover); }
  /** 바닥에서 솟은 자리를 두르고 번지는 고리: 세기와, 그 네모에서 떨어진 거리. a와 b는 왼쪽과 오른쪽에서 비치는 빛깔 */
  ring(k, r, a, b) { this.u.uWave.value.set(k, r); this.u.uGlint.value[0].copy(a); this.u.uGlint.value[1].copy(b); }
  draw(gl, cam, scene, on, swap) {
    this.mesh.visible = on > 0.004;
    if (!this.mesh.visible) return;
    this.u.uOn.value = on * this.gain;
    const { eye } = this;
    // 위아래로 뒤집은 세상을 보되, 도형의 앞뒤가 바뀌지 않게 그림은 좌우로 한 번 더 뒤집어 둡니다
    eye.matrixWorld.copy(R.makeScale(1, -1, 1).setPosition(0, 2 * this.y, 0)).multiply(cam.matrixWorld).multiply(X);
    eye.matrixWorldInverse.copy(eye.matrixWorld).invert();
    eye.position.setFromMatrixPosition(eye.matrixWorld);
    eye.projectionMatrix.copy(cam.projectionMatrix);
    const e = eye.projectionMatrix.elements;
    e[8] *= -1;
    eye.projectionMatrixInverse.copy(eye.projectionMatrix).invert();
    // 바닥 밑에 잠긴 부분은 비치지 않으므로, 가까운 쪽을 바닥 면에서 잘라 냅니다
    N.set(0, 1, 0).transformDirection(eye.matrixWorldInverse);
    C.set(N.x, N.y, N.z, -N.dot(O.set(0, this.y, 0).applyMatrix4(eye.matrixWorldInverse)));
    C.multiplyScalar(2 / C.dot(Q.set((Math.sign(C.x) + e[8]) / e[0], (Math.sign(C.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14])));
    [e[2], e[6], e[10], e[14]] = [C.x, C.y, C.z + 1, C.w];
    this.mesh.visible = false;
    MIRRORED.value = 1;
    swap(true, eye);
    gl.setRenderTarget(this.raw);
    gl.clear();
    gl.render(scene, eye);
    gl.setRenderTarget(this.rt);
    gl.render(this.sift, eye);
    gl.setRenderTarget(null);
    swap(false, eye);
    MIRRORED.value = 0;
    this.mesh.visible = true;
  }
}
