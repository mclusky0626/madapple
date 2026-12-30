/* 외관용 모델에는 칩이 없다. 제품 사진의 회로를 프레임의 곡률에 맞추고,
   두 칩이 놓인 자리를 각도와 초점에 따라 다르게 비춘다. */
import { T, picture, texture, smooth } from './stage.js';

export async function board() {
  const map = texture(await picture('assets/vision/chips.jpg'), false);
  const geo = new T.PlaneGeometry(.156, .0775, 128, 64);
  const { position, uv } = geo.attributes;
  for (let i = 0; i < position.count; ++i) {
    const u = uv.getX(i) - .5, v = uv.getY(i);
    const x = position.getX(i), y = position.getY(i);
    const lid = smooth((.057 - Math.abs(Math.abs(u) - .11)) * 100)
              * smooth((.079 - Math.abs(v - .735 + (Math.abs(u) - .11) * .38)) * 80);
    position.setXYZ(i, x, y, .122 - .118 * u * u - 2.1 * y * y + .001 * lid);
  }
  const focus = { value: 0 };
  const face = new T.ShaderMaterial({
    uniforms: { chips: { value: map }, focus },
    vertexShader: `
      varying vec2 coord;
      void main() {
        coord = vec2(uv.x, 1.-uv.y);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }`,
    fragmentShader: `
      uniform sampler2D chips;
      uniform float focus;
      varying vec2 coord;
      void main() {
        vec2 p = (coord - vec2(.5,.26))*vec2(1.,.5);
        float d = length((coord - vec2(.5,.55))*vec2(2.05,1.86));
        if (d > 1.) discard;
        vec3 c = texture2D(chips, coord).rgb;
        // 빛이 기판을 가로지를 때 도선의 색과 두 칩의 각인만 살아난다.
        float side = smoothstep(-.064, .064, p.x);
        float lit = mix(1.-side, side, focus);
        float edge = length(vec2(abs(p.x)-.11, p.y));
        float light = exp(-140.*edge*edge) * lit;
        float sweep = exp(-pow(abs(p.x-.32*(focus-.5)-.35*p.y)*19., 2.));
        c *= .68 + .43*lit + sweep*.62;
        c += mix(vec3(.06,.83,.89),vec3(.31,.29,1.),side)*light*.117;
        gl_FragColor = vec4(c*(1.-smoothstep(.92,1.,d)),1.);
      }`
  });
  const mesh = new T.Mesh(geo, face);
  return { mesh, focus };
}
