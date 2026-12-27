/* =====================================================================
   세 가지 작업. iPad의 화면 위에 얹는 한 장과, 그 둘레를 감아 도는 필름입니다.

     const tasks = await loadTasks();
     pad.add(tasks.glass);  root.add(tasks.film);
     tasks.set(t)    t = { film, image, sharp } 저마다의 진하기(0–1)와 { frame, head, tail, dream, wipe, zoom }

     film    동영상 변환. 필름이 iPad를 감고 지나가고, 화면에는 지금 지나는 프레임이 나옵니다
     dream   AI 이미지 생성. 0이면 잡음, 1이면 사진
     wipe    업스케일링. 이 자리의 왼쪽은 또렷하고 오른쪽은 아직 거칩니다

   화면에 나오는 것은 모두 실제 영상과 사진입니다(README의 출처).
   ===================================================================== */
import { T, picture, texture } from './stage.js';
import { PAD } from './tablet.js';

const GRID = [4, 5];                                  // assets/pro/film.webp에 붙인 프레임
const HELIX = { r: .168, turns: 1.5, rise: .122, h: .05, w: .0889, gap: .0045 };   // m
const LONG = HELIX.turns * Math.hypot(2 * Math.PI * HELIX.r, HELIX.rise);
const FRAMES = LONG / (HELIX.w + HELIX.gap);

const FILM = /* glsl */`
  uniform sampler2D uFilm;
  vec3 still(vec2 uv, float n) {
    n = mod(floor(n), ${GRID[0] * GRID[1]}.);
    vec2 g = vec2(${GRID.join('.,')}.), at = vec2(mod(n, g.x), floor(n / g.x));
    return texture2D(uFilm, (at + clamp(uv, .003, .997)) / g).rgb;
  }`;

export async function loadTasks() {
  const [film, image, sharp] = await Promise.all(['pro/film', 'home/lavender', 'imac/orange'].map((n) => picture(`assets/${n}.webp`)));
  const map = (img, mip = true) => {
    const t = texture(img, false);
    t.generateMipmaps = mip;
    t.minFilter = mip ? T.LinearMipmapLinearFilter : T.LinearFilter;
    return t;
  };
  const u = Object.fromEntries(['uA', 'uB', 'uC', 'uFrame', 'uDream', 'uWipe', 'uZoom', 'uHead', 'uTail'].map((k) => [k, { value: 0 }]));
  Object.assign(u, { uFilm: { value: map(film, false) }, uImage: { value: map(image) }, uSharp: { value: map(sharp) } });

  const glass = new T.Mesh(new T.PlaneGeometry(PAD.w, PAD.h), new T.ShaderMaterial({
    uniforms: u, transparent: true, depthWrite: false, premultipliedAlpha: true,
    vertexShader: 'varying vec2 vUv; void main() { vUv = vec2(uv.x, 1. - uv.y); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: /* glsl */`
      uniform sampler2D uImage, uSharp; uniform float uA, uB, uC, uFrame, uDream, uWipe, uZoom; varying vec2 vUv;
      ${FILM}
      vec3 hash(vec3 p) { p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }
      vec3 dream(vec2 uv) {
        float d = uDream, left = 1. - d;
        float beat = floor(d * 28.);                                   // 단계마다 잡음이 새로 섞입니다
        vec3 fine = hash(vec3(floor(uv * vec2(344., 258.)), beat));
        vec3 wide = hash(vec3(floor(uv * vec2(86., 64.5)), beat + 7.));
        vec3 n = mix(fine, wide, .35);
        vec2 at = uv + (fine.xy - .5) * .09 * left * left;            // 아직 자리를 찾지 못한 점들
        vec3 c = textureLod(uImage, clamp(at, .002, .998), 6.5 * pow(left, 1.4)).rgb;
        float k = smoothstep(.02, .92, d);
        return mix(n * vec3(.62, .55, .72), c, k) + (n - .5) * .5 * k * left;
      }
      vec3 upscale(vec2 uv) {
        vec2 span = vec2(.75, 1.) * uZoom;                              // 16:9 사진에서 4:3을 잘라 다가갑니다
        vec2 at = vec2(.70, .56) + (uv - .5) * span;
        vec3 fine = textureLod(uSharp, at, 0.).rgb;
        vec2 g = vec2(112., 84.);
        vec2 cell = (floor(uv * g) + .5) / g;
        vec3 rough = textureLod(uSharp, vec2(.70, .56) + (cell - .5) * span, 3.2).rgb;
        float x = uv.x - uWipe, px = fwidth(uv.x);
        vec3 c = mix(fine, rough, smoothstep(-px, px, x));
        float on = step(.001, uWipe) * step(uWipe, .999);
        return c + on * (vec3(1.) * smoothstep(px * 1.6, px * .4, abs(x)) + vec3(1., .86, .7) * .35 * exp(-abs(x) * 38.) * step(x, 0.));
      }
      void main() {
        vec2 a = vec2(${(PAD.w / PAD.h).toFixed(5)}, 1.), p = abs(vUv - .5) * a, q = p - a * .5 + .035;
        float r = length(max(q, 0.)) + min(max(q.x, q.y), 0.) - .035, px = fwidth(r);
        float inside = smoothstep(px * .5, -px * .5, r);
        vec3 c = vec3(0.);
        if (uA > 0.) c += still(vec2(.5 + (vUv.x - .5) * .75, vUv.y), uFrame) * uA;
        if (uB > 0.) c += dream(vUv) * uB;
        if (uC > 0.) c += upscale(vUv) * uC;
        gl_FragColor = vec4(c, clamp(uA + uB + uC, 0., 1.)) * inside;
      }`,
  }));
  glass.position.z = .0007;
  glass.renderOrder = 2;
  glass.frustumCulled = false;

  const strip = new T.Mesh(new T.PlaneGeometry(1, 1, 360, 1), new T.ShaderMaterial({
    uniforms: u, side: T.DoubleSide, transparent: true, premultipliedAlpha: true,
    vertexShader: /* glsl */`
      varying vec2 vAt; varying vec3 vN, vW;
      void main() {
        float t = position.x + .5, a = (t - .5) * ${(HELIX.turns * 2 * Math.PI).toFixed(5)};
        vec3 out1 = vec3(sin(a), 0., cos(a));                          // 한가운데가 화면 바로 앞을 지납니다
        vec3 p = out1 * ${HELIX.r} + vec3(0., (t - .5) * ${(HELIX.turns * HELIX.rise).toFixed(5)} + position.y * ${HELIX.h}, 0.);
        vAt = vec2(t * ${FRAMES.toFixed(4)}, .5 - position.y);
        vN = mat3(modelMatrix) * out1;
        vec4 w = modelMatrix * vec4(p, 1.); vW = w.xyz;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */`
      uniform float uA, uFrame, uHead, uTail; varying vec2 vAt; varying vec3 vN, vW;
      ${FILM}
      void main() {
        float along = vAt.x / ${FRAMES.toFixed(4)};
        if (along > uHead || along < uTail) discard;
        float n = vAt.x + uFrame, f = fract(n);
        vec2 size = vec2(${(HELIX.w + HELIX.gap).toFixed(4)}, ${HELIX.h.toFixed(4)});
        vec2 p = abs(vec2(f, vAt.y) - .5) * size, q = p - vec2(${HELIX.w.toFixed(4)}, ${HELIX.h.toFixed(4)}) * .5 + .0035;
        float r = length(max(q, 0.)) + min(max(q.x, q.y), 0.) - .0035, px = fwidth(r);
        float inside = smoothstep(px * .5, -px * .5, r);
        if (inside < .01) discard;
        vec3 N = normalize(vN), V = normalize(cameraPosition - vW);
        float face = dot(N, V);
        vec2 uv = vec2((f - .5) * size.x / ${HELIX.w.toFixed(4)} + .5, vAt.y);
        vec3 c = still(uv, n);
        c *= face > 0. ? 1. : .34;                                     // 뒤쪽은 필름의 등입니다
        c += vec3(.8, .95, 1.) * pow(1. - abs(face), 4.) * .16;
        c += vec3(.8, .95, 1.) * smoothstep(-px * 2.2, -px, r) * .16;
        float end = smoothstep(uTail, uTail + .1, along) * smoothstep(uHead, uHead - .1, along);
        gl_FragColor = vec4(c, 1.) * inside * end;
      }`,
  }));
  strip.renderOrder = 4;
  strip.frustumCulled = false;

  return {
    glass, film: strip, frames: FRAMES,
    set(t) {
      u.uA.value = t.film; u.uB.value = t.image; u.uC.value = t.sharp;
      glass.visible = t.film + t.image + t.sharp > 0;
      strip.visible = t.head > t.tail;
      u.uFrame.value = t.frame; u.uHead.value = t.head; u.uTail.value = t.tail;
      u.uDream.value = t.dream; u.uWipe.value = t.wipe; u.uZoom.value = t.zoom;
    },
  };
}
