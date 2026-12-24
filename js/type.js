/* =====================================================================
   종이에서 솟는 글자. 가는 윤곽과 굵은 윤곽을 섞어 어떤 두께로도 바뀌고, 납작한 잉크에서 두꺼운 덩어리까지 이어서 솟습니다.

     const type = await loadType([{ font: 'sans', ch: 'm' }, { font: 'serif', ch: 'a', hollow: true }, …], { plate, free, size });
     group.add(type.mesh);                 group의 원점은 종이의 왼쪽 위, 단위는 pt. x는 오른쪽, y는 위, z는 종이에서 솟는 쪽
     type.put(i, matrix, { weight, height, bevel, tone, hue, pen });
     type.pen(x, y, glow)                  스스로 빛나는 펜이 둘레의 글자를 비춥니다
     type.cast(gl, x, y, size, top);       한 변이 size인 네모(왼쪽, 아래)에 드는 그림자를 찍습니다. top은 가장 높은 글자의 높이
     LIGHT                                 그 그림에서 그림자와 물든 빛을 읽는 셰이더 조각. 종이와 글자가 함께 씁니다

   윤곽은 tools/type/outline.mjs가 글꼴에서 뽑았습니다. 글자 하나하나의 자리와 두께는 작은 그림 한 장(uData)에 적으므로
   글자가 몇 개든 한 번에 그립니다. 그림자는 글자를 빛의 방향으로 종이에 눌러 펴서 찍고, 높은 데서 진 그림자일수록 넓게 번지게 읽습니다.
   ===================================================================== */
import { T, asset } from './stage.js';
import { shared, SHADE } from './laptop.js';

const ROOM = 7;             // 글자마다 적는 칸 수
const MAX = 104;            // 겹친 값 가운데 큰 쪽을 남기는 섞기 (three.js의 MaxEquation)
/* 글꼴에 없는 모양 하나: 세로 막대. 두께 0은 높이의 1/100, 1은 정사각형입니다. 깜빡이와 밑줄에 씁니다 */
const BAR = { w: [10, 1000], n: [4], a: [0, 0, 10, 0, 10, 1000, 0, 1000], b: [0, 0, 1000, 0, 1000, 1000, 0, 1000], i: [0, 1, 2, 0, 2, 3] };
let book = null;
const outlines = () => (book = book || fetch(asset('assets/type/letters.json')).then((r) => r.json()).then((b) => ({ ...b, mark: { '|': BAR } })));

const DAWN = 'uniform vec3 uHue[6]; vec3 dawn(float x) { x = clamp(x, 0., 1.) * 4.999; int i = int(x); return mix(uHue[i], uHue[i + 1], fract(x)); }';
/* 글자에서 두 가지를 미리 찍어 둡니다. uHigh: 위에서 내려다본 빛깔과 높이. uCast: 글자를 빛의 방향으로 종이에 눌러 편 그림자.
   그림자에는 (가장 높은 데서 가린 높이, 가려짐, 1 – 가장 낮은 데서 가린 높이)를 적어, 가린 것이 멀수록 더 번지게 합니다 */
export const LIGHT = `
  uniform sampler2D uHigh, uCast; uniform vec4 uSpot; uniform vec3 uRay, uTop;   // uSpot: 찍은 네모 (왼쪽, 아래, 1/너비, 1/높이), uTop: 가장 높은 글자 (pt), 두 그림의 1pt마다 칸 수
  float grain() { return fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))); }
  vec4 seen(sampler2D map, vec2 p, float lod) { vec2 q = (p - uSpot.xy) * uSpot.zw, e = step(abs(q - .5), vec2(.5)); return textureLod(map, q, lod) * e.x * e.y; }
  /* 글자 위의 한 점에 해가 드는지 */
  float lit(vec3 at) {
    vec2 p = at.xy - uRay.xy / uRay.z * at.z; float a = grain() * 6.2832, s = 0., e = at.z + .6 + uTop.x * .006;
    for (int i = 0; i < 4; i++) { s += smoothstep(e, e + 2., seen(uCast, p + .7 * vec2(cos(a), sin(a)), 0.).r * uTop.x); a += 1.5708; }
    return 1. - s * .25;
  }
  /* 종이 위의 한 점에 드리운 그림자. 가까이와 멀리에서 가린 것의 높이를 어림하고, 높은 만큼 넓게 모읍니다 */
  float fallen(vec2 p) {
    float a = grain() * 6.2832, big = 3. + uTop.x * .12; vec3 m = vec3(0.), w = vec3(0.);
    for (int i = 0; i < 4; i++) {
      vec2 d = vec2(cos(a), sin(a)); a += 1.5708;
      m += seen(uCast, p + 3. * d, log2(max(3. * uTop.z, 1.))).rgb; w += seen(uCast, p + big * d, log2(max(big * uTop.z, 1.))).rgb;
    }
    if (m.g + w.g < .004) return 0.;
    float high = mix(1. - w.b / max(w.g, .001), 1. - m.b / max(m.g, .001), smoothstep(.02, .8, m.g));
    float r = .14 + max(high, 0.) * uTop.x * .2, lod = log2(max(r * .55 * uTop.z, 1.)), s = 0.;
    for (int i = 0; i < 6; i++) { s += seen(uCast, p + r * (.2 + .15 * float(i)) * vec2(cos(a), sin(a)), lod).g; a += 2.4; }
    return s / 6.;
  }
  /* 둘레의 글자에서 번진 빛깔과 (rgb) 글자가 가린 하늘 (a) */
  vec4 near(vec2 p, float r) {
    float lod = log2(max(r * uTop.y, 1.)), a = grain() * 6.2832; vec4 s = vec4(0.);
    for (int i = 0; i < 4; i++) { s += seen(uHigh, p + r * .8 * vec2(cos(a), sin(a)), lod); a += 1.5708; }
    return s * .25;
  }`;

/** 고리 하나의 변과 꼭짓점마다 바깥쪽 방향을 구합니다 */
function sides(p, way) {
  const n = p.length;
  const e = p.map((a, i) => { const b = p[(i + 1) % n]; const [x, y] = [b[0] - a[0], b[1] - a[1]]; const l = Math.hypot(x, y); return l > 0.5 ? [(-y / l) * way, (x / l) * way] : null; });
  if (e.every((v) => !v)) e.fill([0, 1]);
  for (let i = 0, last = e.findLast((v) => v); i < n; i++) e[i] = last = e[i] || last;
  return e;
}
const area = (p) => p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0) / 2;

function build(all, list) {
  const [out, side, skew, part, ix] = [[], [], [], [], []];
  let count = 0;
  const put = (a, b, na, nb, ma, mb, id, lv) => { out.push(a[0], a[1], b[0], b[1]); side.push(...na, ...nb); skew.push(...ma, ...mb); part.push(id, lv); return count++; };
  const Z = [0, 0];
  list.forEach(({ font, ch, hollow }, id) => {
    const g = all[font][ch];
    const pts = (f) => Array.from({ length: f.length / 2 }, (_, i) => [f[i * 2] / 1000, f[i * 2 + 1] / 1000]);
    const [A, B] = [pts(g.a), pts(g.b)];
    const rings = [];
    let from = 0;
    for (const n of g.n) { rings.push([A.slice(from, from + n), B.slice(from, from + n)]); from += n; }
    const way = Math.sign(-area(rings.reduce((m, r) => (Math.abs(area(r[0])) > Math.abs(area(m[0])) ? r : m))[0]));
    const flatly = [];
    for (const [a, b] of rings) {
      const n = a.length;
      const [ea, eb] = [sides(a.map((p) => [p[0] * 1000, p[1] * 1000]), way), sides(b.map((p) => [p[0] * 1000, p[1] * 1000]), way)];
      const at = (e, i) => { // 꼭짓점 i: 앞뒤 변의 가운데 방향, 물러날 만큼, 부드러운 모서리인지
        const [p, q] = [e[(i + n - 1) % n], e[i]];
        const d = p[0] * q[0] + p[1] * q[1];
        const m = [p[0] + q[0], p[1] + q[1]];
        const l = Math.hypot(...m) || 1;
        const k = Math.min(1 / Math.max(0.2, 1 + d), 1.4);
        return { s: [m[0] / l, m[1] / l], m: [m[0] * k, m[1] * k], soft: d > 0.8 };
      };
      const [va, vb] = [a.map((_, i) => at(ea, i)), b.map((_, i) => at(eb, i))];
      const levels = hollow ? [-1, 0, 0.5, 1, 3, 4] : [-1, 0, 0.5, 1];
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n;
        const col = [i, j].map((v) => {
          const soft = va[v].soft && vb[v].soft;
          return levels.map((lv) => put(a[v], b[v], soft ? va[v].s : ea[i], soft ? vb[v].s : eb[i], va[v].m, vb[v].m, id, lv));
        });
        for (let k = 0; k + 1 < levels.length; k++) ix.push(col[0][k], col[1][k], col[0][k + 1], col[0][k + 1], col[1][k], col[1][k + 1]);
      }
      if (!hollow) a.forEach((_, i) => flatly.push(put(a[i], b[i], Z, Z, va[i].m, vb[i].m, id, 1)));
    }
    if (!hollow) for (const i of g.i) ix.push(flatly[i]);
  });
  const geo = new T.BufferGeometry();
  geo.setAttribute('aOut', new T.Float32BufferAttribute(out, 4));
  geo.setAttribute('aSide', new T.Float32BufferAttribute(side, 4));
  geo.setAttribute('aSkew', new T.Float32BufferAttribute(skew, 4));
  geo.setAttribute('aPart', new T.Float32BufferAttribute(part, 2));
  geo.setIndex(ix);
  return geo;
}

/* 꼭짓점: 두께를 섞고, 모서리를 둥글게 깎고, 글자마다의 행렬로 종이 위에 세웁니다.
   펜(t[6]: 자리, 가는 쪽, 솟는 높이, 굵어지는 만큼)이 지나간 자리에서는 높이와 두께가 물결처럼 부풀었다 가라앉습니다 */
const VERT = `
  attribute vec4 aOut, aSide, aSkew; attribute vec2 aPart;
  uniform highp sampler2D uData;
  varying vec3 vAt, vN; varying vec4 vTone, vUp;   // vUp: 밑동에서 잰 높이 (0 – 1), 빛깔, 스스로 빛나는 정도, 펜이 지나갔는지
  float swell(float s) { s = max(s, 0.) / 58.; return pow(s * exp(1. - s), 1.5); }
  vec3 stand() {
    int id = int(aPart.x + .5); float lv = aPart.y;
    vec4 t[${ROOM}]; for (int i = 0; i < ${ROOM}; i++) t[i] = texelFetch(uData, ivec2(i, id), 0);
    float s = t[6].y * (t[6].x - dot(t[0], vec4(mix(aOut.xy, aOut.zw, t[3].x), 0., 1.))), hill = swell(s);
    float w = min(t[3].x + t[6].w * hill, 1.08), h = t[3].y * mix(1., smoothstep(0., 40., s), t[5].w) + t[6].z * hill;
    vec2 p = mix(aOut.xy, aOut.zw, w), n = mix(aSide.xy, aSide.zw, w), m = mix(aSkew.xy, aSkew.zw, w);
    float curve = min(t[3].z, h * .7), turn = clamp(lv, 0., 1.) * 1.5708;      // 납작할 때는 모서리도 깎지 않습니다
    float inset = lv < 0. ? 0. : mix(curve, t[3].z, step(2.5, lv)) * (1. - cos(turn)), z = lv < 0. || lv > 3.5 ? 0. : h - curve * (1. - sin(turn));
    vec4 q = vec4(p - m * inset, z, 1.);
    vec3 ax = vec3(t[0].x, t[1].x, t[2].x), ay = vec3(t[0].y, t[1].y, t[2].y), az = vec3(t[0].z, t[1].z, t[2].z);
    vec3 up = normalize(cross(ax, ay)), wall = dot(n, n) > 0. ? normalize(cross(ay * n.x - ax * n.y, az)) * sign(dot(cross(ax, ay), az)) : up;
    float tilt = t[6].y * t[6].z * (swell(s + 2.) - hill) * .5 * length(az);    // 물결을 따라 윗면도 기웁니다
    up = normalize(up + vec3(tilt, 0., 0.) * up.z);
    vN = lv < 0. ? wall : lv > 2.5 ? -wall : normalize(mix(wall * cos(turn) + up * sin(turn), up, step(dot(n, n), 0.)));
    vec3 at = vec3(dot(t[0], q), dot(t[1], q), dot(t[2], q));
    vTone = vec4(t[4].rgb, t[3].w);
    vUp = vec4(h > 0. ? z / h : 1., t[4].w + t[5].x * at.x, t[5].y, mix(1., t[6].y * (t[6].x - at.x), t[5].w));
    return vAt = at;
  }`;

const mat = (o) => new T.ShaderMaterial({ side: T.DoubleSide, blending: T.NoBlending, ...o });

export async function loadType(list, o) { const all = await outlines(); return new Type(build(all, list), list, all, o); }

class Type {
  constructor(geo, list, all, { plate, free, size = 2048 }) {
    this.list = list;
    this.all = all;
    this.data = new Float32Array(ROOM * list.length * 4);
    this.map = new T.DataTexture(this.data, ROOM, list.length, T.RGBAFormat, T.FloatType);
    this.map.needsUpdate = true;
    const map = (n, depthBuffer) => new T.WebGLRenderTarget(n, n, { depthBuffer, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter });
    this.high = map(size / 4, true);
    this.dark = map(size, false);
    const u = this.u = {
      uData: { value: this.map }, uHigh: { value: this.high.texture }, uCast: { value: this.dark.texture }, uSpot: { value: new T.Vector4(0, 0, 1, 1) }, uTop: { value: new T.Vector3(1, 1, 1) },
      uRay: { value: new T.Vector3(-0.52, 0.6, 0.72).normalize() }, uHue: shared.uHue, uEye: { value: new T.Vector3() }, uPen: { value: new T.Vector3() },
    };
    this.mesh = new T.Mesh(geo, mat({
      uniforms: { ...shared, ...u, uFree: free }, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2,
      vertexShader: `${VERT} varying vec3 vWorld; void main() { vec4 w = modelMatrix * vec4(stand() + vec3(0., 0., .06), 1.); vWorld = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: `
        varying vec3 vAt, vN, vWorld; varying vec4 vTone, vUp; uniform vec3 uEye, uPen; uniform float uFree; ${DAWN} ${SHADE} ${LIGHT}
        /* 글자에 비치는 방: 위에는 넓은 조명, 밑에는 스스로 빛나는 흰 종이 */
        vec3 room(vec3 r, vec3 warm) {
          vec3 c = mix(vec3(.16, .17, .2), vec3(.62, .64, .68), smoothstep(-.1, .9, r.z));
          c += 2.6 * smoothstep(.12, .02, abs(r.x + .45 - .3 * r.z)) * smoothstep(.05, .3, r.z) + 1.3 * smoothstep(.16, .05, abs(r.x - .62)) * smoothstep(.1, .4, r.z);
          return mix(c, warm * .5 + .55, smoothstep(.02, -.12, r.z));
        }
        void main() {
          if (vUp.w < 0.) discard;
          vec3 v = normalize(uEye - vAt), n = normalize(vN); if (dot(n, v) < 0.) n = -n;
          vec3 h = dawn(vUp.y + .1 * n.x);
          float face = smoothstep(.55, .95, abs(n.z)), sun = max(dot(n, uRay), 0.), low = vUp.x;
          float free = lit(vAt + n * .35 + vec3(0., 0., .1));
          vec4 by = near(vAt.xy + n.xy * 4., 7.);
          float shut = 1. - .75 * clamp(by.a * 1.5, 0., 1.) * (1. - face) * (1. - .5 * low);
          vec3 body = mix(h * vTone.w + vTone.rgb * (1. - vTone.w), vTone.rgb, face);
          vec3 c = body * ((.42 + .2 * n.z) * shut + 1.15 * sun * free);
          c += h * vTone.w * (1. - face) * (.16 + .5 * pow(1. - low, 3.)) * shut;       // 종이의 빛이 밑동에서 올라옵니다
          float edge = pow(1. - clamp(dot(n, v), 0., 1.), 5.);
          c += room(reflect(-v, n), h) * (mix(.035, .012, face) + .6 * edge) * mix(.35 + .65 * free, 1., .3) * shut;
          vec3 l = vec3(uPen.x, clamp(vAt.y, uPen.y - 20., uPen.y + 84.), min(vAt.z, 26.)) - vAt; float q = length(l);
          c += dawn(.02) * uPen.z * exp(-q / 17.) * (.2 + .8 * max(dot(n, l / max(q, .01)), 0.)) * mix(1., .12, face);   // 펜이 둘레를 비춥니다
          c = mix(c, vTone.rgb * (1.05 + .5 * low * (1. - face)) + .35 * edge, vUp.z);
          if (uFree > 0.) c *= 1. - .72 * uFree * (1. - shade(vWorld, ${plate}));
          gl_FragColor = vec4(pow(clamp(c, 0., 1.), vec3(.4545)), 1.);
        }`,
    }));
    this.mesh.frustumCulled = false;
    const from = { uData: u.uData, uSpot: u.uSpot, uTop: u.uTop, uRay: u.uRay, uHue: u.uHue };
    const flat = (o, vert, frag) => {
      const m = new T.Mesh(geo, new T.ShaderMaterial({ side: T.DoubleSide, uniforms: from, ...o,
        vertexShader: `${VERT} uniform vec4 uSpot; uniform vec3 uTop, uRay; void main() { vec3 p = stand(); float k = clamp(p.z / uTop.x, 0., 1.); ${vert} }`,
        fragmentShader: `varying vec3 vAt, vN; varying vec4 vTone, vUp; uniform vec3 uTop; ${DAWN} void main() { if (vUp.w < 0.) discard; float k = clamp(vAt.z / uTop.x, 0., 1.); ${frag} }` }));
      m.frustumCulled = false;
      return new T.Scene().add(m);
    };
    this.shots = [
      [this.high, flat({ blending: T.NoBlending }, 'gl_Position = vec4((p.xy - uSpot.xy) * uSpot.zw * 2. - 1., .9 - 1.8 * k, 1.);', 'k = sqrt(clamp(vAt.z / 60., 0., 1.)) * exp(-max(vAt.z - 120., 0.) / 60.); gl_FragColor = vec4(dawn(vUp.y) * vTone.w * k, k);')],
      [this.dark, flat({ blending: T.CustomBlending, blendEquation: MAX, depthTest: false, depthWrite: false }, 'gl_Position = vec4((p.xy - uRay.xy / uRay.z * p.z - uSpot.xy) * uSpot.zw * 2. - 1., 0., 1.);', 'gl_FragColor = vec4(k, 1., 1. - k, 1.);')],
    ];
    this.cam = new T.PerspectiveCamera();
  }
  /** 글자 i의 자리(행렬: em에서 pt로)와 생김새. weight 0 가늘게 – 1 굵게, height와 bevel은 글자 크기에 견준 값(em), hue는 [왼쪽 끝의 빛깔, 1pt마다 바뀌는 만큼],
      pen은 [펜의 자리, 가는 쪽, 솟는 높이, 굵어지는 만큼], ink가 참이면 펜이 지나간 데까지만 보입니다 */
  put(i, m, { weight = 0, height = 0, bevel = 0.012, tone = INK, vivid = 1, hue = [0, 1 / 600], glow = 0, ink = false, pen = STILL } = {}) {
    const e = m.elements;
    this.data.set([e[0], e[4], e[8], e[12], e[1], e[5], e[9], e[13], e[2], e[6], e[10], e[14], weight, height, bevel, vivid, ...tone, hue[0], hue[1], glow, 0, +ink, ...pen], i * ROOM * 4);
    this.dirty = true;
  }
  pen(x, y, glow) { this.u.uPen.value.set(x, y, glow); }
  /** 글자 i의 너비와 글자가 실제로 칠해지는 왼쪽·오른쪽 끝 (em) */
  size(i, weight) {
    const g = this.all[this.list[i].font][this.list[i].ch];
    if (!g.box) { const x = (l) => l.filter((_, k) => k % 2 === 0); g.box = [g.a, g.b].map((l) => [Math.min(...x(l)) / 1000, Math.max(...x(l)) / 1000]); }
    const mix = (a, b) => a + (b - a) * weight;
    return { w: mix(...g.w) / 1000, l: mix(g.box[0][0], g.box[1][0]), r: mix(g.box[0][1], g.box[1][1]) };
  }
  /** 그리기 직전에. 보이는 네모만큼의 그림자를 새로 찍습니다 */
  cast(gl, x, y, size, top) {
    const u = this.u;
    if (this.dirty) { this.map.needsUpdate = true; this.dirty = false; }
    u.uSpot.value.set(x, y, 1 / size, 1 / size);
    u.uTop.value.set(top, this.high.width / size, this.dark.width / size);
    const [was, auto, a] = [gl.getRenderTarget(), gl.autoClear, gl.getClearAlpha()];
    gl.getClearColor(C);
    gl.setClearColor(0, 0);
    gl.autoClear = true;
    for (const [rt, scene] of this.shots) { gl.setRenderTarget(rt); gl.render(scene, this.cam); }
    gl.setRenderTarget(was);
    gl.setClearColor(C, a);
    gl.autoClear = auto;
  }
}
const C = new T.Color();
const INK = [0.012, 0.012, 0.014];
const STILL = [0, 0, 0, 0];
