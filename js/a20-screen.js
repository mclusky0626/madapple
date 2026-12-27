/* =====================================================================
   iPhone 18 Pro 성능 페이지에서 화면에 걸리는 그림.

     const u = (fleet.screens[0].material = await loadScreen(wall)).userData.u;
     u.uPic.value       0 잠금 화면, 1 게임, 2 오로라, 3 카메라, 4 바다. 사이의 값에서는 두 그림이 겹쳐 넘어갑니다
     u.uFrame.value     게임의 서른여섯 순간 가운데 몇 번째인지 (0 – 35)
     u.uZoom.value      카메라의 배율 (1 – 8)

   게임, 카메라, 바다는 iPhone을 가로로 눕혔을 때 바로 섭니다. 그림은 tools/a20/에서 만듭니다.
   ===================================================================== */
import { T, picture, texture } from './stage.js';

export const FRAMES = 36;
const AIM = [0.479, 0.775];                   // 8배에서 화면 한가운데에 오는 점 (tools/a20/pictures.py와 같습니다)

export async function loadScreen(wall) {
  const [game, aurora, zoom, sea] = await Promise.all(['game', 'aurora', 'zoom', 'sea'].map((n) => picture(`assets/a20/${n}.webp`)));
  const map = (img, small) => { const t = texture(img, false); if (small) { t.generateMipmaps = true; t.minFilter = T.LinearMipmapLinearFilter; } return { value: t }; };
  const u = {
    uWall: { value: wall }, uGame: map(game), uAurora: map(aurora, true), uCamera: map(zoom), uSea: map(sea, true),
    uShow: { value: 1 }, uPic: { value: 0 }, uFrame: { value: 0 }, uZoom: { value: 1 },
  };
  const m = new T.ShaderMaterial({
    uniforms: u, blending: T.NoBlending,
    vertexShader: 'varying vec2 vUv; varying vec3 vN, vW; void main() { vUv = uv; vN = mat3(modelMatrix) * normal; vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `uniform sampler2D uWall, uGame, uAurora, uCamera, uSea; uniform float uShow, uPic, uFrame, uZoom; varying vec2 vUv; varying vec3 vN, vW;
      const vec2 AIM = vec2(${AIM});
      vec2 middle(float z) { return .5 + (AIM - .5) * (1. - 1. / z) / .875; }
      vec3 camera(vec2 at) {
        vec2 p = middle(uZoom) + (at - .5) / uZoom;                             // 1배 사진에서의 자리
        float k = clamp(floor(log2(uZoom) + .001), 0., 3.), z = exp2(k);        // 그 배율을 다 담는 가장 또렷한 한 장
        vec2 q = clamp((p - middle(z)) * z + .5, vec2(.001, .003), vec2(.999, .997));
        return texture2D(uCamera, vec2(q.x, (q.y + k) / 4.)).rgb;
      }
      vec3 pic(float i) {
        vec2 at = vec2(vUv.y, 1. - vUv.x);
        if (i < .5) return texture2D(uWall, vUv).rgb;
        if (i < 1.5) { float n = floor(uFrame + .5); return texture2D(uGame, (vec2(mod(n, 6.), floor(n / 6.)) + clamp(at, .003, .997)) / 6.).rgb; }
        if (i < 2.5) return texture2D(uAurora, vUv).rgb;
        if (i < 3.5) return camera(at);
        return texture2D(uSea, at).rgb;
      }
      void main() {
        float i = floor(uPic), f = fract(uPic);
        vec3 c = pic(i);
        if (f > 0.) c = mix(c, pic(i + 1.), smoothstep(0., 1., f));
        vec3 N = normalize(vN), V = normalize(cameraPosition - vW), R = reflect(-V, N);
        c += vec3(.9, .95, 1.) * (smoothstep(.62, .9, dot(R, normalize(vec3(-.6, .62, .5)))) * .05 + pow(1. - max(dot(N, V), 0.), 5.) * .22);
        gl_FragColor = vec4(c, 1.) * uShow;
      }`,
  });
  m.userData = { u };
  return m;
}
