/* =====================================================================
   화면 가득, 방 가득. 음악 앱의 앨범 표지가 두께를 얻어 화면에서 떠오르고, 마흔네 장이 한꺼번에 터져 나와 카메라를 스쳐 지나갑니다.
   표지들은 맥과 카메라를 둘러싼 둥근 벽이 되어 돌다가, 다시 화면 속으로 빨려 들어갑니다.

     const covers = new Covers(stage, pane, slots);      slots는 음악 창의 그림에서 표지가 앉은 자리입니다(assets/screens/slots.json)
     covers.load();                                      표지를 Apple 서버에서 받기 시작합니다. 받는 대로 한 프레임에 한 장씩 올립니다
     covers.set(u, eye);                                 u: 장면이 시작된 뒤 지난 때. 자리와 두께가 모두 u에서만 나오므로 거꾸로 넘기면 거꾸로 돌아갑니다
     covers.dive(u), covers.view(u)                      카메라가 책상을 떠난 정도와 그때의 카메라

   표지 한 장은 뒷면에 그림을 붙인 두꺼운 유리입니다. 눈에서 나간 빛을 유리 속에서 한 번 꺾어 그림에 닿는 자리를 구하므로,
   비스듬히 보면 그림이 옆면에 되비치고 모서리에서 휩니다. 표지가 몇 장이든 한 번에 그립니다.
   ===================================================================== */
import { T, RAD, clamp, lerp, smooth, smoother, span, course } from './stage.js';
import { U, BOXES, outline } from './panes.js';
import { BODY, shared } from './laptop.js';
import { record, owner, plain } from './print.js';

export const END = 3.62;                   // 카메라와 표지가 모두 제자리로 돌아온 때
/* 둥근 벽에 앉는 차례. 세 장이 한 기둥이고, 기둥은 색상환을 따라 방을 한 바퀴 돕니다 */
const WALL = [
  'kickback', 'specialz', 'irisout', 'collins', 'elf', 'serenade', 'bling', 'otona', 'show', 'zankyo', 'gurenge', 'byoushin', 'hachimitsu', 'fatal', 'testme',
  'nightdancer', 'burning', 'haru', 'marigold', 'lemon', 'suzume', 'kira', 'rule', 'value', 'mephisto', 'kyougen', 'overdose', 'idol', 'lilac', 'kura',
  'bansanka', 'odo', 'uta', 'kaiju', 'oshi', 'yoruni', 'utattemita', 'pretender', 'Kenshi Yonezu', 'help', 'Miki Matsubara', 'firstlove', 'expressions', 'kaikai',
];
const N = WALL.length;
const TOPS = ['Kenshi Yonezu', 'irisout', 'oshi', 'idol', 'kickback', 'Miki Matsubara', 'lemon']; // 창에 보이는 일곱 장. 이 자리에서 나머지도 솟아 나옵니다
const SIDE = 512;
const LEVELS = Math.log2(SIDE) + 1;
const NEAR = 14;                           // 창에 그림자를 드리우는 장수
const THICK = 0.13;                        // 두께 (너비의 절반에 견준 값)

/* 카메라의 길: [때, 보는 곳 x, y, z (m), 거리, 방위각, 고도, 기울기, 화각] */
const PATH = [
  [0.45, -0.02, 0.122, -0.145, 0.32, -14, 14, -2, 32],
  [1.0, -0.012, 0.12, -0.142, 0.165, -46, 9, -10, 46],
  [1.34, 0.0, 0.122, -0.13, 0.215, -8, 13, 3, 58],
  [1.72, 0.0, 0.132, -0.1, 0.33, 16, 9, 8, 66],
  [2.2, 0.0, 0.148, -0.05, 0.53, 8, 13, 2, 60],
  [2.65, 0.0, 0.15, -0.04, 0.55, -32, 10, -3, 56],
  [3.0, 0.0, 0.15, -0.04, 0.6, -48, 20, -4, 50],
  [END, 0.0, 0.1, -0.02, 1.0, -20, 31, 0, 26],
];

/* ---------- 유리판의 모양 ----------
   한 변이 2인 둥근 네모. 고리마다 깎인 각도(0 앞면 – 1 옆면)와 앞뒤를 적어 두고, 두께는 꼭짓점 셰이더에서 정합니다 */
function slab() {
  const rim = outline(2, 2, 0.09, 7);
  const [p, n, ix] = [[], [], []];
  const rings = [[0, 1], [0.33, 1], [0.67, 1], [1, 1], [1, -1], [0.5, -1], [0, -1]];
  for (const [a, f] of rings) for (const [x, y, nx, ny] of rim) { p.push(x, y, a * 2 + (f > 0 ? 10 : 0)); n.push(nx, ny, 0); }
  const m = rim.length;
  for (let r = 0; r + 1 < rings.length; r++) for (let i = 0; i < m; i++) { const [a, b] = [r * m + i, r * m + ((i + 1) % m)]; ix.push(a, a + m, b, b, a + m, b + m); }
  const [front, back] = [p.length / 3, p.length / 3 + 1];
  p.push(0, 0, 10, 0, 0, 0);
  n.push(0, 0, 0, 0, 0, 0);
  const last = (rings.length - 1) * m;
  for (let i = 0; i < m; i++) ix.push(front, i, (i + 1) % m, back, last + ((i + 1) % m), last + i);
  const g = new T.InstancedBufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3));
  g.setAttribute('normal', new T.Float32BufferAttribute(n, 3));
  g.setIndex(ix);
  return g;
}

/* 창 위에 뜬 표지의 그림자. uOver: 창에서의 자리 (pt), 너비의 절반, 높이 */
const OVER = `
  uniform vec4 uOver[${NEAR}];
  float boxed(vec2 p, float h, float r) { vec2 q = abs(p) - h + r; return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r; }
  float over(vec3 at) {
    float s = 1.;
    for (int i = 0; i < ${NEAR}; i++) {
      vec4 o = uOver[i]; float up = o.w - at.z;
      if (o.z <= 0. || up < .5) continue;
      float w = 2. + up * .55, d = boxed(at.xy - o.xy - vec2(.16, .34) * up, o.z, 8.);
      s *= 1. - .56 * (1. - smoothstep(-w, w, d)) / (1. + up * .011);
    }
    return s;
  }`;

const TURN = 'vec3 turn(vec4 q, vec3 v) { return v + 2. * cross(q.xyz, cross(q.xyz, v) + q.w * v); }';

export class Covers {
  constructor(stage, pane, slots) {
    Object.assign(this, { stage, pane, u: null, todo: [], was: [] });
    const slot = (id) => slots.find(([k, , , w]) => k === id && w > 100);
    this.slots = TOPS.map((id) => { const [, x, y, w] = slot(id); return { x: x + w / 2, y: y + w / 2, h: w / 2 }; });
    this.list = WALL.map((id, i) => this.plan(id, i));

    const art = this.art = new T.DataArrayTexture(null, SIDE, SIDE, N);
    Object.assign(art, { minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter, generateMipmaps: true, anisotropy: 4 });
    art.source.dataReady = false;                      // 자리만 잡아 둡니다
    art.needsUpdate = true;
    stage.gl.initTexture(art);
    art.generateMipmaps = false;                       // 작은 그림은 한 장씩 따로 옮깁니다

    const u = this.uniforms = pane.front.material.uniforms;
    this.slots.forEach((s, i) => { u.uSlot.value[i].set(s.x, s.y, s.h, 0); });
    this.data = { aPos: new Float32Array(N * 4), aRot: new Float32Array(N * 4), aLook: new Float32Array(N * 4), aTint: new Float32Array(N * 4), aSlot: new Float32Array(N * 4) };
    const geo = this.geo = slab();
    for (const [k, a] of Object.entries(this.data)) { const b = new T.InstancedBufferAttribute(a, 4); b.setUsage(T.DynamicDrawUsage); geo.setAttribute(k, b); }
    geo.instanceCount = 0;
    this.win = new T.Matrix4();
    this.mesh = new T.Mesh(geo, new T.ShaderMaterial({
      uniforms: { ...shared, uArt: { value: art }, uMap: { value: pane.map }, uOver: u.uOver, uWin: { value: this.win }, uWide: { value: new T.Vector2(pane.w, pane.h) } },
      blending: T.NoBlending, side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2,
      vertexShader: `
        attribute vec4 aPos, aRot, aLook, aTint, aSlot; uniform mat4 uWin;
        varying vec3 vAt, vN, vEye, vWorld, vNw, vPane; flat varying vec4 vLook, vTint, vSlot; flat varying vec3 vFace; ${TURN}
        void main() {
          float t = aLook.y, front = step(5., position.z), a = (position.z - 10. * front) * .5 * 1.5708, b = min(.05, t * .42);
          vec3 p = vec3(position.xy - normal.xy * b * (1. - sin(a)), front > .5 ? -b * (1. - cos(a)) : -t + b * (1. - cos(a)));
          vN = vec3(normal.xy * sin(a), (front * 2. - 1.) * cos(a));
          vAt = p; p.z += t * .5;                       // 두께의 한가운데를 축으로 돕니다
          vWorld = aPos.xyz + turn(aRot, p * aPos.w);
          vEye = turn(vec4(-aRot.xyz, aRot.w), cameraPosition - aPos.xyz) / aPos.w; vEye.z -= t * .5;
          vNw = turn(aRot, vN); vFace = turn(aRot, vec3(0., 0., 1.));
          vPane = (uWin * vec4(vWorld, 1.)).xyz;
          vLook = aLook; vTint = aTint; vSlot = aSlot;
          gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.);
        }`,
      fragmentShader: `
        uniform sampler2DArray uArt; uniform sampler2D uMap; uniform vec2 uWide; uniform vec3 uSun; uniform float uDay;
        varying vec3 vAt, vN, vEye, vWorld, vNw, vPane; flat varying vec4 vLook, vTint, vSlot; flat varying vec3 vFace; ${BOXES} ${OVER}
        /* 유리 속 p에서 d로 나아간 빛이 뒷면의 그림에 닿는 자리. 옆면에서는 거울처럼 되돌아옵니다 */
        vec2 sink(vec3 p, vec3 d, float t) {
          float k = d.z < 0. ? (p.z + t) / max(-d.z, .08) : (t - p.z) / max(d.z, .08);
          return abs(mod(p.xy + d.xy * k + 3., 4.) - 2.) - 1.;
        }
        vec3 art(vec2 q) { return mix(vTint.rgb, texture(uArt, vec3(q.x * .5 + .5, .5 - q.y * .5, vLook.x), -.4).rgb, vLook.w); }
        void main() {
          if (vTint.a > .5 && vPane.z < 0.) discard;          // 창의 면 밑에 잠긴 부분
          vec3 v = normalize(vEye - vAt), n = normalize(vN), nw = normalize(vNw), vw = normalize(cameraPosition - vWorld);
          if (dot(n, v) < 0.) { n = -n; nw = -nw; }
          float t = vLook.y, back = step(.5, -n.z) * step(v.z, 0.), nv = clamp(dot(n, v), 0., 1.);
          vec2 q = back > .5 ? vec2(-vAt.x, vAt.y) : sink(vAt, refract(-v, n, .67), t);
          vec3 c = art(q);
          float edge = 1. - smoothstep(.75, .97, abs(n.z));
          // 방의 빛: 해를 보는 만큼 밝고, 옆면은 유리의 두께만큼 짙습니다
          float sun = dot(vFace * (v.z < 0. ? -1. : 1.), uSun);
          vec3 day = c * (.8 + .22 * smoothstep(-.5, .8, sun)) * mix(1., .82 + .3 * max(dot(nw, uSun), 0.), edge);
          vec3 r = reflect(-vw, nw);
          float f = .035 + .965 * pow(1. - nv, 5.);
          day = mix(day, vec3(.95, .955, .97), f * .8) + boxes(r) * (.05 + .95 * pow(1. - nv, 4.)) * (1. - .6 * day);
          day += edge * (.55 * pow(max(dot(r, uSun), 0.), 24.) + .06);
          if (vPane.z < 400.) day *= mix(1., over(vPane), step(0., vPane.z) * (1. - smoothstep(260., 400., vPane.z)));
          // 창에 누워 있을 때는 창에 찍힌 그대로입니다
          vec2 at = (vSlot.xy + vec2(vAt.x, -vAt.y) * vSlot.z) / uWide;
          c = vLook.z > 0. ? mix(day, texture2D(uMap, at, -.5).rgb, vLook.z) : day;
          gl_FragColor = vec4(c, 1.);
        }`,
    }));
    this.mesh.frustumCulled = false;
    this.fallen = shadows(this.data);
    this.group = new T.Group();
    this.group.add(this.mesh, this.fallen);
    this.group.visible = false;
  }
  /** 음악 창의 셰이더에 더하는 조각: 표지가 떠난 자리와 뜬 표지의 그림자 */
  static pane = {
    more: { uSlot: { value: Array.from({ length: TOPS.length }, () => new T.Vector4()) }, uOver: { value: Array.from({ length: NEAR }, () => new T.Vector4()) }, uAway: { value: 0 } },
    head: `uniform vec4 uSlot[${TOPS.length}]; uniform float uAway; ${OVER}`,
    body: `if (uAway > 0.) {
      float k = .5 * (fwidth(at.x) + fwidth(at.y)) + 1e-4;
      for (int i = 0; i < ${TOPS.length}; i++) {
        vec4 s = uSlot[i]; if (s.w <= 0.) continue;
        float e = boxed(at - s.xy, s.z + min(1., 1.6 * k), 9.);
        vec3 fill = s.z > 90. ? textureLod(uMap, vec2(s.x - s.z * .9, s.y + s.z + 6.) / (uHalf.xy * 2.), 0.).rgb : vec3(.918, .918, .926) * (1. - .1 * exp(min(e, 0.) * .16));
        c = mix(c, fill, s.w * (1. - smoothstep(-k, k, e)));
      }
      c *= over(vec3(at, 0.));
    }`,
  };

  /* ---------- 표지마다의 길 ---------- */
  plan(id, i) {
    const top = TOPS.indexOf(id) >= 0;
    const turn = ((Math.floor(i / 3) + 1) * 24 + 180) % 360 - 180;       // 앞(0)에서 잰 각도. 카메라는 앞쪽에 있습니다
    const far = Math.abs(turn) / 180;
    const pick = (x) => { const f = Math.sin(i * 127.1 + x * 311.7) * 43758.5453; return f - Math.floor(f); };
    const side = turn > 0 ? [2, 5, 6, 1] : [0, 3, 4, 1];
    const slot = top ? TOPS.indexOf(id) : side[i % 4];
    const from = top ? 1.14 + 0.024 * slot : 1.2 + 0.4 * far + 0.06 * pick(1);
    return { id, i, top, slot, turn, tier: i % 3, from, to: from + 0.8, back: top ? 2.96 + 0.012 * slot : 2.74 + 0.16 * (1 - far) + 0.05 * pick(2), high: 58 + 64 * pick(5), lean: [(pick(6) - 0.5) * 0.4, (pick(7) - 0.5) * 0.5], pick, ready: 0 };
  }
  dive(u) { return smoother(span(u, 0.3, 1.0)) * (1 - smoother(span(u, 2.95, END))); }
  view(u) { return course(PATH, u, [4]); }

  /** 둥근 벽에서의 자리와 방향 */
  perch(c, u, pos, rot) {
    const a = (c.turn + 34 * (u - 2.2) + 5 * (c.pick(3) - 0.5)) * RAD;
    const y = 0.112 + 0.156 * c.tier + (c.i % 6 < 3 ? 0.036 : -0.012) + 0.008 * Math.sin(u * 3 + c.i * 1.7);
    const r = 0.62 + 0.07 * (c.pick(4) - 0.5);
    pos.set(Math.sin(a) * r, y, 0.03 + Math.cos(a) * r);
    // 벽을 한 바퀴 도는 물결을 따라 한 장씩 뒤집힙니다
    const wave = smoother(span(u - 2.12 - 0.34 * (((c.turn + 400) % 360) / 360) - 0.03 * c.tier, 0, 0.42));
    rot.setFromEuler(E.set((0.17 - y) * 0.35, a + Math.PI + 2 * Math.PI * wave, 0, 'YXZ'));
    return 0.068;
  }
  /** 네 점을 잇는 휜 길 */
  bend(t, a, b, c, d, out) {
    const k = 1 - t;
    return out.set(0, 0, 0).addScaledVector(a, k * k * k).addScaledVector(b, 3 * k * k * t).addScaledVector(c, 3 * k * t * t).addScaledVector(d, t * t * t);
  }
  /** 표지 c의 때 u에서의 자리(P), 방향(Q), 너비의 절반, 두께, 누운 정도, 잠긴 채인지 */
  pose(c, u) {
    const s = this.slots[c.slot];
    const { pane } = this;
    const small = s.h * U;
    NN.set(0, 0, 1).applyQuaternion(pane.rot);
    S.set((s.x - pane.w / 2) * U, (pane.h / 2 - s.y) * U, 0).applyMatrix4(pane.matrix);
    const o = { size: small, thick: 0, flat: 0, sunk: 0, free: 0, on: true };
    Q.copy(pane.rot);
    if (c.top && u < c.from) { // 창 위에서 저마다의 높이로 떠오릅니다
      const k = smoother(span(u, 0.34 + 0.05 * c.slot, 0.86 + 0.05 * c.slot));
      const up = c.high * U * k;
      o.thick = THICK * smooth(span(k, 0, 0.5));
      o.flat = 1 - smooth(span(k, 0, 0.22));
      P.copy(S).addScaledVector(NN, up + (o.thick / 2) * small);
      Q.multiply(QA.setFromEuler(E.set(c.lean[0] * k, c.lean[1] * k, 0)));
      o.on = k > 0;
      return o;
    }
    const inward = u > c.back;
    const t = inward ? 1 - span(u, c.back, c.back + 0.5) : span(u, c.from, c.to);
    if (t <= 0) { o.on = false; return o; }
    // 창에서 나오는 (또는 들어가는) 자리
    if (c.top) {
      const k = inward ? smooth(span(t, 0, 0.3)) : 1;
      S.addScaledVector(NN, (c.high * U + (THICK / 2) * small) * k);
      QB.copy(pane.rot).multiply(QA.setFromEuler(E.set(c.lean[0] * k, c.lean[1] * k, 0)));
      o.thick = inward ? THICK * smooth(span(t, 0, 0.2)) : THICK;
      o.flat = inward ? 1 - smooth(span(t, 0, 0.12)) : 0;
    } else {
      S.addScaledVector(NN, -0.95 * small);
      QB.copy(pane.rot).multiply(QA.setFromEuler(E.set(-0.95, 0, 0.5 * (c.pick(6) - 0.5))));
      o.thick = THICK;
      o.sunk = t < 0.45 ? 1 : 0;
    }
    const wide = this.perch(c, u, W, QW);
    const e = inward ? smoother(t) : 1 - (1 - smooth(t)) ** 1.6;
    // 먼저 화면에서 곧게 나오고, 벽을 따라 미끄러지며 앉습니다. 맥 뒤로 갈 표지는 옆으로 크게 돌아 덮개를 피합니다
    const a = c.turn * RAD * (1 - 0.42 * Math.abs(c.turn) / 180);
    C1.copy(S).addScaledVector(NN, 0.34 + 0.1 * c.pick(8));
    C1.x += 0.1 * Math.sin(a);
    C2.set(Math.sin(a) * 0.6, W.y + 0.1 + 0.05 * c.pick(9), 0.03 + Math.cos(a) * 0.6);
    this.bend(e, S, C1, C2, W, P);
    o.size = lerp(small, wide, smooth(span(e, 0.05, 0.75)));
    o.free = smooth(span(e, 0.08, 0.3));
    QA.copy(pane.rot);
    Q.copy(QB).slerp(QA, smooth(span(e, 0.02, 0.24))).slerp(QW, smooth(span(e, 0.26, 1)));
    const spin = (c.pick(10) > 0.5 ? 1 : -1) * 2 * Math.PI * (1 - smoother(span(e, 0.12, 0.96)));
    if (!inward || t > 0.02) Q.multiply(QA.setFromAxisAngle(AX.set(0.5 * (c.pick(11) - 0.5), 1, 0.2).normalize(), e > 0.12 ? spin : 0));
    return o;
  }

  /** 때 u의 모습으로 바꿉니다. 달라진 것이 있으면 true */
  set(u, eye) {
    const { pane, uniforms, data } = this;
    const fresh = this.next();
    const still = pane.matrix.elements.every((v, i) => v === this.was[i]);
    if (u === this.u && still && !(fresh && this.group.visible)) return false;
    Object.assign(this, { u, was: [...pane.matrix.elements] });
    this.win.copy(pane.matrix).invert().premultiply(M.makeScale(1 / U, -1 / U, 1 / U)).premultiply(M.makeTranslation(pane.w / 2, pane.h / 2, 0));
    const all = [];
    for (const c of this.list) {
      const o = this.pose(c, u);
      if (c.top) uniforms.uSlot.value[c.slot].w = o.on ? 1 - o.flat : 0;
      if (!o.on) continue;
      // 카메라에 부딪힐 표지는 옆으로 비켜 지나갑니다
      V.copy(P).sub(eye.position);
      const near = V.length();
      const room = 0.1 + o.size;
      if (o.free && near < room * 1.6) P.addScaledVector(V, (o.free * (room * 1.6 - near) * 0.6) / Math.max(near, 1e-3));
      V.copy(P).applyMatrix4(this.win);
      all.push({ c, o, p: P.toArray(), q: Q.toArray(), d: P.distanceTo(eye.position), pane: V.toArray() });
    }
    all.sort((a, b) => a.d - b.d);
    all.forEach(({ c, o, p, q }, i) => {
      const s = this.slots[c.slot];
      data.aPos.set([...p, o.size], i * 4);
      data.aRot.set(q, i * 4);
      data.aLook.set([c.i, o.thick, o.flat, c.ready], i * 4);
      data.aTint.set([...(c.tint = c.tint || rgb(owner(c.id).tint)), o.sunk], i * 4);
      data.aSlot.set([s.x, s.y, s.h, 0], i * 4);
    });
    this.geo.instanceCount = this.fallen.geometry.instanceCount = all.length;
    for (const k of Object.keys(data)) this.geo.attributes[k].needsUpdate = true;
    this.fallen.geometry.instanceCount = all.length * 2;
    this.group.visible = all.length > 0;
    const low = all.filter((x) => x.pane[2] > 0 && x.pane[2] < 420 && x.pane[0] > -120 && x.pane[0] < pane.w + 120 && x.pane[1] > -120 && x.pane[1] < pane.h + 120).sort((a, b) => a.pane[2] - b.pane[2]);
    uniforms.uOver.value.forEach((v, i) => { const x = low[i]; if (x) v.set(x.pane[0], x.pane[1], x.o.size / U, x.pane[2] - (x.o.thick * x.o.size) / U / 2); else v.set(0, 0, 0, 0); });
    uniforms.uAway.value = all.length ? 1 : 0;
    return true;
  }

  /* ---------- 표지 받기 ---------- */
  async load() {
    if (this.asked) return;
    this.asked = true;
    const line = [...this.list].sort((a, b) => a.from - b.from);
    const get = async (c) => {
      let img;
      try { const r = await fetch(window.Kit.cover(c.id).replace('600x600', `${SIDE}x${SIDE}`), { priority: 'low' }); img = await createImageBitmap(await r.blob()); } catch { img = record(c.id, SIDE); }
      this.todo.push([c, img]);
    };
    const work = async () => { while (line.length) await get(line.shift()); };
    await Promise.all(Array.from({ length: 6 }, work));
  }
  /** 받아 둔 표지를 하나 올립니다 */
  next() {
    const x = this.todo.shift();
    if (!x) return false;
    const [c, img] = x;
    const { gl } = this.stage;
    const t = plain(img);
    gl.initTexture(t);
    for (let l = 0; l < LEVELS; l++) gl.copyTextureToTexture(t, this.art, null, V.set(0, 0, c.i), l, l);
    t.dispose();
    if (img.close) img.close();
    c.ready = 1;
    return true;
  }
}
const [P, S, W, V, C1, C2, NN, AX] = Array.from({ length: 8 }, () => new T.Vector3());
const [Q, QA, QB, QW] = Array.from({ length: 4 }, () => new T.Quaternion());
const E = new T.Euler();
const M = new T.Matrix4();
const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);

/* ---------- 바닥과 자판에 지는 그림자 ----------
   표지의 두 변을 해의 방향으로 눌러 펴고, 높이 뜬 만큼 번지게 합니다. 앞의 절반은 책상에, 뒤의 절반은 맥의 자판 위에 앉습니다 */
function shadows(data) {
  const g = new T.InstancedBufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  const tex = new T.DataTexture(new Float32Array(N * 3 * 4), 3, N, T.RGBAFormat, T.FloatType);
  g.setAttribute('aNo', new T.InstancedBufferAttribute(new Float32Array(N * 2).map((_, i) => i), 1));
  g.instanceCount = 0;
  const m = new T.Mesh(g, new T.ShaderMaterial({
    uniforms: { ...shared, uData: { value: tex } }, transparent: true, depthWrite: false, side: T.DoubleSide,
    blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor,
    vertexShader: `
      attribute float aNo; uniform highp sampler2D uData; uniform vec3 uSun; varying vec2 vP; varying vec3 vWorld; flat varying vec4 vSoft; flat varying vec3 vTint; ${TURN}
      void main() {
        int no = int(aNo + .5); float deck = float(no & 1); no = no >> 1;
        vec4 at = texelFetch(uData, ivec2(0, no), 0), q = texelFetch(uData, ivec2(1, no), 0), tint = texelFetch(uData, ivec2(2, no), 0);
        float y = mix(${(BODY.foot + 0.0002).toFixed(5)}, ${(BODY.deck + 0.0016).toFixed(5)}, deck), up = max(at.y - y, 0.) / uSun.y, w = .024 + .3 * up;
        vec3 a = turn(q, vec3(at.w, 0., 0.)), b = turn(q, vec3(0., at.w, 0.));
        vec2 A = a.xz - uSun.xz * a.y / uSun.y, B = b.xz - uSun.xz * b.y / uSun.y;
        float la = max(length(A), at.w * .7), lb = max(length(B), at.w * .7);
        vec2 soft = w / vec2(la, lb); vP = position.xy * (1. + soft);
        vec2 p = at.xz - uSun.xz * up + normalize(A + 1e-6) * la * vP.x + normalize(B + 1e-6) * lb * vP.y;
        vWorld = vec3(p.x, y, p.y); vSoft = vec4(soft, deck, .4 / (1. + 1.1 * up) * (1. - smoothstep(.2, .42, up)) * (1. - tint.a) * step(y, at.y)); vTint = tint.rgb;
        gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.);
        // 보이지 않을 그림자는 접어 둡니다: 높이 떠서 흐려진 것, 자판에 닿지 않는 것
        vec2 mid = abs(at.xz - uSun.xz * up) - vec2(la + lb + 2. * w);
        if (vSoft.w < .004 || (deck > .5 && (mid.x > ${(BODY.w / 2).toFixed(4)} || mid.y > ${(BODY.d / 2).toFixed(4)}))) gl_Position = vec4(2., 2., 2., 1.);
      }`,
    fragmentShader: `
      varying vec2 vP; varying vec3 vWorld; flat varying vec4 vSoft; flat varying vec3 vTint; uniform float uDay;
      float part(float x, float w) { return smoothstep(-1., 1., (x + 1.) / w) - smoothstep(-1., 1., (x - 1.) / w); }
      void main() {
        if (vSoft.z > .5 && max(abs(vWorld.x) - ${(BODY.w / 2 - 0.001).toFixed(4)}, abs(vWorld.z) - ${(BODY.d / 2 - 0.001).toFixed(4)}) > 0.) discard;
        float a = part(vP.x, vSoft.x) * part(vP.y, vSoft.y) * vSoft.w * uDay;
        gl_FragColor = vec4(vTint * .22 * a, a);
      }`,
  }));
  m.renderOrder = -1;
  m.frustumCulled = false;
  m.onBeforeRender = () => {
    const n = g.instanceCount / 2;
    for (let i = 0; i < n; i++) { const o = i * 12; for (let k = 0; k < 4; k++) { tex.image.data[o + k] = data.aPos[i * 4 + k]; tex.image.data[o + 4 + k] = data.aRot[i * 4 + k]; tex.image.data[o + 8 + k] = data.aTint[i * 4 + k]; } }
    tex.needsUpdate = true;
  };
  return m;
}
