/* =====================================================================
   불 꺼진 방의 창밖. 화면에 걸려 있던 사진이 블라인드처럼 걷히면, 그 뒤로 밤하늘 한 장이 이어집니다.
   바닥은 젖어 있어 창마다 거꾸로 비치고, 창에서 새어 나온 빛이 앞을 적십니다.

     const sky = new Sky({ y: 바닥의 높이, names: ['i17', 'ipad', 'imac'] });      창의 이름을 앞에 선 것부터 적습니다
     scene.add(sky.floor);
     await sky.load('assets/home/night.webp');
     sky.aim(stage, el, az);                       하늘은 멀리 있어, 카메라가 고개를 돌린 만큼만 움직입니다
     sky.pane('imac', matrix, face, { on, front }); 창 하나의 자리와 열린 정도. face는 기기에서 잰 화면의 네모입니다
     sky.commit(on);
     sky.img, sky.place(stage)                     뒤에 선 글자에도 같은 하늘을 깔 수 있게, 그림과 그 자리를 줍니다 (CSS의 transform)

   화면의 셰이더에는 OUTSIDE를 넣고, 걷힌 자리에서 outside(걷힌 끝에서 내려온 거리, 걷힌 정도)를 부릅니다.
   어느 화면이든 무대의 같은 점에서는 하늘의 같은 점을 보여 줍니다. 그래서 화면끼리 그림이 이어집니다.
   ===================================================================== */
import { T, RAD, picture, texture } from './stage.js';
import { RES } from './fleet.js';

const none = new T.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
none.needsUpdate = true;
/** 화면들과 바닥이 함께 쓰는 값: 하늘 사진, 그 사진에서 무대에 보일 네모, 무대의 크기 (픽셀) */
export const view = { uSky: { value: none }, uSkyAt: { value: new T.Vector4(0, 0, 1, 1) }, uSkyRes: RES };
const SKY = `uniform sampler2D uSky; uniform vec4 uSkyAt; uniform vec2 uSkyRes;
  vec2 heaven(vec2 p) { return uSkyAt.xy + vec2(p.x, 1. - p.y) * uSkyAt.zw; }`;
export const OUTSIDE = `${SKY}
  vec3 outside(float low, float k) { return texture2D(uSky, heaven(gl_FragCoord.xy / uSkyRes)).rgb * mix(mix(.25, 1., smoothstep(0., .1, low)), 1., smoothstep(.9, 1., k)); }`;   // 걷히는 블라인드의 그늘

/* 무대에 놓는 법. x: 무대 한가운데에 올 자리, wide: 무대의 너비가 사진 너비의 얼마인지, line: 사진 속 땅의 끝, at: 그 끝이 놓일 무대의 높이. 모두 왼쪽 위에서부터 0 – 1 */
const FIT = { x: 0.5, wide: 0.86, line: 0.634, at: 0.7, el: 12 };

const [P, R, D, N, M] = [new T.Vector3(), new T.Vector3(), new T.Vector3(), new T.Vector3(), new T.Matrix4()];
export class Sky {
  constructor({ y, names, size = [7, 5.4] }) {
    this.y = y;
    this.row = Object.fromEntries(names.map((n, i) => [n, i]));
    this.tint = names.map(() => new T.Color());
    const max = names.length;
    const list = () => ({ value: Array.from({ length: max }, () => new T.Vector4()) });
    this.u = { ...view, uFace: list(), uAcross: list(), uDown: list(), uMore: list(), uTone: list(), uEye: { value: new T.Matrix4() }, uOn: { value: 0 }, uPx: { value: 1 } };
    this.floor = new T.Mesh(new T.PlaneGeometry(...size), new T.ShaderMaterial({
      uniforms: this.u, transparent: true, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor,
      vertexShader: 'varying vec3 vW; void main() { vW = (modelMatrix * vec4(position, 1.)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.); }',
      fragmentShader: `#define PANES ${max}
        ${SKY}
        uniform vec4 uFace[PANES], uAcross[PANES], uDown[PANES], uMore[PANES], uTone[PANES]; uniform mat4 uEye; uniform float uOn, uPx;
        varying vec3 vW;
        float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x), mix(hash(i + vec2(0., 1.)), hash(i + vec2(1.)), f.x), f.y); }
        /** 창 위의 한 점에 비치고 있는 하늘 */
        vec3 shown(vec3 at, float lod) { vec4 c = uEye * vec4(at, 1.); return textureLod(uSky, heaven(c.xy / c.w * .5 + .5), lod).rgb; }
        void main() {
          vec2 p = vW.xz;
          vec3 v = vW - cameraPosition; float far = length(v); v /= far;
          // 물기: 넓은 얼룩과 잔물결. 멀어서 픽셀보다 잘아진 물결은 지웁니다
          float pool = smoothstep(.25, .78, noise(p * 6. + 3.) * .62 + noise(p * 17.) * .38), fine = 1. - smoothstep(.25, .9, max(fwidth(p.x), fwidth(p.y)) * 90.);
          vec2 wave = vec2(noise(p * vec2(21., 33.)), noise(p * vec2(30., 19.) + 7.)) - .5 + fine * .6 * (vec2(noise(p * vec2(64., 92.) + 3.), noise(p * vec2(88., 58.) + 9.)) - .5);
          vec3 r = vec3(v.x, -v.y, v.z);
          float rough = mix(.14, .05, pool), left = 1.;
          vec3 c = vec3(0.), glow = vec3(0.);
          for (int i = 0; i < PANES; i++) {                         // 가까운 창부터 차례로
            vec4 f = uFace[i], more = uMore[i], tone = uTone[i];
            float d = dot(vW, f.xyz) - f.w;                          // 창에서 앞으로 나온 거리 (m)
            if (d <= 0. || more.z <= 0.) continue;
            // 창이 바닥에 드리운 빛: 창의 아래 끝과 위 끝을 올려다보는 각도의 차이만큼. 앞에 펼친 자판은 아래쪽을 가립니다
            float hi = tone.w, lo = hi + uDown[i].y / (more.y * more.y), d2 = d * d, m2 = d2 + hi * hi * .3;
            if (more.w > 0.) lo = d > more.w ? max(lo, .014 * d / (d - more.w)) : hi;
            float side = dot(vW, uAcross[i].xyz) + uAcross[i].w, a = side / more.x, b = (1. - side) / more.x;
            glow += tone.rgb * more.z * max(0., d / sqrt(d2 + lo * lo) - d / sqrt(d2 + hi * hi)) * .25 * (a / sqrt(a * a + m2) + b / sqrt(b * b + m2));
            if (left < .02) continue;
            // 되튄 눈길이 창에 닿는 자리. 멀리 있는 창일수록 위아래로 길게 번집니다
            float t = d / max(-dot(r, f.xyz), 1e-3), soft = .0016 + t * rough;
            vec3 hit = vW + r * t; hit.xy += wave * vec2(.4, 1.1) * soft;
            vec2 at = vec2(dot(hit, uAcross[i].xyz) + uAcross[i].w, dot(hit, uDown[i].xyz) + uDown[i].w), s = soft * vec2(.8, 1.7) * more.xy;
            vec2 in01 = smoothstep(-s, s, at) * (1. - smoothstep(1. - s, 1. + s, at));
            float k = in01.x * in01.y * more.z;
            if (more.w > 0.) k *= smoothstep(.004, .02, r.y * t * (1. - more.w / d));     // 앞에 펼친 자판이 가립니다
            if (k < .004) continue;
            float lod = max(0., log2(soft * uPx / (far + t) * .8));
            vec3 seen = (shown(hit, lod) * 2. + shown(hit + vec3(0., soft * .9, 0.), lod) + shown(hit - vec3(0., soft * .9, 0.), lod)) * .25;
            c += left * k * seen; left *= 1. - k;
          }
          float lean = 1. - abs(v.y);
          c *= mix(.45, 1.3, lean * lean) * mix(.72, 1.08, pool);
          c += glow * mix(.16, .3, pool) * (.8 + .4 * noise(p * 140.) * fine);
          c *= (1. - smoothstep(1.5, 2.6, length(p * vec2(.82, 1.)))) * uOn;
          c = pow(1. - exp(-c * 1.12), vec3(1. / 2.2));
          float a = max(c.r, max(c.g, c.b));
          c += (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) - .5) / 255. * step(.002, a);
          gl_FragColor = vec4(max(c, 0.), a * .95);
        }`,
    }));
    this.floor.rotation.x = -Math.PI / 2;
    this.floor.position.y = y;
    this.floor.renderOrder = -3;
    this.floor.frustumCulled = false;
    this.floor.visible = false;
  }
  async load(path) {
    const img = this.img = await picture(path);
    const t = view.uSky.value = texture(img);
    t.wrapS = t.wrapT = T.RepeatWrapping;
    this.aspect = img.width / img.height;
    // 창마다의 빛깔을 재려고 작게 줄여 둡니다
    const [w, h] = this.small = [40, Math.round(40 / this.aspect)];
    const pen = Object.assign(document.createElement('canvas'), { width: w, height: h }).getContext('2d', { willReadFrequently: true });
    pen.drawImage(img, 0, 0, w, h);
    this.pixels = pen.getImageData(0, 0, w, h).data;
    return this;
  }
  /** 무대에 걸 네모. 너비는 늘 같은 만큼을 담고, 높이는 물가의 자리에 맞춥니다 */
  aim({ w, h, cam }, el, az) {
    if (!this.aspect) return;
    const tan = Math.tan((cam.fov / 2) * RAD);
    let high = (FIT.wide * this.aspect * h) / w;
    const k = Math.min(1, FIT.line / (FIT.at * high), (1 - FIT.line) / ((1 - FIT.at) * high));      // 세로로 긴 창에서는 사진이 모자라지 않게 다가갑니다
    high *= k;
    const at = view.uSkyAt.value.set(FIT.x - (FIT.wide * k) / 2, FIT.line - FIT.at * high, FIT.wide * k, high);
    at.x -= (Math.tan(az * RAD) / (2 * tan * (w / h))) * at.z;
    at.y += (Math.tan((el - FIT.el) * RAD) / (2 * tan)) * at.w;
    this.u.uEye.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    this.u.uPx.value = (view.uSky.value.image.height * at.w) / (2 * tan);
  }
  /** 무대의 한 점 (왼쪽 위에서 0 – 1)에 놓인 하늘의 빛깔. 빛의 양으로 셉니다 */
  tone(x, y, out) {
    if (!this.pixels) return out.setRGB(0, 0, 0);
    const { value: at } = view.uSkyAt;
    const [w, h] = this.small;
    const [i, j] = [Math.min(w - 1, Math.max(0, Math.floor((at.x + x * at.z) * w))), Math.min(h - 1, Math.max(0, Math.floor((at.y + y * at.w) * h)))];
    const k = (j * w + i) * 4;
    return out.setRGB(this.pixels[k] / 255, this.pixels[k + 1] / 255, this.pixels[k + 2] / 255, T.SRGBColorSpace);
  }
  /** 창 하나. o 왼쪽 위 모서리, u 오른쪽, v 아래쪽, w와 h는 너비와 높이. front는 창 앞에 펼쳐진 자판의 깊이 (m) */
  pane(name, matrix, { o, u = [1, 0, 0], v, w, h }, { on = 1, front = 0 } = {}) {
    const i = this.row[name];
    const { uFace, uAcross, uDown, uMore, uTone } = this.u;
    P.set(...o).applyMatrix4(matrix);
    R.set(...u).transformDirection(matrix);
    D.set(...v).transformDirection(matrix);
    N.crossVectors(D, R).normalize();
    uFace.value[i].set(N.x, N.y, N.z, N.dot(P));
    uAcross.value[i].set(R.x / w, R.y / w, R.z / w, -R.dot(P) / w);
    uDown.value[i].set(D.x / h, D.y / h, D.z / h, -D.dot(P) / h);
    uMore.value[i].set(1 / w, 1 / h, on, front);
    // 한가운데에 보이는 하늘의 빛깔
    const c = this.tint[i];
    const mid = N.copy(P).addScaledVector(R, w / 2).addScaledVector(D, h / 2).applyMatrix4(this.u.uEye.value);
    this.tone(mid.x / 2 + 0.5, 0.5 - mid.y / 2, c);
    uTone.value[i].set(c.r, c.g, c.b, P.y - this.y);
    return c;
  }
  place({ w, h }) { const { x, y, z, w: tall } = view.uSkyAt.value; return `translate(${((-x / z) * w).toFixed(2)}px, ${((-y / tall) * h).toFixed(2)}px) scale(${(w / z / this.img.width).toFixed(5)}, ${(h / tall / this.img.height).toFixed(5)})`; }
  commit(on) { this.u.uOn.value = on; this.floor.visible = on > 0.004 && !!this.aspect; }
}
