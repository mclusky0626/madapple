/* =====================================================================
   흰 방의 바닥. Duo의 두 쪽이 바닥에 드리운 그늘만 그리고, 나머지는 비워 두어 페이지의 종이가 비칩니다.

     const table = new Table(-0.0594);        바닥의 높이
     stage.scene.add(table.mesh);
     table.set(hinge, right, left, lift, k);  경첩의 자리(x, z), 두 쪽이 뻗은 방향(라디안), 바닥에서 뜬 높이, 그늘의 진하기

   그림자 지도 대신 식으로 셈합니다. 쪽마다 바닥에 닿은 네모를 흐린 결과를 곧바로 구하므로 얼룩이 없습니다.
   ===================================================================== */
import { T } from './stage.js';

const LONG = 0.0825;       // 경첩에서 끝까지
const THICK = 0.0052;

export class Table {
  constructor(y) {
    this.u = { uHinge: { value: new T.Vector2() }, uWay: { value: [new T.Vector2(1, 0), new T.Vector2(-1, 0)] }, uLift: { value: 0 }, uDark: { value: 1 } };
    this.mesh = new T.Mesh(new T.PlaneGeometry(1.6, 1.2), new T.ShaderMaterial({
      uniforms: this.u, transparent: true, depthWrite: false,
      vertexShader: 'varying vec2 vP; void main() { vec4 w = modelMatrix * vec4(position, 1.); vP = w.xz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `
        uniform vec2 uHinge, uWay[2]; uniform float uLift, uDark; varying vec2 vP;
        // 가우스로 흐린 띠: 한 점에서 a와 b 사이가 얼마나 덮였는지
        float erf(float x) { return x / sqrt(1. + x * x * 1.1); }
        float band(float x, float a, float b, float s) { return .5 * (erf((x - a) / s) - erf((x - b) / s)); }
        float slab(vec2 p, vec2 way, float wide, float s) {
          vec2 q = vec2(dot(p, way), dot(p, vec2(-way.y, way.x)));
          return band(q.x, 0., ${LONG}, s) * band(q.y, -wide, wide, s);
        }
        void main() {
          float a = 0.;
          for (int i = 0; i < 2; i++) {
            vec2 p = vP - uHinge;
            float near = slab(p, uWay[i], ${THICK}, .0022 + uLift * .9) * .5 / (1. + uLift * 90.);
            // 위에서 내려오는 빛을 막은 넓은 그늘. 기기의 키만큼 뒤로 번집니다
            float wide = slab(p, uWay[i], .012, .026 + uLift) * .34 + slab(p + vec2(0., .035), uWay[i], .03, .075) * .16;
            a = 1. - (1. - a) * (1. - near) * (1. - wide);
          }
          a *= uDark * (1. - smoothstep(.3, .58, length(vP - vec2(0., -.05))));
          a += (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) - .5) / 255. * step(.002, a);
          gl_FragColor = vec4(vec3(.10, .10, .125), a);
        }`,
    }));
    this.mesh.rotation.x = -Math.PI / 2;
    this.mesh.position.y = y;
    this.mesh.renderOrder = -2;
  }
  set([x, z], right, left, lift = 0, dark = 1) {
    this.u.uHinge.value.set(x, z);
    [right, left].forEach((a, i) => this.u.uWay.value[i].set(Math.cos(a), -Math.sin(a)));
    this.u.uLift.value = Math.max(0, lift);
    this.u.uDark.value = dark;
  }
}
