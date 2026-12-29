/* 열차의 둥근 운전실. 차체와 같은 좌표계에서 지붕까지 단면을 쌓습니다.
   x는 좌우, -y는 열차의 앞, z는 레일에서 잰 높이(m)입니다. */
import { T, lerp } from './stage.js';

// 높이, 반폭, 중앙의 돌출 거리, 모서리 반경
const SECTIONS = [
  [.55, 1.08, 13.01, .26], [.78, 1.15, 13.10, .27],
  [.84, 1.26, 13.18, .29], [.89, 1.31, 13.25, .30],
  [.96, 1.33, 13.29, .31], [1.22, 1.33, 13.34, .33],
  [1.54, 1.33, 13.36, .35], [1.84, 1.33, 13.35, .36],
  [2.15, 1.33, 13.31, .38], [2.50, 1.33, 13.25, .40],
  [2.82, 1.33, 13.17, .42], [3.10, 1.33, 13.08, .44],
  [3.29, 1.33, 13.00, .45], [3.38, 1.32, 12.94, .45],
  [3.46, 1.30, 12.87, .45], [3.53, 1.27, 12.78, .44],
  [3.59, 1.23, 12.67, .42], [3.63, 1.18, 12.54, .40],
  [3.66, 1.11, 12.37, .33], [3.68, 1.01, 12.17, .18],
];

// 원래 차체와 같은 버퍼에 이어 붙여 여러 량이 함께 씁니다. 21은 새 운전실의 재질 번호입니다.
export function fitCab(body, glass) {
  // 원래 앞유리와 운전실을 떼어냅니다. 이음매를 걸치는 삼각형은 셰이더에서 자릅니다.
  const { position, color } = body.attributes, old = body.index.array, keep = [];
  for (let i = 0; i < old.length; i += 3) {
    const a = old[i], b = old[i + 1], c = old[i + 2], kind = Math.round(color.getX(a) * 255);
    const y = Math.max(position.getY(a), position.getY(b), position.getY(c));
    if (kind === 9 || (kind === 4 && y < -10.9) || (y < -11.9 && Math.min(position.getZ(a), position.getZ(b), position.getZ(c)) > .54)) continue;
    keep.push(a, b, c);
  }
  if (glass) { body.setIndex(keep); return; }

  const xyz = [], indices = [], uv = [];
  let count;
  for (const [z, half, front, r] of SECTIONS) {
    // 가운데의 완만한 포물선에서 모서리의 원호로 접선이 이어집니다.
    const flat = half - r, bend = .105, angle = Math.atan(2 * bend * flat);
    const center = flat + r * Math.sin(angle), depth = front - bend * center ** 2 - r * Math.cos(angle);
    const row = [];
    for (let i = 0; i <= 16; i++) {
      const x = center * i / 16;
      row.push([x, front - bend * x * x, x]);
    }
    for (let i = 1; i <= 16; i++) {
      const a = lerp(angle, Math.PI / 2, i / 16);
      row.push([flat + r * Math.sin(a), depth + r * Math.cos(a), center + r * (a - angle)]);
    }
    row.push([half, 11.87, row.at(-1)[2] + depth - 11.87]);
    count = row.length * 2 - 1;
    for (let j = 1 - row.length; j < row.length; j++) {
      const [x, y, u] = row[Math.abs(j)];
      xyz.push(Math.sign(j) * x, -y, z);
      uv.push(Math.sign(j) * u, z);
    }
  }
  for (let i = count; i < xyz.length / 3; i++) if (i % count) indices.push(i - count - 1, i - count, i, i - count - 1, i, i - 1);
  const cab = new T.BufferGeometry();
  cab.setAttribute('position', new T.Float32BufferAttribute(xyz, 3));
  cab.setIndex(indices);
  cab.computeVertexNormals();
  const start = body.attributes.position.count, colors = new Float32Array(xyz.length / 3 * 4);
  for (let i = 0; i < colors.length; i += 4) colors[i] = 21 / 255;
  for (const [name, extra] of Object.entries({ position: xyz, normal: cab.attributes.normal.array, uv, color: colors })) {
    const { array, itemSize } = body.attributes[name];
    const all = new Float32Array(array.length + extra.length);
    all.set(array); all.set(extra, array.length);
    body.setAttribute(name, new T.BufferAttribute(all, itemSize));
  }
  body.setIndex(keep.concat(indices.map((i) => i + start)));
}

export const CAB = /* glsl */`
  uniform sampler2D uBall;
  float rounded(vec2 p, vec2 size, float radius) {
    vec2 d = abs(p) - size + radius;
    return length(max(d, 0.)) + min(max(d.x, d.y), 0.) - radius;
  }
  float blade(vec2 p, vec2 a, vec2 b) {
    vec2 line = b - a;
    return length(p - a - line * clamp(dot(p - a, line) / dot(line, line), 0., 1.));
  }
  vec3 cab(vec3 R, float face, vec3 side) {
    vec2 p = vec2(abs(vUv.x), vUv.y);
    float w = clamp(fwidth(vUv.y), .003, .045);
    float edge = smoothstep(.88, 1.55, p.x);
    float h = p.y + .12 * (1. - edge);
    // 양쪽으로 휘어진 유리와 알루미늄에 같은 승강장이 서로 다른 선명도로 비칩니다.
    vec2 q = clamp(pano(R), .001, .999) * .5;
    vec3 mirror = open(textureLod(uBall, q, 0.).rgb) * lit + open(textureLod(uBall, q + vec2(.5, 0.), 0.).rgb) * uGleam.x;
    vec3 brushed = around(R, 1.25) * vec3(.36, .49, .61);
    vec3 c = enamel(brushed + vec3(.038, .064, .087) * lit, h, lit, w);
    c *= .34 + .66 * smoothstep(.84, 1.42, p.y);
    c *= 1. - .83 * stripe(p.y, .87, .90, w);
    float intake = rounded(p - vec2(0., .74), vec2(.58, .082), .04);
    c *= .16 + .84 * smoothstep(-w, w, intake);
    c += vec3(.025, .031, .038) * lit * (1. - smoothstep(-w, w, intake)) * (.5 + .5 * cos(p.x * 155.));
    c = mix(c, side, smoothstep(1.42, 1.72, p.x));
    // 검은 실링과 스테인리스 테, 두 개의 와이퍼
    float glass = rounded(vec2(p.x, h - 2.58), vec2(1.25, .84), .22);
    if (glass < .072) {
      vec3 tint = vec3(.004, .013, .024) * (.6 + 1.7 * smoothstep(1.7, 3.2, h));
      vec3 pane = tint * lit + mix(mirror, brushed, smoothstep(.25, 2., uSoft)) * vec3(.5, .73, .87) * (.055 + .7 * pow(1. - face, 4.));
      pane += brushed * .06;
      pane *= .54 + .46 * (1. - smoothstep(2.96, 3.06, p.y));
      float arm = blade(p, vec2(.23, 1.71), vec2(.74, 1.87));
      float wipe = min(arm, blade(p, vec2(.35, 1.8), vec2(1.055, 1.92)));
      pane *= .12 + .88 * smoothstep(.007, .009 + w, wipe);
      vec3 rim = brushed * .07 + .003 + (.025 + brushed) * stripe(glass, .031, .044, w);
      c = mix(c, mix(pane, rim, smoothstep(-w, w, glass)), 1. - smoothstep(.05 - w, .05 + w, glass));
    }
    // 일체형 전조등. 바깥쪽으로 갈수록 위로 좁아집니다.
    float lamp = rounded(vec2(p.x - .80, p.y - 1.17 - .09 * (p.x - .80)), vec2(.36, .103), .078);
    if (lamp < .04) {
      vec3 led = vLamp > 0. ? vec3(.76, .9, 1.) : vec3(1., .018, .003);
      float lens = length(p - vec2(.602, 1.17));
      vec3 bulb = led * abs(vLamp) * (20. * (1. - smoothstep(.042, .061 + w, lens)) + 2.8 * stripe(lamp, -.04, -.021, w));
      c = mix(c, bulb + .004 + brushed * stripe(lamp, -.005, .012, w), 1. - smoothstep(.012, .018 + w, lamp));
    }
    float roof = rounded(p - vec2(0., 3.43), vec2(.14, .019), .025);
    c += vec3(1., .92, .77) * max(vLamp, 0.) * 12. * (1. - smoothstep(-w, w, roof));
    return c;
  }`;
