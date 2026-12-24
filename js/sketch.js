/* =====================================================================
   허공에 긋기. 스크롤은 Pencil을 쥐고 화면에서 나선을 끌어올리고, 손으로 끌면 그 자리에 띠를 남깁니다.

     const sketch = new Sketch(set);
     stage.scene.add(sketch.root);
     sketch.plan(az, narrow);                  스크롤이 그을 길을 놓습니다. az는 다 긋고 떠날 때의 카메라 방향
     sketch.step(dt, time, view, { fly, draw, off });
         fly   Pencil이 날아와 화면에 닿기까지 (0 – 1)
         draw  나선을 그은 정도 (0 – 1), 1을 넘으면 화면 밖으로 떠납니다 (– 2)
         off   남은 띠가 제 길을 따라 빠져나간 정도 (0 – 1)
     sketch.begin(ray) / sketch.move(ray) / sketch.end()

   점은 모두 iPad를 기준으로 적습니다. x는 화면의 오른쪽, y는 위쪽, z는 화면에서 떠오른 높이 (미터).
   손이 가리키는 자리는 iPad 한가운데에 눈을 보고 선 벽에서 찾고, 그 벽보다 앞이면 화면 위에서 찾습니다. 그래서 유리에
   긋던 줄이 끊기지 않고 공중으로 이어집니다. 보는 줄을 따라 앞뒤로 조금씩 물려 두어, 카메라가 돌면 깊이가 드러납니다.
   ===================================================================== */
import { T, RAD, Spring, clamp, lerp, smooth, span } from './stage.js';
import { Ribbon, Tip } from './ribbon.js';

const NIB = 0.0828;                     // Pencil 한가운데에서 펜촉까지
const [COIL, AWAY, MINE, LINES] = [460, 130, 420, 6];
const V = () => new T.Vector3();
const [right, up, near, axis, lean, tip, spot, tmp, bx, by, bz] = Array.from({ length: 11 }, V);
const local = (v, inv) => tmp.copy(v).applyMatrix4(inv).toArray();

export class Sketch {
  constructor(set) {
    this.set = set;
    const pic = set.walls.landscape;
    this.auto = new Ribbon(pic, COIL + AWAY);
    this.mine = Array.from({ length: LINES }, () => Object.assign(new Ribbon(pic, MINE), { points: [], wide: [] }));
    this.tip = new Tip(pic);
    this.root = new T.Group();
    this.root.add(this.auto.root, ...this.mine.map((l) => l.root), this.tip.mesh);
    this.held = new Spring(0, 70, 15);  // 0 스크롤이 쥔 Pencil – 1 손이 쥔 Pencil
    this.goal = V();
    this.brush = V();                   // 손이 쥔 펜촉 (세계 좌표)
    this.speed = V();
    this.line = null;
    this.next = 0;
    this.rest = 0;
    this.on = false;
  }
  get drawing() { return !!this.line; }
  /** 바닥에 비칠 모습을 그리는 동안에는 유리에 비친 띠를 뺍니다 */
  mirrored(on) { for (const l of [this.auto, ...this.mine]) for (const m of l.glass) m.visible = !on; }
  /** 손으로 그은 띠가 하나라도 있는지 */
  get used() { return this.mine.some((l) => l.count > 1); }

  plan(az, narrow) {
    const points = [];
    const high = narrow ? 0.2 : 0.205;
    for (let i = 0; i < COIL; i++) {
      const t = i / (COIL - 1);
      const a = 2.45 + t * 17.1;                       // 다 긋는 순간 붓이 눈앞에서 오른쪽으로 달리는 각도
      const q = 0.112 * (1 - 0.62 * t);
      points.push([q * Math.cos(a), 0.74 * q * Math.sin(a), 0.0016 + high * t ** 1.35]);
    }
    // 떠나는 길: 눈 쪽으로 다가오며 오른쪽 위로 빠집니다
    const [r, f] = [[Math.cos(az * RAD), Math.sin(az * RAD)], [Math.sin(az * RAD), -Math.cos(az * RAD)]];
    const [p0, pb] = [points[COIL - 1], points[COIL - 2]];
    const p1 = p0.map((v, i) => v + (v - pb[i]) * (AWAY / 2.6));
    const reach = narrow ? [0.12, 0.42, 0.34] : [0.5, 0.2, 0.36];
    const p3 = [p0[0] + r[0] * reach[0] + f[0] * reach[2], p0[1] + r[1] * reach[0] + f[1] * reach[2], p0[2] + reach[1]];
    const p2 = [p0[0] + r[0] * reach[0] * 0.4, p0[1] + r[1] * reach[0] * 0.4, p0[2] + reach[1] * 0.7];
    for (let i = 1; i <= AWAY; i++) {
      const t = i / AWAY;
      const u = 1 - t;
      points.push([0, 1, 2].map((k) => u ** 3 * p0[k] + 3 * u * u * t * p1[k] + 3 * u * t * t * p2[k] + t ** 3 * p3[k]));
    }
    // 유리에 닿은 자리에서는 누운 붓이다가, 떠오르면서 일어섭니다
    this.auto.lay(points, (i, along) => {
      const [x, y, z] = points[i];
      const stand = smooth(span(z, 0.003, 0.034));
      const out = Math.hypot(x, y) || 1;
      const w = lerp(0.004, 0.0125, smooth(span(i, 0, COIL * 0.16))) * (1 - 0.25 * span(i, COIL * 0.6, COIL));
      const b = [(x / out) * lerp(1, 0.34, stand), (y / out) * lerp(1, 0.34, stand), stand];
      const k = b[0] * along[0] + b[1] * along[1] + b[2] * along[2];
      const c = b.map((v, n) => v - along[n] * k);
      const s = w / (Math.hypot(...c) || 1);
      return c.map((v) => v * s);
    });
    this.coil = this.auto.a.s.array[(COIL - 1) * 6];
  }

  /** 광선이 가리키는 자리 (세계 좌표) */
  aim(ray, out) {
    const m = this.set.pad.matrix;
    const o = ray.origin;
    const d = ray.direction;
    spot.setFromMatrixPosition(m);
    bz.setFromMatrixColumn(m, 2);
    const wall = ((spot.x - o.x) * near.x + (spot.z - o.z) * near.z) / Math.min(-1e-3, d.x * near.x + d.z * near.z);
    const down = d.dot(bz);
    const glass = down < -1e-3 ? (tmp.copy(spot).sub(o).dot(bz) + 0.0016) / down : 1e3;
    const t = Math.min(wall, glass);
    const air = smooth(span(glass - wall, 0, 0.12));
    return out.copy(o).addScaledVector(d, clamp(t + air * 0.055 * Math.sin(this.run * 8.5), 0.1, 3));
  }
  begin(ray) {
    this.look();
    const l = this.line = this.mine[this.next++ % LINES];
    l.points = [];
    l.wide = [];
    l.count = 0;
    l.trim(0, 0);
    this.run = 0;
    this.aim(ray, this.goal);
    if (this.held.v < 0.5) this.brush.copy(this.goal);
    this.brush.copy(this.goal);
    this.speed.set(0, 0, 0);
    this.held.to = 1;
    this.press = 1;
  }
  move(ray, press = 0) { if (this.line) { this.aim(ray, this.goal); if (press) this.press = 0.45 + 1.2 * press; } }
  end() { this.line = null; this.rest = 1.3; }

  look(view) {
    if (view) near.set(view.x - view.tx, 0, view.z - view.tz).normalize();
    right.set(near.z, 0, -near.x);
    up.set(0, 1, 0);
  }

  step(dt, time, view, { fly, draw, off }) {
    this.look(view);
    const { set, auto, held } = this;
    const pad = set.pad.matrix;
    const on = this.on = fly > 0 && off < 1;
    if (!on) {
      if (this.line) this.end();
      held.jump(0);
      this.root.visible = false;
      return false;
    }
    this.root.visible = true;
    // 스크롤이 쥔 Pencil
    const s = draw <= 1 ? this.coil * draw : lerp(this.coil, auto.long, draw - 1);
    const { p, t } = auto.spot(s);
    tip.fromArray(p).applyMatrix4(pad);
    lean.fromArray(t).transformDirection(pad);
    axis.copy(right).multiplyScalar(0.55).addScaledVector(up, 0.8).addScaledVector(near, 0.26).addScaledVector(lean, -0.3 * smooth(span(draw, 0, 0.08)) * (1 - 0.6 * smooth(span(draw, 1, 1.4)))).normalize();
    if (fly < 1) {
      const k = 1 - smooth(fly);
      tip.addScaledVector(right, 0.42 * k).addScaledVector(up, 0.2 * k * k + 0.05 * Math.sin(k * Math.PI)).addScaledVector(near, 0.16 * k);
      axis.addScaledVector(right, 0.9 * k).addScaledVector(near, 0.5 * k).normalize();
    }
    // 손이 쥔 Pencil
    if (this.line) {
      this.speed.addScaledVector(tmp.copy(this.goal).sub(this.brush).multiplyScalar(420).addScaledVector(this.speed, -36), Math.min(dt, 0.02));
      this.brush.addScaledVector(this.speed, Math.min(dt, 0.02));
      this.mark();
    } else if (held.to && (this.rest -= dt) < 0) held.to = 0;
    held.step(dt);
    if (held.v > 0) {
      const k = smooth(held.v);
      by.copy(right).multiplyScalar(0.55).addScaledVector(up, 0.8).addScaledVector(near, 0.26).addScaledVector(this.speed, this.line ? -0.35 : 0).normalize();
      tip.lerp(tmp.copy(this.brush).addScaledVector(up, this.line ? 0 : 0.014 * smooth(span(1.3 - this.rest, 0, 0.3))), k);
      axis.lerp(by, k).normalize();
    }
    // 펜촉이 +x를 보는 부품을 세웁니다
    bx.copy(axis).negate();
    bz.crossVectors(bx, up).normalize();
    by.crossVectors(bz, bx);
    set.pencil.visible = draw < 2;
    set.pencil.matrix.makeBasis(bx, by, bz).setPosition(tmp.copy(tip).addScaledVector(axis, NIB));
    // 띠
    auto.trim(auto.long * off, s);
    for (const l of this.mine) { const long = l.count > 1 ? l.long : 0; l.trim(long * smooth(off * 1.6), long); }
    for (const l of [auto, ...this.mine]) { l.u.uT.value = time; if (l.root.visible) l.over(pad, pad, view); }
    const u = this.tip.u;
    u.uAt.value.copy(tip);
    u.uT.value = time;
    u.uOn.value = lerp(smooth(span(fly, 0.8, 1)) * (0.75 + 0.25 * smooth(span(draw, 0, 0.05))) * (1 - span(draw, 1.6, 2)), this.line ? 1 : 0.4, held.v);
    u.uHue.value = held.v > 0.5 && this.line ? this.line.long : s;
    this.tip.mesh.visible = u.uOn.value > 0.002;
    set.lamp(tip, u.uOn.value);
    return true;
  }

  /** 붓이 지나간 만큼 점을 더합니다. 빨리 그으면 가늘어집니다 */
  mark() {
    const l = this.line;
    const inv = by && l.inv || (l.inv = new T.Matrix4());
    inv.copy(this.set.pad.matrix).invert();
    const q = local(this.brush, inv);
    const last = l.points[l.points.length - 1];
    const far = last ? Math.hypot(q[0] - last[0], q[1] - last[1], q[2] - last[2]) : 1;
    if (far < 0.0022) return;
    if (l.points.length >= MINE - 1) { this.end(); return; }
    this.run += last ? far : 0;
    const wide = 0.0105 * clamp(1.3 - this.speed.length() * 0.75, 0.4, 1.25) * this.press;
    l.points.push(q);
    const b = tmp.copy(right).multiplyScalar(0.5).addScaledVector(up, 0.85).addScaledVector(near, 0.18).normalize().transformDirection(inv).toArray();
    const was = l.wide[l.wide.length - 1];
    l.wide.push(b.map((v, i) => (was ? lerp(was[i], v * wide, 0.25) : v * wide * 0.5)));
    l.lay(l.points, (i) => l.wide[i], Math.max(0, l.points.length - 2));
  }
}
