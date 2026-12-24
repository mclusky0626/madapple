/* =====================================================================
   강 건너 서울의 밤. 두 장면(강물, 비)이 함께 쓰는 배경입니다.

   건물 5천여 채를 미리 한 번 그려 둔 그림(tools/airpods/seoul.html)을 방향으로 찾아 읽습니다.
   방위각 0도가 북쪽(-z)이고 다리의 주탑이 거기 있습니다. 각도는 모두 도입니다.
   하늘은 띠가 지지 않게 셰이더가 칠하고, 움직이는 것(자동차, 구급차)만 그 위에 따로 얹습니다.
   ===================================================================== */
import { T, RAD, asset, picture } from './stage.js';

/** 투명한 자리가 있는 큰 그림을 <img>로 GPU에 올리면 그 순간 처음부터 다시 풀어내느라 화면이 멈춥니다 (6144칸짜리가 0.09초).
    그래서 뒤에서 미리 풀어 둔 것을 넘기고, 그 방법이 없는 브라우저에서만 <img>를 씁니다 */
async function pixels(path) {
  try {
    const got = await fetch(asset(path));
    return await createImageBitmap(await got.blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
  } catch (e) { return picture(path); }
}
/** 이름으로 그림을 받습니다. 밝기를 제곱근으로 적어 두었으므로 색 공간을 붙이지 않습니다 */
export async function town(name, mips = false) {
  const t = new T.Texture(await pixels(`assets/airpods/${name}.webp`));
  Object.assign(t, { flipY: false, colorSpace: T.NoColorSpace, generateMipmaps: mips, minFilter: mips ? T.LinearMipmapLinearFilter : T.LinearFilter, magFilter: T.LinearFilter, needsUpdate: true });
  return t;
}

/** 구워 둔 그림을 읽는 식 */
export const SEOUL = /* glsl */`
  uniform sampler2D uTown, uSmear;
  const float AZ = 48.;
  vec3 light(vec3 c) { return c * c * 4.; }
  vec2 where(vec3 d) { return vec2(atan(d.x, -d.z), asin(clamp(d.y, -1., 1.))) * 57.29578; }
  /* 그려 둔 너비(좌우 48도)를 벗어나면 거울처럼 되돌아옵니다. 아주 넓은 화면이나 기울어진 물결에서만 생깁니다 */
  float side(float az) { return 1. - abs(1. - mod(.5 + az / (2. * AZ), 2.)); }
  /* 하늘. 땅에 가까울수록 도시의 불빛을 머금습니다. seoul.py의 sky()와 같은 식 */
  vec3 sky(float el) { float e = max(el, 0.); return vec3(.0022, .0038, .0105) + vec3(.0125, .0082, .0185) * exp(-e / 10.) + vec3(.088, .043, .026) * exp(-e / 2.4); }
  /* 또렷한 도시: 빛과, 하늘이 아닌 정도 */
  vec4 sharp(vec2 a, float lod) { vec4 c = textureLod(uTown, vec2(side(a.x), (11.4 - a.y) / 12.), lod); return vec4(light(c.rgb), c.a * step(a.y, 11.4)); }
  /* 세로로 번진 도시. 다섯 칸이 갈수록 넓게 번지고, 그 밑은 불빛 둘레의 뿌연 빛과 구름입니다 */
  const float TOP[7] = float[](4., 4., 2., .5, .25, 1., .08);
  vec3 smear(vec2 a, float k) { float v = clamp((30. - a.y) / 36., .004, .996); vec3 c = textureLod(uSmear, vec2(side(a.x), (k + v) / 7.), 0.).rgb; return c * c * TOP[int(k + .5)]; }
  vec3 smeared(vec2 a, float width) {              // width: 번진 너비 (도)
    float k = clamp(log(max(width, .45) / .45) * 1.187, 0., 4.), i = min(floor(k), 3.);
    return mix(smear(a, i), smear(a, i + 1.), k - i);
  }
  vec3 night(vec2 a, float lod) { vec4 c = sharp(a, lod); return c.rgb + smear(a, 5.) + (sky(a.y) + smear(a, 6.)) * (1. - c.a); }
  float grain(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))) - .5; }
  /* 빛의 양을 화면의 색으로 */
  vec3 develop(vec3 c) { c = 1. - exp(-c * (1.2 + c * .5)); return mix(c * 12.92, 1.055 * pow(max(c, vec3(0.)), vec3(1. / 2.4)) - .055, step(.0031308, c)); }`;

/* ---------- 다리 위의 불빛 ----------
   seoul.html의 BRIDGE와 같은 다리입니다. 차마다 정해진 빠르기로 건너고, 물에는 뒤집혀 비칩니다.
   zoom을 주면 초점이 나간 둥근 얼룩으로 그립니다 (도시를 그만큼 당겨 보는 장면에서) */
const BRIDGE = { z: -640, turn: 20 * RAD, deck: 15.5, from: -940, to: 700 };
export class Traffic {
  constructor(many = 64, zoom = 0) {
    const g = new T.InstancedBufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    const car = new Float32Array(many * 4);
    let seed = 7;
    const rnd = () => { seed = (seed * 48271) % 2147483647; return seed / 2147483647; };
    for (let i = 0; i < many; i++) car.set([rnd(), i % 2 ? 1 : -1, 0.8 + 0.5 * rnd(), rnd()], i * 4);
    g.setAttribute('aCar', new T.InstancedBufferAttribute(car, 4));     // 어디서, 어느 쪽으로, 얼마나 빨리, 저마다 다른 수
    g.instanceCount = many;
    this.many = many;
    this.u = { uClock: { value: 0 }, uSize: { value: new T.Vector2(1, 1) }, uFlip: { value: 1 }, uSoft: { value: 0 }, uOn: { value: 1 }, uSiren: { value: new T.Vector4() } };
    const material = new T.ShaderMaterial({
      glslVersion: '300 es', uniforms: this.u, depthTest: false, depthWrite: false, premultipliedAlpha: true, blending: T.AdditiveBlending,
      vertexShader: /* glsl */`
        in vec4 aCar;
        uniform float uClock, uFlip, uSoft, uOn; uniform vec2 uSize; uniform vec4 uSiren;
        out vec2 vQ; out vec3 vC;
        void main() {
          float along = fract(aCar.x + uClock * aCar.y * aCar.z * .021), size = 1.7, tall = 1.;
          vec3 hue = aCar.y > 0. ? vec3(1., .1, .05) * .9 : vec3(1., .9, .74) * 1.5;
          hue *= .55 + .7 * aCar.w;
          if (gl_InstanceID == 0) { along = uSiren.x; hue = uSiren.y > .5 ? vec3(1., .05, .04) : vec3(.08, .24, 1.); hue *= uSiren.z * 5.; size = 5. + 4. * uSiren.z; }
          float u = mix(${BRIDGE.from.toFixed(1)}, ${BRIDGE.to.toFixed(1)}, along);
          vec3 p = vec3(u * cos(${BRIDGE.turn.toFixed(4)}) + aCar.y * 5. * sin(${BRIDGE.turn.toFixed(4)}), ${(BRIDGE.deck + 1.1 - 2.5).toFixed(2)}, ${BRIDGE.z.toFixed(1)} - u * sin(${BRIDGE.turn.toFixed(4)}) + aCar.y * 5. * cos(${BRIDGE.turn.toFixed(4)}));
          vec3 d = normalize(p);
          ${zoom ? `float az = atan(d.x, -d.z) / ${zoom.toFixed(3)}, el = asin(d.y) / ${zoom.toFixed(3)}; d = vec3(sin(az) * cos(el), sin(el), -cos(az) * cos(el)); size = ${(1.12 / zoom * RAD).toFixed(5)} * projectionMatrix[1][1] * uSize.y * .5 ; hue *= gl_InstanceID == 0 ? .16 : aCar.y > 0. ? .3 : .2; if (gl_InstanceID > 0 && aCar.y < 0.) hue *= vec3(1., .72, .42);` : ''}
          if (uFlip < 0.) { d.y = -d.y; size *= 1. + uSoft * 1.8; tall = 1. + uSoft * 4.; hue *= .62 / (1. + uSoft * 7.); d.y -= uSoft * .018; }
          hue *= smoothstep(0., .04, along) * smoothstep(1., .96, along) * uOn;
          vQ = position.xy; vC = hue;
          vec4 c = projectionMatrix * vec4(mat3(viewMatrix) * d, 1.);
          c.xy += position.xy * vec2(size, size * tall) * 2. / uSize * c.w;
          c.z = c.w * .9999;
          gl_Position = c;
        }`,
      fragmentShader: `precision highp float; in vec2 vQ; in vec3 vC; out vec4 color; void main() { float r = dot(vQ, vQ); if (r > 1.) discard; color = vec4(vC * ${zoom ? '(.7 + .5 * r) * smoothstep(1., .93, r)' : '(exp(-r * 5.) - .0067)'}, 0.); }`,
    });
    this.mesh = new T.Mesh(g, material);
    this.mesh.frustumCulled = false;
  }
}
