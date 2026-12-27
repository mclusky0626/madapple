/* =====================================================================
   첫 화면의 탑. 닫힌 맥 위에 iPad, iPad 위에 iPhone 네 대가 오르골처럼 서서 돌고, 그 한가운데에 AirPods가 있습니다.

     const tower = new Tower(stage);
     await tower.load();                     tower.fleet, tower.set, tower.mac, tower.pods
     tower.step(dt, loose);                  loose는 탑이 풀린 정도입니다. 0이면 돌고, 커질수록 멎어 앞을 봅니다
     tower.phone(i, out); tower.lid(out);    그 순간의 자리. 아이폰, iPad, 맥, AirPods 순으로 js/home.js가 바닥의 자리와 이어 줍니다

   돌리는 빠르기 하나가 모두를 움직입니다. 느리면 밝은 방의 포스터이고, 빨라질수록
   휴대폰이 꽃잎처럼 벌어지고 방의 불이 꺼지면서 배경화면의 빛이 그 사이로 솟고,
   꽃술 자리의 AirPods가 열리고, 맥의 덮개가 들리면서 틈으로 빛이 새어 바닥을 훑습니다.
   ===================================================================== */
import { T, Spring, RAD, clamp, lerp, smooth, span, reduced } from './stage.js';
import { loadFleet, lockScreen, FINISH, RES, PHONE } from './fleet.js';
import { loadTablet, PAD, BODY } from './tablet.js';
import { loadMac, sunset, seam, shared as light } from './laptop.js';
import { loadPods, mirror as other, BASE, HEART, HOVER } from './pods.js';
import { Aurora } from './aurora.js';
import { GROUND } from './lineup.js';

const N = FINISH.length;
const RING = 0.064;      // 휴대폰이 선 자리의 반지름
const TWIST = 24;         // 바람개비처럼 비튼 각도
const IDLE = 8;           // 가만히 두면 1초에 도는 각도
const PULL = 3.6;         // 떨어지는 빠르기
const DROP = -0.0132;     // 맥의 높이. 덮개의 윗면이 iPad의 등에 닿습니다
const HINGE = [0, DROP - 0.0009, -0.1078];
const FULL = 112;         // AirPods의 뚜껑이 다 열린 각도

const e1 = new T.Euler(0, 0, 0, 'YXZ');
const q1 = new T.Quaternion();
const p1 = new T.Vector3();
const m1 = new T.Matrix4();
const inv = new T.Matrix4();
const ONE = new T.Vector3(1, 1, 1);
const HOVER_R = other(HOVER);
const WARM = new T.Color(1, 0.4, 0.12);
const COOL = new T.Color(0.12, 0.5, 1);
const WHITE = new T.Color(1, 1, 1);
const tone = new T.Color();
const FLIP = new T.Matrix4().makeScale(1, -1, 1);
const CASE = new T.Box3(new T.Vector3(-0.156, 0, -0.1108), new T.Vector3(0.156, 0.0172, 0.1108));
const SLAB = new T.Box3(new T.Vector3(-PHONE.w / 2, -PHONE.h / 2, -PHONE.d / 2), new T.Vector3(PHONE.w / 2, PHONE.h / 2, PHONE.d / 2));
const SHELL = new T.Box3(new T.Vector3(-3.1, 0, -1.1), new T.Vector3(3.1, 4.73, 1.1));

/* AirPods를 비추는 조명. 탑에서는 둘러선 화면이 비치고, 바닥에 내려서면 흰 방의 소프트박스가, 불이 꺼지면 뒤에서 오는 가는 빛이 비칩니다. 차례: 앞, 오른쪽, 뒤, 왼쪽, 위 */
const DAY = [{ az: 20, el: 24, w: 0.8, h: 0.7, soft: 0.4, light: 0.54 }, { az: 92, el: 14, w: 0.2, h: 1.5, soft: 0.04, light: 2 }, { az: 180, el: 26, w: 0.5, h: 0.8, soft: 0.1, light: 0 }, { az: 272, el: 10, w: 0.3, h: 1.6, soft: 0.05, light: 2.3 }, { az: 0, el: 78, w: 0.9, h: 0.6, soft: 0.16, light: 1.5 }];
const NIGHT = [{ az: 20, el: 24, w: 0.8, h: 0.7, soft: 0.4, light: 0.03 }, { az: 116, el: 12, w: 0.12, h: 1.5, soft: 0.05, light: 1.3 }, { az: 180, el: 44, w: 0.8, h: 0.4, soft: 0.2, light: 0.9 }, { az: 244, el: 12, w: 0.14, h: 1.5, soft: 0.05, light: 1.5 }, { az: 0, el: 78, w: 0.9, h: 0.6, soft: 0.3, light: 0.1 }];
const between = (a, b, t) => Object.fromEntries(Object.keys(b).map((k) => [k, lerp(a[k], b[k], t)]));

export class Tower {
  constructor(stage) {
    this.stage = stage;
    this.time = 0;
    this.nth = 0;
    this.wheel = { a: 31, w: 0, held: false };
    this.turn = 31;                        // 보이는 각도. 풀리기 시작하면 가장 가까운 정면에 맞춥니다
    this.home = 0;
    this.bloom = new Spring(0, 16, 7);     // 0 닫힘 – 1 활짝
    this.crack = new Spring(0, 60, 9);     // 맥의 덮개가 들린 각도
    this.petal = new Spring(0, 30, 9);     // AirPods를 가리키면 불을 켠 채로 꽃잎만 벌어집니다
    this.cap = new Spring(0, 330, 15);
    this.buds = [new Spring(0, 26, 7.4), new Spring(0, 19, 6.4)];
    this.legs = FINISH.map(() => ({ y: 0.34, v: 0, wait: Infinity, new: true }));
    this.seat = this.legs.map((_, i) => [RING * Math.sin(i * 90 * RAD), -RING * Math.cos(i * 90 * RAD)]); // iPad 화면 위의 자리
    this.tilt = new T.Matrix4();           // 덮개가 들리면 그 위의 것이 모두 경첩을 축으로 함께 기웁니다
    this.core = new T.Matrix4();           // 케이스가 막아선 자리
    this.faces = FINISH.map(() => new T.Color(1, 1, 1));         // 화면마다의 빛깔
    this.lamps = Array.from({ length: 8 }, () => new T.Color());
    this.over = '';                        // 가리키고 있는 것
    this.awake = false;
    this.gone = 0;                         // 하나를 골라 나머지가 흩어진 정도 (js/home.js가 정합니다)
    this.pry = 0;                          // 바닥에 선 맥의 덮개가 벌어진 각도 (js/home.js가 정합니다)
    this.night = 0;                        // 탑이 풀린 다음 방의 불이 꺼진 정도 (js/home.js가 정합니다)
    this.lift = 0;                         // 바닥에 선 AirPods가 열려 두 쪽이 떠오른 정도
    this.dark = 0;
    this.open = 0;
    this.onland = null;                    // 휴대폰이 처음 내려앉을 때마다 부릅니다
    this.flip = new T.Matrix4();
    this.stood = new T.Matrix4();
  }

  async load({ skin, app } = {}) {
    const { scene } = this.stage;
    const [fleet, set, mac, pods] = await Promise.all([loadFleet(N, { app: app?.phone }), loadTablet({ pond: true, app: app?.pad }), loadMac({ skin }), loadPods()]);
    Object.assign(this, { fleet, set, mac, pods });
    const locks = await Promise.all(FINISH.map(lockScreen));
    FINISH.forEach((f, i) => { fleet.paint(i, f); fleet.screen(i, locks[i]); });
    const dot = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d', { willReadFrequently: true });
    locks.forEach((t, i) => { dot.drawImage(t.image, 0, 0, 1, 1); const [r, g, b] = dot.getImageData(0, 0, 1, 1).data; this.faces[i].setRGB(r / 255, g / 255, b / 255, T.SRGBColorSpace); });
    set.pad.matrixAutoUpdate = set.pencil.matrixAutoUpdate = false;
    set.fold(1);
    set.root.traverse((o) => { if (o.isMesh && o.material.envMapIntensity !== undefined && o.material.envMapIntensity !== 1) o.material.envMap = scene.environment; });
    this.aurora = new Aurora(set.walls.landscape, N + 1, [PHONE.w / 2, PHONE.h / 2, PHONE.d / 2]);
    this.mirror = new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType });
    set.screen.material.userData.u.uMirror.value = this.mirror.texture;
    fleet.root.matrixAutoUpdate = pods.root.matrixAutoUpdate = mac.root.matrixAutoUpdate = false;
    mac.root.add(mac.desk);
    // 닫힌 동안 덮개에 가려 보이지 않는 부품은 그리지 않습니다
    this.inside = [...mac.base.children, ...mac.lid.children].filter((o) => !/metal|bits|trackpad/.test(o.name));
    light.uSize.value[2].set(BODY.w / 2, BODY.h / 2, 0.012, 0.7);
    for (let i = 0; i < N; i++) light.uSize.value[3 + i].set(PHONE.w / 2, PHONE.h / 2, 0.0118, 0.55);
    this.cast = light.uSize.value.map((v) => v.w);
    this.key = new T.DirectionalLight(0xffffff, 0.8);
    this.key.position.set(-0.4, 0.85, 0.7);
    this.sparks = [new T.PointLight('#ff7a2a', 0, 0.5), new T.PointLight('#38b4ff', 0, 0.5)];
    fleet.sun = fleet.root.children.find((o) => o.isDirectionalLight);
    scene.add(set.root, fleet.root, pods.root, mac.root, mac.haze, this.aurora.mesh, this.key, ...this.sparks);
    return this;
  }
  size(w, h) {
    RES.value.set(w, h);
    if (this.aurora) this.aurora.size(w, h);
    if (this.mirror) this.mirror.setSize(Math.ceil(w / 2), Math.ceil(h / 2));
  }

  /* ---------- 물결 ---------- */
  drip(x, y, power) {
    this.set.screen.material.userData.u.uDrops.value[this.nth++ % 8].set((x - PAD.x) / PAD.w, (PAD.y - y) / PAD.h, 0, power);
  }

  /* ---------- 매 프레임 ---------- */
  step(dt, loose = 0) {
    const { wheel, bloom, petal, crack, buds, set, mac } = this;
    const calm = reduced();
    if (!calm) this.time += dt;
    // 풀리기 시작하면 바퀴가 멎습니다. 어느 각도에 있었든 가까운 정면으로 돌아와 섭니다
    const still = smooth(span(loose, 0, 0.12));
    if (!wheel.held) {
      wheel.w += ((calm ? 0 : IDLE) * (1 - still) - wheel.w) * Math.min(1, dt * (calm ? 6 : lerp(0.85, 9, still)));
      wheel.a += wheel.w * dt * (1 - still);
    }
    if (loose <= 0) this.home = Math.round(wheel.a / 360) * 360;
    this.turn = lerp(wheel.a, this.home, smooth(span(loose, 0, 0.42)));
    const fast = calm ? 0 : smooth(span(Math.abs(wheel.w), 80, 420)) * (1 - still);
    bloom.to = fast;
    [bloom.k, bloom.d] = fast > bloom.v ? [34, 10] : [5, 4.6]; // 금세 벌어지고 천천히 오므립니다
    const g = clamp(bloom.step(dt), 0, 1.06) * (1 - smooth(span(loose, 0, 0.3)));
    const dark = this.dark = smooth(span(g, 0.12, 0.8));
    const lure = !calm && loose <= 0 && (this.over === 'airpods');
    if (lure) petal.to = 0.6; else if (buds.every((b) => b.v < 0.3)) petal.to = 0; // 두 쪽이 돌아온 다음에 오므립니다
    if (calm) petal.jump(0); else petal.step(dt);
    const open = this.open = clamp(Math.max(g, petal.v * (1 - still)), 0, 1.06);          // 꽃잎이 벌어진 정도

    // 맨 밑의 맥. 가리키면 덮개가 조금 들리고, 세게 돌리면 더 들려 빛이 샙니다
    crack.to = loose > 0 ? 0 : Math.max(this.over === 'mac' ? 2 : 0, 2.8 * smooth(g));
    if (calm) crack.jump(crack.to); else crack.step(dt);
    const lid = this.ajar = Math.max(0, crack.v) * (1 - smooth(span(loose, 0, 0.12))) + this.pry;
    const leak = smooth(span(lid, 0.1, 2.4));
    const drift = 0.9 * Math.sin(this.time * 0.5);
    seam.uSeam.value.forEach((c, i) => sunset(c, i * 0.84 + 0.4 + drift));
    seam.uLeak.value = leak * lerp(0.6, 1.15, dark);
    this.lamps.forEach((c, i) => sunset(c, ((i % 4) + 0.5) * 1.3 + drift * 0.7));
    mac.shine(this.lamps, leak);
    this.tilt.makeRotationY(this.turn * RAD).multiply(m1.makeTranslation(...HINGE)).multiply(m1.makeRotationX(-lid * RAD)).multiply(m1.makeTranslation(0, -HINGE[1], -HINGE[2])).multiply(m1.makeRotationY(-this.turn * RAD));

    // 그 위의 네 대
    for (const k of set.screen.material.userData.u.uDrops.value) k.z += dt;
    this.legs.forEach((b, i) => {
      if (calm || loose > 0.02) { b.y = b.v = b.wait = 0; if (b.new) { b.new = false; this.onland?.(i); } }
      b.wait -= dt;
      if (b.wait <= 0 && (b.y > 0 || b.v > 0)) {
        b.v -= PULL * dt;
        b.y += b.v * dt;
        if (b.y <= 0) {
          const hit = -b.v;
          if (hit > 0.12) this.drip(...this.seat[i], clamp(hit / 1.3, 0.2, 1));
          if (b.new) { b.new = false; this.onland?.(i); }
          [b.y, b.v] = [0, hit > 0.3 ? hit * 0.3 : 0];
        }
      }
    });
    this.wet = set.screen.material.userData.u.uDrops.value.some((k) => k.z < 2.4);
    this.stamen(dt, calm, g, open, dark, lure, smooth(span(loose, 0.3, 0.7)));
    // 그림자의 진하기. 바닥에 내려서면 미리 재어 둔 그늘(js/lineup.js)이 대신합니다
    const cast = (1 - smooth(span(loose, 0.5, 0.92))) * (1 - this.gone);
    light.uSize.value.forEach((v, i) => { v.w = this.cast[i] * (i < 2 ? 1 : cast); });
  }
  /* ---------- 꽃술 ----------
     휴대폰 네 대가 둘러선 한가운데에 AirPods가 서 있습니다. 꽃잎이 벌어지면 뚜껑이 튀고 두 쪽이 떠오릅니다.
     흰 케이스에는 둘러선 화면 네 장이 비칩니다 */
  stamen(dt, calm, g, open, dark, lure, down) {
    const { pods, cap, buds, time, turn, lift, night } = this;
    this.awake = Math.max(g, lure ? this.petal.v : 0) > (this.awake ? 0.2 : 0.36);
    cap.to = this.awake || buds.some((b) => b.v > 0.04) ? FULL : 0;
    if (calm) cap.jump(cap.to); else cap.step(dt);
    const lid = this.cover = lift > 0 ? FULL * smooth(span(lift, 0, 0.4)) : cap.v > FULL ? 2 * FULL - cap.v : cap.v < 0 ? -0.2 * cap.v : cap.v;  // 다 열리면 되튀고, 닫히면 짧게 떱니다
    pods.open(lid);
    pods.shared.uLed.value.set(0.12, 1, 0.3).multiplyScalar(0.9 * smooth(span(lid, 8, 60)));
    [pods.left, pods.right].forEach((b, i) => {
      const s = buds[i];
      s.to = this.awake && lid > 66 ? 1 : 0;
      if (calm) s.jump(s.to); else s.step(dt);
      const out = lift > 0 ? span(lift, 0.26 + i * 0.07, 0.93 + i * 0.07) : s.v;
      const [up, off] = [clamp(out / 0.3, 0, 1), smooth(span(out, 0.26, 1))];        // 곧게 올라온 다음에야 몸을 돌립니다
      this.bud(i, 2.1 * up, off, 3.6 + 2.6 * g + (lift > 0 ? 0 : 0.22 * Math.sin(time * 1.5 + i * 1.7)));
      b.visible = lid > 0.5;
    });
    // 빛: 둘러선 화면 넷, 머리 위의 조명 하나. 불이 꺼지면 배경화면의 빛이 아래를 물들입니다
    const { rig } = pods;
    const u = rig.uniforms;
    const dim = Math.max(dark, night);
    u.uSky.value.setRGB(0.5, 0.5, 0.505).multiplyScalar(lerp(1, 0.03, dim));
    u.uEven.value.setRGB(0.22, 0.22, 0.225).multiplyScalar(lerp(1, 0.08, dim));
    u.uEarth.value.setRGB(0.13, 0.13, 0.14).multiplyScalar(lerp(1, 3.1, down)).lerp(tone.setRGB(0.05, 0.05, 0.07), dim);
    const far = 360 * Math.round(turn / 360);                                        // 돌아 선 만큼 헤아려, 조명이 가까운 쪽으로 옮겨 가게 합니다
    const put = (i, a) => { const b = between(DAY[i], NIGHT[i], night); b.az += far; rig.panel(i, { round: 0.12, color: a.color, ...(down > 0 ? between(a, b, down) : a) }); };
    this.faces.forEach((c, i) => put(i, { az: turn + i * 90, el: lerp(26, 10, open), w: lerp(0.52, 0.4, open), h: lerp(0.86, 0.54, open), soft: 0.03, light: lerp(1.2, 1.5, dark), color: tone.setScalar(c.r * 0.3 + c.g * 0.59 + c.b * 0.11).lerp(c, 0.25 + 0.75 * dark).lerp(WHITE, down) }));
    if (dark < 0.5) put(4, { az: 0, el: 74, w: 0.9, h: 0.5, soft: 0.14, light: 1.6 * (1 - 2 * dark), color: WHITE });
    else rig.panel(4, { az: turn + 90, el: -26, w: 0.8, h: 0.4, soft: 0.4, light: 3 * (2 * dark - 1), color: COOL });
    rig.panel(5, { az: turn - 90, el: -26, w: 0.8, h: 0.4, soft: 0.4, light: 3 * dark, color: WARM });
  }
  /** 이어버드 한쪽의 자리: 곧게 올라온 높이, 옆으로 비켜나 몸을 돌린 정도, 그때 더 뜨는 높이 (cm) */
  bud(i, up, off, high) {
    const side = i ? 1 : -1;
    const b = i ? this.pods.right : this.pods.left;
    b.position.set(side * lerp(HEART[0], 2.5, off), HEART[1] + BASE + up + off * high, lerp(HEART[2], 0.6, off));
    b.quaternion.identity().slerp(i ? HOVER_R : HOVER, off);
  }

  /* ---------- 탑에 있을 때의 자리 ----------
     발밑의 한가운데를 원점으로 셉니다 */
  phone(i, out) {
    const a = this.turn + i * 90;
    const r = RING + 0.01 * this.open;
    return out.compose(p1.set(r * Math.sin(a * RAD), this.legs[i].y, r * Math.cos(a * RAD)), q1.setFromEuler(e1.set(-27 * this.open * RAD, (a + 180 + TWIST) * RAD, 0)), ONE).premultiply(this.tilt);
  }
  pad(out) { return out.compose(p1.set(0, 0, 0), q1.setFromEuler(e1.set(-90 * RAD, this.turn * RAD, 0)), ONE).premultiply(this.tilt); }
  base(out) { return out.makeRotationY(this.turn * RAD).setPosition(0, GROUND, 0); }
  heart(out) { return out.makeRotationY((this.turn - 25) * RAD).premultiply(this.tilt); }
  /** 자리가 정해진 뒤에: 그림자의 자리와 iPad 위의 두 불빛, 덮개 틈의 빛 */
  settle(lit) {
    const { mac, set, fleet, pods } = this;
    set.root.updateMatrixWorld(true);
    mac.update();
    light.uPlate.value[2].copy(set.pad.matrix).multiply(m1.makeTranslation(0, 0, -BODY.d / 2)).invert();
    for (let i = 0; i < N; i++) light.uPlate.value[3 + i].copy(fleet.uInv.value[i]);
    pods.update();
    this.core.copy(pods.root.matrixWorld).multiply(m1.makeTranslation(0, 2.365, 0)).multiply(m1.makeScale(6.2 / PHONE.w, 4.73 / PHONE.h, 2.18 / PHONE.d));
    this.sparks.forEach((l, i) => { l.intensity = lit; l.position.set(i ? 0.17 : -0.17, -0.03, 0.06).applyMatrix4(set.pad.matrix); });
  }

  /* ---------- 비침: 유리에 비친 휴대폰을 뒤집어서 먼저 그려 둡니다 ---------- */
  render(gl, cam, loose) {
    const pond = this.set.screen.material.userData.u.uPond;
    pond.value = 1 - smooth(span(loose, 0.3, 0.45));
    if (pond.value > 0) this.reflect(gl, cam);
    this.aurora.render(gl, cam, this.set.pad.matrixWorld, [...this.fleet.matrices, this.core]);
  }
  reflect(gl, cam) {
    const { fleet, pods, flip, stood, tilt } = this;
    const { scene } = this.stage;
    flip.copy(tilt).multiply(FLIP).multiply(m1.copy(tilt).invert());
    const hide = scene.children.filter((o) => o !== fleet.root && o !== pods.root && o.visible);
    hide.forEach((o) => { o.visible = false; });
    fleet.root.matrix.copy(flip);
    fleet.root.updateMatrixWorld(true);
    fleet.screens.forEach((m, i) => { m.matrixWorld = m.userData.flip ||= new T.Matrix4(); m.matrixWorld.multiplyMatrices(flip, fleet.matrices[i]); });
    stood.copy(pods.root.matrix);
    pods.root.matrix.premultiply(flip);
    pods.root.updateMatrixWorld(true);
    gl.setRenderTarget(this.mirror);
    gl.clear();
    gl.render(scene, cam);
    gl.setRenderTarget(null);
    pods.root.matrix.copy(stood);
    pods.root.updateMatrixWorld(true);
    fleet.screens.forEach((m, i) => { m.matrixWorld = fleet.matrices[i]; });
    fleet.root.matrix.identity();
    fleet.root.updateMatrixWorld(true);
    hide.forEach((o) => { o.visible = true; });
  }

  /* ---------- 손 ---------- */
  /** 화면의 한 점이 iPad 화면에 닿는 자리 */
  touch(x, y) {
    const r = this.stage.ray(x, y).clone().applyMatrix4(inv.copy(this.set.pad.matrix).invert());
    return r.direction.z < 0 ? r.at(-r.origin.z / r.direction.z, new T.Vector3()) : null;
  }
  /** 그 점에서 본 상자까지의 거리. 빗나가면 무한히 멉니다 */
  reach(x, y, matrix, box) {
    const p = this.stage.ray(x, y).clone().applyMatrix4(inv.copy(matrix).invert()).intersectBox(box, new T.Vector3());
    return p ? p.applyMatrix4(matrix).distanceTo(this.stage.cam.position) : Infinity;
  }
  /** 그 점에 있는 것: 휴대폰 번호, 'ipad', 'mac', 'airpods', 없으면 '' */
  pick(x, y) {
    if (!this.fleet) return '';
    const { stage, pods, fleet } = this;
    const r = stage.host.getBoundingClientRect();
    const i = fleet.pick(stage, x - r.left, y - r.top);
    const slack = this.over === 'airpods' ? 1 : 0; // 벌어지는 동안 자리가 움직이므로, 가리키고 있던 것은 넉넉하게 봅니다
    SHELL.min.set(-3.1 - slack, 0, -1.1 - slack);
    SHELL.max.set(3.1 + slack, Math.max(4.73, pods.left.position.y + 1.4, pods.right.position.y + 1.4), 1.1 + slack);
    const near = this.reach(x, y, pods.root.matrixWorld, SHELL);
    if (near < (i >= 0 && !slack ? this.reach(x, y, fleet.matrices[i], SLAB) : Infinity)) return 'airpods';
    if (i >= 0) return i;
    const p = this.touch(x, y);
    if (p && Math.abs(p.x) < BODY.w / 2 && Math.abs(p.y) < BODY.h / 2) return 'ipad';
    return this.reach(x, y, this.mac.root.matrixWorld.clone().multiply(m1.makeTranslation(0, -0.0094, 0)), CASE) < Infinity ? 'mac' : '';
  }
  /** 가리키면 폴짝 뛰고, 내려앉으며 물결을 남깁니다 */
  hop(i, v) { if (this.legs[i].y === 0 && !reduced()) this.legs[i].v = v; }
}
