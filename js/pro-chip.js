/* =====================================================================
   M5 칩. Apple이 그린 배치도의 칸마다 기둥을 하나씩 세웁니다.

     const chip = await loadChip();
     scene.add(chip.root);                 한 변이 1인 칩. 앞은 +z, 아래 면이 z = 0입니다
     chip.set({ cpu, gpu, neural })        무리마다 켜진 정도 (0–1). 코어가 하나씩 차례로 켜지며 솟습니다
     chip.show(k)                          보이는 정도

   칸의 자리는 배치도에서 잰 픽셀입니다. 고성능 코어 4, 효율 코어 6, GPU 10, Neural Engine 16.
   ===================================================================== */
import { T, picture, texture } from './stage.js';

const SIZE = 732;
const grid = (xs, ys) => ys.flatMap((y) => xs.map((x) => [x[0], y[0], x[1], y[1]]));
const CELLS = [
  // 0: 이름표와 나머지. 솟지 않습니다
  [[26, 26, 372, 137], [380, 465, 513, 546], [380, 554, 442, 658], [450, 554, 513, 658], [380, 666, 513, 692], [380, 699, 513, 725], [521, 465, 725, 725]],
  // 1: CPU. 고성능 코어 다음에 효율 코어
  [...grid([[26, 106], [114, 195], [203, 283], [291, 372]], [[145, 457]]), ...grid([[26, 195], [203, 372]], [[465, 502], [509, 546], [554, 591]])],
  // 2: GPU
  grid([[380, 442], [450, 513], [521, 584], [591, 655], [662, 725]], [[26, 238], [245, 457]]),
  // 3: Neural Engine
  grid([[26, 62], [70, 106], [114, 151], [158, 195], [203, 239], [247, 283], [291, 327], [335, 372]], [[599, 658], [666, 725]]),
];
const at = (v) => (v - 10) / SIZE - 0.5;
const LOW = 0.022;                         // 꺼진 칸의 높이
const BASE = 0.03;                         // 밑판의 두께

/** 네모난 기둥 하나: 모서리를 조금 깎은 상자. aCell의 셋째 값은 0 바닥, 1 옆면의 윗변, 2 윗면입니다 */
function pillar([x0, y0, x1, y1], z0, z1, group, order, out, r = 0.0035) {
  const [l, t, rgt, b] = [at(x0), -at(y0), at(x1), -at(y1)];
  const rings = [[0, z0, 0], [0, z1 - r, 1], [r, z1, 1]];
  const corner = (inset) => [[l + inset, b + inset], [rgt - inset, b + inset], [rgt - inset, t - inset], [l + inset, t - inset]];
  const quad = (p, n, top) => {
    const i = out.position.length / 3;
    p.forEach((v, k) => { out.position.push(...v); out.normal.push(...n); out.aCell.push(group, order, top[k]); });
    out.index.push(i, i + 1, i + 2, i, i + 2, i + 3);
  };
  for (let k = 0; k < 2; k++) {
    const [a, c] = [rings[k], rings[k + 1]];
    const [p, q] = [corner(a[0]), corner(c[0])];
    for (let s = 0; s < 4; s++) {
      const e = (s + 1) % 4;
      const n = [[0, -1], [1, 0], [0, 1], [-1, 0]][s];
      quad([[...p[s], a[1]], [...p[e], a[1]], [...q[e], c[1]], [...q[s], c[1]]], k ? [n[0] * 0.7071, n[1] * 0.7071, 0.7071] : [...n, 0], [a[2], a[2], c[2], c[2]]);
    }
  }
  quad(corner(r).map((v) => [...v, z1]), [0, 0, 1], [2, 2, 2, 2]);
}

const vertex = /* glsl */`
  attribute vec3 aCell;
  uniform float uOn[4], uTall;
  varying vec3 vP, vN, vW;
  varying float vLit, vTop;
  void main() {
    int g = int(aCell.x + .5);
    float on = uOn[g];
    // 켜진 순간 살짝 넘쳤다가 제 높이로 내려앉습니다
    float t = clamp(on * 1.9 - aCell.y * .9, 0., 1.);
    vLit = t * t * (3. - 2. * t);
    float over = vLit * (1. + .28 * sin(t * 3.14159));
    vec3 p = position;
    float tall = g == 1 ? 1. : g == 2 ? 1.18 : .74;
    p.z += min(aCell.z, 1.) * over * uTall * tall * step(.5, aCell.x);
    vP = position; vTop = aCell.z;
    vN = mat3(modelMatrix) * normal;
    vec4 w = modelMatrix * vec4(p, 1.);
    vW = w.xyz;
    gl_Position = projectionMatrix * viewMatrix * w;
  }`;
const fragment = /* glsl */`
  uniform sampler2D uLine, uTint;
  uniform float uShow, uRest;
  varying vec3 vP, vN, vW;
  varying float vLit, vTop;
  void main() {
    vec2 uv = vec2(.5 + vP.x, .5 - vP.y);
    vec3 tint = texture2D(uTint, uv).rgb;
    tint = pow(tint, vec3(1.15)) * 1.12 + vec3(.05, .035, .09);
    vec3 N = normalize(vN), V = normalize(cameraPosition - vW), R = reflect(-V, N);
    float line = texture2D(uLine, uv).r;
    // 넓은 조명 하나가 검은 유리 위를 비스듬히 훑습니다
    float soft = smoothstep(.55, .98, dot(R, normalize(vec3(-.45, .75, .55))));
    float rim = pow(1. - max(dot(N, V), 0.), 4.);
    vec3 glass = vec3(.012, .014, .022) + (vec3(.5, .62, .9) * soft * .10 + tint * rim * .25);
    vec3 c = glass;
    if (vTop > 1.5) c += tint * line * mix(uRest, 1.35, vLit) + tint * vLit * .10;
    else {
      // 옆면은 윗변에서 빛나 아래로 잦아듭니다
      float h = clamp(vTop, 0., 1.);
      c += tint * (mix(.10, .95, vLit) * pow(h, 2.6) + vLit * .16);
    }
    gl_FragColor = vec4(pow(min(c, 1.), vec3(.94)) * uShow, uShow);
  }`;

export async function loadChip() {
  const [line, tint] = await Promise.all(['chip', 'tint'].map((n) => picture(`assets/pro/${n}.webp`)));
  const out = { position: [], normal: [], aCell: [], index: [] };
  CELLS.forEach((list, g) => list.forEach((c, i) => pillar(c, 0, LOW, g, i / list.length, out)));
  pillar([10, 10, 742, 742], -BASE, 0.002, 0, 0, out, 0.006);
  const g = new T.BufferGeometry();
  for (const k of ['position', 'normal', 'aCell']) g.setAttribute(k, new T.Float32BufferAttribute(out[k], 3));
  g.setIndex(out.index);
  const map = texture(line, false);
  map.generateMipmaps = true;
  map.minFilter = T.LinearMipmapLinearFilter;
  const u = { uLine: { value: map }, uTint: { value: texture(tint, false) }, uOn: { value: [0, 0, 0, 0] }, uTall: { value: 0.15 }, uShow: { value: 1 }, uRest: { value: 0.6 } };
  const body = new T.Mesh(g, new T.ShaderMaterial({ uniforms: u, vertexShader: vertex, fragmentShader: fragment, transparent: true, premultipliedAlpha: true }));
  // 칩 뒤로 번지는 빛
  const halo = new T.Mesh(new T.PlaneGeometry(3.4, 3.4), new T.ShaderMaterial({
    uniforms: u, transparent: true, depthWrite: false, depthTest: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor,
    vertexShader: 'varying vec2 vP; void main() { vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `uniform float uShow, uOn[4]; varying vec2 vP;
      void main() {
        float d = length(max(abs(vP) - .5, 0.));
        vec3 c = mix(vec3(.05, .17, .30), vec3(.16, .07, .34), smoothstep(-.7, .7, vP.x + vP.y * .6));
        float k = exp(-d * 4.6) * smoothstep(1.7, .9, length(vP)) * (.55 + .45 * max(uOn[1], max(uOn[2], uOn[3])));
        k += (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) - .5) / 90. * step(.002, k);
        gl_FragColor = vec4(max(c * k, 0.) * uShow, 0.);
      }`,
  }));
  halo.position.z = -BASE;
  halo.renderOrder = 1;
  body.renderOrder = 2;
  body.frustumCulled = halo.frustumCulled = false;
  const root = new T.Group();
  root.add(halo, body);
  return {
    root, u,
    set({ cpu = 0, gpu = 0, neural = 0, rest = 0.6 }) { u.uOn.value = [0, cpu, gpu, neural]; u.uRest.value = rest; },
    show(k) { u.uShow.value = k; root.visible = k > 0.003; },
  };
}
