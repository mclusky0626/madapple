/* =====================================================================
   무대는 키보드 위. 스크롤이 카메라를 키보드 위로 낮게 날리는 동안 곡 네 개가 차례로 무대에 오릅니다.
   앨범 표지는 화면에서 떨어져 나와 두꺼운 유리판이 되고, 한 바퀴 뒤집힐 때마다 다음 곡의 빛깔이 화면과 글쇠로 번집니다.

     const gig = new Gig(stage, set, screen);
     stage.scene.add(gig.mesh);
     gig.set(u, size, tones);        u: 장면이 시작된 뒤 지난 때 (화면 높이). 모든 것이 u에서만 나오므로 거꾸로 넘기면 거꾸로 돌아갑니다
                                     size: 화면에 누워 있을 때의 크기 (1 재생 중), tones: 둘레를 물들인 빛깔 둘
     gig.turn(u)                     [몇 번째 곡, 다음 곡이 번진 정도 0 – 1]
     gig.dive(u), gig.view(u, asp)   카메라가 자리를 떠난 정도와, 그때의 카메라: 자리 x·y·z, 보는 곳 x·y·z (m), 기울기, 화각
     gig.wave(x, z, u)               스크롤을 따라 글쇠를 지나는 물결 (0 – 1)
     gig.slab                        빛을 가리는 상자 (js/haze.js)

   표지 한 장은 한가운데에 앞뒤로 다른 그림이 끼인 유리입니다. 눈에서 나간 빛을 유리 속에서 꺾어 그림에 닿는 자리를 구합니다.
   ===================================================================== */
import { T, RAD, lerp, smooth, smoother, span, course } from './stage.js';
import { outline } from './panes.js';
import { PAD, PT } from './tablet.js';
import { ART } from './screen.js';

export const END = 3.75;                    // 카메라와 표지가 제자리로 돌아온 때
const PX = PAD.w / PT.w;
const TURNS = [1.3, 2.08, 2.8];             // 곡이 바뀌는 때
const THICK = 0.15;                         // 두께 (너비의 절반에 견준 값)
const HOME = [PAD.x + ART.x * PX, PAD.y - ART.y * PX];

/* 카메라의 길: [때, 자리 x, y, z, 보는 곳 x, y, z (m), 기울기, 화각]. 원점은 자판 한가운데, 화면은 뒤에 서 있습니다 */
const PATH = [
  [0.35, 0.09, 0.1, 0.36, 0, 0.07, -0.1, -2, 34],
  [0.95, 0.078, 0.021, 0.12, -0.015, 0.056, -0.1, -6, 52],
  [1.35, 0.012, 0.0155, 0.046, -0.045, 0.05, -0.1, 4, 62],
  [1.8, -0.092, 0.019, -0.012, 0.055, 0.05, -0.09, 9, 64],
  [2.25, -0.105, 0.075, 0.09, 0.005, 0.09, -0.075, 5, 54],
  [2.65, 0.13, 0.12, 0.12, 0, 0.065, -0.065, -8, 50],
  [3.05, 0.03, 0.36, 0.09, 0, 0, -0.045, -13, 44],
  [END, 0, 0.4, 0.66, 0, 0.066, -0.045, 0, 26],
];
/* 표지의 길: [때, 자리 x, y, z, 너비의 절반 (m), 끄덕임 (+ 아래를 봄), 도리질 (+ 오른쪽을 봄), 기울기]. 화면에서 떨어지고 돌아갈 때는 화면에 누운 자리와 섞입니다 */
const TRIP = [
  [0.5, -0.06, 0.118, -0.115, 0.043, -20, 0, 0],
  [1.0, -0.036, 0.083, -0.062, 0.041, 10, 22, 4],
  [1.38, -0.044, 0.062, -0.054, 0.034, 16, 12, -6],
  [1.8, 0.03, 0.052, -0.024, 0.036, 6, -52, 7],
  [2.2, 0.022, 0.09, -0.034, 0.042, -4, -30, -5],
  [2.65, 0.012, 0.082, -0.004, 0.044, -16, 26, 5],
  [3.02, 0.002, 0.06, -0.026, 0.04, -74, 4, -16],
  [3.4, -0.05, 0.12, -0.1, 0.044, -40, 0, 6],
];
const AWAY = [0.5, 0.95, 3.2, 3.62];         // 화면에서 떨어지기 시작한 때와 다 떨어진 때, 돌아가기 시작한 때와 다 돌아간 때

/* 한 변이 2인 둥근 네모. 고리마다 깎인 각도(0 앞면 – 1 옆면)와 앞뒤를 적어 두고, 두께는 꼭짓점 셰이더에서 정합니다 */
function plate() {
  const rim = outline(2, 2, 0.06, 7);
  const m = rim.length;
  const rings = [[0, 1], [0.33, 1], [0.67, 1], [1, 1], [1, -1], [0.67, -1], [0.33, -1], [0, -1]];
  const [p, n, ix] = [[], [], []];
  for (const [a, f] of rings) for (const [x, y, nx, ny] of rim) { p.push(x, y, f); n.push(nx, ny, a); }
  for (let r = 0; r + 1 < rings.length; r++) for (let i = 0; i < m; i++) { const [a, b] = [r * m + i, r * m + ((i + 1) % m)]; ix.push(a, a + m, b, b, a + m, b + m); }
  const front = p.length / 3;
  p.push(0, 0, 1, 0, 0, -1);
  n.push(0, 0, 0, 0, 0, 0);
  const last = (rings.length - 1) * m;
  for (let i = 0; i < m; i++) ix.push(front, i, (i + 1) % m, front + 1, last + ((i + 1) % m), last + i);
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3));
  g.setAttribute('normal', new T.Float32BufferAttribute(n, 3));
  g.setIndex(ix);
  return g;
}

const [P, S, V] = [new T.Vector3(), new T.Vector3(), new T.Vector3()];
const [Q, QA] = [new T.Quaternion(), new T.Quaternion()];
const E = new T.Euler(0, 0, 0, 'YXZ');
const M = new T.Matrix4();

export class Gig {
  constructor(stage, set, screen) {
    Object.assign(this, { stage, tablet: set, screen });
    this.slab = { inverse: new T.Matrix4(), half: new T.Vector3() };
    const u = this.u = { uFaceA: { value: null }, uFaceB: { value: null }, uThick: { value: THICK }, uTint: { value: [new T.Color(), new T.Color()] }, uFlat: { value: 0 } };
    this.mesh = new T.Mesh(plate(), new T.ShaderMaterial({
      uniforms: u, blending: T.NoBlending,
      vertexShader: `
        uniform float uThick; varying vec3 vAt, vN, vEye, vWorld, vNw;
        void main() {
          float a = normal.z * 1.5708, h = uThick * .5, b = min(.045, h * .8);
          vec3 p = vec3(position.xy - normal.xy * b * (1. - sin(a)), position.z * (h - b * (1. - cos(a))));
          vN = vec3(normal.xy * sin(a), position.z * cos(a)); vAt = p;
          vec4 w = modelMatrix * vec4(p, 1.); vWorld = w.xyz; vNw = mat3(modelMatrix) * vN;
          vEye = (inverse(modelMatrix) * vec4(cameraPosition, 1.)).xyz;
          gl_Position = projectionMatrix * viewMatrix * w;
        }`,
      fragmentShader: `
        uniform sampler2D uFaceA, uFaceB; uniform float uThick, uFlat; uniform vec3 uTint[2];
        varying vec3 vAt, vN, vEye, vWorld, vNw;
        /* 유리 속 p에서 d로 나아간 빛이 한가운데의 그림에 닿는 자리. 겉면과 옆면에서는 거울처럼 되돌아옵니다 */
        vec2 sink(vec3 p, vec3 d) {
          float h = uThick * .5, z = abs(p.z), w = d.z * sign(p.z), k = w < 0. ? z / max(-w, .09) : (2. * h - z) / max(w, .09);
          return abs(mod(p.xy + d.xy * k + 3., 4.) - 2.) - 1.;
        }
        vec3 face(vec2 q, float front) { vec2 at = vec2(q.x * front, -q.y) * .5 + .5; return front > 0. ? texture2D(uFaceA, at).rgb : texture2D(uFaceB, at).rgb; }
        void main() {
          vec3 v = normalize(vEye - vAt), n = normalize(vN), vw = normalize(cameraPosition - vWorld), nw = normalize(vNw);
          float nv = clamp(dot(n, v), 0., 1.), front = vAt.z >= 0. ? 1. : -1., edge = 1. - smoothstep(.72, .98, abs(n.z));
          vec3 c = face(sink(vAt, refract(-v, n, .67)), front);
          c = mix(c, c * 1.35 + .02, edge);
          // 유리에 비친 무대: 밑에서는 글쇠의 빛이, 뒤에서는 커튼이 올라옵니다
          vec3 r = reflect(-vw, nw), hue = mix(uTint[0], uTint[1], smoothstep(-.7, .7, r.x));
          float f = .04 + .96 * pow(1. - nv, 5.);
          vec3 room = hue * (1.7 * smoothstep(.05, -.75, r.y) + .8 * smoothstep(.1, -.8, r.z) * smoothstep(.75, .1, abs(r.y))) + vec3(.9) * smoothstep(.93, .985, r.y);
          vec3 lit = c * (1. - f) + room * (f + .05 * edge);
          lit += edge * hue * .22;
          gl_FragColor = vec4(mix(lit, c, uFlat), 1.);
          #include <colorspace_fragment>
        }`,
    }));
    this.mesh.matrixAutoUpdate = false;
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
  }
  dive(u) { return smoother(span(u, 0.3, 1.0)) * (1 - smoother(span(u, 3.0, END))); }
  /** asp: 화면의 가로를 세로로 나눈 값. 세로로 긴 화면에서는 표지가 잘리지 않게 표지 쪽을 더 봅니다 */
  view(u, asp = 2) {
    const v = course(PATH, u);
    const k = asp < 1 ? 0.45 * this.free(u) : 0;
    if (k) { const p = course(TRIP, u); for (const i of [0, 1, 2]) v[3 + i] = lerp(v[3 + i], p[i], k); }
    return v;
  }
  /** 표지가 화면에서 떨어진 정도 */
  free(u) { return smoother(span(u, AWAY[0], AWAY[1])) * (1 - smoother(span(u, AWAY[2], AWAY[3]))); }
  turn(u) {
    let i = 0;
    while (i < TURNS.length && u >= TURNS[i] - 0.12) i++;
    return i ? [i - 1, span(u, TURNS[i - 1] - 0.12, TURNS[i - 1] + 0.42)] : [0, 0];
  }
  /** 화면 밑에서 둥글게 퍼져 나가는 물결 */
  wave(x, z, u) { return smooth(0.5 + 0.5 * Math.sin(Math.hypot(x, z + 0.08) * 62 - u * 9.5)); }

  set(u, size, [a, b]) {
    const free = this.free(u);
    this.mesh.visible = free > 0;
    this.screen.over();
    if (!free) return;
    const [x, y, z, half, pitch, yaw, roll] = course(TRIP, u);
    // 곡마다 반 바퀴씩 뒤집힙니다
    const flip = TURNS.reduce((n, t) => n + smoother(span(u, t - 0.3, t + 0.3)), 0);
    const thick = smooth(span(free, 0, 0.12));                 // 유리의 두께는 떨어지는 순간에 자랍니다
    const h = lerp(ART.h * PX * size, half, free);
    const pad = this.tablet.pad.matrix;
    P.set(...HOME, PAD.z + (THICK / 2) * h * thick + 0.0002).applyMatrix4(pad).lerp(V.set(x, y, z), free);
    Q.setFromRotationMatrix(pad).slerp(QA.setFromEuler(E.set(pitch * RAD, yaw * RAD, roll * RAD)), free).multiply(QA.setFromAxisAngle(V.set(0, 1, 0), 180 * flip * RAD));
    this.mesh.matrix.compose(P, Q, S.setScalar(h));
    this.mesh.matrixWorldNeedsUpdate = true;
    const i = Math.min(TURNS.length - 1, Math.floor(flip + 1e-6));
    const [front, back] = i % 2 ? [i + 1, i] : [i, i + 1];
    const { u: v, screen } = this;
    [v.uFaceA.value, v.uFaceB.value] = [screen.arts[this.list[front]], screen.arts[this.list[back]]];
    v.uTint.value[0].copy(a);
    v.uTint.value[1].copy(b);
    v.uThick.value = Math.max(0.004, THICK * thick);
    v.uFlat.value = 1 - thick;
    this.slab.half.set(h, h, (THICK / 2) * h);
    this.slab.inverse.copy(M.compose(P, Q, S.set(1, 1, 1))).invert();
    V.copy(P).applyMatrix4(M.copy(pad).invert());
    this.screen.over((V.x - PAD.x) / PX, (PAD.y - V.y) / PX, (h / PX) * 0.94, (V.z - PAD.z) / PX);
  }
  /** 무대에 오를 곡 넷 (js/screen.js의 SONGS에서의 번호) */
  list = [0, 1, 2, 3];
}
