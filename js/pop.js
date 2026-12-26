/* =====================================================================
   화면에서 일어서는 풍경. 왼쪽 반은 카파도키아, 오른쪽 반은 용골자리 성운입니다.

     const pop = new Pop(texture, depth);     world.webp와 world.bin (tools/duo/pop.py)
     stage.scene.add(pop.root);
     pop.set(matrix, fold, rise, fly, away);   기기의 자리, 접힌 정도, 일어선 정도(0–1), 열기구가 날아간 정도(0–1), 풍경을 떠나 위로 올라간 정도(0–1)

   누워 있을 때는 화면 속 사진과 똑같이 겹칩니다. 일어서면 점마다 깊이만큼 앞뒤로 갈라지되,
   앞에서 EYE도 위에서 보면 다시 원래 사진으로 맞물려 보이는 자리에 섭니다.
   길이는 mm로 적고 마지막에 m로 줄입니다. x는 옆, y는 화면의 위쪽, z는 화면에서 솟는 쪽입니다.
   ===================================================================== */
import { T, RAD, clamp, lerp, smooth, smoother, span } from './stage.js';

const [COLS, ROWS, NEAR, FAR] = [321, 226, -56, 40];
const [WIDE, TALL] = [157.99, 111.03];
const EYE = 20 * RAD;

/* ---------- 풍경 ---------- */
function relief(depth) {
  const n = COLS * ROWS;
  const [flat, stand, uv, index] = [new Float32Array(n * 3), new Float32Array(n * 3), new Float32Array(n * 2), new Uint32Array((COLS - 1) * (ROWS - 1) * 6)];
  let q = 0;
  for (let j = 0, i = 0; j < ROWS; j++) for (let k = 0; k < COLS; k++, i++) {
    const [u, v] = [k / (COLS - 1), j / (ROWS - 1)];
    const x = (u - 0.5) * WIDE;
    const low = -TALL / 2;
    const y = Math.max(low, NEAR + (depth[i] / 255) * (FAR - NEAR));
    const seen = (1 - v) * TALL;                                  // 사진에서 아래 끝부터의 높이
    const z = Math.max(0, (seen - (y - low) * Math.sin(EYE)) / Math.cos(EYE));
    flat.set([x, low + seen, 0], i * 3);
    stand.set([x, y, z], i * 3);
    uv.set([u, v], i * 2);
    if (k < COLS - 1 && j < ROWS - 1) { index.set([i, i + COLS, i + 1, i + 1, i + COLS, i + COLS + 1], q); q += 6; }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.BufferAttribute(flat, 3));
  g.setAttribute('aStand', new T.BufferAttribute(stand, 3));
  g.setAttribute('uv', new T.BufferAttribute(uv, 2));
  g.setIndex(new T.BufferAttribute(index, 1));
  return g;
}
const scenery = (map) => new T.ShaderMaterial({
  uniforms: { uMap: { value: map }, uRise: { value: 0 }, uTurn: { value: 0 } },
  transparent: true, side: T.DoubleSide,
  vertexShader: `
    attribute vec3 aStand; uniform float uRise, uTurn; varying vec2 vUv; varying float vUp;
    void main() {
      vUv = uv;
      // 화면의 앞쪽 끝을 축으로 돌며 일어섭니다. 가까운 땅이 먼저, 하늘이 나중입니다
      float far = 1. - uv.y;
      float g = clamp(uRise * 1.45 - far * .45, 0., 1.); g = g * g * g * (g * (g * 6. - 15.) + 10.);
      vUp = g;
      vec2 a = vec2(position.y + ${(TALL / 2).toFixed(3)}, position.z), b = vec2(aStand.y + ${(TALL / 2).toFixed(3)}, aStand.z);
      float turn = atan(b.y, max(b.x, 1e-4)) * g, reach = mix(length(a), length(b), g);
      vec3 p = vec3(position.x, reach * cos(turn) - ${(TALL / 2).toFixed(3)}, reach * sin(turn) + .06);
      float s = sign(p.x), c = cos(uTurn), w = sin(uTurn) * s;
      p.xz = vec2(c * p.x - w * p.z, w * p.x + c * p.z);
      gl_Position = projectionMatrix * modelViewMatrix * vec4(p * .001, 1.);
    }`,
  fragmentShader: `
    uniform sampler2D uMap; uniform float uRise; varying vec2 vUv; varying float vUp;
    float hash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
    float mist(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x), mix(hash(i + vec2(0., 1.)), hash(i + 1.), f.x), f.y); }
    void main() {
      vec3 c = sRGBTransferOETF(texture2D(uMap, vUv)).rgb;
      // 일어선 하늘의 끝은 방의 흰 빛 속으로 흩어집니다
      float puff = (mist(vUv * vec2(9., 6.)) + mist(vUv * vec2(21., 15.) + 7.) * .5 + mist(vUv * vec2(47., 34.)) * .25) / 1.75 - .5;
      float rim = min(min(vUv.x, 1. - vUv.x) * 1.42 + smoothstep(.45, .75, vUv.y) * .3, vUv.y * .8);
      float open = smoothstep(.0, .13, rim + puff * .13 - .012) * smoothstep(0., .05, rim);
      float a = mix(1., open, smoothstep(.0, .5, vUp)) * smoothstep(0., .03, uRise);
      // 화면의 둥근 귀퉁이를 따릅니다
      vec2 box = vec2(79., 55.5), q = abs((vUv - .5) * box * 2.) - box + 9.;
      a *= 1. - smoothstep(8.8, 9.2, length(max(q, 0.)));
      if (a < .004) discard;
      gl_FragColor = vec4(c, a);
    }`,
});

/* ---------- 열기구 ---------- */
const GORES = 16;
const FORM = [[0, 0.085], [0.14, 0.185], [0.3, 0.3], [0.45, 0.392], [0.6, 0.44], [0.72, 0.43], [0.85, 0.362], [0.94, 0.252], [0.988, 0.12], [1, 0]];   // 높이, 반지름
function form(t) {
  const f = clamp(t) * (FORM.length - 1);
  const i = Math.min(FORM.length - 2, Math.floor(f));
  const w = f - i;
  const at = (k) => FORM[clamp(k, 0, FORM.length - 1)];
  return [0, 1].map((c) => { const [a, b, d, e] = [at(i - 1)[c], at(i)[c], at(i + 1)[c], at(i + 2)[c]]; return Math.max(0, 0.5 * (2 * b + (d - a) * w + (2 * a - 5 * b + 4 * d - e) * w * w + (3 * b - a - 3 * d + e) * w * w * w)); });
}
/** 천 주머니와 바구니, 밧줄을 한 도형으로. 높이는 주머니가 1입니다. aWhat: 종류(0 천, 1 바구니, 2 밧줄과 버너), 폭 번호, 높이 */
function balloon() {
  const [p, n, what, index] = [[], [], [], []];
  const [around, up] = [GORES * 6, 44];
  const point = (a, t) => {
    const [h, r] = form(t);
    const puff = Math.abs(Math.sin((a * GORES) / 2));
    const R = r * (0.965 + 0.05 * Math.sqrt(puff) * Math.sin(Math.PI * clamp(h * 1.05)));
    return new T.Vector3(Math.cos(a) * R, Math.sin(a) * R, h);
  };
  for (let j = 0; j <= up; j++) for (let i = 0; i <= around; i++) {
    const [a, t] = [(i / around) * Math.PI * 2, j / up];
    const c = point(a, t);
    const e = 0.012;
    const du = point(a + e, Math.min(t, 0.995)).sub(point(a - e, Math.min(t, 0.995)));
    const dv = point(a, Math.min(1, t + e)).sub(point(a, Math.max(0, t - e)));
    const m = du.cross(dv).normalize();
    p.push(c.x, c.y, c.z); n.push(m.x, m.y, m.z); what.push(0, (i / around) * GORES, c.z);
    if (i < around && j < up) { const q = j * (around + 1) + i; index.push(q, q + 1, q + around + 1, q + 1, q + around + 2, q + around + 1); }
  }
  const tube = (a, b, r0, r1, kind, seg = 6) => {
    const way = b.clone().sub(a).normalize();
    const s = new T.Vector3(way.z > 0.9 ? 1 : 0, 0, way.z > 0.9 ? 0 : 1).cross(way).normalize();
    const c = way.clone().cross(s);
    const o = p.length / 3;
    for (let i = 0; i <= seg; i++) for (const [end, r, h] of [[a, r0, 0], [b, r1, 1]]) {
      const t = (i / seg) * Math.PI * 2 + Math.PI / 4;
      const d = s.clone().multiplyScalar(Math.cos(t)).addScaledVector(c, Math.sin(t));
      p.push(end.x + d.x * r, end.y + d.y * r, end.z + d.z * r); n.push(d.x, d.y, d.z); what.push(kind, i, h);
      if (i < seg && !h) { const q = o + i * 2; index.push(q, q + 2, q + 1, q + 1, q + 2, q + 3); }
    }
  };
  const V = (x, y, z) => new T.Vector3(x, y, z);
  tube(V(0, 0, -0.245), V(0, 0, -0.155), 0.062, 0.07, 1, 12);
  tube(V(0, 0, -0.2449), V(0, 0, -0.245), 0.062, 0, 1, 12);
  tube(V(0, 0, -0.162), V(0, 0, -0.15), 0.073, 0.073, 2, 12);
  tube(V(0, 0, -0.158), V(0, 0, -0.157), 0.07, 0, 2, 12);
  tube(V(0, 0, -0.105), V(0, 0, -0.075), 0.02, 0.026, 2, 8);
  for (let i = 0; i < 8; i++) { const a = ((i + 0.5) / 8) * Math.PI * 2; tube(V(Math.cos(a) * 0.066, Math.sin(a) * 0.066, -0.155), V(Math.cos(a) * 0.085, Math.sin(a) * 0.085, 0.01), 0.0024, 0.0024, 2, 4); }
  const g = new T.InstancedBufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3));
  g.setAttribute('normal', new T.Float32BufferAttribute(n, 3));
  g.setAttribute('aWhat', new T.Float32BufferAttribute(what, 3));
  g.setIndex(index);
  return g;
}
const cloth = () => new T.ShaderMaterial({
  side: T.DoubleSide,
  vertexShader: `
    attribute vec3 aWhat; attribute vec4 aSpot; attribute vec3 aLook; // 자리와 크기, 무늬와 돌아선 각도와 버너의 불
    varying vec3 vWhat, vN, vAt; varying vec2 vLook; varying float vX;
    void main() {
      float c = cos(aLook.y), s = sin(aLook.y);
      mat3 spin = mat3(c, s, 0., -s, c, 0., 0., 0., 1.);
      vec3 p = spin * position * aSpot.w + aSpot.xyz;
      vN = spin * normal; vWhat = aWhat; vLook = aLook.xz; vX = aSpot.x;
      vec4 w = modelMatrix * vec4(p * .001, 1.);
      vAt = p - (inverse(modelMatrix) * vec4(cameraPosition, 1.)).xyz * 1000.;
      gl_Position = projectionMatrix * viewMatrix * w;
    }`,
  fragmentShader: `
    varying vec3 vWhat, vN, vAt; varying vec2 vLook; varying float vX;
    vec3 rgb(float r, float g, float b) { return pow(vec3(r, g, b) / 255., vec3(2.2)); }
    float hash(float n) { return fract(sin(n * 12.9898) * 43758.5453); }
    float soft(float e, float x) { float w = fwidth(x); return smoothstep(e - w, e + w, x); }
    // 무늬와 색은 사진 속 카파도키아의 열기구에서 가져왔습니다
    vec3 dye(float kind, float gore, float h) {
      float odd = mod(floor(gore), 2.);
      if (kind < .5) { // 붉은 띠
        vec3 c = mix(rgb(196., 84., 22.), rgb(222., 120., 34.), soft(.16, h));
        c = mix(c, rgb(232., 158., 142.), soft(.3, h)); c = mix(c, rgb(52., 60., 82.), soft(.29, h) - soft(.312, h));
        c = mix(c, rgb(214., 74., 34.), soft(.655, h)); c = mix(c, rgb(52., 60., 82.), soft(.64, h) - soft(.662, h));
        return mix(c, rgb(150., 28., 48.), soft(.85, h));
      }
      if (kind < 1.5) { // 남색 바탕에 노란 줄
        vec3 navy = rgb(46., 44., 84.), gold = rgb(236., 176., 40.);
        float f = abs(fract(gore) - .5);
        float tip = soft(.6 + f * f * .22, h), foot = 1. - soft(.36 - f * f * .22, h);
        return mix(navy, gold, odd * max(tip, foot * step(.06, h)));
      }
      if (kind < 2.5) { // 청록에 노란 허리띠
        vec3 c = mix(rgb(18., 64., 70.), rgb(24., 112., 128.), soft(.36, h));
        return mix(c, rgb(238., 178., 48.), soft(.36, h) - soft(.43, h));
      }
      if (kind < 3.5) { // 크림색에 하늘색 톱니
        float z = abs(fract(gore * .5) * 2. - 1.) * .07;
        vec3 c = mix(rgb(238., 214., 178.), rgb(60., 140., 162.), soft(.7 + z, h));
        c = mix(c, rgb(214., 96., 52.), soft(.5 + z, h) - soft(.56 + z, h));
        return mix(rgb(60., 140., 162.), c, soft(.2 + z, h));
      }
      float z = abs(fract(gore * .5) * 2. - 1.) * .09; // 노을빛 물결
      float k = floor((h + z) * 9.);
      return k < 2. ? rgb(128., 30., 56.) : k < 3. ? rgb(206., 62., 40.) : k < 4. ? rgb(236., 128., 38.) : k < 5. ? rgb(248., 194., 78.) : k < 6. ? rgb(244., 226., 190.) : k < 7. ? rgb(248., 194., 78.) : k < 8. ? rgb(236., 128., 38.) : rgb(206., 62., 40.);
    }
    void main() {
      vec3 n = normalize(vN), v = normalize(-vAt);
      bool inside = dot(n, v) < 0.;
      float space = smoothstep(-16., 18., vX);
      // 골짜기: 접히는 선 너머에서 낮게 드는 해. 우주: 푸른 별빛이 위에서, 붉은 먼지의 빛이 아래에서
      vec3 sun = normalize(mix(vec3(.8, .42, .28), vec3(.35, -.35, .85), space));
      vec3 key = mix(vec3(2.9, 1.5, .62), vec3(1.05, 1.35, 2.1), space);
      vec3 high = mix(vec3(.42, .56, .72), vec3(.22, .36, .8), space), low = mix(vec3(.5, .3, .24), vec3(.95, .42, .2), space);
      vec3 c; float shine = 0.;
      if (vWhat.x < .5) {
        float gore = vWhat.y, h = vWhat.z;
        c = dye(vLook.x, gore, h);
        float tape = smoothstep(.0, .045 + fwidth(gore), min(fract(gore), 1. - fract(gore)));   // 폭을 잇는 띠
        float row = abs(fract(h * 13.) - .5), fine = 1. - smoothstep(.1, .5, fwidth(h * 13.));
        c *= mix(.62, 1., tape) * mix(1., .9, fine * smoothstep(.47, .49, row));
        c *= .96 + .08 * hash(floor(gore) + floor(h * 13.) * 17.);
        // 천은 뒤에서 드는 빛을 머금습니다
        float lit = max(dot(n, sun), 0.), through = max(dot(-n, sun), 0.) * .28 + pow(max(dot(-v, sun), 0.), 3.) * .35;
        vec3 fire = vec3(3.4, 1.5, .45) * vLook.y * exp(-h * 3.2);
        vec3 sky = mix(low, high, n.z * .5 + .5);
        c = c * (sky + key * (lit * .62 + through) + fire);
        shine = pow(1. - abs(dot(n, v)), 4.) * .12;
        c += shine * (high + key * lit * .4);
        if (inside) c *= .35;
      } else {
        bool cane = vWhat.x < 1.5;
        c = cane ? rgb(150., 98., 52.) * (.72 + .28 * step(.5, fract(vWhat.z * 7. + step(.5, fract(vWhat.y * 3.)) * .5))) : rgb(48., 36., 32.);
        c *= mix(low, high, n.z * .5 + .5) + key * max(dot(n, sun), 0.) * .6;
      }
      gl_FragColor = sRGBTransferOETF(vec4(clamp(c, 0., 1.), 1.));
    }`,
});

/* 열기구마다: 무늬, 크기(주머니의 높이), 떠나는 때, 지나는 자리들 [x, y, z] */
const FLEET = [
  [0, 25, 0.0, [[-46, 6, -14], [-44, -6, 26], [-26, -22, 52], [8, -26, 62], [40, -20, 70]]],
  [1, 19, 0.07, [[-24, 2, -12], [-26, -4, 20], [-20, -10, 40], [2, -14, 44], [22, -30, 46]]],
  [4, 17, 0.03, [[-62, 4, -12], [-62, 0, 30], [-50, -2, 62], [-22, -2, 84], [14, 0, 92]]],
  [2, 14, 0.13, [[-60, -8, -12], [-62, -16, 14], [-56, -26, 34], [-36, -32, 44], [-10, -34, 34]]],
  [3, 13, 0.1, [[-36, 14, -10], [-36, 12, 30], [-32, 8, 56], [-14, 8, 72], [-2, 10, 74]]],
  [0, 8, 0.05, [[-14, 18, -6], [-14, 18, 28], [-6, 16, 46], [20, 14, 60], [58, 12, 72]]],
  [4, 8, 0.2, [[-50, 16, -6], [-52, 16, 22], [-54, 16, 40], [-50, 16, 52], [-44, 16, 58]]],
  [1, 7, 0.16, [[-30, 18, -6], [-30, 18, 20], [-26, 18, 36], [-12, 18, 50], [6, 16, 60]]],
  [2, 6, 0.0, [[-68, 18, -6], [-68, 18, 26], [-64, 18, 50], [-44, 18, 70], [-20, 18, 84]]],
];

export class Pop {
  constructor(map, depth) {
    this.root = new T.Group();
    this.root.matrixAutoUpdate = false;
    this.land = new T.Mesh(relief(depth), scenery(map));
    this.land.renderOrder = 3;
    const g = balloon();
    g.instanceCount = FLEET.length;
    this.spot = new T.InstancedBufferAttribute(new Float32Array(FLEET.length * 4), 4);
    this.look = new T.InstancedBufferAttribute(new Float32Array(FLEET.length * 3), 3);
    this.spot.setUsage(T.DynamicDrawUsage); this.look.setUsage(T.DynamicDrawUsage);
    g.setAttribute('aSpot', this.spot); g.setAttribute('aLook', this.look);
    this.fleet = new T.Mesh(g, cloth());
    this.fleet.renderOrder = 4;          // 흩어지는 하늘 뒤로 비치지 않게 풍경 다음에 그립니다
    this.land.frustumCulled = this.fleet.frustumCulled = false;
    this.root.add(this.land, this.fleet);
    this.root.visible = false;
  }
  set(matrix, fold, rise, fly, away = 0) {
    this.root.visible = rise > 0 || (away > 0 && away < 1);
    if (!this.root.visible) return;
    this.root.matrix.copy(matrix);
    const u = this.land.material.uniforms;
    u.uRise.value = rise;
    u.uTurn.value = (fold * Math.PI) / 2;
    FLEET.forEach(([kind, size, late, way], i) => {
      const t = clamp((fly - late) / 0.8);
      const f = t * (way.length - 1);
      const k = Math.min(way.length - 2, Math.floor(f));
      const w = f - k;
      const at = (j, c) => way[clamp(j, 0, way.length - 1)][c];
      const [x, y, z] = [0, 1, 2].map((c) => { const [a, b, d, e] = [at(k - 1, c), at(k, c), at(k + 1, c), at(k + 2, c)]; return 0.5 * (2 * b + (d - a) * w + (2 * a - 5 * b + 4 * d - e) * w * w + (3 * b - a - 3 * d + e) * w * w * w); });
      const grow = smooth(span(t, 0, 0.3));
      this.spot.setXYZW(i, x, y, z + away * away * (190 + i * 14), t > 0 ? size * lerp(0.35, 1, grow) : 0);
      this.look.setXYZ(i, kind, i * 1.7 + t * 1.5, 0.25 + 0.75 * smooth(0.5 + 0.5 * Math.sin(t * 22 + i * 2.1)));
    });
    this.spot.needsUpdate = this.look.needsUpdate = true;
    this.fleet.visible = fly > 0 && away < 1;
    this.land.visible = rise > 0;
  }
}
