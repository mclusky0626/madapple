/* 28코어 Xeon. 덮개와 기판, 다이가 모두 실제로 찍은 사진입니다 (tools/macpro/xeon.py).
   덮개를 걷으면 다이가 드러나고, 고른 수만큼 코어에 불이 들어옵니다. 너비를 1로 셉니다. */
import { T, picture, texture } from './stage.js';

const W = 1, H = 1023 / 761;                            // 칩 사진의 비율. 실제로는 56.5 × 76mm
export const DIE = { w: 31.8 / 56.5, h: (31.8 / 56.5) * (686 / 1023), y: .027 };
const COLS = [52, 205.5, 354.5, 509.5, 666.5, 816.5, 970].map((x) => x / 1023);
const ROWS = [109, 223, 339.5, 452, 567, 681].map((y) => 1 - y / 686);
const vert = 'varying vec2 vUv; varying vec3 vN, vP; void main() { vUv = uv; vN = normalize(normalMatrix * normal); vec4 p = modelViewMatrix * vec4(position, 1.); vP = p.xyz; gl_Position = projectionMatrix * p; }';

/* 가운데에서 가까운 코어부터 켭니다. 둘째 줄의 양 끝은 메모리 컨트롤러라 켜지지 않습니다 */
const rank = new Array(30).fill(99);
[...rank.keys()].filter((i) => i !== 6 && i !== 11)
  .sort((a, b) => far(a) - far(b)).forEach((i, n) => { rank[i] = n; });
function far(i) { return Math.hypot((i % 6) - 2.5, Math.floor(i / 6) - 2.02) + i * 1e-4; }

const photo = async (name) => {
  const map = texture(await picture(`assets/macpro/${name}.webp`), false);
  map.flipY = true;
  return map;
};

/** 모서리가 둥근 판. 윗면에 사진의 같은 자리를 입힙니다 */
function plate(x0, y0, x1, y1, r, depth, bevel) {
  const s = new T.Shape();
  s.moveTo(x0 + r, y0); s.lineTo(x1 - r, y0); s.quadraticCurveTo(x1, y0, x1, y0 + r);
  s.lineTo(x1, y1 - r); s.quadraticCurveTo(x1, y1, x1 - r, y1);
  s.lineTo(x0 + r, y1); s.quadraticCurveTo(x0, y1, x0, y1 - r);
  s.lineTo(x0, y0 + r); s.quadraticCurveTo(x0, y0, x0 + r, y0);
  const g = new T.ExtrudeGeometry(s, { depth, bevelSize: bevel, bevelThickness: bevel, bevelOffset: -bevel, bevelSegments: 4, curveSegments: 10 });
  const [p, uv] = [g.attributes.position, g.attributes.uv];
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / W + .5, p.getY(i) / H + .5);
  return g;
}

export async function processor() {
  const [chip, die] = await Promise.all([photo('xeon'), photo('die')]);
  const root = new T.Group();
  const count = { value: 28 }, bare = { value: 0 }, glint = { value: 0 };

  // 기판. 덮개에 가려 사진에 찍히지 않은 자리는 어두운 기판색으로 둡니다
  const board = new T.Mesh(plate(-W / 2, -H / 2, W / 2, H / 2, .008, .026, .002), new T.ShaderMaterial({
    transparent: true,
    uniforms: { uMap: { value: chip }, uBare: bare },
    vertexShader: vert,
    fragmentShader: `varying vec2 vUv; varying vec3 vN, vP; uniform sampler2D uMap; uniform float uBare;
      void main() {
        vec3 c = texture2D(uMap, vUv).rgb;
        vec2 q = abs(vUv - vec2(.498, .4868)) * vec2(1., ${H.toFixed(4)}) - vec2(.452, .643);
        float under = smoothstep(.006, -.004, max(q.x, q.y));
        c = mix(c, vec3(.03, .115, .15) * (1. + .5 * vUv.y), under);
        c = vN.z < .3 && abs(vN.z) < .3 ? c * .4 : c;
        gl_FragColor = vec4(c * .95 * (.55 + .45 * smoothstep(1.4, .2, length(vUv - vec2(.3, .8)))), 1. - smoothstep(.08, .72, uBare));
      }`,
  }));
  board.position.z = -.03;
  board.renderOrder = -1;

  const lid = new T.Mesh(plate(-.446, -.6535, .4422, .617, .055, .034, .008), new T.ShaderMaterial({
    uniforms: { uMap: { value: chip }, uGlint: glint },
    vertexShader: vert,
    fragmentShader: `varying vec2 vUv; varying vec3 vN, vP; uniform sampler2D uMap; uniform float uGlint;
      void main() {
        vec3 c = texture2D(uMap, vUv).rgb;
        float band = vUv.x * .62 + vUv.y - uGlint;
        float light = .62 + .6 * exp(-band * band * 7.) + .3 * max(0., dot(normalize(vN), normalize(vec3(-.5, .7, .1))));
        c = pow(c, vec3(1.35)) * light;
        gl_FragColor = vec4(c, 1.);
      }`,
  }));

  const chipDie = new T.Mesh(new T.PlaneGeometry(DIE.w, DIE.h), new T.ShaderMaterial({
    uniforms: { uMap: { value: die }, uCount: count, uGlint: glint, uCols: { value: COLS }, uRows: { value: ROWS }, uRank: { value: rank } },
    vertexShader: vert,
    fragmentShader: `varying vec2 vUv; uniform sampler2D uMap; uniform float uCount, uGlint, uCols[7], uRows[6], uRank[30];
      void main() {
        vec3 c = texture2D(uMap, vUv).rgb;
        float n = 99.;
        for (int y = 0; y < 5; y++) for (int x = 0; x < 6; x++)
          if (vUv.x > uCols[x] && vUv.x < uCols[x + 1] && vUv.y < uRows[y] && vUv.y > uRows[y + 1]) n = uRank[y * 6 + x];
        float on = n > 90. ? 0. : clamp(uCount - n, 0., 1.);
        float grey = dot(c, vec3(.3, .6, .1));
        vec3 off = n > 90. ? c * .62 : mix(vec3(grey), c, .3) * vec3(.13, .13, .2);
        float band = vUv.x + vUv.y * .5 - uGlint;
        vec3 lit = c * (1. + .34 * exp(-band * band * 9.)) + vec3(1., .72, .5) * 1.4 * on * (1. - on) * (.3 + grey);
        gl_FragColor = vec4(mix(off, lit, smoothstep(0., .5, on)), 1.);
      }`,
  }));
  chipDie.position.set(0, DIE.y, .022);
  const edge = new T.Mesh(new T.BoxGeometry(DIE.w + .004, DIE.h + .004, .018), new T.MeshBasicMaterial({ color: 0x16161f }));
  edge.position.set(0, DIE.y, .0125);
  root.add(board, edge, chipDie, lid);

  /** open 0이면 덮개를 씌운 칩, 1이면 덮개가 위로 빠진 칩. near가 1에 가까우면 다이만 남고 기판은 어둠에 잠깁니다 */
  const lift = (open, near) => {
    lid.position.set(0, 2.3 * open * open, .001 + .16 * Math.sin(Math.min(open * 1.6, 1) * Math.PI / 2));
    lid.rotation.x = -.5 * open;
    lid.visible = open < 1;
    bare.value = near;
    board.visible = near < 1;
  };
  lift(0, 0);
  return { root, count, glint, lift };
}
