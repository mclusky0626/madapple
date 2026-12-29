/* =====================================================================
   공기 속에 있는 것들. 고요한 눈밭에 내리는 눈송이와, 소리를 옮겨 그린 빛의 실.
   길이는 cm, 원점은 헤드폰의 한가운데입니다.
   ===================================================================== */
import { T } from './stage.js';
import { FILM, EYE } from './max-world.js';

/* ---------- 눈 ----------
   카메라를 둘러싼 상자 안에서 내리고, 상자를 벗어나면 반대편에서 다시 들어옵니다.
   초점에서 먼 눈송이일수록 크고 옅습니다. uReach는 눈이 내리는 거리의 안쪽 끝과 바깥쪽 끝 (cm)입니다. 고요가 번진 곳에만 내리고, 헤드폰은 비켜 갑니다 */
const BOX = [620, 330, 620];
export function flakes(n = 2600) {
  const g = new T.InstancedBufferGeometry(), seed = new Float32Array(n * 4);
  let r = 7;
  const next = () => { r = (r * 16807) % 2147483647; return r / 2147483647; };
  for (let i = 0; i < seed.length; i++) seed[i] = next();
  g.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  g.setAttribute('seed', new T.InstancedBufferAttribute(seed, 4));
  g.instanceCount = n;
  const u = { uTime: { value: 0 }, uEye: { value: new T.Vector3() }, uFocus: { value: 70 }, uReach: { value: new T.Vector2(0, 0) }, uHue: { value: new T.Color(0.8, 0.86, 1) }, uScale: { value: new T.Vector4() }, uFilm: { value: new T.Vector4(1, 0, 0, 0) }, uBand: { value: new T.Vector4(0, 1e5, 1, 1) } };
  const m = new T.Mesh(g, new T.ShaderMaterial({
    glslVersion: '300 es', uniforms: u, transparent: true, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor,
    vertexShader: /* glsl */`
      in vec4 seed;
      out vec2 vAt; out float vShow;
      uniform float uTime, uFocus; uniform vec2 uReach; uniform vec3 uEye; uniform vec4 uScale;
      const vec3 BOX = vec3(${BOX.map((v) => v.toFixed(1)).join()});
      void main() {
        vec3 p = seed.xyz * BOX;
        p.y -= uTime * (26. + 20. * seed.w);
        p.x += uTime * 6. + 11. * sin(uTime * (.35 + .4 * seed.w) + seed.x * 40.);
        p.z += 9. * cos(uTime * (.3 + .3 * seed.x) + seed.w * 40.);
        p = mod(p - uEye + BOX * .5, BOX) - BOX * .5 + uEye;
        float near = length(p); p *= max(1., 15. / near);
        float d = max(-(viewMatrix * vec4(p, 1.)).z, .1);
        float size = mix(.13, .40, seed.w * seed.w), blur = abs(1. / uFocus - 1. / d) * d * .62;      // 초점이 맞는 곳에서 벗어난 만큼 번집니다
        float all = size + blur, px = all / d * uScale.x;
        float grow = max(1., .9 / px); all *= grow;                                                // 한 화소보다 작아지면 깜박이므로 크기를 지키고 대신 옅게
        vShow = min(1., size * size / (all * all) * 1.15) * smoothstep(5., 16., d) * smoothstep(310., 210., length(p.xz - uEye.xz)) * smoothstep(uReach.y, uReach.y - 26., near) * smoothstep(uReach.x - 26., uReach.x, near) * smoothstep(-${(EYE + 2).toFixed(1)}, -${(EYE - 14).toFixed(1)}, p.y);
        vAt = position.xy;
        vec4 v = viewMatrix * vec4(p, 1.); v.xy += position.xy * all;
        gl_Position = vShow < .004 ? vec4(2., 2., 2., 1.) : projectionMatrix * v;
      }`,
    fragmentShader: /* glsl */`
      precision highp float;
      in vec2 vAt; in float vShow;
      out vec4 color;
      uniform vec3 uHue;
      ${FILM}
      void main() { float a = vShow * smoothstep(1., .35, length(vAt)); if (a < .003 || shut()) discard; color = vec4(develop(uHue) * a, a); }`,
  }));
  Object.assign(m, { frustumCulled: false, renderOrder: 9, visible: false, u });
  return m;
}

/* ---------- 소리의 실 ----------
   가느다란 실 열두 가닥입니다. 여덟 가닥은 바깥에서 들리는 만큼 엉켜 떨며 이어컵으로 들어오고, 세 가닥은 그것을 뒤집은 정반대의 물결,
   한 가닥은 둘이 만난 뒤에 남는 곧은 줄입니다. 실은 모두 z = 0에 선 얇은 판 위에 있어 이어컵이 앞을 가립니다.
   x마다의 높이는 자바스크립트가 그림 한 장(line)에 적고, 여기서는 화소에서 실까지의 거리로 굵기와 빛무리를 그립니다 */
export const POINTS = 720, REACH = 66;
export function strands() {
  const line = new Float32Array(POINTS * 4 * 4);           // 줄마다 네 가닥씩 석 줄, 마지막 줄은 가닥의 무리마다 보이는 정도
  const data = new T.DataTexture(line, POINTS, 4, T.RGBAFormat, T.FloatType);
  Object.assign(data, { minFilter: T.NearestFilter, magFilter: T.NearestFilter, needsUpdate: true });
  const u = { uLine: { value: data }, uWide: { value: 1 }, uOuter: { value: new T.Color(0.62, 0.8, 1) }, uAnti: { value: new T.Color(1, 0.42, 0.12) }, uSong: { value: new T.Color(1, 0.93, 0.82) } };
  const g = new T.PlaneGeometry(REACH * 2, 22);
  const m = new T.Mesh(g, new T.ShaderMaterial({
    glslVersion: '300 es', uniforms: u, transparent: true, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, side: T.DoubleSide,
    vertexShader: 'out vec2 vAt; void main() { vAt = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: /* glsl */`
      precision highp float;
      precision highp sampler2D;
      in vec2 vAt;
      out vec4 color;
      uniform sampler2D uLine; uniform float uWide; uniform vec3 uOuter, uAnti, uSong;
      void main() {
        float x = (vAt.x / ${(REACH * 2).toFixed(1)} + .5) * ${(POINTS - 1).toFixed(1)}, i = clamp(floor(x), 0., ${(POINTS - 2).toFixed(1)}), f = x - i, step_ = ${((REACH * 2) / (POINTS - 1)).toFixed(6)};
        float px = max(fwidth(vAt.y), 1e-5) * uWide;
        ivec2 k = ivec2(int(i), 0);
        vec4 far[3], core[3], halo[3];
        for (int r = 0; r < 3; r++) {
          vec4 a = texelFetch(uLine, k + ivec2(0, r), 0), b = texelFetch(uLine, k + ivec2(1, r), 0), way = (b - a) / step_;
          vec4 d = abs(vAt.y - mix(a, b, f)) * inversesqrt(1. + way * way) / px;
          core[r] = smoothstep(vec4(1.35), vec4(.35), d);
          halo[r] = exp(-d * .22) * .16 + exp(-d * .045) * .035;
        }
        vec4 on = mix(texelFetch(uLine, k + ivec2(0, 3), 0), texelFetch(uLine, k + ivec2(1, 3), 0), f), one = vec4(1.);
        vec4 pale = vec4(1., .74, .56, .43);                                      // 무리 안에서도 앞뒤가 있게 조금씩 옅어집니다
        float line = dot(core[0], pale) * on.x + dot(core[1], pale.wzyx * .8) * on.y, mist = min(dot(halo[0], one) * on.x + dot(halo[1], one) * on.y, .5);
        float back = dot(core[2].xyz, vec3(1., .8, .62)) * on.z, warm = dot(halo[2].xyz, vec3(1.)) * on.z;
        float flat_ = smoothstep(2.1, .7, -log(max(core[2].w, 1e-4))) * on.w + core[2].w * on.w, shine = halo[2].w * 2.6 * on.w;
        vec3 c = mix(uOuter, vec3(1.), .55) * min(line, 1.6) * .72 + uOuter * mist * .42 + mix(uAnti, vec3(1., .8, .6), .22) * back * 1.05 + uAnti * warm * .8 + vec3(1.) * core[2].w * on.w + uSong * (shine);
        float a = clamp(line * .5 + back * .75 + flat_ * .5, 0., 1.);
        if (a + dot(c, one.xyz) < .004) discard;
        color = vec4(min(c, vec3(1.6)), a * .6);
      }`,
  }));
  Object.assign(m, { frustumCulled: false, renderOrder: 10, visible: false, u, line, data });
  return m;
}

/* ---------- 마이크 ----------
   소리를 듣는 동안 마이크가 있는 자리마다 빛의 점과 고리가 납니다. 이어컵에 가린 것은 흐리게 비쳐 보입니다 */
export const MICS = [[7.215, 3.301, 3.004], [7.22, 3.3, -3.002], [2.909, -4.688, 0], [5.23, -0.21, 2.1]].flatMap(([x, y, z]) => [[x, y, z], [-x, y, z]]);
export function ears() {
  const g = new T.InstancedBufferGeometry(), at = new Float32Array(MICS.length * 4);
  g.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  g.setAttribute('spot', new T.InstancedBufferAttribute(at, 4));
  g.instanceCount = MICS.length;
  const u = { uOn: { value: 0 }, uSize: { value: 1 }, uHue: { value: new T.Color(0.62, 0.8, 1) } };
  const root = new T.Group();
  for (const seen of [true, false]) {
    const m = new T.Mesh(g, new T.ShaderMaterial({
      glslVersion: '300 es', uniforms: { ...u, uSeen: { value: seen ? 1 : 0.34 } }, transparent: true, depthWrite: false, depthTest: seen, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneFactor,
      vertexShader: 'in vec4 spot; out vec2 vAt; out float vBeat; uniform float uSize; void main() { vAt = position.xy; vBeat = spot.w; vec4 v = modelViewMatrix * vec4(spot.xyz, 1.); v.xyz -= normalize(v.xyz) * .9; v.xy += position.xy * uSize; gl_Position = projectionMatrix * v; }',
      fragmentShader: 'precision highp float; in vec2 vAt; in float vBeat; out vec4 color; uniform float uOn, uSeen; uniform vec3 uHue; void main() { float r = length(vAt); float dot_ = smoothstep(.17, .11, r), glow = exp(-r * r * 14.) * .5, ring = exp(-pow((r - .28 - vBeat * .6) / .035, 2.)) * (1. - vBeat) * .9; color = vec4((vec3(1.) * dot_ + uHue * (glow + ring)) * smoothstep(1., .9, r) * uOn * uSeen, 0.); }',
    }));
    Object.assign(m, { frustumCulled: false, renderOrder: 11 });
    root.add(m);
  }
  root.visible = false;
  return Object.assign(root, { u, spots: g.attributes.spot });
}
