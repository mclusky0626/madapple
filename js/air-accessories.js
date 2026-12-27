/* 첫 페이지의 13인치 Air에서 자판과 펜슬만 꺼냅니다. 키마다 새긴 글자와 펜슬의 각인도 도형입니다. */
import { T, glb, unpack, asset, RAD, smooth, span } from './stage.js';
import { LIGHT } from './pods.js';
import { SCREEN } from './air-body.js';

const vertex = /* glsl */`
  in vec3 _mat;
  uniform vec4 uPaint[PAINTS];
  uniform float uApart;
  flat out vec4 vPaint;
  centroid out vec3 vW, vN;
  out float vAo;
  void main() {
    vec4 w = modelMatrix * vec4(position, 1.);
    vW = w.xyz;
    vN = mat3(modelMatrix) * normal;
    int row = int(_mat.x * 255. + .5);
    vPaint = uPaint[row];
    // 유리 트랙패드와 손목 받침에 비치는 빛의 차이.
    vPaint.rgb *= row == 25 ? .84 : (row == 24 ? .94 : 1.);
    vAo = mix(_mat.y, _mat.z, uApart);
    gl_Position = projectionMatrix * viewMatrix * w;
  }`;

const fragment = /* glsl */`
  flat in vec4 vPaint;
  centroid in vec3 vW, vN;
  in float vAo;
  out vec4 color;
  ${LIGHT}
  void main() {
    vec3 N = normalize(vN) * (gl_FrontFacing ? 1. : -1.);
    vec3 V = normalize(cameraPosition - vW);
    float metal = vPaint.a;
    float rim = pow(1. - max(0., dot(N, V)), 4.);
    vec3 light = .59 * bath(N) + vec3(.15, .165, .19);
    light *= .91 - .075 * tanh(vW.x * .14);
    vec3 shine = studio(reflect(-V, N), mix(.66, .36, metal));
    vec3 matte = vPaint.rgb * light + (.022 + .06 * rim) * shine;
    vec3 c = mix(matte, vPaint.rgb * shine, metal);
    color = vec4(film(c * pow(max(.04, vAo), 1.5)), 1.);
  }`;

// 바닥과 맞닿은 테두리에서 멀어질수록 부드럽게 번지는 그림자.
function shadow() {
  const shade = new T.Mesh(new T.PlaneGeometry(52, 48), new T.ShaderMaterial({
    transparent: true, depthWrite: false,
    vertexShader: `varying vec2 p;
      void main() { p = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
    fragmentShader: `varying vec2 p;
      void main() {
        vec2 q = abs(p) - vec2(13.05, 10.55);
        float d = max(0., length(max(q, 0.)) - 1.);
        gl_FragColor = vec4(.07, .16, .27, .25 * exp(-d * 2.) + .12 * exp(-d * .46));
      }`,
  }));
  shade.rotation.x = -Math.PI / 2;
  shade.position.set(0, -.04, 3.6);
  return shade;
}

export async function loadAccessories() {
  const [file, { ipadair: book }] = await Promise.all([
    glb('assets/home/ipad.glb'), fetch(asset('assets/home/family.json')).then(r => r.json()),
  ]);
  const paint = book.mats.map(([r, g, b, , metal]) => new T.Vector4(r, g, b, metal));
  const meshes = {};
  file.scene.traverse(m => {
    if (!m.isMesh) return;
    const [name, key] = (m.userData.name || m.name).split('/');
    if (name !== 'ipadair' || (key !== 'kit' && key !== 'pencil')) return;
    const g = unpack(m);
    g.setDrawRange(0, book.nodes[key].far[0]);
    meshes[key] = g.scale(100, 100, 100);
  });

  // 자판을 바닥에 놓은 모델(m)의 유리 중심을 Air(cm)의 유리 중심에 맞춥니다.
  const { o, w, h, v } = book.face;
  const tilt = Math.atan2(v[2], -v[1]);
  const offset = new T.Vector3(o[0] + w / 2, o[1] + h * v[1] / 2, o[2] + h * v[2] / 2)
    .multiplyScalar(-100).applyAxisAngle(new T.Vector3(1, 0, 0), tilt);
  offset.z += SCREEN.z;
  const deck = new T.Group();
  deck.rotation.x = tilt;
  deck.add(shadow());
  const barrel = meshes.pencil.rotateX(tilt).translate(...offset);
  barrel.computeBoundingBox();
  const magnet = barrel.boundingBox.getCenter(new T.Vector3());
  barrel.translate(-magnet.x, -magnet.y, -magnet.z).rotateY(Math.PI);
  const pivot = new T.Vector3();

  return function mount({ pads, rig, u }) {
    const model = pads[0].root;
    function part(g) {
      const skin = new T.ShaderMaterial({
        glslVersion: '300 es', vertexShader: vertex, fragmentShader: fragment, side: T.DoubleSide,
        defines: { PAINTS: paint.length },
        uniforms: { ...rig.uniforms, uPaint: { value: paint }, uApart: { value: 0 } },
      });
      return new T.Mesh(g, skin);
    }
    const keyboard = part(meshes.kit), pencil = part(barrel);
    deck.add(keyboard);
    model.add(deck, pencil);
    return function poseAccessories(s, pose) {
      deck.visible = s > 7.8 && s < 12;
      pencil.visible = s > 9.18 && s < 12;
      u.uPencil.value = 0;
      if (!deck.visible) return;
      // 자판을 기준으로 좌우로 돌고, 펜슬 가까이 다가갈 때는 상단 모서리를 중심으로 잡습니다.
      model.rotation.set(pose.pitch * RAD + tilt, pose.yaw * RAD, 0, 'XYZ');
      model.rotateX(-tilt);
      pivot.set(0, -5.57, 7.44).multiplyScalar(pose.desk).lerp(magnet, pose.pen);
      model.position.copy(pivot).applyQuaternion(model.quaternion).negate();

      const exit = smooth(span(s, 11.48, 12));
      const down = 1 - smooth(span(s, 7.8, 8.46)) + exit;
      deck.position.copy(offset);
      // 카메라가 케이스 구멍에 다다르기 전에 높이가 먼저 맞도록 합니다.
      deck.position.y -= 88 * down * down;
      deck.position.z -= 18 * down;
      keyboard.material.uniforms.uApart.value = smooth(down * 12);

      // 공중에서 납작한 면을 돌려 각인을 비춘 뒤 자석 쪽으로 붙입니다.
      const fly = 1 - smooth(span(s, 9.18, 9.84)) + exit;
      const snap = 1 - smooth(span(s, 9.87, 10.15)) + exit;
      const gap = 43 * fly * fly + 1.8 * snap;
      pencil.position.copy(magnet);
      pencil.position.y += gap;
      pencil.position.x -= fly * 8;
      pencil.position.z += fly * 3;
      pencil.rotation.x = -128 * RAD * (1 - smooth(span(s, 9.76, 10.1)));
      pencil.rotation.z = -fly * 15 * RAD;
      pencil.material.uniforms.uApart.value = smooth(gap);
      u.uPencil.value = Math.exp(-gap * 3);
    };
  };
}
