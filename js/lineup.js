/* =====================================================================
   가족사진에 서는 기기 스물넷. 저마다 다른 모듈에서 온 모델을 같은 방법으로 다룹니다.

     const all = new Lineup({ fleet, set, mac, pods }, { duo });      탑에 쌓여 있던 기기는 넘겨받습니다. duo는 Duo의 화면을 그리는 셰이더 조각입니다
     stage.scene.add(all.root);
     await all.load('mac');                                  나머지는 무리마다 뒤늦게 받습니다
     all.stand('imac', x, z, yaw, { lift, show });           바닥의 한 점에 세웁니다
     all.put('imac', matrix, show); all.shadow('imac', matrix, show);      자리를 행렬로 줄 때. 그늘은 따로 놓습니다
     all.commit();

   원점은 바닥에 닿은 한가운데, 앞은 +z, 단위는 미터입니다. 크기는 모두 실제 치수 그대로입니다.
   ===================================================================== */
import { T, RAD, picture, asset } from './stage.js';
import { FINISH, PHONE } from './fleet.js';
import { FLOOR as KIT } from './tablet.js';
import { BODY as MAC } from './laptop.js';
import { Family } from './family.js';
import { loadDuo } from './duo.js';
import { press } from './line.js';
import { homeTag } from './home-tag.js';
import { homeMax } from './home-max.js';
import { homeVision } from './home-vision.js';

/** 탑이 놓인 바닥의 높이. 탑은 iPad의 화면을 0으로 셉니다 */
export const GROUND = -0.0226;
const DUO = 0.0594;                                          // Duo의 아래 끝에서 한가운데까지
const PRO = FINISH.map((f) => `i18-${f}`);                   // iPhone 18 Pro는 네 가지 색이 함께 섭니다
/** 제 페이지의 모델을 쓰는 기기의 크기 (너비, 높이, 깊이). 나머지는 모델에 적혀 있습니다 */
const SIZE = { i18: [PHONE.w, PHONE.h, 0.0138], duo: [0.142, 0.1125, 0.062], ipadpro: [0.2816, 0.223, 0.23], mbp: [MAC.w, 0.215, 0.29], airpods: [0.0622, 0.0473, 0.0218] };

/* ---------- 스며들기 ----------
   보이는 정도 u.value를 재질마다 끼워 넣습니다. 비치지 않는 것은 색과 함께 덜어, 겹친 부품이 드러나지 않고 바탕으로 스며듭니다 */
export function fading(root, u, spark) {
  const done = new Set();
  root.traverse((o) => {
    const m = o.isMesh && o.material;
    if (!m || done.has(m)) return;
    done.add(m);
    if (m.userData.u?.uFade) { m.userData.u.uFade = u; return; }                    // 제 것이 있는 재질 (js/family.js의 화면)
    const only = m.transparent && m.blending === T.NormalBlending ? '.a' : '';
    const tail = (code, out) => code.replace(/}\s*$/, `${out}${only} *= uFade; }`);
    if (m.isShaderMaterial) {
      m.uniforms.uFade = u;
      m.fragmentShader = tail(m.fragmentShader.replace(/(void main\s*\()/, 'uniform float uFade;\n$1'), m.glslVersion ? 'color' : 'gl_FragColor');
      m.needsUpdate = true;
      return;
    }
    const [before, key] = [m.onBeforeCompile, m.customProgramCacheKey.bind(m)()];
    m.onBeforeCompile = function (s, gl) {
      before.call(this, s, gl);
      s.uniforms.uFade = u;
      s.fragmentShader = tail(s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uFade;'), 'gl_FragColor');
      if (!spark) return;
      s.uniforms.uSpark = spark;                                                     // 매끈한 유리에 비친 조명이 번쩍 지나가지 않게 누릅니다
      s.fragmentShader = s.fragmentShader.replace('uniform float uFade;', 'uniform float uFade, uSpark;').replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n{ vec3 d = reflectedLight.directSpecular; reflectedLight.directSpecular /= 1. + 14. * uSpark * smoothstep(.4, .12, material.roughness) * max(d.r, max(d.g, d.b)); }');
    };
    m.customProgramCacheKey = () => `${key}-fade${only}${spark ? '-spark' : ''}`;
    m.needsUpdate = true;
  });
}

/* ---------- 바닥의 그늘 ----------
   기기마다 미리 재어 둔 그늘을 그림 한 장에서 오려, 기기를 따라 놓고 함께 돌립니다 */
class Ground {
  constructor(max) {
    const g = new T.InstancedBufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0], 3));
    g.setIndex([0, 2, 1, 0, 3, 2]);
    this.at = new T.InstancedBufferAttribute(new Float32Array(max * 4), 4);       // 네모의 왼쪽 뒤, 오른쪽 앞 (m)
    this.uv = new T.InstancedBufferAttribute(new Float32Array(max * 4), 4);
    this.put = new T.InstancedBufferAttribute(new Float32Array(max * 4), 4).setUsage(T.DynamicDrawUsage);   // 자리 x, z와 돌아선 각도, 진하기
    this.more = new T.InstancedBufferAttribute(new Float32Array(max * 3).fill(1), 3).setUsage(T.DynamicDrawUsage); // 눕히거나 뒤집은 기기의 그늘을 가로와 앞뒤로 늘인 배수, 떠오른 만큼 번진 정도
    g.setAttribute('aAt', this.at);
    g.setAttribute('aUv', this.uv);
    g.setAttribute('aPut', this.put);
    g.setAttribute('aMore', this.more);
    this.u = { uShade: { value: null }, uDark: { value: 1 }, uY: { value: GROUND } };
    this.mesh = new T.Mesh(g, new T.ShaderMaterial({
      uniforms: this.u, transparent: true, depthWrite: false, side: T.DoubleSide,
      vertexShader: `attribute vec4 aAt, aUv, aPut; attribute vec3 aMore; uniform float uY; varying vec2 vUv; varying float vK, vBlur; flat varying vec4 vBox;
        void main() {
          vec2 p = mix(aAt.xy, aAt.zw, position.xy) * aMore.xy; float c = cos(aPut.z), s = sin(aPut.z);
          vUv = mix(aUv.xy, aUv.zw, position.xy); vK = aPut.w; vBlur = aMore.z; vBox = aUv;
          gl_Position = vK > .001 ? projectionMatrix * viewMatrix * vec4(p.x * c + p.y * s + aPut.x, uY, p.y * c - p.x * s + aPut.y, 1.) : vec4(2., 2., 2., 1.);
        }`,
      fragmentShader: `uniform sampler2D uShade; uniform float uDark; varying vec2 vUv; varying float vK, vBlur; flat varying vec4 vBox;
        void main() {
          vec2 size = vec2(textureSize(uShade, 0)), px = vUv * size;
          float near = max(0., log2(max(length(dFdx(px)), length(dFdy(px))))), a = 0.;
          if (vBlur < .05) a = textureLod(uShade, vUv, near).r;
          else {                                          // 떠오를수록 번집니다. 둘레의 스물네 자리를 종 모양의 무게로 섞어 네모난 가장자리가 남지 않게 합니다
            float all = 0., r = exp2(vBlur), lod = max(near, vBlur - 1.3), turn = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) * 6.2832;
            for (int i = 0; i < 24; i++) { float f = sqrt((float(i) + .5) / 24.), t = float(i) * 2.399963 + turn, w = exp(-2.2 * f * f); vec2 at = vUv + vec2(cos(t), sin(t)) * f * r * 1.5 / size; all += w; a += w * textureLod(uShade, clamp(at, vBox.xy, vBox.zw), lod).r; }
            a /= all;
          }
          a = a * (.5 + .34 * a) * vK * uDark;
          a += (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) - .5) / 255. * step(.002, a);
          gl_FragColor = vec4(.10, .10, .125, a);
        }`,
    }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = -2;
    g.instanceCount = 0;
  }
  async load() {
    const [book, img] = await Promise.all([fetch(asset('assets/home/floor.json')).then((r) => r.json()), picture('assets/home/floor.webp')]);
    this.book = book;
    const t = new T.Texture(img);
    t.flipY = false;
    t.needsUpdate = true;
    this.u.uShade.value = t;
  }
  /** i번째 그늘은 name의 것입니다 */
  name(i, name) { const { at, uv } = this.book[name]; this.at.array.set(at, i * 4); this.uv.array.set(uv, i * 4); this.at.needsUpdate = this.uv.needsUpdate = true; this.mesh.geometry.instanceCount = Math.max(this.mesh.geometry.instanceCount, i + 1); }
  set(i, x, z, yaw, k, wide = 1, deep = 1, blur = 0) { this.put.setXYZW(i, x, z, yaw, k); this.more.setXYZ(i, wide, deep, blur); }
  commit() { this.put.needsUpdate = this.more.needsUpdate = true; }
}

const M = new T.Matrix4();
const N = new T.Matrix4();
const H = new T.Matrix4();
const BOX = new T.Box3();
const P = new T.Vector3();
const Q = new T.Quaternion();
const S = new T.Vector3();
const E = new T.Euler(0, 0, 0, 'YXZ');
export class Lineup {
  constructor({ fleet, set, mac, pods }, app = {}) {
    Object.assign(this, { fleet, set, mac, pods, app });
    this.root = new T.Group();
    this.kin = new Family();
    this.root.add(this.kin.root);
    this.fade = { set: { value: 1 }, kit: { value: 0 }, mac: { value: 1 }, desk: { value: 1 }, pods: { value: 1 }, duo: { value: 0 } };
    this.spark = { value: 0 };                             // iPad Pro의 유리에 비치는 조명을 누르는 정도
    for (const [what, u] of [[set.pad, 'set'], [set.pencil, 'kit'], [set.kit, 'kit'], [mac.base, 'mac'], [mac.lid, 'mac'], [mac.desk, 'desk'], [pods.root, 'pods']]) fading(what, this.fade[u], what === set.pad && this.spark);
    this.floor = new Ground(25);
    this.root.add(this.floor.mesh);
    this.spot = {};          // 이름 → 지금의 자리 (바닥에서 잰 행렬)
    this.row = {};
    this.bent = 0;           // Duo가 접힌 정도
  }
  async load(group) {
    if (group === 'airtag') {                              // AirPods 곁에 서는 것들
      const [airtag, max, vision] = await Promise.all([homeTag(), homeMax(), homeVision().catch(() => null)]);
      const members = { airtag, max };
      if (vision) { fading(vision.root, vision.fade); members.vision = vision; }
      for (const d of Object.values(members)) { d.root.matrixAutoUpdate = false; this.root.add(d.root, d.under); }
      Object.assign(this.kin.of, members);
      return Object.keys(members);
    }
    const more = [];
    if (group === 'iphone') more.push(loadDuo(1, this.app.duo).then((duo) => { this.duo = duo; duo.night(0, 0); fading(duo.root, this.fade.duo); this.root.add(duo.root); }));
    if (!this.floor.book) more.push(this.floor.load());
    const [names] = await Promise.all([this.kin.load(group), ...more]);
    for (const n of names) this.kin.of[n].root.matrixAutoUpdate = false;
    return names;
  }
  /** 바닥의 한 점에 세웁니다. yaw는 원점에서 along만큼 앞을 축으로 돌아선 각도, pitch와 roll은 바닥에서 mid만큼 위의 점을 축으로 기운 각도, foot은 그늘만 옆으로 비켜선 거리, fold는 Duo가 접힌 정도, flat은 그 높이를 가운데로 눌린 정도, then은 세운 자리를 한 번 더 고치는 함수입니다 */
  stand(name, x, z, yaw, { rise, lift = 0, show = 1, shade = 1, wide = 1, deep = 1, foot = 0, along = 0, fold, then, ...pose } = {}) {
    if (fold !== undefined) this.duo?.fold(0, this.bent = fold);
    this.stance(H, x, z, yaw, { lift, along, ...pose });
    const [c, s] = [Math.cos(yaw * RAD), Math.sin(yaw * RAD)];
    this.put(name, then ? then(H) : H, show);
    this.shade(name, x + foot * c - along * s, z - foot * s - along * c, yaw * RAD, rise ?? lift, show * shade, wide, deep);
  }
  stance(out, x, z, yaw, { lift = 0, pitch = 0, roll = 0, mid = 0, along = 0, flat = 0 } = {}) {
    Q.setFromEuler(E.set(pitch * RAD, yaw * RAD, roll * RAD));
    out.compose(P.set(0, -mid, -along).applyQuaternion(Q).add(S.set(x, GROUND + lift + mid, z)), Q, S.set(1, 1, 1));
    return flat ? press(out, GROUND + lift + mid, 1 - flat) : out;
  }
  shadow(name, m, k) { const e = m.elements; this.shade(name, e[12], e[14], Math.atan2(e[8], e[10]), e[13] - GROUND, k); }
  /** 바닥의 그늘. 떠오를수록 옅어집니다 */
  shade(name, x, z, yaw, lift, k, wide = 1, deep = 1) {
    const { floor, row } = this;
    if (this.kin.of[name]?.shade) { this.kin.of[name].shade(x, GROUND, z, yaw, lift, k * floor.u.uDark.value); return; }    // 제 그늘을 가지고 온 것
    if (!floor.book) return;
    if (name === 'duo') {                                  // 반쪽의 그늘 두 벌을 접힌 각도만큼 돌려 겹칩니다. 거의 맞붙으면 두 벌이 같은 빛을 막으므로 그만큼 덜어 냅니다
      const turn = this.bent * 90 * RAD;
      const less = k * (1 - 0.32 * this.bent ** 8);
      this.shade('duo-right', x, z, yaw - turn, lift, less);
      this.shade('duo-left', x, z, yaw + turn, lift, less, -1);
      return;
    }
    if (!(name in row) && !floor.book[name.split('-')[0]]) return;                                                  // 그늘을 가지고 오는 중입니다
    if (!(name in row)) floor.name(row[name] = Object.keys(row).length, name.split('-')[0]);
    floor.set(row[name], x, z, yaw, k * Math.exp(-Math.max(0, lift) / 0.05), wide, deep, Math.min(4.5, Math.max(0, lift) * 60));
  }
  put(name, m, show) {
    (this.spot[name] ||= new T.Matrix4()).copy(m);
    const d = this.kin.of[name];
    if (d) { d.root.matrix.copy(m); d.root.matrixWorldNeedsUpdate = true; d.fade.value = show; d.prop.value = show * d.keep; d.root.visible = show > 0.004; return; }
    const i = PRO.indexOf(name);
    if (i >= 0) { this.fleet.set(i, { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0, ax: 0, ay: -PHONE.h / 2, az: 0, scale: 1, show }, m); return; }
    if (name === 'duo' && this.duo) { this.duo.set(0, N.copy(m).multiply(M.makeTranslation(0, DUO, 0))); this.fade.duo.value = show; this.duo.root.visible = show > 0.004; return; }
    if (name === 'ipadpro') { m.decompose(this.set.kit.position, this.set.kit.quaternion, S); this.set.kit.position.y -= KIT; this.fade.kit.value = show; this.set.kit.visible = show > 0.004; return; }
    if (name === 'mbp') { this.mac.root.matrix.copy(m).multiply(M.makeTranslation(0, -MAC.foot, 0)); this.mac.root.matrixWorldNeedsUpdate = true; this.fade.mac.value = show; this.mac.root.visible = show > 0.004; return; }
    if (name === 'airpods') { this.pods.root.matrix.copy(m).multiply(M.makeScale(0.01, 0.01, 0.01)); this.fade.pods.value = show; this.pods.root.visible = show > 0.004; }
  }
  /** 카메라에서 떨어진 만큼 기기마다 촘촘한 세모와 성긴 세모를 고릅니다. 앞으로 나온 기기(star)는 언제나 촘촘하게 그립니다 */
  detail(stage, star) { for (const [n, d] of Object.entries(this.kin.of)) if (d.root.visible) d.detail(n === star ? 0 : stage.height(P.setFromMatrixPosition(this.spot[n]).distanceTo(stage.cam.position)) / stage.canvas.height); }
  size(name) { return this.kin.of[name]?.size || SIZE[name.split('-')[0]]; }
  /** 광선이 가장 먼저 닿는 기기의 이름. list는 보이는 기기들입니다 */
  pick(ray, list) {
    let [best, near] = ['', Infinity];
    for (const name of list) {
      const m = this.spot[name];
      if (!m) continue;
      const [w, h, d] = this.size(name);
      BOX.min.set(-w / 2 - 0.004, 0, -d / 2 - 0.004);
      BOX.max.set(w / 2 + 0.004, h + 0.004, d / 2 + 0.004);
      const p = ray.clone().applyMatrix4(N.copy(m).invert()).intersectBox(BOX, P);
      if (!p) continue;
      const far = p.applyMatrix4(m).distanceTo(ray.origin);
      if (far < near) [best, near] = [name, far];
    }
    return best;
  }
  commit() { this.fleet.commit(); if (this.duo) this.duo.commit(); this.floor.commit(); }
}
