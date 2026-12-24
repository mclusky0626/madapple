/* =====================================================================
   비 내리는 젖은 바닥. 방울이 닿는 자리마다 작은 왕관이 솟고, 물결이 고리로 번집니다.

   고리들은 화면 밖의 지도 한 장에 그립니다. 지도에는 높이가 아니라 기울기와 그 제곱을 적습니다. 화면에서는 점마다 물에 닿는
   자리를 구해 그 기울기만큼 꺾인 쪽의 도시를 읽고, 멀거나 초점에서 벗어나 기울기가 뭉개진 만큼은 비친 불빛을 세로로 늘입니다.
   지도는 사방으로 이어지므로 끝없는 바닥에 되풀이해 깔리고, 왕관은 초점 둘레의 것만 세웁니다.
   ===================================================================== */
import { T, smooth, span } from './stage.js';
import { LIFE, Splash, pace, pick } from './splash.js';

const TILE = 26;                    // 지도 한 장의 너비 (cm)
const SIZE = 384;
const MANY = 150;                   // 지도 한 장에 떨어지는 자리
const ROUND = 3.4;                  // 한 자리에 다시 떨어지기까지 (비의 시계)
const LEAD = 0.35;                  // 그 가운데 떨어지고 있는 동안
const CROWNS = 34;                  // 한꺼번에 세우는 왕관
const NEAR = 0.55;                  // 초점까지의 거리에 견주어 이보다 앞에는 세우지 않습니다. 도형은 흐려지지 못합니다

const RING_V = /* glsl */`
  in vec4 aRing;                    // 자리(0..1), 나이, 세기
  out vec2 vQ; flat out vec2 vIs;
  void main() {
    float t = aRing.z, wide = min(.6 + t * .95, 3.6);
    vec2 c = aRing.xy, turn = 1. - 2. * step(.5, c);                        // 끝에 걸친 고리는 맞은편에도 그립니다
    vQ = position.xy * wide; vIs = vec2(t, aRing.w);
    c += turn * vec2(COPY);
    vec2 p = (c + position.xy * wide / ${TILE.toFixed(1)}) * 2. - 1.;
    gl_Position = t > 0. && aRing.w > .001 ? vec4(p, 0., 1.) : vec4(2., 2., 2., 1.);
  }`;
const RING_F = /* glsl */`
  precision highp float;
  in vec2 vQ; flat in vec2 vIs;
  out vec4 color;
  void main() {
    float r = length(vQ), t = vIs.x, front = .18 + t * .72, x = r - front, wide = .2 + .1 * t;
    if (x > wide * 2.4) discard;
    // 앞쪽의 물결일수록 촘촘합니다. 떨어진 자리에는 잠깐 우묵한 웅덩이가 남습니다
    float near = exp(-t * 2.4) * exp(-r * r * 9.) * sin(min(r * 9., 3.14159)) * -1.6;
    float s = sin(x * (13. + 3. * x)) * exp(-x * x / (wide * wide)) * exp(-t * .62) / sqrt(1. + r * 1.6) * smoothstep(0., .12, t) * smoothstep(${(ROUND - LEAD).toFixed(2)}, 2.1, t) + near;
    vec2 g = vQ / max(r, .02) * s * vIs.y;
    color = vec4(g, g * g);
  }`;

/** 물에 비친 도시를 읽는 식. SEOUL과 LENS 다음에 붙입니다 */
export const FILM = /* glsl */`
  uniform sampler2D uFilm; uniform vec3 uAhead; uniform float uPixel, uFocus;
  vec3 puddle(vec3 d, vec2 p, float t) {
    float slant = max(-d.y, .02), z = t * dot(d, uAhead), foot = max(.2 * abs(z - uFocus) / uFocus, t * uPixel);        // 초점에서 벗어난 만큼 물결도 뭉개집니다
    float lod = log2(max(foot / sqrt(slant) * ${(SIZE / TILE).toFixed(3)}, 1.));
    vec4 m = textureLod(uFilm, p / ${TILE.toFixed(1)}, lod);
    vec2 s = m.xy;
    float loose = dot(max(m.zw - s * s, 0.), vec2(1.)) + .0006;
    vec3 N = normalize(vec3(-s.x, 1., -s.y)), M = reflect(d, N);
    M.y = abs(M.y);
    vec2 b = where(M);
    float wide = min(2. * sqrt(loose) * 57.29578, 16.), fine = log2(1. + wide * ${(0.62 * 21.3 * 0.6).toFixed(2)});
    vec3 c = lens(vec2(b.x, abs(b.y - wide * .5)) * ZOOM, fine) + lens(vec2(b.x, b.y + wide * .5) * ZOOM, fine);
    float F = .02 + .98 * pow(1. - clamp(dot(-d, N), 0., 1.), 5.);
    return c * mix(F, 1., .1) * .575 + vec3(.0062, .0046, .0052);                  // 바닥이 머금은 옅은 불빛까지
  }`;

const [AT, UP] = [new T.Vector3(), new T.Vector3(0, 1, 0)];

export class Puddle {
  /** u: 비와 함께 쓰는 값들, light: 이어버드를 비추는 조명의 값들 */
  constructor(u, light) {
    this.map = new T.WebGLRenderTarget(SIZE, SIZE, { type: T.HalfFloatType, depthBuffer: false, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter, wrapS: T.RepeatWrapping, wrapT: T.RepeatWrapping });
    u.uFilm.value = this.map.texture;
    this.rings = new T.InstancedBufferAttribute(new Float32Array(MANY * 4), 4);
    this.rings.setUsage(T.DynamicDrawUsage);
    this.scene = new T.Scene();
    this.cam = new T.PerspectiveCamera();
    for (const copy of ['0., 0.', '1., 0.', '0., 1.', '1., 1.']) {
      const g = new T.InstancedBufferGeometry();
      g.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
      g.setIndex([0, 1, 2, 0, 2, 3]);
      g.setAttribute('aRing', this.rings);
      g.instanceCount = MANY;
      const m = new T.Mesh(g, new T.ShaderMaterial({ glslVersion: '300 es', vertexShader: RING_V.replace('COPY', copy), fragmentShader: RING_F, depthTest: false, depthWrite: false, transparent: true, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneFactor }));
      m.frustumCulled = false;
      this.scene.add(m);
    }
    this.crowns = new Splash({ ...light, ...u }, CROWNS, false, NEAR);
    this.phase = Array.from({ length: MANY }, (_, i) => pick(i, 41));
  }
  /** 비의 시계가 clock일 때의 바닥. eye는 카메라, ahead는 보는 쪽, focus는 초점까지의 거리, lean은 바람에 쏠리는 정도,
      words는 왼쪽에 글이 떠 있는 정도, edge는 그 글의 오른쪽 끝 (보는 쪽에서 벌어진 각도의 탄젠트), open은 노래의 바닥이 번진 반지름, back은 거꾸로 돌아가는 중인지 */
  step(clock, eye, ahead, focus, { lean, words = 0, edge = 0, open = 0, back = false }) {
    const { rings, crowns, phase } = this;
    const live = [];
    const [cx, cz] = [eye.x + ahead.x * focus, eye.z + ahead.z * focus];
    const flat = Math.hypot(ahead.x, ahead.z) || 1;
    for (let i = 0; i < MANY; i++) {
      const q = clock / ROUND + phase[i];
      const n = Math.floor(q);
      const age = (q - n) * ROUND - LEAD;
      const [x, z, k] = [pick(i, n), pick(n + 0.5, i), pick(i + 0.25, n + 0.75)];
      const size = 0.17 + 0.14 * k + 0.42 * k ** 4;                            // 잔 것이 많고 큰 것은 드뭅니다
      rings.setXYZW(i, x, z, age, 0.35 + 1.1 * size);
      const old = age < 0 ? age : age / pace(size);
      if (old > LIFE) continue;
      const [wx, wz] = [x * TILE + Math.round((cx - x * TILE) / TILE) * TILE, z * TILE + Math.round((cz - z * TILE) / TILE) * TILE];
      if (open > 0 && (Math.hypot(wx, wz) < open) !== back) continue;           // 노래의 바닥으로 바뀐 자리에는 튀지 않습니다
      const [dx, dz] = [wx - eye.x, wz - eye.z];
      const far = dx * ahead.x + dz * ahead.z - eye.y * ahead.y;
      // 글 뒤에서는 왕관이 낮게 튀어 글을 가리지 않습니다
      const side = words > 0 ? (dz * ahead.x - dx * ahead.z) / flat / far : 0;
      if (far > focus * NEAR && far < focus * 2.3) live.push([far, wx, wz, old, size * (1 - 0.72 * words * smooth(span(side, edge + 0.08, edge - 0.04))), k]);
    }
    rings.needsUpdate = true;
    live.sort((a, b) => b[0] - a[0]);
    crowns.begin();
    for (const [, x, z, old, size, k] of live.slice(-CROWNS)) crowns.put(AT.set(x, 0, z), UP, old, size, k, 0, lean.x, lean.z);
    crowns.end();
  }
  render(gl) {
    gl.setRenderTarget(this.map);
    gl.render(this.scene, this.cam);
    gl.setRenderTarget(null);
  }
}
