/* =====================================================================
   표에서 자라는 막대. 앱이 알려 주는 막대(px)를 받아 iPad 화면 위에 진짜 기둥으로 세웁니다.
   높이는 막대마다, 두께는 모두 함께 스프링으로 자랍니다.
   ===================================================================== */
import { T, Spring } from './stage.js';
import { PAD, PT } from './tablet.js';

const MAX = 14;
const PX = PAD.w / PT.w;
const DEEP = 0.0135;
const R = 0.0016;

/* 모서리가 둥근 상자. 크기가 바뀌어도 모서리 반지름은 그대로이도록, 모서리 방향과 곡면을 따로 적어 둡니다 */
function box(seg = 3) {
  const n = seg * 2 + 1;
  const g = new T.BoxGeometry(1, 1, 1, n, n, n);
  const p = g.attributes.position;
  const side = new Float32Array(p.count * 3);
  const v = new T.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    side.set([Math.sign(v.x), Math.sign(v.y), Math.sign(v.z)], i * 3);
    for (const k of ['x', 'y', 'z']) v[k] -= Math.sign(v[k]) * (0.5 / n);
    v.normalize();
    g.attributes.normal.setXYZ(i, v.x, v.y, v.z);
  }
  g.setAttribute('aSide', new T.BufferAttribute(side, 3));
  g.deleteAttribute('uv');
  return g;
}

export class Bars {
  constructor() {
    this.group = new T.Group();
    this.deep = new Spring(0, 70, 11);
    this.list = Array.from({ length: MAX }, () => ({ h: new Spring(0, 95, 11), x: 0, w: 0, base: 0, on: 0, v: null }));
    this.iA = new T.InstancedBufferAttribute(new Float32Array(MAX * 4), 4);
    this.iB = new T.InstancedBufferAttribute(new Float32Array(MAX * 2), 2);
    this.uDeep = { value: 0 };
    const mat = new T.MeshPhysicalMaterial({ color: 0x0fbf52, roughness: 0.42, metalness: 0, clearcoat: 0.8, clearcoatRoughness: 0.12, envMapIntensity: 0.62 });
    mat.onBeforeCompile = (s) => {
      s.uniforms.uDeep = this.uDeep;
      s.vertexShader = s.vertexShader
        .replace('#include <common>', `#include <common>\nattribute vec3 aSide; attribute vec4 iA; attribute vec2 iB; uniform float uDeep; varying vec3 vBar;`)
        .replace('#include <begin_vertex>', `
          float r = min(${R.toFixed(4)}, iA.z * .5), d = max(uDeep, .00002);
          vec3 half3 = vec3(iA.y * .5 - ${R.toFixed(4)}, iA.z * .5 - r, max(d * .5 - ${R.toFixed(4)}, 0.));
          vec3 transformed = aSide * half3 + normal * vec3(${R.toFixed(4)}, r, min(${R.toFixed(4)}, d * .5)) + vec3(iA.x, iA.w + iA.z * .5, d * .5 + .0003);
          transformed *= step(.0002, iA.y); // 값이 없는 막대는 그리지 않습니다
          vBar = vec3((transformed.y - iA.w) / .1, iB.x, iB.y);`);
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vBar;')
        .replace('#include <color_fragment>', 'diffuseColor.rgb = mix(vec3(0., .2, .05), vec3(.012, .56, .14), clamp(vBar.x, 0., 1.)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.3, .8, .05), vBar.y * .55);')
        .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb * (.1 + .12 * vBar.y);');
    };
    const geo = box();
    geo.setAttribute('iA', this.iA);
    geo.setAttribute('iB', this.iB);
    this.mesh = new T.InstancedMesh(geo, mat, MAX);
    const I = new T.Matrix4();
    for (let i = 0; i < MAX; i++) this.mesh.setMatrixAt(i, I);
    // 화면에 드리운 그림자
    const flat = new T.PlaneGeometry(1, 1);
    flat.setAttribute('iA', this.iA);
    const dusk = new T.ShaderMaterial({
      uniforms: { uDeep: this.uDeep },
      vertexShader: `attribute vec4 iA; uniform float uDeep; varying vec2 vP; varying vec4 vBox;
        void main() {
          float s = .003 + uDeep * .9;
          vec2 c = vec2(iA.x + uDeep * .62, iA.w + iA.z * .5 - uDeep * .3), h = vec2(iA.y * .5, iA.z * .5);
          vP = position.xy * 2. * (h + s * 2.2); vBox = vec4(h, s, iA.z);
          vec2 p = c + vP;
          p = clamp(p, vec2(${PAD.x}, ${(PAD.y - PAD.h).toFixed(5)}), vec2(${-PAD.x}, ${PAD.y}));
          vP = p - c;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, .00016, 1.);
        }`,
      fragmentShader: `uniform float uDeep; varying vec2 vP; varying vec4 vBox;
        float soft(float x, float h, float s) { return smoothstep(-h - s, -h + s, x) * (1. - smoothstep(h - s, h + s, x)); }
        void main() { float a = soft(vP.x, vBox.x, vBox.z) * soft(vP.y, vBox.y, vBox.z) * .34 * smoothstep(0., .006, uDeep) * smoothstep(0., .006, vBox.w); gl_FragColor = vec4(0., 0., 0., a); }`,
      transparent: true, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor,
    });
    this.shade = new T.InstancedMesh(flat, dusk, MAX);
    this.shade.instanceMatrix = this.mesh.instanceMatrix;
    this.mesh.frustumCulled = this.shade.frustumCulled = false;
    this.shade.renderOrder = 2;
    this.mesh.renderOrder = 3;
    this.group.add(this.shade, this.mesh);
  }
  /** 앱이 알려 준 막대들 */
  set(bars) {
    this.list.forEach((b, i) => {
      const d = bars[i];
      b.v = d && !d.none ? d.v : null;
      b.h.to = d ? d.h * PX : 0;
      if (!d) return;
      b.x = PAD.x + d.x * PX;
      b.w = d.w * PX;
      b.base = PAD.y - d.base * PX;
      b.on = d.on ? 1 : 0;
    });
  }
  /** on: 화면 밖으로 부풀지. 움직이는 동안 true */
  step(dt, on) {
    this.deep.to = on ? DEEP : 0;
    this.deep.step(dt);
    this.uDeep.value = Math.max(0, this.deep.v);
    let busy = !this.deep.still;
    this.list.forEach((b, i) => {
      b.h.step(dt);
      if (!b.h.still) busy = true;
      const lit = this.iB.getX(i) + (b.on - this.iB.getX(i)) * Math.min(1, dt * 12);
      if (Math.abs(lit - this.iB.getX(i)) > 0.002) busy = true;
      const h = Math.max(0, b.h.v);
      this.iA.setXYZW(i, b.x, h > 0.0002 ? b.w : 0, h, b.base);
      this.iB.setXY(i, lit, i);
    });
    this.iA.needsUpdate = this.iB.needsUpdate = true;
    this.group.visible = this.uDeep.value > 0.0002;
    return busy && this.group.visible;
  }
  /** 가장 높이 솟은 막대가 화면 윗변 위로 나간 길이 (미터) */
  get over() { return Math.max(0, ...this.list.map((b) => b.base + b.h.v - PAD.y)); }
}
