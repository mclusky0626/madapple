/* =====================================================================
   MacBook Neo가 바닥에 드리우는 그늘 (neo.html).

     const floor = sundial();
     floor.lay(dark, sun, plate)      dark 맞닿은 자리의 그늘 (0 – 1)
                                      sun  { x, y, z, k } 해가 있는 쪽과, 해가 만드는 그림자의 진하기
                                      plate 덮개의 네 모서리 (Device.plate)

   해의 그림자는 덮개의 네 모서리를 바닥에 비춘 사각형입니다. 물건에서 멀어질수록 가장자리가 번집니다.
   ===================================================================== */
import { T } from './stage.js';

export function sundial() {
  const u = { uDark: { value: 1 }, uSun: { value: 0 }, uQuad: { value: Array.from({ length: 4 }, () => new T.Vector2()) }, uLean: { value: new T.Vector2() } };
  const m = new T.ShaderMaterial({
    uniforms: u, transparent: true, depthWrite: false,
    vertexShader: 'varying vec2 vP; void main() { vP = vec2(position.x, -position.y); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `varying vec2 vP; uniform float uDark, uSun; uniform vec2 uQuad[4], uLean;
      float box(vec2 p, vec2 b, float r) { vec2 q = abs(p) - b; float d = length(max(q, 0.)) + min(max(q.x, q.y), 0.); return exp(-max(d + r, 0.) / r * 1.6); }
      float slab(vec2 p, vec2 b) { vec2 q = abs(p) - b; return length(max(q, 0.)) + min(max(q.x, q.y), 0.); }
      float quad(vec2 p) {
        float d = 1e3, s = 1.;
        for (int i = 0; i < 4; i++) {
          vec2 a = uQuad[i], b = i == 0 ? uQuad[3] : i == 1 ? uQuad[0] : i == 2 ? uQuad[1] : uQuad[2];
          vec2 e = b - a, w = p - a, c = w - e * clamp(dot(w, e) / max(dot(e, e), 1e-9), 0., 1.);
          d = min(d, dot(c, c));
          bvec3 k = bvec3(p.y >= a.y, p.y < b.y, e.x * w.y > e.y * w.x);
          if (all(k) || all(not(k))) s = -s;
        }
        return s * sqrt(d);
      }
      void main() {
        vec2 q = vP - vec2(0., .0346);
        float a = uDark * (.36 * box(q, vec2(.142, .1), .016) + .1 * box(q, vec2(.15, .11), .09));
        if (uSun > 0.) {
          float far = clamp(length(max(abs(q) - vec2(.148, .105), 0.)) / .5, 0., 1.), soft = mix(.0015, .02, far);
          float d = min(quad(vP), slab(q - uLean * .5, vec2(.148, .105) + abs(uLean) * .3));
          a = max(a, uSun * (1. - .55 * far) * smoothstep(soft, -soft, d));
        }
        gl_FragColor = vec4(.07, .065, .1, a);
      }`,
  });
  const mesh = new T.Mesh(new T.PlaneGeometry(4, 4), m);
  mesh.rotation.x = -Math.PI / 2;
  mesh.renderOrder = -2;
  mesh.lay = (dark, sun, plate) => {
    u.uDark.value = dark;
    u.uSun.value = sun.k;
    mesh.visible = dark > .001 || sun.k > .001;
    if (sun.k <= 0) return;
    const [lx, lz] = [sun.x / sun.y, sun.z / sun.y];
    plate.forEach((p, i) => u.uQuad.value[i].set(p.x - p.y * lx, p.z - p.y * lz));
    u.uLean.value.set(-lx * .0125, -lz * .0125);
  };
  return mesh;
}
