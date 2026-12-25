/* =====================================================================
   3D 무대. 캔버스 한 장이 화면을 덮고, 그 밑에 진짜 앱(DOM)이 깔립니다.

   기기의 화면 자리에는 캔버스에 구멍을 뚫어 둡니다. 그래서 앞을 지나는 다른 기기가
   DOM을 정말로 가리고, 유리의 반사도 DOM 위에 얹힙니다.
   카메라 행렬 하나를 three.js와 CSS matrix3d가 함께 쓰므로 둘은 어긋나지 않습니다.
   ===================================================================== */
import * as T from '../vendor/three.min.js';

export { T };
export const RAD = Math.PI / 180;
export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (t) => { t = clamp(t); return t * t * (3 - 2 * t); };
export const smoother = (t) => { t = clamp(t); return t * t * t * (t * (t * 6 - 15) + 10); };
export const span = (v, a, b) => clamp((v - a) / (b - a));
/** [자리, 값, 완급] 표에서 자리 s의 값을 읽습니다 */
export function track(t, s) {
  if (s <= t[0][0]) return t[0][1];
  for (let i = 1; i < t.length; i++) if (s < t[i][0]) { const [a, b] = [t[i - 1], t[i]]; return lerp(a[1], b[1], (b[2] || smooth)((s - a[0]) / (b[0] - a[0]))); }
  return t[t.length - 1][1];
}
/** 때마다의 값을 적은 표 [[때, 값, 값, …], …]를 따라 휘어 지나갑니다. 줄과 줄 사이에서 멈추지 않습니다. log에 적은 칸은 배율로 셈합니다 */
export function course(table, u, log = []) {
  const n = table.length;
  u = clamp(u, table[0][0], table[n - 1][0]);
  let i = 0;
  while (i < n - 2 && u > table[i + 1][0]) i++;
  const h = table[i + 1][0] - table[i][0];
  const t = (u - table[i][0]) / h;
  const [t2, t3] = [t * t, t * t * t];
  return table[0].slice(1).map((_, k) => {
    const c = k + 1;
    const far = log.includes(c);
    const val = (j) => (far ? Math.log(table[j][c]) : table[j][c]);
    const rise = (j) => (val(j + 1) - val(j)) / (table[j + 1][0] - table[j][0]);
    const slope = (j) => { if (j === 0 || j === n - 1) return 0; const [p, q] = [rise(j - 1), rise(j)]; return p * q <= 0 ? 0 : (2 * p * q) / (p + q); };
    const v = val(i) * (2 * t3 - 3 * t2 + 1) + slope(i) * h * (t3 - 2 * t2 + t) + val(i + 1) * (3 * t2 - 2 * t3) + slope(i + 1) * h * (t3 - t2);
    return far ? Math.exp(v) : v;
  });
}
export const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
export const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
/** 다음 화면이 그려질 때까지 기다립니다 */
export const breath = () => new Promise((ok) => requestAnimationFrame(() => setTimeout(ok)));
/** 오래 걸리는 일을 화면마다 ms씩만 나누어 합니다. job은 쉬어도 되는 곳마다 yield를 적어 둔 함수를 부른 것입니다 */
export async function sip(job, ms = 3) {
  for (;;) {
    await breath();
    const end = performance.now() + ms;
    do { const { done, value } = job.next(); if (done) return value; } while (performance.now() < end);
  }
}

const root = new URL('../', import.meta.url).href;
export const asset = (path) => root + path;

let loader = null;
export function glb(path) {
  if (!loader) { loader = new T.GLTFLoader(); loader.setMeshoptDecoder(T.MeshoptDecoder); }
  return loader.loadAsync(asset(path));
}
export async function picture(path) {
  const img = new Image();
  img.src = asset(path);
  await img.decode();
  return img;
}
export function texture(img, srgb = true) {
  const t = new T.Texture(img);
  if (srgb) t.colorSpace = T.SRGBColorSpace;
  t.flipY = false;
  t.anisotropy = 8;
  t.needsUpdate = true;
  return t;
}

/** 압축을 풀어 미터 단위의 도형으로 바꿉니다. 압축된 좌표는 묶음마다 자(배율)가 달라, 그대로 두면 경첩과 자판이 엉뚱하게 움직입니다 */
export function unpack(mesh) {
  const src = mesh.geometry;
  const g = new T.BufferGeometry();
  g.setIndex(src.index);
  for (const [k, a] of Object.entries(src.attributes)) {
    const f = new Float32Array(a.count * a.itemSize);
    for (let i = 0; i < a.count; i++) for (let c = 0; c < a.itemSize; c++) f[i * a.itemSize + c] = a.getComponent(i, c);
    g.setAttribute(k, new T.BufferAttribute(f, a.itemSize));
  }
  mesh.updateMatrix();
  g.applyMatrix4(mesh.matrix);
  mesh.position.set(0, 0, 0);
  mesh.quaternion.identity();
  mesh.scale.set(1, 1, 1);
  return g;
}
/** 값 하나를 부드럽게 따라가게 하는 스프링 */
export class Spring {
  constructor(v = 0, stiff = 90, damp = 19) { this.v = this.to = v; this.s = 0; this.k = stiff; this.d = damp; }
  jump(v) { this.v = this.to = v; this.s = 0; return this; }
  step(dt) {
    const n = Math.max(1, Math.ceil(dt / 0.006));
    const h = dt / n;
    for (let i = 0; i < n; i++) { this.s += ((this.to - this.v) * this.k - this.s * this.d) * h; this.v += this.s * h; }
    if (this.still) this.jump(this.to); // 눈에 안 보일 만큼 남으면 멈춥니다. 그래야 그리기도 멈춥니다
    return this.v;
  }
  get still() { return Math.abs(this.to - this.v) < 1e-4 && Math.abs(this.s) < 1e-3; }
}

/** 지난번과 달라진 값이 있는지 봅니다. 아무것도 안 움직이면 그리지 않으려고 씁니다 */
export class Watch {
  constructor() { this.a = []; }
  moved(...lists) {
    let n = 0;
    let hit = false;
    for (const l of lists) for (let i = 0; i < l.length; i++, n++) if (!(Math.abs(this.a[n] - l[i]) < 6e-6)) { this.a[n] = l[i]; hit = true; }
    return hit;
  }
}

/* 스튜디오 조명. 회색 방에 흰 소프트박스 몇 장을 두고 그 반사만 씁니다. 색이 있는 빛은 없습니다 */
function studio() {
  const s = new T.Scene();
  const room = new T.Mesh(new T.BoxGeometry(20, 14, 20), new T.MeshBasicMaterial({ side: T.BackSide }));
  room.material.color.setScalar(0.42);
  s.add(room);
  const panel = (w, h, x, y, z, light) => {
    const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ side: T.DoubleSide }));
    m.material.color.setScalar(light);
    m.position.set(x, y, z);
    m.lookAt(0, 0, 0);
    s.add(m);
  };
  panel(9, 6, 0, 6.8, 1.5, 6);
  panel(2.4, 11, -9, 1, 3.4, 9);
  panel(1.6, 11, 9, 1, 2.4, 10);
  panel(5, 2.4, 1.5, 3.5, 9, 2.4);
  panel(9, 5, 0, 1, -9, 3.4);
  return s;
}

const layer = (cls, tag = 'div') => { const n = document.createElement(tag); n.className = cls; return n; };
const M = new T.Matrix4();
const M2 = new T.Matrix4();
const V = new T.Vector3();
const [AT, X, Y, Z] = Array.from({ length: 4 }, () => new T.Vector3());
const Q = new T.Quaternion();

export class Stage {
  /** lit: 스튜디오의 조명을 비춥니다. 셰이더를 모두 손으로 쓴 페이지에는 필요 없습니다 */
  constructor(host, { fov = 22, lit = true } = {}) {
    this.host = host;
    this.lit = lit;
    this.back = layer('stage__dom');               // 캔버스 밑: 화면 속 진짜 앱
    this.canvas = layer('stage__gl', 'canvas');    // 3D
    this.front = layer('stage__front');            // 캔버스 위: 떠오른 유리, 손가락 자국
    this.canvas.setAttribute('aria-hidden', 'true');
    host.classList.add('stage');
    host.append(this.back, this.canvas, this.front);
    this.cam = new T.PerspectiveCamera(fov, 1, 0.02, 12);
    /* 카메라: 자리(x y z), 보는 곳(tx ty tz), 화각, 그림 전체를 미는 픽셀(sx sy).
       픽셀로 밀면 원근은 그대로라 화면 어디에 두어도 같은 모양입니다.
       q를 주면 보는 곳 대신 그 회전을 씁니다. near는 이보다 가까운 것을 그리지 않는 거리입니다 */
    this.view = { x: 0, y: 0, z: 1, tx: 0, ty: 0, tz: 0, fov, sx: 0, sy: 0 };
    this.scene = new T.Scene();
    this.grade = 0;
    this.time = 0;
    this.linger = 0;
    this._late = 0;
    this.tick = 16.7;
    this._rests = [];
    this.planes = [];
    this.measure();
    new ResizeObserver(() => { if (this.measure() && this.gl) { this.resolve(true); this.draw(); } }).observe(host);
    new IntersectionObserver((l) => { this.seen = l[l.length - 1].isIntersecting; this.wake(); }).observe(host);
    document.addEventListener('visibilitychange', () => this.wake());
  }

  /** WebGL을 켜고 build(this)로 장면을 채웁니다. 셰이더를 다 만든 뒤에 첫 장면을 그립니다 */
  async start(build) {
    const page = document.documentElement;
    page.classList.add('is-warming');
    let last = 0;
    const listen = (t) => { if (last) this.hear(t - last); last = t; if (page.classList.contains('is-warming')) requestAnimationFrame(listen); };
    requestAnimationFrame(listen);
    try { return await this.open(build); } finally {
      // 옅게 보여 둔 글과 단추가 서서히 사라지면 그 움직임이 페이지가 열리는 순간을 0.1초 붙듭니다. 두 프레임 동안은 곧바로 거둡니다
      page.classList.replace('is-warming', 'is-warmed');
      requestAnimationFrame(() => requestAnimationFrame(() => page.classList.remove('is-warmed')));
    }
  }
  async open(build) {
    const gl = new T.WebGLRenderer({ canvas: this.canvas, antialias: true, alpha: true });
    if (!gl.capabilities.isWebGL2) throw new Error('webgl2');
    /* 셰이더의 flat 값은 세모의 마지막 꼭짓점에서 읽는 것이 WebGL의 약속인데, Windows와 Apple의 그래픽은 첫 꼭짓점에서 읽습니다. 브라우저는 그 차이를 메우느라
       세모마다 단계를 하나 더 거치고, 도형이 많은 장면은 그것만으로 네 배까지 느려집니다. 우리가 쓰는 값은 세 꼭짓점에서 모두 같으므로 첫 꼭짓점에서 읽게 합니다 */
    const first = gl.getContext().getExtension('WEBGL_provoking_vertex');
    if (first) first.provokingVertexWEBGL(first.FIRST_VERTEX_CONVENTION_WEBGL);
    gl.toneMapping = T.NeutralToneMapping;
    gl.toneMappingExposure = 1.3;
    this.gl = gl;
    const made = build(this);                      // 파일부터 부탁해 두고, 받는 동안 조명을 굽습니다
    if (this.lit) {
      const pm = new T.PMREMGenerator(gl);
      this.scene.environment = pm.fromScene(studio(), 0.015).texture;
      pm.dispose();
    }
    await made;
    this.resolve(true);
    this.aim();
    await this.warm();
    this.canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.gl = null; this.host.classList.remove('is-3d'); this.host.dispatchEvent(new Event('stage-lost')); });
    this.canvas.addEventListener('webglcontextrestored', () => location.reload()); // 오래 덮어 두었다 열면 그림판이 비어 있습니다. 새로 그리는 편이 확실합니다
    this.host.classList.add('is-3d');
    this.ready = true;
    this.wake();
    return this;
  }

  /** 파일을 받는 동안 셰이더부터 맡깁니다. lamps는 다 차려진 장면에 있을 방향광의 수입니다. 셰이더는 그 수에 맞춰 만들어집니다 */
  ahead(what, lamps = 0) {
    const lights = Array.from({ length: lamps }, () => new T.DirectionalLight());
    if (lamps) this.scene.add(...lights);
    this.gl.compile(what, this.cam, this.scene);
    if (lamps) this.scene.remove(...lights);
  }

  /* 셰이더는 미리 만들어 두어도, 처음 그리는 순간에야 그래픽카드가 마저 다듬습니다. 그때마다 화면이 0.2초씩 멈춥니다.
     그래서 보이기 전에 화면 한구석의 몇 픽셀에 모든 것을 한 번씩 그려 두고, 다 될 때까지 기다립니다.
     따로 그리는 그림이 있거나 나중에야 나오는 것이 있는 페이지는 onwarm에서 미리 꺼내 둡니다.
     셰이더 하나라도 처음 지나는 갈림길에서는 또 멈추므로, onwarm이 돌려준 함수마다 모습을 바꿔 한 번씩 더 그립니다.
     글과 단추도 마찬가지라, 나중에야 나오는 것(data-warm)은 페이지가 열리는 동안 눈에 띄지 않을 만큼 옅게 보여 둡니다.
     onwarm에서 바꾼 글이 있으면 linger에 적은 만큼 (ms) 더 보여 둡니다.

     같은 일을 두 번 합니다. 처음에는 그리지 않고 셰이더만 모두 맡깁니다. 셰이더는 여럿을 한꺼번에 만들 수 있는데,
     그리면서 만들면 하나씩 차례로 기다리게 되어 페이지가 몇 초 늦게 열립니다 */
  async warm() {
    const { gl, scene, cam } = this;
    const seen = wait(this.linger);
    const once = () => {
      const all = [];
      scene.traverse((o) => { all.push([o, o.visible, o.frustumCulled]); o.visible = true; o.frustumCulled = false; });
      const looks = (this.onwarm && this.onwarm(gl, cam)) || [];
      gl.setViewport(0, 0, 4, 4);
      for (const look of [() => {}, ...looks]) { look(); gl.render(scene, cam); }
      gl.setViewport(0, 0, this.w, this.h);
      for (const [o, visible, culled] of all) { o.visible = visible; o.frustumCulled = culled; }
    };
    const { render } = gl;
    gl.render = (what, eye) => gl.compile({ traverse: (f) => what.traverseVisible(f), traverseVisible() {} }, eye, what);
    try { once(); } finally { gl.render = render; }
    while (!gl.info.programs.every((p) => p.isReady())) await wait(10);
    once();
    const x = gl.getContext();
    const done = x.fenceSync(x.SYNC_GPU_COMMANDS_COMPLETE, 0);
    x.flush();
    for (let i = 0; done && i < 300 && x.getSyncParameter(done, x.SYNC_STATUS) !== x.SIGNALED; i++) await wait(16);
    await seen;
  }

  /* 휴대폰의 주소창은 아래로 넘기면 접히고 거꾸로 넘기면 다시 나옵니다. 그때마다 달라지는 innerHeight로 자리를 재면 장면이 앞뒤로 튑니다.
     그래서 넘긴 거리와 구도는 주소창이 접혔을 때의 높이 h로 재고, 주소창이 나온 채로 열리는 첫 장면만 그때의 높이 low에 맞춥니다. 둘 다 주소창을 따라 바뀌지 않고, 컴퓨터에서는 서로 같습니다 */
  measure() {
    const w = this.host.clientWidth;
    const h = this.host.clientHeight;
    if (!w || !h || (w === this.w && h === this.h)) return false;
    this.w = w;
    this.h = h;
    this.low = Math.min(h, parseFloat(getComputedStyle(this.host).minHeight) || h);
    if (this.onresize) this.onresize(w, h);
    return true;
  }

  /* ---------- 느린 기기 ----------
     프레임이 계속 늦으면 한 단계씩 성기게 그립니다. 화면 속 앱의 글도 3D가 그리므로, 화면이 작은 기기에서는 글이 읽히는 데까지만 낮춥니다.
     캔버스 크기를 바꾸는 순간 WebKit은 그림을 한 장 비우므로, 낮춘 해상도는 되돌리지 않습니다 */
  resolve(force) {
    const px = this.w * this.h;
    const full = Math.min(2, Math.max(devicePixelRatio || 1, this.fine || 1), Math.sqrt(5.6e6 / px));
    const k = Math.min(full, Math.max([2, 1.5, 1.2, 1][this.grade], Math.sqrt(7.5e5 / px)));
    if (!force && k === this._ratio) return;
    this._ratio = k;
    this.gl.setPixelRatio(k);
    this.gl.setSize(this.w, this.h, false);
    if (this.onratio) this.onratio(this.canvas.width, this.canvas.height);
  }
  /** 그리지 않을 때의 간격을 모아 브라우저의 박자를 압니다. iPhone의 저전력 모드나 배터리를 아끼는 Chrome은 할 일이 없어도 1초에 30번만 부르는데,
      그것을 늦은 것으로 세면 빠른 기기의 그림까지 흐려집니다. 마흔 번 가운데 다섯 번도 그보다 빠르지 않았으면 그런 때로 봅니다 */
  hear(gap) {
    const all = this._rests;
    all.push(gap);
    if (all.length > 40) all.shift();
    if (all.length > 12) this.tick = [...all].sort((a, b) => a - b)[all.length >> 3] > 25 ? 33.4 : 16.7;
  }
  beat(gap) {
    if (gap > 400 || this.pinned) return; // 탭을 옮겼다 온 경우는 세지 않습니다
    this._late = Math.max(0, this._late + (gap > this.tick * 1.44 ? 1 : -0.4));
    if (this._late > 14 && this.grade < 3) { this.grade++; this._late = 0; this.resolve(); }
  }

  /* ---------- 돌리기 ---------- */
  wake() {
    if (this._raf || !this.ready || !this.seen || document.hidden) return;
    this._last = 0;
    const step = (t) => {
      this._raf = 0;
      if (!this.seen || document.hidden || !this.gl) return;
      const gap = this._last ? t - this._last : 0;
      this._last = t;
      const dt = Math.min(0.05, (gap || 16) / 1000);
      this.time += dt;
      this._raf = requestAnimationFrame(step);
      const still = this.onframe && this.onframe(dt, this.time) === false;
      if (still && this.shown) { if (gap) this.hear(gap); return; } // 달라진 것이 없으면 그리지 않습니다. 맨 처음 한 장은 꼭 그립니다
      this.shown = true;
      this.beat(gap);
      this.draw();
    };
    this._raf = requestAnimationFrame(step);
  }
  /** 카메라를 지금 보는 자리(k = 0)에서 과녁(k = 1)으로 끌고 갑니다. 과녁은 보는 곳 at, 방향 q, 가로로 보이는 너비 wide1 (m), 화각 fov이고, floor보다 낮게는 내려가지 않습니다.
      보이는 너비가 같은 비율로 줄어들고 보는 곳은 그만큼만 옮겨 가므로, 어디서 출발하든 과녁을 향해 곧장 빨려 듭니다 */
  rush(k, at, q, wide1, fov, floor = -1e3) {
    const v = this.view;
    const asp = this.w / this.h;
    AT.set(v.tx, v.ty, v.tz);
    Z.set(v.x, v.y, v.z).sub(AT);
    const wide0 = Z.length() * 2 * Math.tan((v.fov * RAD) / 2) * asp;
    X.set(0, 1, 0).cross(Z).normalize();
    Q.setFromRotationMatrix(M.makeBasis(X, Y.copy(Z).cross(X).normalize(), Z.normalize()));
    const wide = Math.exp(lerp(Math.log(wide0), Math.log(wide1), k));
    AT.lerp(at, wide0 > wide1 ? (wide0 - wide) / (wide0 - wide1) : k);
    v.fov = lerp(v.fov, fov, k);
    v.q = Q.slerp(q, k);
    Z.set(0, 0, 1).applyQuaternion(Q);
    // 바닥에 닿기 전에 멈춥니다
    const room = Z.y < -1e-3 ? (AT.y - floor) / -Z.y : 1e3;
    const d = (1 / ((wide / (2 * Math.tan((v.fov * RAD) / 2) * asp)) ** -8 + Math.max(room, 0.01) ** -8)) ** (1 / 8);
    [v.tx, v.ty, v.tz] = AT.toArray();
    [v.x, v.y, v.z] = AT.addScaledVector(Z, d).toArray();
    v.sx *= 1 - k;
    v.sy *= 1 - k;
    v.near = clamp(d * 0.05, 0.0012, 0.02);
  }
  aim() {
    const { cam, view: v, w, h } = this;
    cam.fov = v.fov;
    cam.near = v.near || 0.02;
    cam.aspect = w / h;
    cam.position.set(v.x, v.y, v.z);
    if (v.q) cam.quaternion.copy(v.q); else cam.lookAt(v.tx, v.ty, v.tz);
    if (v.sx || v.sy) cam.setViewOffset(w, h, -v.sx, -v.sy, w, h); else cam.clearViewOffset();
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
  }
  draw() {
    if (!this.gl) return;
    this.aim();
    if (this.onaim) this.onaim();
    for (const p of this.planes) this.place(p);
    if (this.onrender) this.onrender(this.gl, this.cam);
    this.gl.render(this.scene, this.cam);
  }

  /* ---------- DOM을 3D 위의 네모에 겹치기 ----------
     plane = { el, w, h, matrix, rect: { x, y, z, w, h }, on }
     w × h      요소의 크기 (px)
     matrix     기기의 자리 (T.Matrix4)
     rect       기기 안에서 그 네모의 왼쪽 위 모서리와 크기 (미터) */
  plane(p) { p.el.style.transformOrigin = '0 0'; this.planes.push(p); return p; }
  css(matrix, rect, w, h, depth = 0) {
    M.multiplyMatrices(this.cam.projectionMatrix, this.cam.matrixWorldInverse).multiply(matrix);
    M2.set(rect.w / w, 0, 0, rect.x, 0, -rect.h / h, 0, rect.y, 0, 0, 1, rect.z + depth, 0, 0, 0, 1);
    M.multiply(M2);
    const e = M.elements;
    const W = this.w / 2;
    const H = this.h / 2;
    // 깊이는 쓰지 않으므로 z 행과 열은 비웁니다
    const m = [
      W * e[0] + W * e[3], -H * e[1] + H * e[3], 0, e[3],
      W * e[4] + W * e[7], -H * e[5] + H * e[7], 0, e[7],
      0, 0, 1, 0,
      W * e[12] + W * e[15], -H * e[13] + H * e[15], 0, e[15],
    ];
    const k = 1 / m[15];
    for (let i = 0; i < 16; i++) if (i !== 10) m[i] *= k;
    return m;
  }
  place(p) {
    const show = p.on !== false;
    if (show) {
      const m = p.m = this.css(p.matrix, p.rect, p.w, p.h, p.depth || 0);
      const t = `matrix3d(${m.map((v) => (Math.abs(v) < 1e-9 ? 0 : +v.toPrecision(8))).join(',')})`;
      if (t !== p._t) p.el.style.transform = p._t = t;
      // 뒤를 향하면 감춥니다: 세 꼭짓점이 도는 방향으로 압니다
      const at = (x, y) => { const q = m[3] * x + m[7] * y + m[15]; return [(m[0] * x + m[4] * y + m[12]) / q, (m[1] * x + m[5] * y + m[13]) / q]; };
      const [a, b, c] = [at(0, 0), at(p.w, 0), at(0, p.h)];
      p.front = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]) > 0;
    }
    const vis = show && p.front;
    if (vis !== p._vis) {
      p._vis = vis;
      // 거울 방식의 유리는 visibility만 꺼서는 자국이 남으므로 투명도도 함께 내립니다
      p.el.style.visibility = vis ? '' : 'hidden';
      p.el.style.opacity = vis ? '' : '0';
    }
  }
  /** 화면의 한 점(clientX, clientY)이 기울어진 네모 위에서는 어디인지, 그 네모의 px로 돌려줍니다 */
  local(p, x, y) {
    const r = this.host.getBoundingClientRect();
    const [u, v] = [x - r.left, y - r.top];
    const m = p.m;
    // (u, v)가 되는 (X, Y)를 두 줄짜리 연립방정식으로 풉니다
    const [a, b, c] = [m[0] - u * m[3], m[4] - u * m[7], u * m[15] - m[12]];
    const [d, e, f] = [m[1] - v * m[3], m[5] - v * m[7], v * m[15] - m[13]];
    const k = a * e - b * d;
    return [(c * e - b * f) / k, (a * f - c * d) / k];
  }
  /** 화면의 한 점에서 3D 속으로 뻗는 광선 */
  ray(x, y) {
    const r = this.host.getBoundingClientRect();
    this._ray = this._ray || new T.Raycaster();
    this._ray.setFromCamera({ x: ((x - r.left) / this.w) * 2 - 1, y: 1 - ((y - r.top) / this.h) * 2 }, this.cam);
    return this._ray.ray;
  }
  /** 3D의 한 점이 놓이는 무대 좌표 (px) */
  project(x, y, z, matrix) {
    V.set(x, y, z);
    if (matrix) V.applyMatrix4(matrix);
    V.project(this.cam);
    return [(V.x + 1) * this.w / 2, (1 - V.y) * this.h / 2, V.z];
  }
  /** 보는 곳까지의 거리에서 화면 높이에 담기는 길이 (미터) */
  height(dist) { return 2 * dist * Math.tan((this.view.fov * RAD) / 2); }
}
