/* =====================================================================
   MacBook Neo 밭. 천 대가 넘는 Neo를 도형 두 벌로 그립니다.

     const field = new Meadow({ paint, walls, photo });
     scene.add(field.root);
     field.sow(aspect);                     화면의 비율에 맞춰 심습니다
     field.aim(cam, photoWindow);           사진을 비출 자리. 이 카메라에서 볼 때만 화면들이 한 장으로 이어집니다
     field.u.uOpen.value = 0.5;             먼 줄부터 열려 오는 정도 (0 – 1)
     field.u.uShut.value = 0;               가까운 줄부터 닫혀 가는 정도 (0 – 1)
     field.u.uWhole.value = 1;              화면마다 걸린 배경에서 이어진 사진으로 넘어간 정도
     field.u.uDawn.value = 1;               밤 0 – 아침 1

   가로로는 반 칸씩 어긋나게 놓아, 뒷줄의 화면이 앞줄의 틈을 메웁니다. 맨 앞줄 한가운데는 비워 둡니다. 거기에는 진짜 모델이 섭니다.
   ===================================================================== */
import { T, RAD } from './stage.js';

export const GAP = [0.338, 0.4];                         // 옆 칸과 뒷줄까지의 거리 (m)
export const ROWS = 40;
const BODY = { w: 0.2968, z0: -0.071, z1: 0.1402 };
const AXIS = [0.0065, -0.0635];                          // 덮개가 도는 축 (y, z)
const PANE = { w: 0.2782, r0: 0.0201, r1: 0.1944 };      // 화면의 너비와, 축에서 잰 아래 끝과 위 끝
const WIDE = 108;                                        // 다 열린 각도

/* 모서리가 둥근 판 두 장. kind는 0 옆면, 1 자판이 있는 윗면, 2 덮개의 겉, 3 덮개의 안쪽 */
function shape(round) {
  const pos = [], nor = [], tag = [], ix = [];
  const R = 0.0105, cx = BODY.w / 2 - R, cz = (BODY.z1 - BODY.z0) / 2 - R, mid = (BODY.z1 + BODY.z0) / 2;
  const ring = [];
  for (const [sx, sz, a0] of [[1, 1, 0], [-1, 1, 90], [-1, -1, 180], [1, -1, 270]]) for (let i = 0; i <= round; i++) { const a = (a0 + (90 * i) / round) * RAD; ring.push([sx * cx, sz * cz, Math.cos(a), Math.sin(a)]); }
  const n = ring.length;
  const slab = (lid, levels, top, bottom) => {
    const first = pos.length / 3;
    for (const [y, inset, ny] of levels) for (const [x, z, c, s] of ring) { pos.push(x + c * (R - inset), y, mid + z + s * (R - inset)); const k = Math.sqrt(1 - ny * ny); nor.push(c * k, ny, s * k); tag.push(lid, 0); }
    for (let l = 0; l + 1 < levels.length; l++) for (let i = 0; i < n; i++) { const [a, b, c, d] = [l * n + i, l * n + ((i + 1) % n), (l + 1) * n + i, (l + 1) * n + ((i + 1) % n)].map((v) => v + first); ix.push(a, c, b, b, c, d); }
    const cap = ([y, inset], ny, kind) => {
      const at = pos.length / 3;
      for (const [x, z, c, s] of ring) { pos.push(x + c * (R - inset), y, mid + z + s * (R - inset)); nor.push(0, ny, 0); tag.push(lid, kind); }
      for (let i = 1; i + 1 < n; i++) ix.push(...(ny > 0 ? [at, at + i + 1, at + i] : [at, at + i, at + i + 1]));
    };
    if (top) cap(levels.at(-1), 1, top);
    if (bottom) cap(levels[0], -1, bottom);
  };
  slab(0, [[0.0012, 0.002, -0.7], [0.003, 0, 0], [0.007, 0, 0], [0.008, 0.0009, 0.7]], 1, 0);
  slab(1, [[0.0084, 0.0005, -0.5], [0.0095, 0, 0], [0.0112, 0, 0.1], [0.0125, 0.0018, 0.8]], 2, 3);
  const g = new T.InstancedBufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
  g.setAttribute('aTag', new T.Float32BufferAttribute(tag, 2));
  g.setIndex(ix);
  return g;
}

/** 사진을 비추는 자리에서 본 색. at은 밭의 한 점이고, w가 0이면 방향입니다 */
const CAST = /* glsl */`
  uniform sampler2D uPhoto; uniform mat4 uCast; uniform vec4 uWindow; uniform float uDawn;
  vec2 castAt(vec4 at) { vec4 p = uCast * at; vec2 n = p.xy / max(p.w, 1e-4) * .5 + .5; return (vec2(n.x, 1. - n.y) - uWindow.xy) / uWindow.zw; }
  vec2 fold(vec2 q) { return vec2(1. - abs(1. - mod(q.x + 2., 2.)), clamp(q.y, .002, .998)); }
  /** 사진 밖까지 이어지는 풍경. 사진 끝에서 잘린 오른쪽 나무 대신, 하늘에는 나무 없는 쪽을 이어 붙입니다 */
  vec3 land(vec2 q, float blur) {
    q.y = min(q.y, 1.) - max(q.y - 1., 0.) * .5; q.y = clamp(q.y, .002, .998);
    vec2 r = vec2(.02 + .74 * (1. - abs(1. - mod((1.52 - q.x) / .74 + 4., 2.))), q.y);
    return mix(texture2D(uPhoto, vec2(fold(q).x, q.y), blur).rgb, texture2D(uPhoto, r, blur).rgb, q.y < .56 ? smoothstep(.74, .79, q.x) : smoothstep(.95, 1., q.x));
  }
  /** 같은 풍경의 밤. 해가 뜨는 쪽 지평선부터 밝아 옵니다 */
  vec3 hour(vec3 c, float up, float x) {
    float d = smoothstep(0., 1., uDawn * 1.9 - .9 * smoothstep(0., .55, up) - .25 * abs(x - .45));
    float lum = dot(c, vec3(.3, .59, .11));
    vec3 night = mix(vec3(lum), c, .45) * vec3(.035, .05, .115);
    vec3 first = c * c * vec3(1., .52, .42);
    return mix(mix(night, first, smoothstep(0., .5, d)), c, smoothstep(.35, 1., d));
  }`;

export class Meadow {
  constructor({ paint, walls, photo }) {
    this.u = {
      uPaint: { value: paint }, uWalls: { value: walls }, uPhoto: { value: photo }, uCast: { value: new T.Matrix4() }, uWindow: { value: new T.Vector4(0, 0, 1, 1) },
      uOpen: { value: 0 }, uShut: { value: 0 }, uWhole: { value: 0 }, uDawn: { value: 0 }, uLit: { value: 1 }, uPool: { value: 0 }, uFade: { value: 1 }, uSpan: { value: new T.Vector2() },
    };
    this.root = new T.Group();
    const m = new T.MeshStandardMaterial({ dithering: true });
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, this.u);
      s.vertexShader = s.vertexShader
        .replace('#include <common>', `#include <common>
          attribute vec2 aTag; attribute vec4 aSeat;     // 자리(x, z), 색의 번호, 저마다 다른 값
          uniform float uOpen, uShut; varying vec3 vSpot, vRest; flat varying vec2 vKind; varying float vAjar;
          float ajar() {
            float far = -aSeat.y / ${(ROWS * GAP[1]).toFixed(1)}, own = aSeat.w * .1;
            float o = smoothstep(0., 1., (uOpen * 1.3 - (1. - far) * .9 - own) / .3), c = smoothstep(0., 1., (uShut * 1.3 - far * .9 - own) / .3);
            return o * (1. - c);
          }`)
        .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
          vAjar = ajar(); float turn = aTag.x * vAjar * ${(WIDE * RAD).toFixed(5)}, ct = cos(turn), st = sin(turn);
          objectNormal.yz = vec2(objectNormal.y * ct + objectNormal.z * st, objectNormal.z * ct - objectNormal.y * st);`)
        .replace('#include <begin_vertex>', `vec3 transformed = position; vRest = position; vKind = vec2(aTag.y, aSeat.z);
          { vec2 q = transformed.yz - vec2(${AXIS}); transformed.yz = vec2(q.x * ct + q.y * st, q.y * ct - q.x * st) + vec2(${AXIS}); }
          transformed.xz += aSeat.xy; vSpot = transformed;`);
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', `#include <common>
          uniform sampler2D uPaint, uWalls; uniform float uWhole, uLit, uFade; varying vec3 vSpot, vRest; flat varying vec2 vKind; varying float vAjar;${CAST}
          vec3 gScreen; float gPane = 0.;`)
        .replace('#include <color_fragment>', `
          { vec2 q = vec2(vRest.x / ${BODY.w} + .5, (vRest.z - ${BODY.z0.toFixed(3)}) / ${(BODY.z1 - BODY.z0).toFixed(4)});
            float up = vKind.x == 1. ? 0. : 1.;
            if (vKind.x == 0.) q = vec2(.5, .9);
            q = clamp(q, .012, .988);
            diffuseColor.rgb = texture2D(uPaint, vec2((vKind.y + q.x) * .25, (up + q.y) * .5), -.4).rgb;
            if (vKind.x == 3.) {
              vec2 p = vec2(vRest.x / ${PANE.w} + .5, (${(PANE.r1 + AXIS[1]).toFixed(4)} - vRest.z) / ${(PANE.r1 - PANE.r0).toFixed(4)}), e = min(p, 1. - p) * vec2(${PANE.w}, ${(PANE.r1 - PANE.r0).toFixed(4)});
              float w = max(fwidth(vRest.x), fwidth(vRest.z)) + 1e-5; gPane = clamp(min(e.x, e.y) / w + .5, 0., 1.);
              vec3 own = texture2D(uWalls, (vec2(mod(vKind.y, 2.), floor(vKind.y * .5)) + clamp(p, .004, .996)) * .5).rgb;
              vec2 at = castAt(vec4(vSpot, 1.));
              gScreen = mix(own * .92, texture2D(uPhoto, fold(at)).rgb, uWhole) * smoothstep(.04, .3, vAjar) * uLit;
              diffuseColor.rgb = vec3(.004);
            } }`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vKind.x == 3. ? .25 : .46; if (vKind.x == 1.) diffuseColor.rgb *= 1. - .62 * vAjar;      // 해가 뒤에서 드니 열린 덮개가 자판에 그늘을 드리웁니다')
        .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vKind.x == 3. ? 0. : .35;')
        .replace('#include <dithering_fragment>', `#include <dithering_fragment>
          gl_FragColor.rgb = mix(gl_FragColor.rgb, gScreen, gPane) * uFade;`);
    };
    this.skin = m;
    this.near = new T.Mesh(shape(4), m);
    this.far = new T.Mesh(shape(1), m);
    this.ground = this.soil();
    this.sky = this.heaven();
    for (const o of [this.near, this.far, this.ground, this.sky]) { o.frustumCulled = false; this.root.add(o); }
    this.sky.renderOrder = 5;
  }

  /** 밭의 앞쪽 끝에서 뒤로 갈수록 넓게 심습니다. aspect는 화면의 비율, lens는 세로로 보이는 폭의 반 (탄젠트) */
  sow(aspect, lens, back) {
    const seats = [[], []];
    this.u.uSpan.value.set(back * lens * aspect * 1.12 + 0.4, lens * aspect * 1.12);      // 심은 폭. 땅의 그늘도 여기까지만 집니다
    this.count = 0;
    for (let row = 0; row < ROWS; row++) {
      const z = -row * GAP[1], half = Math.max(1.6, (back - z) * lens * aspect * 1.12 + 0.4);
      const n = Math.min(34, Math.ceil(half / GAP[0]));
      for (let c = -n; c <= n; c++) {
        if (!row && !c) continue;
        const x = (c + (row % 2) * 0.5) * GAP[0], luck = Math.abs(Math.sin(row * 127.1 + c * 311.7) * 43758.5453) % 1;
        // 네 가지 색이 이랑을 이룹니다
        const tone = ((Math.floor((x + 0.72) / 1.44 + 0.05 * Math.sin(row * 1.7)) % 4) + 4) % 4;
        seats[+(row > 7)].push(x, z, tone, luck);
        this.count++;
      }
    }
    [this.near, this.far].forEach((o, i) => { o.geometry.setAttribute('aSeat', new T.InstancedBufferAttribute(new Float32Array(seats[i]), 4)); o.geometry.instanceCount = seats[i].length / 4; });
  }
  /** cam에서 본 사진의 자리. win은 화면을 1로 센 사진 네모의 왼쪽 위와 크기 */
  aim(cam, win) {
    this.u.uCast.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    this.u.uWindow.value.set(...win);
  }
  soil() {
    const m = new T.ShaderMaterial({
      uniforms: this.u,
      vertexShader: 'varying vec3 vP; void main() { vP = (modelMatrix * vec4(position, 1.)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); }',
      fragmentShader: `varying vec3 vP; uniform float uWhole, uPool, uFade; uniform vec2 uSpan;${CAST}
        float box(vec2 p, vec2 b) { vec2 q = abs(p) - b; return length(max(q, 0.)); }
        void main() {
          float row = floor(-vP.z / ${GAP[1].toFixed(3)} + .5 - .087), odd = mod(row, 2.) * .5;
          vec2 q = vec2((fract(vP.x / ${GAP[0]} - odd + .5) - .5) * ${GAP[0]}, vP.z + row * ${GAP[1].toFixed(3)} - .0346);
          float d = box(q, vec2(.147, .104)), dark = 1. - .8 * exp(-d * 60.);
          // 땅에는 사진 속의 땅을 그대로 폅니다. 비추는 자리에서 보면 하늘까지 한 장으로 이어집니다
          vec3 c = hour(land(castAt(vec4(vP, 1.)), 0.), 0., .5);
          float inside = smoothstep(-.35, -.1, -vP.z) * (1. - smoothstep(15.6, 16., -vP.z)) * (1. - smoothstep(-.1, .25, abs(vP.x) - min(${(34 * GAP[0]).toFixed(2)}, uSpan.x - vP.z * uSpan.y)));
          c *= mix(1., mix(.55, .8, uWhole) * dark, inside) * mix(1., .5, smoothstep(.3, 1.6, vP.z));
          c *= mix(.7, 1., max(smoothstep(16., 26., -vP.z), smoothstep(.1, 1.2, abs(vP.x) - uSpan.x + vP.z * uSpan.y)));      // 밭이 끝나는 줄이 칼로 자른 듯 밝아지지 않게
          float r = length(vP.xz - vec2(0., .22));
          c += vec3(.62, .66, .12) * uPool * exp(-r * r * 5.) * .22 * dark;          // 맨 처음 열린 한 대의 불빛
          gl_FragColor = vec4(c * uFade, 1.);
        }`,
    });
    const mesh = new T.Mesh(new T.PlaneGeometry(160, 90), m);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.z = -38;
    return mesh;
  }
  heaven() {
    const m = new T.ShaderMaterial({
      uniforms: { ...this.u, uBack: { value: new T.Matrix4() } }, depthWrite: false,
      vertexShader: 'uniform mat4 uBack; varying vec3 vD; void main() { vec4 p = uBack * vec4(position.xy, 1., 1.); vD = p.xyz / p.w - cameraPosition; gl_Position = vec4(position.xy, .99999, 1.); }',
      fragmentShader: `varying vec3 vD; uniform float uFade;${CAST}
        void main() {
          vec3 d = normalize(vD); vec2 at = castAt(vec4(d, 0.));
          gl_FragColor = vec4(hour(land(at, 0.), max(d.y, 0.), at.x) * uFade, 1.);
        }`,
    });
    const mesh = new T.Mesh(new T.PlaneGeometry(2, 2), m);
    mesh.onBeforeRender = (gl, scene, cam) => { m.uniforms.uBack.value.multiplyMatrices(cam.matrixWorld, cam.projectionMatrixInverse); m.uniformsNeedUpdate = true; };
    return mesh;
  }
}
