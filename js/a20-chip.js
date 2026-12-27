/* =====================================================================
   A20 Pro와 그 열이 퍼지는 베이퍼 챔버.

     const chip = await loadChip();
     scene.add(chip.root);
     chip.set({ aside, heat, show })      메모리가 비켜난 정도, 칩에서 오르는 열, 보이는 정도 (0–1)
     const plate = new Plate();
     plate.set({ open, heat, show, flow })  한 칸이 세 칸으로 벌어진 정도, 데워진 정도, 보이는 정도, 증기가 흘러간 거리

   칩은 실리콘의 한 변이, 베이퍼 챔버는 칸 하나의 너비가 1입니다. 앞은 +z.
   메모리가 칩 옆에 놓인 것과 면적이 세 배인 것은 Apple이 밝힌 사실이고, 부품의 크기와 생김새는 이 저장소에서 정했습니다.
   ===================================================================== */
import { T, picture, texture, clamp, lerp, smooth, smoother, span } from './stage.js';

/** 모서리가 둥근 판. 윗면의 uv는 왼쪽 위가 (0, 0)입니다. 바닥이 z = 0에 놓입니다 */
function slab(w, h, d, r, bevel = 0.012) {
  const [x, y] = [w / 2 - bevel, h / 2 - bevel];
  const s = new T.Shape();
  s.moveTo(-x + r, -y).lineTo(x - r, -y).quadraticCurveTo(x, -y, x, -y + r).lineTo(x, y - r).quadraticCurveTo(x, y, x - r, y).lineTo(-x + r, y).quadraticCurveTo(-x, y, -x, y - r).lineTo(-x, -y + r).quadraticCurveTo(-x, -y, -x + r, -y);
  const g = new T.ExtrudeGeometry(s, { depth: d - 2 * bevel, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 3, curveSegments: 8 });
  g.translate(0, 0, bevel);
  const [p, uv] = [g.attributes.position, g.attributes.uv];
  for (let i = 0; i < p.count; i++) uv.setXY(i, 0.5 + p.getX(i) / w, 0.5 - p.getY(i) / h);
  return g;
}
/** 빛은 더하기만 합니다. 캔버스가 비치지 않도록 투명도는 건드리지 않습니다 */
const GLOW = { transparent: true, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor };
const GRAIN = '(fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) - .5)';

/** 재질이 show만큼 배경의 검정으로 스며들게 합니다 */
function fading(mat, uShow, extra = {}, head = '', body = '') {
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uShow }, extra);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt; varying vec2 vTop;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvAt = position; vTop = uv;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vAt; varying vec2 vTop; uniform float uShow;\n${head}`)
      .replace('#include <opaque_fragment>', `${body}\n#include <opaque_fragment>`)
      .replace('#include <dithering_fragment>', '#include <dithering_fragment>\ngl_FragColor = vec4(gl_FragColor.rgb * uShow, min(1., uShow * 4.));');
  };
  mat.customProgramCacheKey = () => head + body;
  mat.transparent = true;
  mat.premultipliedAlpha = true;
  mat.dithering = true;
  return mat;
}

/** 메모리의 이름표 */
function name(text) {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const x = c.getContext('2d');
  x.fillStyle = '#000';
  x.fillRect(0, 0, 512, 512);
  x.fillStyle = '#fff';
  x.textAlign = 'center';
  x.font = `650 74px ${getComputedStyle(document.body).fontFamily}`;
  x.fillText(text, 256, 282);
  return texture(c, false);
}

const DIE = 0.13, MEMORY = 0.15, BOARD = 0.1;
const LEFT = -0.6, RIGHT = 0.6;

export async function loadChip() {
  const face = texture(await picture('assets/a20/die.webp'));
  face.generateMipmaps = true;
  face.minFilter = T.LinearMipmapLinearFilter;
  const u = { uShow: { value: 1 }, uHeat: { value: 0 }, uFree: { value: 0 } };
  const root = new T.Group();
  const add = (g, mat, order) => { const m = new T.Mesh(g, mat); m.renderOrder = order; m.frustumCulled = false; root.add(m); return m; };

  // 기판. 가는 배선이 칩에서 메모리로 건너갑니다
  const board = add(slab(2.62, 1.5, BOARD, 0.07), fading(new T.MeshStandardMaterial({ color: 0x0b0d10, roughness: 0.42, metalness: 0.55, envMapIntensity: 0.55 }), u.uShow, { uFree: u.uFree }, 'uniform float uFree;', `{
    vec2 q = vAt.xy; float up = step(${(BOARD - 0.006).toFixed(3)}, vAt.z);
    float band = step(abs(q.y), .43) * smoothstep(.02, .0, abs(q.x) - .16);
    float wire = smoothstep(.32, .2, abs(fract(q.y * 26.) - .5));
    float pulse = .35 + .65 * smoothstep(.0, 1., uFree);
    outgoingLight += vec3(.95, .55, .28) * band * wire * up * pulse * .55;
    vec2 pad = abs(fract(q * vec2(15.27, 15.33)) - .5); vec2 rim = vec2(1.31, .75) - abs(q);
    outgoingLight += vec3(.5, .42, .3) * up * step(max(pad.x, pad.y), .2) * step(min(rim.x, rim.y), .075) * step(.02, min(rim.x, rim.y)) * .5;
  }`), 10);
  board.position.z = -BOARD;

  const die = add(slab(1, 1, DIE, 0.012), fading(new T.MeshStandardMaterial({ map: face, roughness: 0.3, metalness: 0.35, envMapIntensity: 0.5 }), u.uShow, { uHeat: u.uHeat }, 'uniform float uHeat;', `{
    vec2 e = min(vTop, 1. - vTop); float d = min(e.x, e.y);
    outgoingLight = outgoingLight * .92 + mix(vec3(.55, .62, 1.), vec3(1., .5, .3), vTop.y) * (exp(-d * 34.) * .8 + step(vAt.z, ${(DIE - 0.01).toFixed(3)}) * .5) * uHeat;
  }`), 12);
  die.position.set(LEFT, 0, 0);

  const memory = add(slab(1.04, 1.04, MEMORY, 0.03), fading(new T.MeshStandardMaterial({ color: 0x15171b, roughness: 0.36, metalness: 0.4, envMapIntensity: 0.75 }), u.uShow, { uName: { value: name('메모리') } }, 'uniform sampler2D uName;', `
    outgoingLight += vec3(.62, .65, .72) * texture2D(uName, vTop).r * step(${(MEMORY - 0.006).toFixed(3)}, vAt.z);`), 14);

  // 칩에서 새어 나오는 열. 덮여 있으면 틈으로만 번지고, 비켜서면 위로 곧게 오릅니다
  const halo = add(new T.PlaneGeometry(4.6, 4.6), new T.ShaderMaterial({
    ...GLOW, uniforms: u,
    vertexShader: 'varying vec2 vP; void main() { vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `uniform float uHeat, uFree, uShow; varying vec2 vP;
      void main() {
        float d = length(max(abs(vP) - .5, 0.));
        float k = (exp(-d * 7.) * 1.1 + exp(-d * 2.3) * .3) * smoothstep(2.3, 1., length(vP));
        vec3 c = mix(vec3(1., .20, .05), vec3(1., .46, .30), uFree);
        gl_FragColor = vec4(max(c * k * uHeat * mix(1., .55, uFree) + ${GRAIN} / 90. * step(.003, k * uHeat), 0.) * uShow, 0.);
      }`,
  }), 11);
  halo.position.set(LEFT, 0, 0.006);
  const rays = [];
  for (let i = 0; i < 14; i++) {
    const m = add(new T.PlaneGeometry(1.7, 1.7), new T.ShaderMaterial({
      ...GLOW, depthTest: true, uniforms: { ...u, uAt: { value: (i + 0.5) / 14 } },
      vertexShader: 'varying vec2 vP; void main() { vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: `uniform float uHeat, uFree, uShow, uAt; varying vec2 vP;
        void main() {
          float d = length(max(abs(vP) - .46 + .1 * uAt, 0.)) - .04;
          float k = smoothstep(.12 + .16 * uAt, -.1, d) * (1. - uAt) * (1. - uAt) * smoothstep(uAt, uAt + .25, uFree * 1.25);
          gl_FragColor = vec4(mix(vec3(1., .52, .34), vec3(1., .16, .10), uAt) * k * .15 * uHeat * uShow, 0.);
        }`,
    }), 16);
    m.position.set(LEFT, 0, DIE + 0.02 + i * 0.075);
    rays.push(m);
  }
  return {
    root, die,
    set({ aside = 0, heat = 0, show = 1 }) {
      root.visible = show > 0.003;
      u.uShow.value = show;
      u.uHeat.value = heat;
      u.uFree.value = smooth(span(aside, 0.55, 1));
      // 들어 올린 다음 옆으로 옮기고, 제자리에 내려놓습니다
      const [up, over, down] = [smoother(span(aside, 0, 0.42)), smoother(span(aside, 0.2, 0.8)), smoother(span(aside, 0.62, 1))];
      memory.position.set(lerp(LEFT, RIGHT, over), 0, (DIE + 0.004) * (1 - down) + 0.5 * up * (1 - down));
      memory.rotation.y = 0.32 * Math.sin(Math.PI * over);
      for (const m of rays) m.visible = u.uFree.value > 0 && heat > 0;
    },
  };
}

/* ---------- 베이퍼 챔버 ----------
   칸 하나가 이전 세대의 면적입니다. 위아래로 한 칸씩 더 나와 세 배가 되면, 같은 열이 그만큼 넓게 퍼져 식습니다 */
const CELL = 0.62;                      // 칸 하나의 높이 (너비가 1)
export class Plate {
  constructor() {
    this.root = new T.Group();
    this.u = { uShow: { value: 0 }, uHeat: { value: 0 }, uOpen: { value: 0 }, uFlow: { value: 0 } };
    // 크기를 가늠하도록 둘레에 iPhone의 윤곽을 긋습니다
    const rim = new T.Mesh(new T.PlaneGeometry(1.5, 2.9), new T.ShaderMaterial({
      ...GLOW, uniforms: this.u,
      vertexShader: 'varying vec2 vP; void main() { vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: `uniform float uShow, uHeat; varying vec2 vP;
        void main() {
          vec2 q = abs(vP) - vec2(.60, 1.25) + .19; float d = length(max(q, 0.)) + min(max(q.x, q.y), 0.) - .19, px = fwidth(d);
          float line = smoothstep(px * 1.6, 0., abs(d)) * .34 + smoothstep(.10, 0., -d) * step(d, 0.) * .05;
          gl_FragColor = vec4(vec3(.72, .76, .86) * line * uShow, 0.);
        }`,
    }));
    rim.position.z = -0.06;
    rim.frustumCulled = false;
    rim.renderOrder = 17;
    this.root.add(rim);
    const g = slab(1, CELL, 0.05, 0.035, 0.008);
    this.cells = [0, 1, -1].map((side, i) => {
      const uSide = { value: 0 };
      const m = new T.Mesh(g, fading(new T.MeshStandardMaterial({ color: 0x8a8d94, roughness: 0.34, metalness: 1, envMapIntensity: 0.42 }), this.u.uShow, { uHeat: this.u.uHeat, uOpen: this.u.uOpen, uFlow: this.u.uFlow, uSide }, `
        uniform float uHeat, uOpen, uFlow, uSide;
        // 열화상 카메라의 빛깔: 남색, 자주, 주황, 노랑, 흰색
        vec3 thermal(float t) {
          vec3 c = mix(vec3(.012, .016, .07), vec3(.23, .02, .36), smoothstep(.02, .28, t));
          c = mix(c, vec3(.78, .05, .20), smoothstep(.24, .5, t));
          c = mix(c, vec3(1., .33, .03), smoothstep(.46, .7, t));
          c = mix(c, vec3(1., .78, .22), smoothstep(.68, .88, t));
          return mix(c, vec3(1., .97, .86), smoothstep(.88, 1.05, t));
        }`, `{
        vec2 q = vec2(vAt.x, vAt.y + uSide);
        float r = length(q * vec2(1., .92));
        // 좁으면 가장자리까지 달아오르고, 넓으면 가운데의 열이 끝으로 옮겨 가 낮아집니다
        float t = mix(1.06 - r * .62, .82 / (1. + pow(r / .36, 2.)) + .02, uOpen);
        // 가운데에서 끝으로 가는 증기의 가는 줄기
        float a = atan(q.y, q.x), lane = floor(a * 15.28), side = abs(fract(a * 15.28) - .5) * 2.;
        float seed = fract(sin(lane * 12.9898) * 43758.5453);
        float run = fract(r * (1.5 + seed) - uFlow * 1.6 + seed * 7.);
        t += smoothstep(1., .1, side) * pow(run, 5.) * smoothstep(1., .96, run) * .20 * uOpen * smoothstep(.14, .3, r);
        t *= uHeat;
        float up = step(.04, vAt.z);
        outgoingLight = mix(outgoingLight * (1. - .72 * uHeat), outgoingLight * .06 + pow(thermal(t), vec3(1.75)) * 1.15, up * smoothstep(0., .25, uHeat));
      }`));
      m.renderOrder = 20 - i;
      m.frustumCulled = false;
      m.userData = { side, uSide };
      this.root.add(m);
      return m;
    });
  }
  set({ open = 0, heat = 0, show = 0, flow = 0 }) {
    this.root.visible = show > 0.003;
    Object.assign(this.u.uShow, { value: show });
    this.u.uHeat.value = heat;
    this.u.uOpen.value = smooth(open);
    this.u.uFlow.value = flow;
    for (const m of this.cells) {
      const { side, uSide } = m.userData;
      if (!side) continue;
      const k = smoother(clamp(open * 1.25 - (side < 0 ? 0.25 : 0)));
      // 밑에서 미끄러져 나와 같은 높이로 올라섭니다
      m.visible = k > 0;
      m.position.set(0, side * (CELL + 0.006) * k, -0.056 * (1 - smooth(span(k, 0.8, 1))));
      uSide.value = m.position.y;
    }
  }
}
