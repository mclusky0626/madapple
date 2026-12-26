/* =====================================================================
   흰 방의 바닥. Duo의 두 쪽이 바닥에 드리운 그늘만 그리고, 나머지는 비워 두어 페이지의 종이가 비칩니다.

     const table = new Table(-0.0594);        바닥의 높이
     stage.scene.add(table.mesh);
     table.set(hinge, right, left, lift, k);  경첩의 자리(x, z), 두 쪽이 뻗은 방향(라디안), 바닥에서 뜬 높이, 그늘의 진하기
     table.lay(z, lift, k, glow);             한쪽이 바닥에 누웠을 때: 뒤쪽 모서리의 자리, 뜬 높이, 그늘의 진하기, 앞쪽 화면이 바닥에 던지는 붉은빛

   그림자 지도 대신 식으로 셈합니다. 쪽마다 바닥에 닿은 네모를 흐린 결과를 곧바로 구하므로 얼룩이 없습니다.
   ===================================================================== */
import { T } from './stage.js';

const LONG = 0.0825;       // 경첩에서 끝까지
const THICK = 0.0052;

export class Table {
  constructor(y) {
    this.u = { uHinge: { value: new T.Vector2() }, uWay: { value: [new T.Vector2(1, 0), new T.Vector2(-1, 0)] }, uLift: { value: 0 }, uDark: { value: 1 }, uFlat: { value: 0 }, uGlow: { value: 0 } };
    this.mesh = new T.Mesh(new T.PlaneGeometry(1.6, 1.2), new T.ShaderMaterial({
      uniforms: this.u, transparent: true, depthWrite: false,
      vertexShader: 'varying vec2 vP; void main() { vec4 w = modelMatrix * vec4(position, 1.); vP = w.xz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `
        uniform vec2 uHinge, uWay[2]; uniform float uLift, uDark, uFlat, uGlow; varying vec2 vP;
        // 가우스로 흐린 띠: 한 점에서 a와 b 사이가 얼마나 덮였는지
        float erf(float x) { return x / sqrt(1. + x * x * 1.1); }
        float band(float x, float a, float b, float s) { return .5 * (erf((x - a) / s) - erf((x - b) / s)); }
        float slab(vec2 p, vec2 way, float wide, float s) {
          vec2 q = vec2(dot(p, way), dot(p, vec2(-way.y, way.x)));
          return band(q.x, 0., ${LONG}, s) * band(q.y, -wide, wide, s);
        }
        void main() {
          if (uFlat > .5) {
            vec2 p = vP - uHinge;
            float s = .0025 + uLift * .9;
            float a = 1. - (1. - slab(p, vec2(0., 1.), .0594, s) * .42) * (1. - slab(p, vec2(0., 1.), .062, .02 + uLift) * .3) * (1. - slab(p + vec2(0., .03), vec2(0., 1.), .05, .06) * .14);
            a *= uDark;
            // 붉은 시계의 빛은 화면 바로 앞이 가장 밝고, 앞으로 갈수록 넓게 옅어집니다
            float ahead = p.y - .083, wide = .03 + max(ahead, 0.) * .55;
            float glow = uGlow * step(0., ahead) * band(p.x, -.052, .052, wide) * (.5 * exp(-ahead / .035) + .16 * exp(-ahead / .12));
            float noise = (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) - .5) / 255.;
            float all = a + glow - a * glow + noise * step(.002, a + glow);
            gl_FragColor = vec4(mix(vec3(.10, .10, .125), vec3(1., .1, .05), glow / max(a + glow, 1e-4)), all);
            return;
          }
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
  lay(z, lift = 0, dark = 1, glow = 0) {
    this.u.uFlat.value = 1;
    this.u.uHinge.value.set(0, z);
    this.u.uLift.value = Math.max(0, lift);
    this.u.uDark.value = dark;
    this.u.uGlow.value = glow;
  }
  set([x, z], right, left, lift = 0, dark = 1) {
    this.u.uFlat.value = 0;
    this.u.uHinge.value.set(x, z);
    [right, left].forEach((a, i) => this.u.uWay.value[i].set(Math.cos(a), -Math.sin(a)));
    this.u.uLift.value = Math.max(0, lift);
    this.u.uDark.value = dark;
  }
}
