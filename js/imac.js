/* =====================================================================
   iMac. 일곱 가지 색이 도형 하나를 나눠 씁니다.

     const kit = await loadImac();
     const mac = kit.make('blue');
     scene.add(mac.root, mac.twin);
     mac.place(x, z, yaw);                  바닥의 한 점에 세웁니다. 각도는 도, 0이면 앞(+z)을 봅니다
     mac.wear('pink');                      색을 갈아입습니다
     mac.lean(12);                          고개를 뒤로 젖힌 각도: -5 – 20도
     mac.air.value.set(1, .9, .8);          서 있는 곳의 빛깔
     mac.pane, mac.hole, mac.glare          화면에 붙은 네모 셋: 그림, 깊이만 적는 창, 유리의 반사

   원점은 바닥에 닿은 한가운데, 단위는 미터이고 크기는 실제 치수 그대로입니다. twin은 바닥에 비친 모습입니다.
   색과 거칠기는 표(assets/imac/imac.json)에 있고 꼭짓점에는 표의 몇 번째 줄인지만 적혀 있어, 표만 바꾸면 색이 바뀝니다.
   모델을 다듬은 과정은 tools/imac/에 있습니다.
   ===================================================================== */
import { T, RAD, glb, asset, unpack } from './stage.js';

export const COLORS = ['blue', 'purple', 'pink', 'orange', 'yellow', 'green', 'silver'];
export const WIDE = 0.549;                                 // 몸통의 너비
export const THICK = 0.0115;                               // 두께
export const EYE = 0.3027;                                 // 화면 한가운데의 높이
const ROWS = 32;
const AXIS = [0.1805, 0];                                  // 고개를 젖히는 축 (y, z). z는 표에서 읽습니다
const FLIP = new T.Matrix4().makeScale(1, -1, 1);

function paint(u, glass) {
  const m = new T.MeshStandardMaterial({ dithering: true });
  if (glass) { m.transparent = true; m.depthWrite = false; }
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\nattribute vec2 _mat; uniform vec4 uTable[${ROWS * 2}]; flat varying vec4 vPaint; flat varying vec2 vFeel; varying float vAo, vUp;`)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n{ int row = int(_mat.x * 255. + .5) * 2; vPaint = uTable[row]; vec4 more = uTable[row + 1]; vFeel = vec2(vPaint.a, more.x); vPaint.a = more.y; vAo = _mat.y; vUp = normalize(mat3(modelMatrix) * normal).y; }');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nflat varying vec4 vPaint; flat varying vec2 vFeel; varying float vAo, vUp; uniform vec3 uAir, uEarth;')
      .replace('#include <color_fragment>', 'diffuseColor = vPaint;')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = max(vFeel.x, .06);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vFeel.y;')
      .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse *= vAo; reflectedLight.indirectSpecular *= vAo * mix(.12, 1., vAo);')
      .replace('#include <opaque_fragment>', 'outgoingLight *= mix(uEarth, uAir, smoothstep(-.9, .5, vUp));\n#include <opaque_fragment>');
  };
  m.customProgramCacheKey = () => `imac-${glass}`;
  return m;
}

export async function loadImac() {
  const [file, book] = await Promise.all([glb('assets/imac/imac.glb'), fetch(asset('assets/imac/imac.json')).then((r) => { if (!r.ok) throw new Error('imac'); return r.json(); })]);
  const geo = {};
  file.scene.traverse((o) => { if (o.isMesh) geo[(o.userData.name || o.name).replace(/^imac[/_]?/, '')] = unpack(o); });
  const { o, v, w, h } = book.face;
  // 화면 네모: 왼쪽 위 모서리 o에서 오른쪽으로 w, 아래(v)로 h
  const quad = (out) => {
    const g = new T.BufferGeometry();
    const [ny, nz] = [v[2], -v[1]];
    const at = (x, y) => [o[0] + x * w, o[1] + v[1] * h * y + ny * out, o[2] + v[2] * h * y + nz * out];
    g.setAttribute('position', new T.Float32BufferAttribute([at(0, 1), at(1, 1), at(1, 0), at(0, 0)].flat(), 3));
    g.setAttribute('normal', new T.Float32BufferAttribute([0, ny, nz, 0, ny, nz, 0, ny, nz, 0, ny, nz], 3));
    g.setAttribute('uv', new T.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    return g;
  };
  const kit = { book, geo, quad: quad(0.0003), face: { o, v, w, h } };
  kit.make = (color, pane) => new Imac(kit, color, pane);
  return kit;
}

class Imac {
  constructor(kit, color, pane) {
    this.kit = kit;
    this.table = Array.from({ length: ROWS * 2 }, () => new T.Vector4(0, 0, 0, 1));
    this.air = { value: new T.Vector3(1, 1, 1) };
    this.earth = { value: new T.Vector3(1, 1, 1) };        // 밑을 보는 면이 땅에서 받는 빛깔
    kit.book.mats.forEach(([r, g, b, rough, metal, alpha], i) => { this.table[i * 2].set(r, g, b, rough); this.table[i * 2 + 1].set(metal, alpha, 0, 0); });
    this.wear(color);
    const u = { uTable: { value: this.table }, uAir: this.air, uEarth: this.earth };
    const [solid, glass] = [paint(u, false), paint(u, true)];
    const { geo, quad } = kit;
    const mesh = (g, m, order) => { const x = new T.Mesh(g, m); x.renderOrder = order; x.frustumCulled = false; return x; };
    const build = (order, own) => {
      const root = new T.Group();
      const head = new T.Group();
      const body = new T.Group();
      const z = AXIS[1];
      head.position.set(0, AXIS[0], z);
      body.position.set(0, -AXIS[0], -z);
      head.add(body);
      root.add(head, mesh(geo.stand, solid, order));
      body.add(mesh(geo.body, solid, order), mesh(geo['glass:body'] || geo.glassbody, glass, order + 1));
      if (own) {
        this.hole = mesh(quad, new T.MeshBasicMaterial({ colorWrite: false }), -9);
        this.glare = mesh(quad, new T.MeshStandardMaterial({ color: 0, roughness: 0.09, metalness: 0, transparent: true, blending: T.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }), 6);
        body.add(this.hole, this.glare);
      }
      const p = mesh(quad, pane(), own ? 4 : order);
      body.add(p);
      return { root, head, pane: p, body };
    };
    const [real, twin] = [build(1, true), build(-7, false)];
    this.root = real.root;
    this.face = real.body;                                 // 화면 네모가 놓인 자리
    this.heads = [real.head, twin.head];
    this.pane = real.pane;
    this.twin = twin.root;
    this.twinPane = twin.pane;
    this.twin.matrixAutoUpdate = false;
    this.lean(0);
  }
  wear(color) {
    if (color === this.color) return;
    this.color = color;
    for (const [row, r, g, b, rough, metal] of this.kit.book.wear[COLORS.indexOf(color)]) { this.table[row * 2].set(r, g, b, rough); this.table[row * 2 + 1].x = metal; }
  }
  /** 선택이 바뀌는 동안만 칠과 금속의 거칠기를 함께 섞습니다. */
  blend(weights) {
    this.color = null;
    const { wear } = this.kit.book;
    for (const [row] of wear[0]) {
      this.table[row * 2].set(0, 0, 0, 0);
      this.table[row * 2 + 1].x = 0;
    }
    weights.forEach((k, i) => {
      if (!k) return;
      for (const [row, r, g, b, rough, metal] of wear[i]) {
        const paint = this.table[row * 2];
        paint.x += r * k;
        paint.y += g * k;
        paint.z += b * k;
        paint.w += rough * k;
        this.table[row * 2 + 1].x += metal * k;
      }
    });
  }
  lean(deg) { for (const h of this.heads) h.rotation.x = -deg * RAD; }
  place(x, z, yaw = 0, y = 0) {
    this.root.position.set(x, y, z);
    this.root.rotation.y = yaw * RAD;
    this.root.updateMatrixWorld(true);
    this.twin.matrix.multiplyMatrices(FLIP, this.root.matrixWorld);
    this.twin.updateMatrixWorld(true);
  }
}
