/* =====================================================================
   속까지 열리는 Mac Pro. mac-pro.html과 mac-pro-wind.html이 함께 씁니다.

     const pro = await new MacPro().load();
     stage.scene.add(pro.root);             원점은 바닥에 닿은 한가운데, 앞은 +z, 프로세서와 그래픽은 +x, 메모리는 -x. 단위는 미터
     pro.lift(.3);                          케이스를 그만큼 들어 올립니다 (m)
     pro.part.cooler                        부품마다의 T.Group. 자리를 옮기거나 돌립니다
     pro.bare('cooler', 1);                 떼어 낸 정도. 둘레의 부품이 드리우던 그늘이 걷힙니다
     pro.spin(40);                          팬 세 개와 블로어를 그만큼 돌립니다 (도)
     pro.slide(1);                          메모리 열두 개가 하나씩 빠져나온 정도
     pro.xdr                                Pro Display XDR (js/family.js의 기기)

   색은 그림 한 장(parts.webp)에, 거칠기와 금속과 그늘은 꼭짓점(_mat)에 있습니다. 모델을 다듬은 과정은 tools/macpro/에 있습니다.
   ===================================================================== */
import { T, RAD, clamp, lerp, smooth, glb, picture, texture, unpack } from './stage.js';
import { Family } from './family.js';

export const SIZE = { w: 0.2205, h: 0.5289, d: 0.4501 };
export const FANS = [[0.0265, 0.1175], [0.0265, 0.252], [0.0265, 0.3865]];   // 앞쪽 팬 세 개의 한가운데 (x, y)

/** 부품 하나의 재질. 셰이더는 모두가 나눠 씁니다 */
function skin(map, u) {
  const m = new T.MeshStandardMaterial({ map, dithering: true, side: T.DoubleSide });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 _mat; attribute float slot; uniform float uSlide; varying vec4 vMat; varying float vOut;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vMat = _mat; vOut = 0.;
        if (slot > 0.) { float t = clamp(uSlide * 2.2 - (slot - 1.) * .2, 0., 1.); vOut = t * t * (3. - 2. * t); transformed.x -= vOut * .055; }`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec4 vMat; varying float vOut; uniform float uBare, uDim;')
      .replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb = mix(diffuseColor.rgb * 1.9 + .012, diffuseColor.rgb, clamp(max(vMat.y, dot(diffuseColor.rgb, vec3(1.2))), 0., 1.));   // 검은 부품끼리 갈라져 보일 만큼만 밝힙니다')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(vMat.x * .8, .12, 1.);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vMat.y;')
      .replace('#include <aomap_fragment>', `{ float o = mix(vMat.z, vMat.w, max(uBare, vOut)) * uDim;
        reflectedLight.indirectDiffuse *= o; reflectedLight.indirectSpecular *= o * mix(.25, 1., o); reflectedLight.directDiffuse *= mix(.35, 1., o); reflectedLight.directSpecular *= mix(.2, 1., o); }`);
  };
  m.customProgramCacheKey = () => 'macpro';
  return m;
}

export class MacPro {
  constructor() {
    this.root = new T.Group();
    this.part = {};
    this.dim = { value: 1 };                               // 속까지 드는 빛. 케이스가 덮으면 줄어듭니다
  }
  async load() {
    const kin = this.kin = new Family();
    const [file, img] = await Promise.all([glb('assets/macpro/parts.glb'), picture('assets/macpro/parts.webp'), kin.load('studio', 'assets/macpro')]);
    const map = texture(img);
    // 단색 부품은 여러 꼭짓점의 UV가 한 점에 모입니다. WebKit에서 이방성 필터가 검은 줄을 남기는 것을 막습니다.
    map.anisotropy = 1;
    file.scene.updateMatrixWorld(true);
    const list = [];
    file.scene.traverse((o) => { if (o.isMesh) list.push(o); });
    for (const o of list) {
      const name = o.name, g = unpack(o), u = { uBare: { value: 0 }, uSlide: { value: 0 }, uDim: this.dim };
      g.computeBoundingBox();
      const c = g.boundingBox.getCenter(new T.Vector3());
      const n = g.attributes.position.count;
      const slot = new Float32Array(n);
      if (name.startsWith('dimm')) slots(g, slot, name.endsWith('b') ? 6 : 0);
      g.setAttribute('slot', new T.BufferAttribute(slot, 1));
      const turns = /^(fan\d|blower)$/.test(name);
      if (turns) g.translate(-c.x, -c.y, -c.z);
      const mesh = new T.Mesh(g, skin(map, u));
      if (name === 'frame') mesh.material.color.setRGB(.74, .72, .73);   // 위아래의 판이 흰 방에서 하얗게 날아가지 않게
      mesh.name = name;
      const part = this.part[name] = new T.Group();
      if (turns) { mesh.position.copy(c); part.wheel = mesh; }
      part.add(mesh);
      Object.assign(part, { u, mid: c, box: g.boundingBox });
      this.root.add(part);
    }
    this.case = kin.of.pro;
    this.xdr = kin.of.pdx;
    this.xdr.root.removeFromParent();
    this.root.add(this.case.root);
    return this;
  }
  lift(y) { this.case.root.position.y = y; this.case.root.visible = y < 1.2; this.dim.value = lerp(.55, 1, smooth(y / .42)); }
  bare(name, v) { this.part[name].u.uBare.value = clamp(v); }
  slide(v) { for (const n of ['dimm-a', 'dimm-b']) this.part[n].u.uSlide.value = v; }
  spin(deg) {
    for (let i = 0; i < 3; i++) this.part[`fan${i}`].wheel.rotation.z = -deg * RAD * (1 + i * .03);
    this.part.blower.wheel.rotation.x = deg * RAD * .8;
  }
}

/** 메모리 여섯 개가 한 덩어리로 묶여 있습니다. 위에서부터 몇 번째 것인지 꼭짓점에 적습니다 */
function slots(g, out, from) {
  const p = g.attributes.position, { min, max } = g.boundingBox;
  for (let i = 0; i < p.count; i++) out[i] = 1 + from * .5 + Math.round((max.y - p.getY(i)) / (max.y - min.y) * 5);
}
