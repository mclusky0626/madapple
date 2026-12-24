/* =====================================================================
   AirPods Pro. 케이스의 몸통과 뚜껑, 이어버드 두 쪽.

   재질 열여섯 가지를 셰이더 하나로 그립니다. 흰 유광 플라스틱은 무엇이 비치느냐가 전부라서,
   조명을 미리 구운 그림이 아니라 식으로 둡니다. 소프트박스마다 놓인 방향과 크기, 번짐을 정하면
   반사의 가장자리가 어느 거리에서도 또렷하고, 조명을 움직이면 빛이 표면을 훑습니다.
   길이는 cm, 바닥은 y = 0입니다.
   ===================================================================== */
import { T, glb, unpack, RAD, clamp } from './stage.js';

export const BASE = 3.325;            // 케이스 바닥에서 가운데까지
export const HEART = [1.55, -0.12, 0.3]; // 이어버드의 가운데 (케이스 안에 앉았을 때, 오른쪽)
export const PANELS = 6;
/** 애플의 원본에서 이어버드가 케이스 위에 떠 있는 자세 (왼쪽) */
export const HOVER = new T.Quaternion().setFromRotationMatrix(new T.Matrix4().set(0.746, -0.0638, -0.6628, 0, -0.2449, 0.8993, -0.3623, 0, 0.6192, 0.4327, 0.6553, 0, 0, 0, 0, 1));
/** 왼쪽 이어버드의 자세를 거울에 비추면 오른쪽의 자세입니다 */
export const mirror = (q) => new T.Quaternion(q.x, -q.y, -q.z, q.w);

/** 스튜디오. 소프트박스는 보는 방향에 붙은 둥근 네모입니다: 어디에(방위각, 고도), 얼마나 크게(가로, 세로), 얼마나 번지게 */
export class Rig {
  constructor() {
    this.uniforms = {
      uTo: { value: [] }, uAcross: { value: [] }, uGlow: { value: [] }, uSoft: { value: [] },
      uSky: { value: new T.Color(1, 1, 1) }, uEven: { value: new T.Color(1, 1, 1) }, uEarth: { value: new T.Color(1, 1, 1) },
      uExpose: { value: 1 }, uAir: { value: 1 },
    };
    for (let i = 0; i < PANELS; i++) {
      this.uniforms.uTo.value.push(new T.Vector4(0, 1, 0, 1));
      this.uniforms.uAcross.value.push(new T.Vector4(1, 0, 0, 1));
      this.uniforms.uGlow.value.push(new T.Vector3());
      this.uniforms.uSoft.value.push(new T.Vector3(0.1, 0.2, 1));
    }
  }
  /** i번째 조명. az 0은 정면(카메라 쪽), 90은 오른쪽. w와 h는 각도의 탄젠트, soft는 번짐, turn은 기울기.
      wash는 면을 밝히는 몫입니다. 0이면 반사로만 보입니다 */
  panel(i, { az = 0, el = 60, w = 0.5, h = 0.5, soft = 0.06, round = 0.2, turn = 0, light = 1, wash = 1, color = null } = {}) {
    const [a, e, t] = [az * RAD, el * RAD, turn * RAD];
    const to = [Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)];
    const right = [Math.cos(a), 0, -Math.sin(a)];
    const up = [-Math.sin(a) * Math.sin(e), Math.cos(e), -Math.cos(a) * Math.sin(e)];
    const u = this.uniforms;
    u.uTo.value[i].set(...to, w);
    u.uAcross.value[i].set(...right.map((v, k) => v * Math.cos(t) + up[k] * Math.sin(t)), h);
    u.uSoft.value[i].set(soft, Math.min(round, w * 0.98, h * 0.98), wash);
    if (color) u.uGlow.value[i].set(color.r * light, color.g * light, color.b * light); else u.uGlow.value[i].setScalar(light);
  }
}

/* 빛을 재는 식들. 바닥의 셰이더와 함께 씁니다 */
export const LIGHT = /* glsl */`
  uniform vec4 uTo[${PANELS}];
  uniform vec4 uAcross[${PANELS}];
  uniform vec3 uGlow[${PANELS}];
  uniform vec3 uSoft[${PANELS}];
  uniform vec3 uSky, uEven, uEarth;
  uniform float uExpose, uAir;
  vec3 dome(vec3 d, float blur) {
    float s = mix(.16, .9, blur);
    vec3 c = mix(uEven, uSky, smoothstep(-s * .3, .35 + s, d.y));
    return mix(c, uEarth, smoothstep(s * .35, -s, d.y));
  }
  /* 방향 d로 들어오는 빛. rough만큼 번져 보입니다 */
  vec3 studio(vec3 d, float rough) {
    vec3 c = dome(d, rough);
    float b = rough * rough * 2.6 + rough * .12;
    for (int i = 0; i < ${PANELS}; i++) {
      float z = dot(d, uTo[i].xyz);
      if (z < .02) continue;
      vec3 v = cross(uTo[i].xyz, uAcross[i].xyz);
      vec2 q = vec2(dot(d, uAcross[i].xyz), dot(d, v)) / z;
      vec2 h = vec2(uTo[i].w, uAcross[i].w);
      vec2 a = abs(q) - h + uSoft[i].y;
      float e = length(max(a, 0.)) + min(max(a.x, a.y), 0.) - uSoft[i].y;
      float s = uSoft[i].x + b;
      float k = h.x * h.y / ((h.x + b * .8) * (h.y + b * .8));
      c += uGlow[i] * smoothstep(s, -s, e) * k;
    }
    return c;
  }
  /* 면 n이 받는 빛의 합 */
  vec3 bath(vec3 n) {
    vec3 c = mix(mix(uEven, uSky, .5 + .5 * n.y), mix(uEven, uEarth, .5 - .5 * n.y), smoothstep(.35, -.75, n.y));
    for (int i = 0; i < ${PANELS}; i++) {
      float area = 4. * uTo[i].w * uAcross[i].w;
      float solid = area / (1. + area * .32);
      float wide = min(.7, solid * .2);                // 넓은 조명은 모서리 너머까지 감쌉니다
      float x = max(0., (dot(n, uTo[i].xyz) + wide) / (1. + wide));
      c += uGlow[i] * uSoft[i].z * solid * .3183 * x * (.35 * x + .65 * x * x * (3. - 2. * x));
    }
    return c;
  }
  /* 사방에서 오는 빛의 평균: 속까지 빛이 스미는 재질은 이쪽으로 기웁니다 */
  vec3 haze() {
    vec3 c = (uSky + uEven * 2. + uEarth) * .25;
    for (int i = 0; i < ${PANELS}; i++) { float area = 4. * uTo[i].w * uAcross[i].w; c += uGlow[i] * uSoft[i].z * area / (1. + area * .32) * .08; }
    return c * uAir;
  }
  vec3 film(vec3 c) {
    c *= uExpose;
    c = mix(c, .78 + .22 * (1. - exp(-(c - .78) / .22)), step(.78, c));
    return mix(c * 12.92, 1.055 * pow(max(c, vec3(0.)), vec3(1. / 2.4)) - .055, step(.0031308, c));
  }`;

const vertex = /* glsl */`
  in vec2 _part;
  centroid out vec3 vW, vN, vO;     // 가는 삼각형에서 값이 면 밖까지 넘겨 재어지지 않게 합니다
  centroid out vec2 vUv;
  out vec2 vKnit;
  out float vShade;
  flat out int vPart;
  flat out vec3 vHaze;              // 어디서나 같은 값이라 화소마다 다시 재지 않습니다
  uniform float uOpen;
  ${LIGHT}
  void main() {
    vec4 w = modelMatrix * vec4(position, 1.);
    vW = w.xyz;
    vN = mat3(modelMatrix) * normal;
    vO = position;
    vUv = vKnit = uv;
    vPart = int(_part.x + .5);
    vShade = _part.y;
    vHaze = haze();
    gl_Position = projectionMatrix * viewMatrix * w;
    if (uOpen <= 0. && (vPart == 1 || vPart == 9 || vPart == 10)) gl_Position = vec4(2., 2., 2., 1.); // 닫혀 있으면 속은 그리지 않습니다
  }`;

const fragment = /* glsl */`
  precision highp float;
  centroid in vec3 vW, vN, vO;
  centroid in vec2 vUv;
  in vec2 vKnit;
  in float vShade;
  flat in int vPart;
  flat in vec3 vHaze;
  out vec4 color;
  uniform sampler2D uShade;      // 구워 둔 그늘
  uniform vec4 uBall[8];         // 서로에게 그늘을 드리우는 둥근 덩어리 (자리, 반지름)
  uniform int uSelf;             // 스스로는 빼고
  uniform float uOpen;           // 뚜껑이 열린 만큼 케이스 속이 밝아집니다
  uniform vec3 uLed;             // 상태 표시등
  uniform sampler2D uFloor;      // 바닥의 색. 유광 표면에 비치고, 아래쪽 면을 물들입니다
  uniform vec2 uFloorIs;         // 바닥의 크기와 비치는 정도
  ${LIGHT}

  /* 금속 그물. 실 두 방향이 하나씩 위아래로 엇갈립니다. p는 mm */
  vec4 weave(vec2 p, float pitch, out float hole) {
    vec2 q = vec2(p.x + p.y, p.x - p.y) * .70711 / pitch;
    float px = max(length(dFdx(q)), length(dFdy(q)));
    const float R = .345, A = .17;
    vec2 i = floor(q + .5), f = q - i;
    vec2 odd = 1. - 2. * mod(i, 2.);
    float top = -1.; vec3 n = vec3(0., 0., 1.);
    float a = A * cos(3.14159 * q.x) * odd.y, b = -A * cos(3.14159 * q.y) * odd.x;
    float ha = abs(f.y) < R ? a + sqrt(R * R - f.y * f.y) * .8 : -1.;
    float hb = abs(f.x) < R ? b + sqrt(R * R - f.x * f.x) * .8 : -1.;
    float da = -A * 3.14159 * sin(3.14159 * q.x) * odd.y, db = A * 3.14159 * sin(3.14159 * q.y) * odd.x;
    if (ha >= hb && ha > -1.) { top = ha; n = normalize(vec3(-da, f.y / sqrt(max(R * R - f.y * f.y, .004)) * .8, 1.)); }
    else if (hb > -1.) { top = hb; n = normalize(vec3(f.x / sqrt(max(R * R - f.x * f.x, .004)) * .8, -db, 1.)); }
    vec2 edge = smoothstep(R + px * .6, R - px * .6, abs(f));
    hole = 1. - max(edge.x, edge.y);
    float far = smoothstep(.35, 1.1, px);
    hole = mix(hole, .1, far);
    n = normalize(mix(n, vec3(0., 0., 1.), far * .85));
    vec2 back = vec2(n.x + n.y, n.x - n.y) * .70711;
    return vec4(back, n.z, mix(smoothstep(-.2, .42, top), .62, far));
  }
  vec3 ground(vec2 q, float lod, vec3 other) {
    vec2 uv = vec2(q.x, -q.y) / uFloorIs.x + .5, o = abs(uv - .5);
    return mix(other, textureLod(uFloor, uv, lod).rgb, uFloorIs.y * smoothstep(.5, .36, max(o.x, o.y)));
  }
  vec3 around(vec3 d, float rough1) {
    vec3 c = studio(d, rough1);
    if (uFloorIs.y <= 0. || d.y > 0.) return c;
    float t = max(vW.y, .05) / max(-d.y, .03);
    return mix(c, ground(vW.xz + d.xz * t, log2(1. + (rough1 + .015) * t * 128. / uFloorIs.x * 1.6), c), smoothstep(0., .1 + rough1 * .5, -d.y));
  }

  void main() {
    vec3 V = normalize(cameraPosition - vW);
    vec3 N = normalize(vN) * (gl_FrontFacing ? 1. : -1.);
    float ao = 1.;
    vec3 base = vec3(.92, .925, .935);
    float rough = .6, metal = 0., coat = 1., gloss = .055, thin = 0.;
    vec3 glow = vec3(0.);

    if (vPart < 4 || (vPart > 4 && vPart < 12)) ao = texture(uShade, vUv).r;
    if (vPart == 1) ao *= mix(.02, 1., uOpen);
    if (vPart == 2) { base = vec3(.9, .905, .915); coat = .5; gloss = .42; thin = 1.; }
    else if (vPart == 3) { base = vec3(.62, .625, .64); coat = .4; gloss = .3; }
    else if (vPart == 4 || vPart == 13) {
      // 그림 좌표의 두 축을 화면에서 되짚어 그물의 결을 세웁니다
      vec3 dx = dFdx(vW), dy = dFdy(vW); vec2 ux = dFdx(vKnit), uy = dFdy(vKnit);
      vec3 a = dx * uy.y - dy * ux.y, b = dy * ux.x - dx * uy.x;
      float s = 1. / sqrt(max(max(dot(a, a), dot(b, b)), 1e-20)), hole;
      vec4 w = weave(vKnit, vPart == 4 ? .287 : .22, hole);
      N = normalize(a * s * w.x + b * s * w.y + N * w.z * 1.05);
      base = mix(vec3(.085, .088, .095), vec3(.0012), hole);
      metal = 1. - hole; rough = .36; coat = 0.;
      ao = w.w * mix(.35, 1., vShade) * (1. - hole * .9);
    }
    else if (vPart == 5) { base = vec3(.0035, .004, .005); coat = 1.; gloss = .035; }
    else if (vPart == 6) { base = vec3(.8, .805, .82); metal = 1.; rough = .1; coat = 0.; }
    else if (vPart == 7) { base = vec3(.33, .335, .35); coat = .2; gloss = .3; }
    else if (vPart == 8) { base = vec3(.93, .935, .945); gloss = .16; }
    else if (vPart == 9 || vPart == 11) { base = vec3(.71, .715, .73); metal = 1.; rough = .27; coat = 0.; }
    else if (vPart == 10) { base = vec3(.83, .66, .38); metal = 1.; rough = .3; coat = 0.; ao *= mix(.02, 1., uOpen); }
    else if (vPart == 12) { base = vec3(.42, .425, .44); metal = 1.; rough = .3; coat = 0.; ao = vShade * .8; }

    /* 둘레의 덩어리가 가리는 하늘 */
    float block = 1.;
    for (int i = 0; i < 8; i++) {
      if (i / 3 == uSelf && i < 6 || uBall[i].w <= 0.) continue;
      vec3 d = uBall[i].xyz - vW; float l = length(d); d /= l;
      float r = min(uBall[i].w / l, 1.);
      block *= 1. - clamp(.5 + .5 * dot(N, d) * 1.4, 0., 1.) * r * r * .85;
    }
    ao *= block;

    float nv = max(dot(N, V), 1e-3);
    vec3 R = reflect(-V, N);
    float fres = pow(1. - nv, 5.);
    vec3 E = bath(N);
    if (uFloorIs.y > 0.) E += (ground(vW.xz, 4.6, uEarth) - uEarth) * max(0., .5 - .5 * N.y) * .85;
    if (thin > 0.) {                                   // 실리콘은 빛이 반대편까지 배어 나옵니다
      E = mix(E, vHaze, .42) + bath(-N) * .07 + .1 * vHaze * pow(1. - nv, 2.);
      ao = mix(ao, 1., .22);
    } else if (metal < .5) E = mix(E, vHaze, .1);
    float bleed = 1. - (1. - ao) * .92;                // 흰 물체의 그늘은 서로 되비춰 탁해지지 않습니다
    vec3 c = base * (1. - metal) * E * mix(ao, bleed, .45);
    if (metal > 0.) {
      vec3 f = base + (1. - base) * fres * (1. - rough);
      c += f * around(R, rough) * min(1., ao * 1.15) * metal;
    }
    if (coat > 0.) {
      float so = clamp(pow(nv + ao, 1.3) - 1. + ao, 0., 1.);
      float f = coat * (.042 + .958 * fres * (1. - gloss * .7));
      c = c * (1. - f) + around(R, gloss) * f * so;
    }
    if (vPart == 0 && uSelf == 9 && vO.z > 1. && abs(vO.y + .69) < .5) {   // 흰 플라스틱 밑에 숨은 표시등
      float d = length(vec2(vO.x, vO.y + .69)) / .058;
      c += uLed * (smoothstep(1.25, .55, d) * 1.6 + exp(-d * d * .22) * .28 + .05 / (1. + d * d * .3));
    }
    color = vec4(film(c + glow), 1.);
  }`;

export async function loadPods() {
  const file = await glb('assets/airpods/airpods.glb');
  const get = (n) => file.scene.getObjectByName(n);
  const rig = new Rig();
  const empty = () => Array.from({ length: 8 }, () => new T.Vector4(0, 0, 0, 0));
  const [balls, cast] = [empty(), empty()];   // 서로에게, 그리고 바닥에 드리우는 그늘
  const shared = { ...rig.uniforms, uBall: { value: balls }, uOpen: { value: 1 }, uLed: { value: new T.Vector3() }, uFloor: { value: null }, uFloorIs: { value: new T.Vector2(1, 0) } };
  const shade = (n) => { const t = get(n).material.aoMap; t.anisotropy = 8; return { value: t }; };
  const skin = (map, self) => new T.ShaderMaterial({ glslVersion: '300 es', vertexShader: vertex, fragmentShader: fragment, uniforms: { ...shared, uShade: map, uSelf: { value: self } } });
  const forms = {};
  for (const n of ['body', 'lid', 'bud', 'left', 'right']) forms[n] = unpack(get(n));
  const [budShade, caseShade] = [shade('bud'), shade('body')];

  const root = new T.Group();
  const box = new T.Group();               // 케이스
  box.position.y = BASE;
  const body = new T.Mesh(forms.body, skin(caseShade, 9));
  const lid = new T.Mesh(forms.lid, skin(caseShade, 9));
  const hinge = [0, 0.1151, -0.9922];
  lid.position.set(...hinge);
  box.add(body, lid);

  const bud = (side) => {
    const g = new T.Group();
    const turn = new T.Group();            // 오른쪽은 왼쪽을 거울에 비춘 것입니다
    turn.scale.x = side;
    const s = side > 0 ? 0 : 1;
    turn.add(new T.Mesh(forms.bud, skin(budShade, s)), new T.Mesh(side > 0 ? forms.left : forms.right, skin(budShade, s)));
    g.add(turn);
    return g;
  };
  const left = bud(1);
  const right = bud(-1);
  root.add(box, left, right);
  root.traverse((o) => { o.frustumCulled = false; });

  const P = new T.Vector3();
  const LUMPS = [[-0.02, 0.36, -0.2, 0.86], [0.62, 0.1, 0.02, 0.6], [-0.33, -1.2, 0.1, 0.44]]; // 머리, 팁, 줄기
  return {
    root, box, body, lid, left, right, rig, shared, balls, cast,
    /** 케이스에 앉은 자리 */
    seat(side, out = new T.Vector3()) { return out.set(HEART[0] * side, HEART[1], HEART[2]).applyMatrix4(box.matrixWorld); },
    /** 뚜껑을 deg도로 엽니다 */
    open(deg) { lid.rotation.x = -deg * RAD; shared.uOpen.value = clamp((deg - 1) / 62); },
    /** 자리가 정해진 뒤에: 드리우는 그늘을 옮깁니다. free는 이어버드가 케이스 밖으로 나온 만큼 */
    update(free = 1) {
      root.updateMatrixWorld(true);
      const k1 = root.matrixWorld.getMaxScaleOnAxis();
      [left, right].forEach((b, s) => LUMPS.forEach(([x, y, z, r], k) => {
        P.set(s ? -x : x, y, z).applyMatrix4(b.matrixWorld);
        balls[s * 3 + k].set(P.x, P.y, P.z, b.visible ? r * k1 : 0);
        cast[s * 3 + k].set(P.x, P.y, P.z, b.visible ? r * free : 0);
      }));
    },
  };
}
