/* =====================================================================
   Mac Pro의 속을 지나는 바람 (mac-pro-wind.html). 가는 빛줄기 수백 가닥입니다.

     const wind = new Flow();
     scene.add(wind.root);
     wind.at(s, front, back)                흐른 만큼, 앞쪽 팬의 바람과 블로어의 바람의 진하기 (0 – 1)

   길은 모델의 자리에 맞춰 셈합니다. 팬 세 개로 들어간 바람은 프로세서와 그래픽 카드 사이를 곧장 지나 뒤로 나가고,
   블로어의 바람은 메모리 덮개 위를 훑고 돌아 들어가 전원 공급 장치를 지나 나갑니다. 데워진 만큼 파란색에서 주황색으로 바뀝니다.
   ===================================================================== */
import { T, clamp, lerp, smooth } from './stage.js';
import { FANS } from './macpro.js';

const STEPS = 100;
let seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

/** 점들을 지나는 매끄러운 길에서 u(0 – 1)의 자리 */
function along(p, u) {
  const n = p.length - 1, f = clamp(u, 0, .99999) * n, i = Math.floor(f), t = f - i;
  const [a, b, c, d] = [p[Math.max(0, i - 1)], p[i], p[i + 1], p[Math.min(n, i + 2)]];
  return [0, 1, 2].map((k) => .5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t * t * t));
}

/** 팬 하나로 들어가는 가닥. 날개 사이를 지나며 조금 감깁니다 */
function through(fan) {
  const [fx, fy] = FANS[fan];
  const turn = rnd() * Math.PI * 2, r = .026 + .03 * Math.sqrt(rnd());
  const ring = (a, k) => [fx + Math.cos(a) * r * k, fy + Math.sin(a) * r * k];
  const [[x0, y0], [x1, y1], [x2, y2]] = [ring(turn, 1.5 + rnd()), ring(turn + .25, 1), ring(turn + 1, 1)];
  // 가운데 바람은 카드 사이로, 위의 바람은 프로세서의 날개 사이로, 아래 바람은 그래픽 모듈 속으로 지나갑니다
  const lane = [[.1, .21], [.222, .312], [.33, .452]][fan];
  const y = clamp(y2, lane[0], lane[1]), x = lerp(x2, .005 + rnd() * .09, .7);
  const out = (rnd() - .5) * .2;
  return [[x0 + (x0 - fx) * 2.4, y0 + (y0 - fy) * .5, .95], [x0 + (x0 - fx) * .5, y0, .6], [x1, y1, .33], [x1, y1, .19], [x2, y2, .13], [x, y, .05], [x, y + .004, -.06], [x, y, -.17], [x + out * .1, y + .01, -.3], [x + out * .6, y + .05 + rnd() * .04, -.6]];
}
/** 메모리 위를 지나 블로어로 감겨 들어갔다가 뒤로 나가는 가닥 */
function around() {
  const y = .24 + rnd() * .22, x = -.104 - rnd() * .02, z = .1 + rnd() * .1;
  const turn = rnd() * 1.4 - .3, k = .05 + rnd() * .06, [by, bz] = [.142, -.089];
  const swirl = [0, 1.1, 2.2].map((a, i) => [x - .012 + i * .016, by + Math.cos(turn + a) * k * (1 - i * .28), bz + Math.sin(turn + a) * k * (1 - i * .28)]);
  return [[x - .05 - rnd() * .05, y + (rnd() - .5) * .1, .8], [x - .02, y, .45], [x, y, z + .1], [x, y - .01, .02], ...swirl, [-.05 + rnd() * .03, .1, -.15], [-.02 + rnd() * .08, .07 + rnd() * .03, -.26], [-.05 + rnd() * .15, .06 + rnd() * .1, -.58]];
}

function weave(list) {
  const n = list.length, V = (STEPS + 1) * 2;
  const pos = new Float32Array(n * V * 3), way = new Float32Array(n * V * 3), more = new Float32Array(n * V * 4), index = [];
  list.forEach((p, i) => {
    const s = rnd(), rate = .75 + rnd() * .5;
    for (let j = 0; j <= STEPS; j++) {
      const u = j / STEPS, a = along(p, u), b = along(p, Math.min(1, u + .004)), c = along(p, Math.max(0, u - .004));
      for (let e = 0; e < 2; e++) {
        const k = (i * V + j * 2 + e);
        pos.set(a, k * 3);
        way.set([b[0] - c[0], b[1] - c[1], b[2] - c[2]], k * 3);
        more.set([u, e * 2 - 1, s, rate], k * 4);
      }
      if (j < STEPS) { const k = i * V + j * 2; index.push(k, k + 1, k + 2, k + 2, k + 1, k + 3); }
    }
  });
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.BufferAttribute(pos, 3));
  g.setAttribute('way', new T.BufferAttribute(way, 3));
  g.setAttribute('more', new T.BufferAttribute(more, 4));
  g.setIndex(index);
  return g;
}

function thread(u, ghost) {
  return new T.ShaderMaterial({
    uniforms: u, transparent: true, depthWrite: false, depthTest: !ghost, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneFactor, side: T.DoubleSide,
    vertexShader: `attribute vec3 way; attribute vec4 more; varying vec4 vMore; varying float vThin; uniform float uTall;
      void main() {
        vMore = more;
        vec4 c = modelViewMatrix * vec4(position, 1.), d = modelViewMatrix * vec4(way, 0.);
        float px = -c.z * uTall, wide = max(.00055, px * .8);          // 멀어도 한 픽셀보다 가늘어지지 않습니다
        vThin = .00055 / wide * smoothstep(.02, .12, -c.z);
        vec2 n = normalize(vec2(-d.y, d.x) + 1e-7);
        c.xy += n * wide * more.y;
        gl_Position = projectionMatrix * c;
      }`,
    fragmentShader: `varying vec4 vMore; varying float vThin; uniform float uFlow, uOn;
      void main() {
        float u = vMore.x, t = fract(vMore.z + uFlow * vMore.w - u * 1.6);
        float streak = pow(1. - t, 5.) * smoothstep(0., .015, t) + .07;
        float edge = 1. - vMore.y * vMore.y, ends = smoothstep(0., .16, u) * smoothstep(1., .78, u);
        vec3 c = mix(vec3(.16, .44, 1.), vec3(1., .3, .06), smoothstep(.42, .74, u)) + streak * streak * .25;
        c *= streak * edge * ends * uOn * ${ghost ? '.16' : '1.5'} * min(1., vThin * 1.6);
        gl_FragColor = vec4(c, min(1., max(c.r, max(c.g, c.b))));      // 빛은 더해지고, 캔버스의 투명도도 그만큼 찹니다
      }`,
  });
}

export class Flow {
  constructor() {
    this.root = new T.Group();
    this.set = [
      weave(Array.from({ length: 270 }, (_, i) => through(i % 3))),
      weave(Array.from({ length: 150 }, around)),
    ].map((g) => {
      const u = { uFlow: { value: 0 }, uOn: { value: 0 }, uTall: { value: .001 } };
      const pair = [true, false].map((ghost) => { const m = new T.Mesh(g, thread(u, ghost)); m.frustumCulled = false; m.renderOrder = 5; this.root.add(m); return m; });
      return { u, pair };
    });
  }
  /** px는 1m 떨어진 곳에서 한 픽셀이 덮는 길이 (m) */
  at(flow, front, back, px) {
    this.set.forEach(({ u, pair }, i) => {
      const on = smooth(i ? back : front);
      u.uFlow.value = flow;
      u.uOn.value = on;
      u.uTall.value = px;
      for (const m of pair) m.visible = on > 0;
    });
  }
}
