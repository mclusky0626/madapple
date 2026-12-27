/* =====================================================================
   화면에서 걸어 나오는 영상 일곱 컷 (macbook-air.html).

     const frames = await loadFrames();
     scene.add(frames.root);
     frames.lay(quad, spots, out, glow); quad  맥북 화면의 [왼쪽 위 모서리, 오른쪽으로, 아래로]. spots는 컷마다 다 나왔을 때의 같은 것
                                        out   0 화면 속에 겹쳐 있음 – 1 다 펼쳐짐. glow는 진하기
     frames.done.value = 3.4            앞에서부터 몇 컷을 다듬었는지. 아직 손대지 않은 컷은 거친 화소로 보입니다

   컷은 모두 assets/mba/launch.webp 한 장에 나란히 들어 있습니다(tools/mba/pictures.py).
   ===================================================================== */
import { T, picture, texture, clamp, lerp, smoother } from './stage.js';

export const CUTS = 7;
export const SHAPE = 560 / 966;                            // 한 컷의 가로 / 세로
export const WINDOW = [.311, .689];                        // 첫 컷이 화면 속 영상에서 차지하는 가로 자리

const VERT = `
  attribute vec3 aO, aU, aV; attribute vec2 aCut;
  varying vec2 vP; varying float vCut, vMix; uniform float uFlip;
  void main() {
    vP = uv; vCut = aCut.x; vMix = aCut.y;
    vec3 p = aO + aU * uv.x + aV * mix(uv.y, 2.03 - uv.y, uFlip);
    gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
  }`;
const FRAG = `
  uniform sampler2D uMap; uniform float uDone, uShow, uFlip, uRound;
  varying vec2 vP; varying float vCut, vMix;
  vec3 cut(float i, vec2 p) { return texture2D(uMap, vec2((i + clamp(p.x, .002, .998)) / ${CUTS}., p.y)).rgb; }
  vec3 both(vec2 p) { return mix(cut(0., p), cut(vCut, p), vMix); }
  void main() {
    vec2 size = vec2(${SHAPE.toFixed(4)}, 1.), q = abs(vP - .5) * size - size * .5 + uRound;
    float edge = length(max(q, 0.)) + min(max(q.x, q.y), 0.) - uRound, w = fwidth(edge);
    float a = 1. - smoothstep(-w, w * .3, edge);
    // 거친 화소: 여섯 자리를 고르게 섞어 한 칸의 빛깔로 씁니다
    vec2 n = vec2(18., 31.), c = (floor(vP * n) + .5) / n, d = .27 / n;
    vec3 rough = (both(c + d * vec2(-1., -1.)) + both(c + d * vec2(1., -1.)) + both(c + d * vec2(-1., 1.)) + both(c + d) + both(c) * 2.) / 6.;
    rough = mix(vec3(dot(rough, vec3(.3, .59, .11))), rough, .5) * .5;
    float at = uDone - vCut - vP.x;                       // 다듬는 자리가 왼쪽에서 오른쪽으로 지나갑니다
    vec3 pic = mix(rough, both(vP), smoothstep(-.004, .004, at));
    float near = exp(-abs(at) * 34.) * step(.001, uDone - vCut) * step(uDone - vCut, 1.);
    pic += vec3(.42, .95, .92) * near * .85;
    if (uFlip > .5) { pic *= .3; a *= pow(clamp((vP.y - .68) / .32, 0., 1.), 1.7) * .55; }
    gl_FragColor = vec4(pic, 1.) * a * uShow;
  }`;

export async function loadFrames() {
  const map = texture(await picture('assets/mba/launch.webp'), false);
  const g = new T.InstancedBufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], 3));
  g.setAttribute('uv', new T.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 1, 1], 2));
  g.setIndex([0, 2, 1, 1, 2, 3]);
  g.instanceCount = CUTS;
  const own = Object.fromEntries([['aO', 3], ['aU', 3], ['aV', 3], ['aCut', 2]].map(([k, n]) => {
    const a = new T.InstancedBufferAttribute(new Float32Array(CUTS * n), n);
    a.setUsage(T.DynamicDrawUsage);
    g.setAttribute(k, a);
    return [k, a];
  }));
  const done = { value: 0 }, show = { value: 0 }, round = { value: .02 }, gleam = { value: 0 };
  const root = new T.Group();
  for (const flip of [1, 0]) {
    const m = new T.ShaderMaterial({
      uniforms: { uMap: { value: map }, uDone: done, uShow: flip ? gleam : show, uRound: round, uFlip: { value: flip } },
      vertexShader: VERT, fragmentShader: FRAG, side: T.DoubleSide, transparent: true, premultipliedAlpha: true, depthTest: false, depthWrite: false,
    });
    const mesh = new T.Mesh(g, m);
    mesh.frustumCulled = false;
    mesh.renderOrder = 11 - flip;
    root.add(mesh);
  }
  const v = new T.Vector3();
  return {
    root, done, map,
    lay([o, u, d], spots, out, glow) {
      const mix = smoother(clamp((out - .08) / .6));
      round.value = lerp(.001, .03, out);
      show.value = glow;
      gleam.value = smoother(clamp((out - .7) / .3)) * glow;
      const t = smoother(out);
      spots.forEach(([a, b, c], i) => {
        v.copy(o).addScaledVector(u, WINDOW[0]).lerp(a, t).toArray(own.aO.array, i * 3);
        v.copy(u).multiplyScalar(WINDOW[1] - WINDOW[0]).lerp(b, t).toArray(own.aU.array, i * 3);
        v.copy(d).lerp(c, t).toArray(own.aV.array, i * 3);
        own.aCut.array.set([i, mix], i * 2);
      });
      for (const a of Object.values(own)) a.needsUpdate = true;
    },
  };
}
