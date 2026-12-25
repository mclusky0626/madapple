/* =====================================================================
   새벽. 맥의 화면에서 번져 나온 빛이 둥글게 방을 채웁니다. 다 차면 종이가 됩니다.

     const dawn = new Dawn();
     stage.scene.add(dawn.mesh);
     dawn.set(cx, cy, r, stage);        무대에서의 한가운데와 반지름 (px). r이 0이면 그리지 않습니다
     dawn.pour(y, h, stage);            떠날 때: 높이 y의 틈에서 위아래로 h만큼 쏟아진 빛 (px)

   브라우저가 칠하는 그러데이션은 처음 나올 때 화면을 0.3초쯤 멈추게 하므로 3D에서 그립니다.
   ===================================================================== */
import { T } from './stage.js';

/* 한가운데의 종이에서 바깥의 밤까지: [자리, 색] */
const STOPS = [[0.58, '#f5f5f7'], [0.64, '#fff3e6'], [0.7, '#ffd2a1'], [0.76, '#ff9a6b'], [0.83, '#f2608f'], [0.9, '#663bb8'], [0.955, '#111947'], [1, '#000000']];
const GLOW = `
  uniform vec4 uStops[${STOPS.length}];
  vec3 glow(float k) {
    vec3 c = uStops[0].rgb;
    for (int i = 1; i < ${STOPS.length}; i++) c = mix(c, uStops[i].rgb, clamp((k - uStops[i - 1].w) / (uStops[i].w - uStops[i - 1].w), 0., 1.));
    return c + (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) - .5) / 255. * step(.002, c.b);
  }`;

export class Dawn {
  constructor() {
    this.u = { uAt: { value: new T.Vector3() }, uSize: { value: new T.Vector3(1, 1, 1) }, uPour: { value: new T.Vector2() }, uStops: { value: STOPS.map(([at, hex]) => new T.Vector4(...[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255), at)) } };
    const make = (order, body, over) => {
      const m = new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({
        uniforms: this.u, depthTest: false, depthWrite: false, transparent: over, blending: over ? T.CustomBlending : T.NoBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor,
        vertexShader: 'varying vec2 vP; uniform vec3 uSize; void main() { vP = vec2(position.x + 1., 1. - position.y) * .5 * uSize.xy; gl_Position = vec4(position.xy, 0., 1.); }',
        fragmentShader: `varying vec2 vP; uniform vec3 uAt; uniform vec2 uPour; ${GLOW} void main() { ${body} }`,
      }));
      m.frustumCulled = false;
      m.renderOrder = order;
      m.visible = false;
      return m;
    };
    this.mesh = new T.Group();
    this.room = make(-100, 'gl_FragColor = vec4(glow(distance(vP, uAt.xy) / uAt.z), 1.);', false);
    this.flood = make(100, 'vec3 c = glow(.382 + .618 * abs(vP.y - uPour.x) / uPour.y); gl_FragColor = vec4(c, min(1., max(c.r, max(c.g, c.b)) * 1.055));', true);
    this.mesh.add(this.room, this.flood);
  }
  set(x, y, r, stage) { this.room.visible = r > 0; this.u.uAt.value.set(x, y, r); this.u.uSize.value.set(stage.w, stage.h, 1); }
  pour(y, h, stage) { this.flood.visible = h > 0; this.u.uPour.value.set(y, h); this.u.uSize.value.set(stage.w, stage.h, 1); }
}
