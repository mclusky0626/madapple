/* =====================================================================
   iPhone 18 Pro 성능 페이지에서 견주는 것들: 화면, 다 그린 장면, 세대마다의 기둥, 배터리의 띠.

     const art = await loadArt();
     art.glass(wall)              iPhone 화면의 재질. 배경화면, 그리는 중인 장면, 풍경, 충전을 uniforms로 고릅니다
     art.card()                   다 그려서 화면에서 떨어져 나온 장면 한 장
     new Steps([1, .5])           키가 다른 유리 기둥
     new Orbit(34, 31)            하루에 한 바퀴씩 감기는 띠 두 줄. 안쪽이 견줄 상대입니다

   장면은 구슬이 길을 내려오는 순간 열한 장입니다(tools/a20/render.py). MOMENTS는 그 순간들을 35로 나눈 때입니다.
   ===================================================================== */
import { T, picture, texture } from './stage.js';

export const MOMENTS = [5, 7, 10, 14, 15, 20, 21, 25, 28, 30, 35];
const N = MOMENTS.length;
export const ASPECT = 2.1667;                // 화면의 세로 ÷ 가로
const GLOW = { transparent: true, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor };
const WORLD = 'varying vec2 vUv; varying vec3 vN, vW; void main() { vUv = uv; vN = mat3(modelMatrix) * normal; vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }';
const FRAME = `uniform sampler2D uFrames; vec3 frame(vec2 uv, float i) { return i < 0. ? vec3(0.) : texture2D(uFrames, vec2((i + clamp(uv.x, .004, .996)) / ${N}., uv.y)).rgb; }`;

export async function loadArt() {
  const [frames, hours] = await Promise.all(['frames', 'hours'].map((n) => picture(`assets/a20/${n}.webp`)));
  const map = (img) => { const t = texture(img, false); t.generateMipmaps = true; t.minFilter = T.LinearMipmapLinearFilter; return t; };
  const all = { uFrames: { value: map(frames) }, uHours: { value: map(hours) } };
  const flatCard = roundedCard();
  return {
    all,
    /** uLight 화면이 켜진 정도, uRace 그리는 장면이 보이는 정도, uNow·uLast 지금과 앞의 장면, uScan 지금 장면을 그린 만큼,
        uDay 가로로 누운 풍경이 보이는 정도, uHour 자정부터 지난 시간, uCharge 충전이 보이는 정도, uFill 채워진 만큼 */
    glass(wall) {
      const u = { ...all, uWall: { value: wall }, uShow: { value: 1 }, uLight: { value: 1 }, uSheen: { value: 1 }, uRace: { value: 0 }, uNow: { value: 0 }, uLast: { value: -1 }, uScan: { value: 0 }, uDay: { value: 0 }, uHour: { value: 0 }, uCharge: { value: 0 }, uFill: { value: 0 } };
      const m = new T.ShaderMaterial({
        uniforms: u, vertexShader: WORLD,
        fragmentShader: `uniform sampler2D uWall, uHours; uniform float uShow, uLight, uSheen, uRace, uNow, uLast, uScan, uDay, uHour, uCharge, uFill; varying vec2 vUv; varying vec3 vN, vW; ${FRAME}
          float scene(float h) { return h < 24. ? h / 6. : h < 27. ? 4. : 4. + (h - 27.) / 4.; }      // 자정, 새벽, 한낮, 해 질 녘, 자정, 아침
          vec3 view(vec2 at, float i) { float n = i > 4.5 ? 4. : mod(i, 4.); return texture2D(uHours, vec2(at.x, (n + clamp(at.y, .004, .996)) / 5.)).rgb; }
          void main() {
            vec3 c = texture2D(uWall, vUv).rgb;
            if (uRace > 0.) {
              // 위에서부터 채워 내려갑니다. 아직 그리지 못한 아래쪽에는 앞의 장면이 어둡게 남아 있습니다
              float d = uScan * 1.04 - vUv.y;
              vec3 r = mix(frame(vUv, uLast) * .34, frame(vUv, uNow), smoothstep(0., .012, d));
              r += vec3(1., .82, .55) * exp(-abs(d) * 90.) * step(.001, uScan) * step(uScan, .999) * .8;
              c = mix(c, r, uRace);
            }
            if (uDay > 0.) {
              vec2 at = vec2(vUv.y, 1. - vUv.x);
              float s = scene(uHour), i = floor(s);
              c = mix(c, mix(view(at, i), view(at, i + 1.), smoothstep(.56, 1., s - i)), uDay);
            }
            if (uCharge > 0.) {
              float y = 1. - vUv.y, level = uFill + .006 * sin(vUv.x * 9. + uFill * 40.) * smoothstep(0., .1, uFill);
              float in1 = smoothstep(.003, -.003, y - level);
              vec3 g = mix(vec3(.02, .36, .20), vec3(.25, .95, .47), smoothstep(-.1, 1., y / max(level, .02)));
              g += vec3(.5, 1., .7) * exp(-(level - y) * 60.) * .55;
              c = mix(c, g * in1 + vec3(.10, .5, .26) * exp(-max(y - level, 0.) * 11.) * .22 * step(.004, uFill) * (1. - in1), uCharge);
            }
            c *= uLight;
            vec3 N = normalize(vN), V = normalize(cameraPosition - vW), R = reflect(-V, N);
            c += vec3(.9, .95, 1.) * (smoothstep(.62, .9, dot(R, normalize(vec3(-.6, .62, .5)))) * .06 + pow(1. - max(dot(N, V), 0.), 5.) * .22) * uSheen;
            gl_FragColor = vec4(c, 1.) * uShow;
          }`,
      });
      m.transparent = false;
      m.blending = T.NoBlending;
      m.userData = { u };
      return m;
    },
    card() {
      const m = new T.Mesh(flatCard, new T.ShaderMaterial({
        uniforms: { ...all, uNow: { value: 0 }, uShow: { value: 0 } }, transparent: true, premultipliedAlpha: true,
        vertexShader: 'varying vec2 vUv; varying vec3 vN, vM, vW; void main() { vUv = uv; vM = normal; vN = mat3(modelMatrix) * normal; vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
        fragmentShader: `uniform float uNow, uShow; varying vec2 vUv; varying vec3 vN, vM, vW; ${FRAME}
          void main() {
            vec3 N = normalize(vN), V = normalize(cameraPosition - vW), R = reflect(-V, N);
            vec3 c = frame(vUv, uNow);
            if (vM.z < .5) c = c * .7 + vec3(.24, .26, .28);                         // 유리판의 옆면으로 장면의 빛이 샙니다
            c += smoothstep(.6, .95, dot(R, normalize(vec3(-.5, .55, .66)))) * .12;
            gl_FragColor = vec4(c, 1.) * uShow;
          }`,
      }));
      m.frustumCulled = false;
      m.renderOrder = 6;
      return m;
    },
  };
}

/** 너비가 1인 장면 한 장 */
function roundedCard() {
  const [x, y, r] = [0.5, ASPECT / 2, 0.115];
  const s = new T.Shape();
  s.moveTo(-x + r, -y).lineTo(x - r, -y).quadraticCurveTo(x, -y, x, -y + r).lineTo(x, y - r).quadraticCurveTo(x, y, x - r, y).lineTo(-x + r, y).quadraticCurveTo(-x, y, -x, y - r).lineTo(-x, -y + r).quadraticCurveTo(-x, -y, -x + r, -y);
  const g = new T.ExtrudeGeometry(s, { depth: 0.03, bevelEnabled: false, curveSegments: 8 });
  const [p, uv] = [g.attributes.position, g.attributes.uv];
  for (let i = 0; i < p.count; i++) uv.setXY(i, 0.5 + p.getX(i), 0.5 - p.getY(i) / ASPECT);
  return g;
}

/* ---------- 세대마다의 기둥 ----------
   높이가 빠르기입니다. 마지막 기둥만 빛깔을 띱니다 */
export class Steps {
  constructor(heights) {
    this.root = new T.Group();
    const g = new T.BoxGeometry(1, 1, 1);
    g.translate(0, 0.5, 0);
    this.all = heights.map((tall, i) => {
      const last = i === heights.length - 1;
      const u = { uShow: { value: 0 }, uNew: { value: +last }, uTall: { value: 1 } };
      const m = new T.Mesh(g, new T.ShaderMaterial({
        uniforms: u, transparent: true, premultipliedAlpha: true,
        vertexShader: 'varying vec3 vN, vM, vW, vP; void main() { vP = position; vM = normal; vN = mat3(modelMatrix) * (normal / vec3(dot(modelMatrix[0].xyz, modelMatrix[0].xyz), dot(modelMatrix[1].xyz, modelMatrix[1].xyz), dot(modelMatrix[2].xyz, modelMatrix[2].xyz))); vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
        fragmentShader: `uniform float uShow, uNew, uTall; varying vec3 vN, vM, vW, vP;
          void main() {
            vec3 N = normalize(vN), V = normalize(cameraPosition - vW), R = reflect(-V, N);
            vec3 warm = mix(vec3(.36, .06, .13), vec3(1., .36, .24), smoothstep(.1, 1., vP.y)); warm = mix(warm, vec3(1., .74, .50), smoothstep(.82, 1.02, vP.y));
            vec3 base = mix(mix(vec3(.05, .052, .06), vec3(.27, .28, .31), smoothstep(-.1, 1., vP.y)), warm, uNew);
            vec3 c = base * (abs(vM.y) > .5 ? 1.28 : abs(vM.x) > .5 ? .55 : .9);
            // 두 옆 모서리와 윗변을 따라 빛이 맺힙니다
            vec2 e = vec2(.5 - abs(vP.x), (1. - vP.y) * uTall); float px = fwidth(e.x) * 1.4;
            if (abs(vM.z) > .5) c += (mix(vec3(.5, .52, .58), vec3(1., .82, .66), uNew)) * (smoothstep(px, 0., e.x) * .5 * vP.y + smoothstep(px * 1.6, 0., e.y) * .9);
            c += smoothstep(.80, .99, dot(R, normalize(vec3(-.35, .75, .55)))) * .2;
            c *= smoothstep(0., .22, vP.y + .02);                                          // 밑동은 어둠에 잠깁니다
            gl_FragColor = vec4(min(c, 1.), 1.) * uShow;
          }`,
      }));
      m.frustumCulled = false;
      m.renderOrder = 4;
      m.userData.tall = tall;
      this.root.add(m);
      return m;
    });
  }
}

/* ---------- 배터리의 띠 ----------
   24시간에 한 바퀴를 돕니다. 반지름이 1이고 자정은 앞쪽 한가운데입니다 */
export const RISE = 0.17;                       // 한 바퀴에 올라가는 높이
export function onOrbit(h, r = 1, v = new T.Vector3()) {
  const a = (h / 24) * Math.PI * 2;
  return v.set(r * Math.sin(a), RISE * (h / 24), r * Math.cos(a));
}
export class Orbit {
  constructor(long, short) {
    this.root = new T.Group();
    this.u = { uHour: { value: 0 }, uShow: { value: 0 } };
    const band = (hours, r, wide, mine) => {
      const n = hours * 8;
      const [pos, uv, ix, v] = [[], [], [], new T.Vector3()];
      for (let i = 0; i <= n; i++) {
        const h = (i / n) * hours;
        onOrbit(h, r, v);
        for (const s of [-1, 1]) { pos.push(v.x, v.y + (s * wide) / 2, v.z); uv.push(h, (s + 1) / 2); }
        if (i < n) ix.push(i * 2, i * 2 + 2, i * 2 + 1, i * 2 + 1, i * 2 + 2, i * 2 + 3);
      }
      const g = new T.BufferGeometry();
      g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
      g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
      g.setIndex(ix);
      const m = new T.Mesh(g, new T.ShaderMaterial({
        ...GLOW, side: T.DoubleSide, uniforms: { ...this.u, uMine: { value: +mine }, uEnd: { value: hours } },
        vertexShader: 'varying vec2 vUv; varying vec3 vP; void main() { vUv = uv; vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
        fragmentShader: `uniform float uHour, uShow, uMine, uEnd; varying vec2 vUv; varying vec3 vP;
          vec3 sky(float h) {                                                               // 그 시각의 하늘빛
            h = mod(h, 24.);
            vec3 c = mix(vec3(.16, .20, .62), vec3(.62, .30, .78), smoothstep(2., 5.5, h));
            c = mix(c, vec3(1., .66, .42), smoothstep(5., 7.5, h)); c = mix(c, vec3(.36, .80, 1.), smoothstep(7.5, 11., h));
            c = mix(c, vec3(1., .72, .30), smoothstep(14.5, 17.5, h)); c = mix(c, vec3(1., .26, .30), smoothstep(17., 19.5, h));
            return mix(c, vec3(.16, .20, .62), smoothstep(19.5, 23., h));
          }
          void main() {
            float h = vUv.x, y = abs(vUv.y - .5) * 2.;
            float on = smoothstep(0., .12, min(uHour, uEnd) - h);
            float tick = smoothstep(.10, .06, abs(fract(h + .5) - .5)) * step(.5, uMine);
            float edge = smoothstep(1., .72, y);
            vec3 c = uMine > .5 ? sky(h) * (.62 + .5 * edge) * (1. - .45 * tick) : vec3(.42, .43, .47);
            c += vec3(1.) * exp(-max(min(uHour, uEnd) - h, 0.) * 3.2) * (uMine > .5 ? .9 : .3) * edge;
            float far = mix(.40, 1., smoothstep(-.7, .5, vP.z));                               // 뒤로 돌아간 자리는 물러나 보입니다
            vec3 rest = vec3(.055, .058, .07) * edge * step(.5, uMine);                         // 아직 남은 시간
            gl_FragColor = vec4(mix(rest, c * far, on) * uShow * smoothstep(1., .9, y), 0.);
          }`,
      }));
      m.frustumCulled = false;
      m.renderOrder = 8;
      this.root.add(m);
    };
    band(long, 1, 0.085, true);
    band(short, 0.875, 0.03, false);
  }
}
