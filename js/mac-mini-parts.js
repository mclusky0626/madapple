/* =====================================================================
   Mac mini 페이지에만 있는 것들: 크기를 견줄 M1 모델, 여러 대를 잇는 케이블, 글이 적힌 길, 체스판이 그려지는 화면, 바닥으로 드나드는 공기.
   길이는 모두 미터입니다.
   ===================================================================== */
import { T, clamp } from './stage.js';

/** 모서리가 둥근 네모 판. rings는 아래에서 위로 [안으로 들어간 길이, 높이, 옆을 보는 정도(1 옆, 0 위)] */
function slab(w, d, r, rings, n = 24) {
  const pos = [], nor = [], idx = [];
  const loop = [];
  for (let c = 0; c < 4; c++) for (let i = 0; i <= n; i++) {
    const a = (c + i / n) * Math.PI / 2;
    loop.push([Math.cos(a), Math.sin(a), [1, -1, -1, 1][c], [1, 1, -1, -1][c]]);
  }
  const N = loop.length;
  for (const [inset, y, side] of rings) for (const [x, z, sx, sz] of loop) {
    pos.push(sx * (w / 2 - r) + x * (r - inset), y, sz * (d / 2 - r) + z * (r - inset));
    const up = Math.sqrt(1 - side * side);
    nor.push(x * side, up, z * side);
  }
  for (let k = 0; k < rings.length - 1; k++) for (let i = 0; i < N; i++) {
    const [a, b] = [k * N + i, k * N + (i + 1) % N];
    idx.push(a, a + N, b, b, a + N, b + N);
  }
  const top = (rings.length - 1) * N, mid = pos.length / 3;
  pos.push(0, rings.at(-1)[1], 0);
  nor.push(0, 1, 0);
  for (let i = 0; i < N; i++) idx.push(top + i, mid, top + (i + 1) % N);
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
  g.setIndex(idx);
  return g;
}
const round = (r, y, n = 5) => Array.from({ length: n + 1 }, (_, i) => { const a = (i / n) * Math.PI / 2; return [r * (1 - Math.cos(a)), y - r + r * Math.sin(a), Math.cos(a)]; });
/** 재질표의 몇 번째 줄인지를 꼭짓점마다 적습니다 (js/family.js) */
function mark(g, row, ao = () => 1) {
  const p = g.attributes.position;
  const m = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) m.set([row / 255, ao(p.getY(i))], i * 2);
  g.setAttribute('_mat', new T.BufferAttribute(m, 2));
  return g;
}

/** M1 탑재 Mac mini. 가로세로 19.7cm, 높이 3.6cm. 알루미늄과 로고는 지금 모델의 것을 그대로 씁니다 */
export const OLD = { w: .197, h: .036 };
export function older({ part: { body }, nodes }) {
  const { material, geometry: g } = body;
  const root = new T.Group();
  const shell = mark(slab(OLD.w, OLD.w, .034, [[0, .0022, 1], [0, .02, 1], ...round(.0012, OLD.h)]), 6, (y) => clamp(.55 + y * 24));
  const foot = mark(slab(OLD.w - .012, OLD.w - .012, .03, [[0, 0, 1], [0, .0024, 1]]), 1);
  // 로고만 골라 M1 모델의 크기로 키웁니다
  const { position: p, _mat: m } = g.attributes, idx = [];
  const [, near] = [0, nodes.body.far[0]];
  for (let i = 0; i < near; i += 3) {
    const t = [0, 1, 2].map((k) => g.index.getX(i + k));
    if (t.every((v) => Math.round(m.getX(v) * 255) === 5 && p.getY(v) > .049)) idx.push(...t);
  }
  const logo = new T.BufferGeometry();
  for (const k of ['position', 'normal', '_mat']) logo.setAttribute(k, new T.BufferAttribute(new Float32Array(idx.length * g.attributes[k].itemSize), g.attributes[k].itemSize));
  idx.forEach((v, i) => {
    logo.attributes.position.setXYZ(i, p.getX(v) * 1.46, OLD.h + .00012, p.getZ(v) * 1.46);
    logo.attributes.normal.setXYZ(i, 0, 1, 0);
    logo.attributes._mat.setXY(i, m.getX(v), 1);
  });
  for (const s of [shell, foot, logo]) root.add(new T.Mesh(s, material));
  return root;
}

/** 같은 도형과 재질을 나눠 쓰는 또 한 대 */
export function again({ part: { body } }) {
  const o = new T.Mesh(body.geometry, body.material);
  const { lining } = body.userData;
  if (lining) o.add(new T.Mesh(lining.geometry, lining.material));
  return o;
}

/** 쌓인 한 대가 바로 밑의 대에 드리우는 그늘. 틈이 7mm라 가장자리만 조금 밝습니다. dark는 진하기 */
export function pressed() {
  const u = { uDark: { value: 0 } };
  const m = new T.ShaderMaterial({
    uniforms: u, transparent: true, depthWrite: false,
    vertexShader: 'varying vec2 vP; void main() { vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `varying vec2 vP; uniform float uDark;
      void main() {
        vec2 q = abs(vP) - .0630 + .030; float d = length(max(q, 0.)) + min(max(q.x, q.y), 0.) - .030;
        float w = fwidth(d);
        gl_FragColor = vec4(.03, .03, .035, uDark * (1. - smoothstep(-w, 0., d)) * mix(.34, .86, smoothstep(0., -.014, d)));
      }`,
  });
  const o = new T.Mesh(new T.PlaneGeometry(.13, .13), m);
  o.rotation.x = -Math.PI / 2;
  o.position.y = .00025;
  o.renderOrder = 1;
  o.dark = u.uDark;
  return o;
}

/* ---------- Thunderbolt 케이블 ---------- */
export const TALL = .0497;                                      // 한 대의 높이. 쌓으면 이만큼씩 올라갑니다
const PORT = [-.0389, -.0318, -.0246], PORT_Y = .02245, BACK = -.0634;
const PLUG = .021;
/** 아래에서 i번째 대와 그 위의 대를 뒤에서 잇습니다. put(k)는 꽂힌 정도 */
export function cable(i, skin) {
  const root = new T.Group();
  const [a, b] = [new T.Vector3(PORT[2], i * TALL + PORT_Y, BACK), new T.Vector3(PORT[0], (i + 1) * TALL + PORT_Y, BACK)];
  const plug = slab(.0072, .0118, .0032, [[0, 0, 1], [0, PLUG - .003, 1], ...round(.0014, PLUG)], 8);
  const lip = slab(.0026, .0084, .0012, [[0, -.007, 1], [0, 0, 1]], 6);
  const plugs = [a, b].map((p) => {
    const g = new T.Group();
    g.add(new T.Mesh(plug, skin), new T.Mesh(lip, new T.MeshStandardMaterial({ color: 0xb8bac0, metalness: 1, roughness: .3 })));
    g.rotation.x = -Math.PI / 2;                                // 판의 위쪽이 뒤를 봅니다
    g.position.copy(p);
    root.add(g);
    return g;
  });
  const N = 48, M = 12, R = .0021;
  const g = new T.BufferGeometry();
  const pos = new Float32Array((N + 1) * (M + 1) * 3), nor = new Float32Array(pos.length), idx = [];
  const at = (t) => {                                           // 뒤로 둥글게 빠졌다가 위의 포트로 돌아옵니다
    const s = 1 - t, out = BACK - PLUG, far = out - .052;
    const [k0, k1, k2, k3] = [s * s * s, 3 * s * s * t, 3 * s * t * t, t * t * t];
    return new T.Vector3(a.x * (k0 + k1) + b.x * (k2 + k3), a.y * (k0 + k1) + b.y * (k2 + k3), out * (k0 + k3) + far * (k1 + k2));
  };
  const [v, u, q] = [new T.Vector3(), new T.Vector3(), new T.Vector3()];
  for (let k = 0; k <= N; k++) {
    const c = at(k / N);
    v.copy(at(Math.min(1, k / N + .01))).sub(at(Math.max(0, k / N - .01))).normalize();
    u.set(1, 0, 0).addScaledVector(v, -v.x).normalize();
    q.crossVectors(v, u);
    for (let j = 0; j <= M; j++) {
      const w = (j / M) * Math.PI * 2, i3 = (k * (M + 1) + j) * 3;
      const n = [0, 1, 2].map((e) => u.getComponent(e) * Math.cos(w) + q.getComponent(e) * Math.sin(w));
      nor.set(n, i3);
      pos.set([c.x + n[0] * R, c.y + n[1] * R, c.z + n[2] * R], i3);
      if (k < N && j < M) { const o = k * (M + 1) + j; idx.push(o, o + 1, o + M + 1, o + 1, o + M + 2, o + M + 1); }
    }
  }
  g.setAttribute('position', new T.BufferAttribute(pos, 3));
  g.setAttribute('normal', new T.BufferAttribute(nor, 3));
  g.setIndex(idx);
  const line = new T.Mesh(g, skin);
  root.add(line);
  root.put = (k) => {
    root.visible = k > 0;
    root.position.z = -.16 * (1 - k) ** 2;
    root.position.y = .0;
  };
  root.put(0);
  return root;
}

/* ---------- 글이 적힌 길 ---------- */
export const PAGE = { w: .21, h: .297, gap: .005, count: 18 };
const STEP = PAGE.h + PAGE.gap;
/** 책 열여덟 쪽을 한 줄로 깐 길. 달리는 쪽은 제자리에 있고 길이 뒤로 흐릅니다.
    way  이 자리(z = 0)까지 흘러간 쪽 수,  read  여기까지 읽은 쪽 수,  show 보이는 정도 */
export function lane(map) {
  const u = { uMap: { value: map }, uWay: { value: 0 }, uRead: { value: 0 }, uShow: { value: 0 } };
  const m = new T.ShaderMaterial({
    uniforms: u, transparent: true, depthWrite: false,
    vertexShader: 'varying vec2 vP; void main() { vP = vec2(position.x, -position.y); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `varying vec2 vP; uniform sampler2D uMap; uniform float uWay, uRead, uShow;
      const vec2 P = vec2(${PAGE.w}, ${PAGE.h}); const float S = ${STEP};
      void main() {
        float z = vP.y + uWay * S, i = clamp(floor(z / S), 0., ${PAGE.count - 1}.);
        vec2 p = vec2(vP.x + P.x * .5, z - i * S), uv = p / P;
        vec2 q = abs(p - P * .5) - P * .5; float d = length(max(q, 0.)) + min(max(q.x, q.y), 0.), w = fwidth(d);
        float sheet = 1. - smoothstep(-w, w * .5, d);
        vec2 k = vec2(1. / 6., 1. / 3.), cell = vec2(mod(i, 6.), floor(i / 6.));
        float ink = 1. - textureGrad(uMap, (cell + clamp(uv, .002, .998)) * k, dFdx(vP) / P * k, dFdy(vP) / P * k).r;
        float edge = uRead * S - z, read = smoothstep(0., .02, edge);
        vec3 paper = mix(vec3(1., .998, .99), vec3(.80, .945, .905), read);
        paper = mix(paper, vec3(.62, .93, .85), exp(-pow(edge / .075, 2.)) * .8);              // 읽고 있는 자리
        vec3 c = mix(paper, mix(vec3(.13), vec3(.02, .27, .23), read), ink * .94);
        float shade = .16 * exp(-max(d, 0.) / .0045);
        float a = mix(shade, 1., sheet);
        a *= uShow * smoothstep(1.55, .9, vP.y);
        gl_FragColor = vec4(mix(vec3(.16, .14, .11), c, sheet), a);
      }`,
  });
  const o = new T.Mesh(new T.PlaneGeometry(PAGE.w + .06, 7).translate(0, 2, 0), m);
  o.rotation.x = -Math.PI / 2;
  o.position.y = .0002;
  o.renderOrder = -4;
  Object.assign(o, { way: u.uWay, read: u.uRead, show: u.uShow });
  return o;
}

/* ---------- 체스판이 그려지는 화면 ---------- */
export const SHOTS = 10.3;
/** 화면을 반으로 나누어 왼쪽은 M6, 오른쪽은 M1. done은 M6가 그린 장 수입니다. 새 장은 가운데부터 한 칸씩 드러납니다 */
export function easel(map, { o, w, h }) {
  const u = { uMap: { value: map }, uDone: { value: 0 }, uOn: { value: 0 } };
  const m = new T.ShaderMaterial({
    uniforms: u,
    vertexShader: 'varying vec2 vS; void main() { vS = vec2(uv.x, 1. - uv.y); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `varying vec2 vS; uniform sampler2D uMap; uniform float uDone, uOn;
      const vec2 TILE = vec2(8., 9.);
      vec3 shot(float i, vec2 p, vec2 dx, vec2 dy) { vec2 k = vec2(.25, 1. / 3.); return textureGrad(uMap, (vec2(mod(i, 4.), floor(i / 4.)) + clamp(p, .002, .998)) * k, dx * k, dy * k).rgb; }
      float hash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 4375.5); }
      void main() {
        float right = step(.5, vS.x);
        vec2 p = vec2(vS.x * 2. - right, vS.y), dx = dFdx(vS) * vec2(2., 1.), dy = dFdy(vS) * vec2(2., 1.);
        float done = mix(uDone, uDone / ${SHOTS.toFixed(1)}, right), n = min(floor(done + 1e-4), 10.), f = done - n;
        vec2 t = floor(p * TILE), c = (t + .5) / TILE - .5;
        float turn = clamp(length(c * vec2(.9, 1.)) / .7 * .86 + hash(t) * .14, 0., .97);
        vec3 old = shot(n < .5 ? 11. : n - 1., p, dx, dy), new_ = shot(n, p, dx, dy);
        float on = step(turn, f);
        vec3 col = mix(old, new_, on);
        // 지금 그리고 있는 칸의 네 귀퉁이
        float now = (1. - on) * step(turn, f + .055) * step(.001, f);
        vec2 e = abs(fract(p * TILE) - .5), px = fwidth(p) * TILE; float line = step(.47, max(e.x + 0., e.y)) * step(.26, min(e.x, e.y));
        col = mix(col, vec3(1., .62, .33), now * line);
        col *= smoothstep(.0018, .0026, abs(vS.x - .5));
        gl_FragColor = vec4(col * uOn, 1.);
      }`,
  });
  const mesh = new T.Mesh(new T.PlaneGeometry(w, h).translate(o[0] + w / 2, o[1] - h / 2, o[2] + .0007), m);
  Object.assign(mesh, { done: u.uDone, on: u.uOn });
  return mesh;
}

/* ---------- 바닥으로 드나드는 공기 ---------- */
/** 뒤쪽 바닥에서는 더운 바람이 나가고, 나머지 둘레로는 찬 바람이 들어옵니다. flow는 흘러간 거리, show는 보이는 정도 */
export function breeze() {
  const COUNT = 148, SEG = 20;
  const g = new T.InstancedBufferGeometry();
  const pos = [], idx = [], ang = [];
  for (let i = 0; i <= SEG; i++) pos.push(i / SEG, -1, 0, i / SEG, 1, 0);
  for (let i = 0; i < SEG; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < COUNT; i++) ang.push(((i + .5 + (rnd() - .5) * .3) / COUNT) * Math.PI * 2, rnd(), rnd());
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('aRay', new T.InstancedBufferAttribute(new Float32Array(ang), 3));
  g.setIndex(idx);
  g.instanceCount = COUNT;
  const u = { uFlow: { value: 0 }, uShow: { value: 0 } };
  const m = new T.ShaderMaterial({
    uniforms: u, transparent: true, depthWrite: false, side: T.DoubleSide,
    vertexShader: `attribute vec3 aRay; uniform float uShow; varying float vT, vW, vHot; varying vec2 vSeed;
      vec3 way(float t) {
        float a = aRay.x + (.10 + .16 * t) * t, hot = step(.42, -sin(aRay.x));
        float r = .0475 + t * (.047 + .024 * aRay.y);
        return vec3(cos(a) * r, .0036 - .0052 * sin(min(t * 2.4, 1.571)) + .004 * t * t * (hot * 4. + aRay.z), sin(a) * r);
      }
      void main() {
        float t = position.x; vT = t; vW = position.y; vSeed = aRay.yz; vHot = step(.42, -sin(aRay.x));
        vec3 p = way(t), d = normalize(way(t + .02) - p), s = normalize(cross(d, vec3(0., 1., 0.)));
        p += s * position.y * .00105 * (.35 + .65 * sin(3.1416 * clamp(t * .92 + .06, 0., 1.)));
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.);
      }`,
    fragmentShader: `varying float vT, vW, vHot; varying vec2 vSeed; uniform float uFlow, uShow;
      void main() {
        float go = vHot > .5 ? -uFlow : uFlow;                                                 // 더운 바람은 바깥으로, 찬 바람은 안으로
        float wave = .5 + .5 * sin(6.2832 * (vT * 1.15 + go * (.8 + .4 * vSeed.y) + vSeed.x));
        float a = smoothstep(0., .16, vT) * smoothstep(1., .45, vT) * (.22 + .78 * wave * wave) * (1. - vW * vW * .75);
        vec3 c = mix(mix(vec3(.18, .52, .96), vec3(.42, .72, 1.), wave), mix(vec3(.93, .33, .12), vec3(1., .62, .38), wave), vHot);
        gl_FragColor = vec4(c, a * uShow);
      }`,
  });
  const o = new T.Mesh(g, m);
  o.frustumCulled = false;
  o.renderOrder = 3;
  Object.assign(o, { flow: u.uFlow, show: u.uShow });
  return o;
}

/* ---------- 바닥의 그림자 ---------- */
const BOXES = 6;
/** lay(i, x, z, 너비의 반, 깊이의 반, 모서리, 진하기, 뜬 높이) */
export function shade() {
  const u = { uBox: { value: Array.from({ length: BOXES }, () => new T.Vector4()) }, uMore: { value: Array.from({ length: BOXES }, () => new T.Vector3()) } };
  const m = new T.ShaderMaterial({
    uniforms: u, transparent: true, depthWrite: false,
    vertexShader: 'varying vec2 vP; void main() { vP = vec2(position.x, -position.y); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `varying vec2 vP; uniform vec4 uBox[${BOXES}]; uniform vec3 uMore[${BOXES}];
      float box(vec2 p, vec2 b, float r, float soft) { vec2 q = abs(p) - b + r; float d = length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r; return d > 0. ? exp(-d / soft) : 1.; }
      void main() {
        float a = 0.;
        for (int i = 0; i < ${BOXES}; i++) {
          if (uMore[i].y <= 0.) continue;
          vec2 p = vP - uBox[i].xy - vec2(.12, .3) * uMore[i].z, b = uBox[i].zw; float r = uMore[i].x, h = uMore[i].z;
          a = max(a, uMore[i].y * (.44 * box(p, b, r, .0045 + h * .5) * exp(-h * 16.) + .2 * box(p - vec2(.004, .006), b, r, .026 + h * .6)));
        }
        gl_FragColor = vec4(.13, .11, .09, a);
      }`,
  });
  const o = new T.Mesh(new T.PlaneGeometry(6, 6), m);
  o.rotation.x = -Math.PI / 2;
  o.position.y = .0005;
  o.renderOrder = -2;
  o.lay = (i, x, z, w, d, r, dark, lift = 0) => { u.uBox.value[i].set(x, z, w, d); u.uMore.value[i].set(r, dark, lift); };
  return o;
}
