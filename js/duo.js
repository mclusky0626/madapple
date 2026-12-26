/* =====================================================================
   iPhone Duo. 접힌 정도 하나로 양쪽 반과 등뼈, 휘는 화면이 함께 움직입니다.

     const duo = await loadDuo(1);
     stage.scene.add(duo.root);
     duo.set(0, matrix);                 자리 (T.Matrix4). 원점은 경첩 축의 한가운데입니다
     duo.fold(0, 0.5);                   0 펼침 – 0.5 직각 – 1 닫힘
     duo.night(0, 1);                    0 Star White – 1 Night Sky
     duo.inner(texture); duo.outer(texture);      화면 그림. null이면 꺼진 화면
     duo.crop([x, y, w, h]);             안쪽 화면에 그림의 어느 네모를 채울지 (0 – 1, 왼쪽 위에서). 바깥 화면에는 그 오른쪽 절반이 같은 크기로 이어집니다
     duo.light(1, 0);                    안쪽과 바깥쪽 화면의 밝기
     duo.glare(1);                       화면 유리에 비치는 방의 진하기. 비스듬히 볼 때 사진이 하얗게 묻히면 줄입니다
     duo.commit();
     duo.half(fold, side, out);          한쪽 반의 자리 (side: 1 카메라 쪽, -1 바깥 화면 쪽). 화면 위에 무엇을 세울 때 씁니다

   펼치면 화면이 +z를 보고, 접으면 양쪽 반이 +z 쪽으로 똑같이 일어나 맞닿습니다. 단위는 미터.
   화면은 길이가 늘지 않은 채 휘므로, 중간 자세는 미리 셈한 표(assets/duo/fold.json)에서 읽습니다.
   ===================================================================== */
import { T, clamp, glb, asset, unpack } from './stage.js';

/** 펼친 화면과 바깥 화면의 크기 */
export const INNER = { w: 0.15799, h: 0.11103, z: -0.000261 };
export const OUTER = { w: 0.07739, h: 0.11251, z: -0.0055, edge: 0.00234 };

/* aDuo: 접힌 정도, 색. duoKind: 0 카메라 쪽 반, 1 바깥 화면 쪽 반, 2 등뼈, 3 휘는 것 */
const HEAD = /* glsl */`
attribute vec2 aDuo;
uniform highp sampler2D uFold;
uniform vec4 uBend;      // 휘는 데까지의 길이, 화면의 깊이, 표의 칸 수(길이, 각도)
vec2 duoTurn(vec2 p, float a) { float c = cos(a), s = sin(a); return vec2(c * p.x - s * p.y, s * p.x + c * p.y); }
vec4 duoRead(float s, float t) {
  vec2 at = vec2(s * uBend.z, t * uBend.w), i = min(floor(at), uBend.zw - 1.0), f = at - i;
  ivec2 k = ivec2(i);
  return mix(mix(texelFetch(uFold, k, 0), texelFetch(uFold, k + ivec2(1, 0), 0), f.x), mix(texelFetch(uFold, k + ivec2(0, 1), 0), texelFetch(uFold, k + ivec2(1, 1), 0), f.x), f.y);
}
void duoFold(inout vec3 p, inout vec3 n, float kind) {
  float a = aDuo.x * 1.5707963;
  float side = kind > 2.5 ? (p.x < 0.0 ? -1.0 : 1.0) : kind > 0.5 ? -1.0 : 1.0;
  if (kind > 1.5 && kind < 2.5) { p.z += duoRead(0.0, aDuo.x).w; return; }
  float s = abs(p.x);
  if (kind > 2.5 && s < uBend.x) {
    vec4 c = duoRead(s / uBend.x, aDuo.x);
    float turn = c.z * side, up = p.z - uBend.y;
    p.xz = vec2(c.x * side, c.y) + up * vec2(-sin(turn), cos(turn));
    n.xz = duoTurn(n.xz, turn);
    return;
  }
  p.xz = duoTurn(p.xz, a * side);
  n.xz = duoTurn(n.xz, a * side);
}
`;

let table = null;
async function bend() {
  const d = await (await fetch(asset('assets/duo/fold.json'))).json();
  const [w, h] = [d.steps + 1, d.angles + 1];
  const f = new Float32Array(w * h * 4);
  for (let i = 0; i < w * h; i++) f.set([d.curve[i * 3] * 1e-7, d.curve[i * 3 + 1] * 1e-7, d.curve[i * 3 + 2] * 1e-4, d.spine[Math.floor(i / w)] * 1e-7], i * 4);
  const map = new T.DataTexture(f, w, h, T.RGBAFormat, T.FloatType);
  map.needsUpdate = true;
  return { uFold: { value: map }, uBend: { value: new T.Vector4(d.half, d.n, d.steps, d.angles) } };
}

/** 재질에 접는 셈을 끼웁니다. more(shader)로 더 고칠 수 있습니다 */
function folding(m, uniforms, key, more) {
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\n${HEAD}\nattribute vec4 _part; attribute vec2 _coat; attribute vec3 _night;\nvarying vec4 vPart; varying float vCoat; varying vec3 vPaint;`)
      .replace('#include <beginnormal_vertex>', `vec3 duoAt = position, objectNormal = normal;
        duoFold(duoAt, objectNormal, floor(_part.w * 4.0 + 0.5));
        vPart = _part; vCoat = mix(_coat.x, _coat.y, aDuo.y); vPaint = mix(color, _night, aDuo.y);`)
      .replace('#include <begin_vertex>', 'vec3 transformed = duoAt;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec4 vPart; varying float vCoat; varying vec3 vPaint;');
    more(s);
  };
  m.customProgramCacheKey = () => `duo-${key}`;
  return m;
}
const paint = (shade) => (s) => {
  s.fragmentShader = s.fragmentShader
    .replace('#include <color_fragment>', `diffuseColor.rgb = vPaint; float duoShade = ${shade};`)
    .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vPart.x;')
    .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vPart.y;')
    .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.clearcoat = vCoat;')
    .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse *= duoShade; reflectedLight.indirectSpecular *= mix(1.0, duoShade, 0.85); reflectedLight.directDiffuse *= mix(1.0, duoShade, 0.5); reflectedLight.directSpecular *= mix(1.0, duoShade, 0.7);');
};

export async function loadDuo(count = 1) {
  const [file, uniforms] = await Promise.all([glb('assets/duo/duo.glb'), table || (table = bend())]);
  const root = new T.Group();
  const state = new T.InstancedBufferAttribute(new Float32Array(count * 2), 2);
  state.setUsage(T.DynamicDrawUsage);
  const part = {};
  const add = (name, material, order = 0) => {
    const from = file.scene.getObjectByName(name);
    const g = unpack(from);
    g.setAttribute('aDuo', state);
    const m = new T.InstancedMesh(g, material(from.material), count);
    m.instanceMatrix.setUsage(T.DynamicDrawUsage);
    m.frustumCulled = false;             // 접으면 도형의 테두리가 달라집니다. 가릴 것은 페이지가 정합니다
    m.renderOrder = order;
    part[name] = m;
    root.add(m);
    return m;
  };
  const solid = (more = {}) => new T.MeshPhysicalMaterial({ vertexColors: true, clearcoat: 1, clearcoatRoughness: 0.05, ...more });
  add('body', () => folding(solid(), uniforms, 'body', paint('vPart.z')));
  add('back', (m) => {
    const map = m.aoMap;
    map.anisotropy = 8;
    return folding(solid({ map }), uniforms, 'back', (s) => {
      s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', '');
      paint('texture2D(map, vMapUv).r')(s);
    });
  });
  const glow = (name) => {
    const none = new T.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
    none.needsUpdate = true;
    const u = { uShow: { value: none }, uLit: { value: 1 }, uGlare: { value: 1 }, uCrop: { value: new T.Vector4(0, 0, 1, 1) } };
    // 화면의 그림은 방의 밝기에 맞춰 다듬지 않고 본디 색 그대로 내보냅니다. 그 위에 유리의 반사만 얹습니다
    const mesh = add(name, () => folding(solid({ map: none, roughness: 0.5 }), { ...uniforms, ...u }, 'glow', (s) => {
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform sampler2D uShow; uniform float uLit, uGlare; uniform vec4 uCrop;')
        .replace('#include <map_fragment>', '').replace('#include <color_fragment>', 'diffuseColor.rgb = vec3(0.0);')
        .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.clearcoat = 0.25;')
        .replace('#include <colorspace_fragment>', `#include <colorspace_fragment>
          vec3 seen = sRGBTransferOETF(texture2D(uShow, uCrop.xy + vMapUv * uCrop.zw)).rgb * uLit;
          gl_FragColor.rgb = 1.0 - (1.0 - clamp(gl_FragColor.rgb * uGlare, 0.0, 1.0)) * (1.0 - seen);`);
    }));
    mesh.userData.show = (t) => { u.uShow.value = t || none; };
    mesh.userData.lit = u.uLit;
    mesh.userData.glare = u.uGlare;
    mesh.userData.crop = u.uCrop.value;
    return mesh;
  };
  glow('inner');
  glow('outer');
  add('lens', () => folding(solid({ transparent: true, opacity: 0.16, depthWrite: false }), uniforms, 'body', paint('1.0')), 2);

  const all = Object.values(part);
  return {
    root, part, count, uniforms,
    set(i, matrix) { for (const m of all) m.setMatrixAt(i, matrix); },
    fold(i, v) { state.array[i * 2] = clamp(v); },
    night(i, v) { state.array[i * 2 + 1] = clamp(v); },
    inner(t) { part.inner.userData.show(t); },
    outer(t) { part.outer.userData.show(t); },
    crop([x, y, w, h]) {
      part.inner.userData.crop.set(x, y, w, h);
      // 바깥 화면의 왼쪽 끝은 경첩에서 2.34mm 떨어져 있습니다
      const k = w / INNER.w;
      const tall = (OUTER.h / INNER.h) * h;
      part.outer.userData.crop.set(x + w / 2 + OUTER.edge * k, y - (tall - h) / 2, OUTER.w * k, tall);
    },
    light(inner, outer = inner) { part.inner.userData.lit.value = inner; part.outer.userData.lit.value = outer; },
    glare(v) { part.inner.userData.glare.value = part.outer.userData.glare.value = v; },
    commit() { state.needsUpdate = true; for (const m of all) m.instanceMatrix.needsUpdate = true; },
    half(v, side = 1, out = new T.Matrix4()) { return out.makeRotationY(-clamp(v) * Math.PI / 2 * side); },
  };
}
