/* =====================================================================
   허공에 그은 빛. Apple Pencil이 배경화면의 빛줄기를 찍어 올려 공중에 띠로 남깁니다.

     const line = new Ribbon(picture, 460);        picture: 배경화면, 460: 점의 수
     stage.scene.add(line.root);
     line.lay(points, broad);                      points: [x, y, z] 목록 (미터), broad(i, along): 그 점에서 띠가 벌어진 방향과 너비의 절반
     line.trim(from, to);                          보이는 구간. 그은 길이 (미터)로 셉니다
     line.over(matrix, pane, eye);                 점들이 놓일 자리, 띠가 비칠 유리의 자리, 눈의 자리

   띠의 무늬는 배경화면에 있는 빛줄기 한 토막을 그대로 떠 온 것입니다. 끝에서 끝까지 왕복하며 읽으므로 이음매가 없습니다.
   띠 둘레의 무리는 줄을 따라 촘촘히 놓은 둥근 빛입니다. 같은 띠를 유리 너머로 뒤집어 한 번 더 그리면 화면에 비친 모습입니다.
   ===================================================================== */
import { T } from './stage.js';
import { PAD } from './tablet.js';
import { MIRRORED, UNDO } from './mirror.js';

const STEP = 3;        // 점 몇 개마다 둥근 빛을 하나씩 놓을지
const DUST = 60;       // 띠에서 떨어져 나와 떠도는 빛 알갱이
const NOISE = `
  float hash(float x) { return fract(sin(x * 91.3458) * 47453.5453); }
  float noise(float x) { float i = floor(x), f = fract(x); f = f * f * (3. - 2. * f); return mix(hash(i), hash(i + 1.), f); }`;
const LIGHT = `
  uniform sampler2D uPic; uniform float uT, uOn, uMirrored;
  /* 배경화면의 가운데 빛줄기. x는 그은 길이, y는 띠를 가로지르는 자리 (-1 – 1) */
  vec3 light(float x, float y, float lod) {
    float u = abs(fract(x * .62 + .5) * 2. - 1.);
    return textureLod(uPic, vec2(mix(.115, .86, u), mix(.436, .372, y * .5 + .5)), lod).rgb;
  }
  vec4 lit(vec3 c) {
    c = sqrt(1. - exp(-c * 1.5));
    float a = max(c.r, max(c.g, c.b));
    c += (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) - .5) / 255. * step(.002, a);
    return vec4(max(c, 0.), a * .92);
  }`;
/* 유리에 비친 띠는 눈에서 그 점까지의 줄이 화면을 지나는 자리에서만 보입니다. 비스듬할수록 잘 비칩니다 */
const GLASS = `
  uniform mat4 uPane; uniform vec3 uLens;
  float pane(vec3 w) {
    vec3 f = (uPane * vec4(w, 1.)).xyz;
    if (uLens.z < .0005 || f.z > 0.) return 0.;
    vec2 p = mix(uLens.xy, f.xy, uLens.z / (uLens.z - f.z));
    vec2 e = smoothstep(vec2(0.), vec2(.0016), vec2(${(PAD.w / 2).toFixed(5)}, ${(PAD.h / 2).toFixed(5)}) - abs(p));
    return e.x * e.y * (.12 + .7 * pow(1. - uLens.z / length(uLens - vec3(p, 0.)), 3.));
  }`;
const BLEND = { depthWrite: false, side: T.DoubleSide, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor };
const FLIP = new T.Matrix4().makeScale(1, 1, -1);
const SWAY = `
  vec3 sway(vec3 p, float s, float back) { // 그은 지 오래된 자리일수록 천천히 일렁입니다. 유리에 닿은 자리는 가만히 있습니다
    return p + .0024 * smoothstep(0., .3, back) * smoothstep(0., .03, p.z) * vec3(sin(s * 23. + uT * .9), cos(s * 19. - uT * .8), sin(s * 27. - uT * .7));
  }`;

export class Ribbon {
  constructor(picture, max) {
    this.max = max;
    this.count = 0;
    this.long = 0;
    this.u = { uMirrored: MIRRORED, uPic: { value: picture }, uSpan: { value: new T.Vector2() }, uT: { value: 0 }, uOn: { value: 1 }, uAt: { value: new T.Matrix4() }, uFlip: { value: new T.Matrix4() }, uPane: { value: new T.Matrix4() }, uLens: { value: new T.Vector3() } };
    const attribute = (g, name, n) => { const a = new T.BufferAttribute(new Float32Array(n * 3), 3); a.setUsage(T.DynamicDrawUsage); g.setAttribute(name, a); return a; };
    // 띠: 점마다 양옆 두 자리
    const g = this.band = new T.BufferGeometry();
    this.a = { p: attribute(g, 'position', max * 2), t: attribute(g, 'aAlong', max * 2), b: attribute(g, 'aBroad', max * 2), s: attribute(g, 'aSide', max * 2) };
    const I = [];
    for (let i = 0; i < max - 1; i++) { const a = i * 2; I.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); }
    g.setIndex(I);
    // 무리: 점 셋마다 네모 하나
    const h = this.halo = new T.BufferGeometry();
    const n = Math.ceil(max / STEP);
    this.b = { p: attribute(h, 'position', n * 4), s: attribute(h, 'aSide', n * 4) };
    const J = [];
    for (let i = 0; i < n; i++) { const a = i * 4; J.push(a, a + 1, a + 2, a, a + 2, a + 3); }
    h.setIndex(J);
    this.root = new T.Group();
    this.root.visible = false;
    this.glass = [this.ring(true), this.mesh(true)];
    this.root.add(...this.glass, this.ring(false), this.mesh(false));
  }
  make(geometry, seen, vertexShader, fragmentShader, order) {
    // 비친 모습은 화면 바로 다음에, 다른 부품보다 먼저 그립니다
    const m = new T.Mesh(geometry, new T.ShaderMaterial({ uniforms: this.u, defines: seen ? { SEEN: 1 } : {}, ...BLEND, transparent: !seen, depthTest: !seen, vertexShader, fragmentShader }));
    m.frustumCulled = false;
    m.renderOrder = seen ? -0.6 + order * 0.1 : 30 + order;
    return m;
  }
  mesh(seen) {
    return this.make(this.band, seen, `
      attribute vec3 aAlong, aBroad, aSide; uniform mat4 uAt, uFlip; uniform vec2 uSpan; uniform float uT;
      varying vec3 vW, vN; varying vec2 vS;
      ${SWAY}
      void main() {
        float s = aSide.x, back = uSpan.y - s;
        // 두 끝은 붓처럼 뾰족하게 모입니다
        float thin = smoothstep(0., .06, s - uSpan.x) * mix(.1, 1., smoothstep(0., .04, back));
        vec3 w = (uAt * vec4(sway(position, s, back), 1.)).xyz, along = mat3(uAt) * aAlong, broad = mat3(uAt) * aBroad;
        #ifdef SEEN
          w = (uFlip * vec4(w, 1.)).xyz; along = mat3(uFlip) * along; broad = mat3(uFlip) * broad;
        #endif
        w += broad * aSide.y * thin;
        vS = aSide.xy; vW = w; vN = cross(along, broad);
        gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.);
      }`, `
      uniform vec2 uSpan; varying vec3 vW, vN; varying vec2 vS;
      ${NOISE} ${LIGHT} ${seen ? GLASS : ''}
      void main() {
        float s = vS.x, y = vS.y, back = uSpan.y - s, start = s - uSpan.x;
        if (back < 0. || start < 0.) discard;
        float fresh = exp(-back * 11.);                                                     // 방금 그은 자리는 아직 희게 달아 있습니다
        float face = abs(dot(normalize(vN), normalize(cameraPosition - vW)));
        float flow = .7 + .9 * noise(s * 26. - uT * 2.2) * noise(s * 9. - uT * 1.1);        // 빛이 붓끝을 향해 흐릅니다
        float silk = .5 + 1.1 * noise(y * 11. + 3. * noise(s * 5.)) * noise(y * 29. + s * 2.); // 붓결
        float rim = exp(-(1. - abs(y)) * 16.);
        vec3 c = light(s, y * 1.02, 1.) * 2.3 * silk + light(s, 0., 6.) * (.22 * silk + .9 * rim) + rim * .16;
        c = mix(c, vec3(1.05, 1.1, 1.2) * (.5 + silk), fresh * .75) * flow * min(1. / (face + .3), 2.2) * smoothstep(1., .92, abs(y));
        c *= uOn * smoothstep(0., .03, start);
        #ifdef SEEN
          c *= pane(vW);
        #endif
        gl_FragColor = lit(c);
        ${UNDO}
      }`, 1);
  }
  ring(seen) {
    return this.make(this.halo, seen, `
      attribute vec3 aSide; uniform mat4 uAt, uFlip; uniform vec2 uSpan; uniform float uT;
      varying vec3 vW; varying vec2 vP; varying float vS;
      ${SWAY}
      void main() {
        float s = aSide.x, back = uSpan.y - s;
        vec3 w = (uAt * vec4(sway(position, s, back), 1.)).xyz;
        #ifdef SEEN
          w = (uFlip * vec4(w, 1.)).xyz;
        #endif
        vP = aSide.yz; vS = s;
        vec4 v = viewMatrix * vec4(w, 1.);
        v.xy += vP * .036 * step(uSpan.x, s) * step(s, uSpan.y);
        vW = w;
        gl_Position = projectionMatrix * v;
      }`, `
      uniform vec2 uSpan; varying vec3 vW; varying vec2 vP; varying float vS;
      ${LIGHT} ${seen ? GLASS : ''}
      void main() {
        float r = dot(vP, vP); if (r > 1.) discard;
        vec3 c = pow(light(vS, .1, 5.5) + .012, vec3(.55)) * (.054 + .06 * exp(-(uSpan.y - vS) * 11.)) * (exp(-r * 4.2) - .015) * uOn * smoothstep(0., .05, vS - uSpan.x);
        #ifdef SEEN
          c *= 1.4 * pane(vW);
        #endif
        gl_FragColor = vec4(c, max(c.r, max(c.g, c.b)) * .9);
        ${UNDO}
      }`, 0);
  }

  /** 점의 목록으로 띠를 놓습니다. from을 주면 그 점부터만 다시 놓습니다 */
  lay(points, broad, from = 0) {
    const { a, b } = this;
    const n = Math.min(points.length, this.max);
    let long = from > 0 ? a.s.array[(from - 1) * 6] : 0;
    for (let i = from; i < n; i++) {
      const [q, l, r] = [points[i], points[Math.max(0, i - 1)], points[Math.min(n - 1, i + 1)]];
      if (i) long += Math.hypot(q[0] - l[0], q[1] - l[1], q[2] - l[2]);
      const d = [r[0] - l[0], r[1] - l[1], r[2] - l[2]];
      const k = 1 / (Math.hypot(...d) || 1);
      const along = d.map((v) => v * k);
      const w = broad(i, along);
      for (let j = 0; j < 2; j++) {
        const o = (i * 2 + j) * 3;
        a.p.array.set(q, o);
        a.t.array.set(along, o);
        a.b.array.set(w, o);
        a.s.array.set([long, j ? 1 : -1, 0], o);
      }
      if (i % STEP) continue;
      for (let j = 0; j < 4; j++) {
        const o = ((i / STEP) * 4 + j) * 3;
        b.p.array.set(q, o);
        b.s.array.set([long, j === 1 || j === 2 ? 1 : -1, j > 1 ? 1 : -1], o);
      }
    }
    this.count = n;
    this.long = long;
    this.band.setDrawRange(0, Math.max(0, n - 1) * 6);
    this.halo.setDrawRange(0, Math.ceil(n / STEP) * 6);
    for (const x of [a.p, a.t, a.b, a.s, b.p, b.s]) x.needsUpdate = true;
    return long;
  }
  /** 그은 길이가 s인 자리: { p: 점, t: 나아가는 방향 } */
  spot(s) {
    const { p, t, s: side } = this.a;
    let [a, b] = [0, this.count - 1];
    while (b - a > 1) { const m = (a + b) >> 1; if (side.array[m * 6] > s) b = m; else a = m; }
    const [x, y] = [side.array[a * 6], side.array[b * 6]];
    const k = y > x ? Math.min(1, Math.max(0, (s - x) / (y - x))) : 0;
    const read = (l) => [0, 1, 2].map((i) => l.array[a * 6 + i] + (l.array[b * 6 + i] - l.array[a * 6 + i]) * k);
    return { p: read(p), t: read(t) };
  }
  trim(from, to) { this.u.uSpan.value.set(from, to); this.root.visible = to > from + 1e-4 && this.count > 1; }
  over(matrix, pane, eye) {
    const { uAt, uFlip, uPane, uLens } = this.u;
    uAt.value.copy(matrix);
    uPane.value.copy(pane).invert();
    uFlip.value.copy(pane).multiply(FLIP).multiply(uPane.value);
    uLens.value.copy(eye).applyMatrix4(uPane.value);
  }
}

/** 붓끝에 맺힌 빛과, 그 둘레를 떠도는 알갱이 */
export class Tip {
  constructor(picture) {
    this.u = { uMirrored: MIRRORED, uPic: { value: picture }, uT: { value: 0 }, uOn: { value: 0 }, uAt: { value: new T.Vector3() }, uHue: { value: 0 } };
    const [P, I] = [[], []];
    for (let i = 0; i <= DUST; i++) { for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) P.push(x, y, i); I.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3); }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(P, 3));
    g.setIndex(I);
    this.mesh = new T.Mesh(g, new T.ShaderMaterial({
      uniforms: this.u, ...BLEND, transparent: true,
      vertexShader: `
        uniform vec3 uAt; uniform float uT; varying vec2 vP; varying float vK, vF; ${NOISE}
        void main() {
          float i = position.z; vP = position.xy; vK = i;
          vec3 w = uAt; float size = .034;
          if (i > .5) { // 알갱이는 붓끝에서 태어나 천천히 흩어지다 사라집니다
            float life = fract(uT * (.16 + .2 * hash(i)) + hash(i * 3.1)), a = hash(i * 7.7) * 6.2832, r = .012 + .06 * life * (.4 + hash(i * 1.7));
            w += vec3(cos(a + life * 2.) * r, .05 * life * (hash(i * 5.3) - .25) + .008 * sin(uT * 2. + i), sin(a + life * 2.) * r);
            vF = sin(life * 3.1416) * (.5 + .5 * sin(uT * 7. * hash(i * 2.3) + i));
            size = .0007 + .0011 * hash(i * 9.1);
          } else vF = 1.;
          vec4 v = viewMatrix * vec4(w, 1.);
          v.xy += position.xy * size;
          gl_Position = projectionMatrix * v;
        }`,
      fragmentShader: `
        uniform float uHue; varying vec2 vP; varying float vK, vF; ${LIGHT}
        void main() {
          float r = length(vP); if (r > 1.) discard;
          vec3 hue = light(uHue, 0., 6.) + .02;
          vec3 c = vK > .5 ? (hue * 3. + .12) * exp(-r * r * 4.) * vF * 1.5
            : (vec3(1., 1.04, 1.1) * exp(-r * r * 160.) * 3. + (hue * 1.6 + .1) * exp(-r * 7.) * .9 + hue * 1.4 * exp(-abs(vP.y) * 60.) * exp(-abs(vP.x) * 5.)) * (1. - r);
          gl_FragColor = lit(c * uOn);
          ${UNDO}
        }`,
    }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 32;
    this.mesh.visible = false;
  }
}
