/* =====================================================================
   코드 창. 찍어 둔 편집기 그림 위에 숫자만 그때그때 굴려 넣습니다. 숫자 하나가 바뀔 때마다 창을 새로 칠하지 않습니다.

     const editor = await loadEditor(prints);
     panes.add({ id: 'code', ...editor.pane, … });
     editor.set('lid', 107);          값이 바뀌면 숫자가 계기판처럼 굴러 올라갑니다
     editor.set('color', true);       true면 그 줄이 뒤집힌 값으로 바뀝니다 (space black, true, pause())
     editor.at(x, y);                 창 속의 한 점 (pt)에 놓인 값의 이름. 없으면 ''
     editor.mark('lid');              그 줄을 밝힙니다. 비우면 끕니다
     editor.step(dt);
   ===================================================================== */
import { T, Spring, clamp } from './stage.js';

/** 옆으로 밀 수 있는 값: [가장 작은 값, 가장 큰 값, 1px에 바뀌는 만큼] */
export const NUM = { lid: [0, 130, 0.42], turn: [-180, 180, 0.6], apart: [0, 100, 0.4] };
const FLIP = ['color', 'gravity', 'play'];
const [TOP, ROW] = [88, 33];      // 첫 줄의 윗변과 줄 높이 (pt)

export async function loadEditor(prints) {
  const [map, alt, strip] = await Promise.all(['code', 'code-on', 'digits'].map((n) => prints.load(n)));
  return new Editor(map, alt, strip, prints.page('code').marks, prints.page('digits').w / 11);
}

class Editor {
  constructor(map, alt, strip, marks, cell) {
    this.marks = marks;
    this.roll = Object.fromEntries(Object.keys(NUM).map((k) => [k, new Spring(0, 260, 30)]));
    this.flip = Object.fromEntries(FLIP.map((k) => [k, false]));
    this.glow = new Spring(0, 120, 20);
    this.row = 0;
    const keys = Object.keys(NUM);
    this.u = {
      uAlt: { value: alt }, uStrip: { value: strip }, uFlip: { value: new T.Vector3() }, uRow: { value: new T.Vector2() },
      uSlot: { value: keys.map((k) => new T.Vector3(marks[k][0] + 10, marks[k][1] + 1, 0)) },
    };
    this.pane = {
      map, more: this.u,
      head: `uniform sampler2D uAlt, uStrip; uniform vec3 uFlip, uSlot[3]; uniform vec2 uRow;
        /* 칸 안의 자리 p (pt)에 놓인 숫자. 한 자리가 9에서 0으로 넘어갈 때 윗자리가 함께 구릅니다 */
        vec3 digits(vec2 p, float v, vec2 gx, vec2 gy, vec3 c) {
          float n = abs(v), sign = v < -.5 ? 1. : 0., places = n < 9.5 ? 1. : n < 99.5 ? 2. : 3., cell = ${cell.toFixed(4)};
          float i = floor((p.x - 22.) / cell + (places + sign) * .5), x = (p.x - 22.) / cell + (places + sign) * .5 - i;
          if (i < 0. || i >= places + sign) return c;
          float d = 10., up = 0.;
          if (i >= sign) { float q = n / pow(10., places + sign - 1. - i); d = mod(floor(q), 10.); up = clamp((fract(q) - 1.) * pow(10., places + sign - 1. - i) + 1., 0., 1.); }
          float y = p.y / 25. + up;
          if (y >= 1.) { y -= 1.; d = mod(d + 1., 10.); }
          return textureGrad(uStrip, vec2((d + x) / 11., y), gx, gy).rgb;
        }`,
      body: `
        vec4 alt = texture2D(uAlt, vec2(at.x / 640., (at.y - 319.) / 132.), -.5);
        float row = floor((at.y - ${TOP.toFixed(1)}) / ${ROW.toFixed(1)});
        c = mix(c, alt.rgb, row == 7. ? uFlip.x : row == 8. ? uFlip.y : row == 10. ? uFlip.z : 0.);
        vec2 gx = dFdx(at) / vec2(${(cell * 11).toFixed(3)}, 25.), gy = dFdy(at) / vec2(${(cell * 11).toFixed(3)}, 25.);
        for (int i = 0; i < 3; i++) { vec2 p = at - uSlot[i].xy; if (p.x > 0. && p.x < 44. && p.y > 0. && p.y < 25.) c = digits(p, uSlot[i].z, gx, gy, c); }
        c = max(c, vec3(.2, .205, .27) * uRow.y * step(abs(row - uRow.x), .5) * smoothstep(0., 60., at.x));`,
    };
  }
  set(k, v) {
    if (NUM[k]) { const r = this.roll[k]; const to = Math.round(v); if (r.to === to) return; r.to = to; if (Math.abs(to - r.v) > 60) r.jump(to); return; }
    if (this.flip[k] === v) return;
    this.flip[k] = v;
    this.dirty = true;
  }
  mark(k) { if (k) this.row = Math.round((this.marks[k][1] - TOP) / ROW - 0.09); this.glow.to = k ? 1 : 0; }
  at(x, y) { for (const [k, [l, t, w, h]] of Object.entries(this.marks)) if (x > l - 12 && x < l + w + 12 && y > t - 4 && y < t + h + 4) return k; return ''; }
  /** 움직인 것이 있으면 true */
  step(dt) {
    let busy = this.dirty;
    this.dirty = false;
    Object.values(this.roll).forEach((r, i) => { if (!r.still) busy = true; this.u.uSlot.value[i].z = r.step(dt); });
    if (!this.glow.still) busy = true;
    this.u.uRow.value.set(this.row, clamp(this.glow.step(dt)));
    this.u.uFlip.value.set(...FLIP.map((k) => +this.flip[k]));
    return busy;
  }
}
