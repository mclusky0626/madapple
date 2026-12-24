/* =====================================================================
   빛의 커튼. 노래가 나오는 iPad 뒤에 얇은 빛 두 폭을 세웁니다.

     const veil = new Veil(floor);                         floor: 바닥의 높이
     stage.scene.add(veil.root);
     veil.step(dt, on, level, (i) => voices.at(i), tones, calm);

   한 폭은 바닥에 구불구불한 줄을 긋고 그대로 끌어올린 면입니다. 비스듬히 보이는 자리일수록 얇은 빛을 길게 지나 밝아지므로,
   줄이 접히는 곳마다 오로라 같은 주름이 섭니다. 앞의 폭은 무대 막처럼 가운데가 옅고 양옆으로 갈수록 앞으로 나옵니다.
   소리에는 튀지 않고 천천히 차올랐다가 더 천천히 가라앉습니다. 낮은 음은 왼쪽을, 높은 음은 오른쪽을 끌어올립니다.
   같은 면을 바닥 밑으로 뒤집어 한 번 더 그리면 젖은 바닥에 비친 모습입니다.
   ===================================================================== */
import { T } from './stage.js';

const [LONG, TALL] = [520, 6];

const HASH = `
  float hash(float x) { return fract(sin(x * 91.3458) * 47453.5453); }
  float noise(float x) { float i = floor(x), f = fract(x); f = f * f * (3. - 2. * f); return mix(hash(i), hash(i + 1.), f); }`;

export class Veil {
  constructor(floor) {
    this.u = {
      uOn: { value: 0 }, uT: { value: 0 }, uFloor: { value: floor }, uBreath: { value: new T.Vector4() },
      uTone: { value: [new T.Color(), new T.Color(), new T.Color()] },
    };
    this.breath = [0, 0, 0, 0];
    this.level = 0;
    this.root = new T.Group();
    const [P, I] = [[], []];
    for (const k of [1, 0]) { // 먼 폭부터
      const from = P.length / 3;
      for (let i = 0; i <= LONG; i++) for (let j = 0; j <= TALL; j++) P.push(i / LONG, j / TALL, k);
      for (let i = 0; i < LONG; i++) for (let j = 0; j < TALL; j++) { const a = from + i * (TALL + 1) + j; const b = a + TALL + 1; I.push(a, b, a + 1, b, b + 1, a + 1); }
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(P, 3));
    g.setIndex(I);
    for (const flip of [1, 0]) {
      const m = new T.Mesh(g, new T.ShaderMaterial({
        uniforms: { ...this.u, uFlip: { value: flip } },
        transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor,
        vertexShader: `
          uniform float uT, uFlip, uFloor; uniform vec4 uBreath;
          varying float vU, vV, vK, vB, vX; varying vec3 vN, vE, vW;
          ${HASH}
          /* 바닥에 그은 줄. 줄을 따라 작은 원을 돌려, 군데군데 고리처럼 접힙니다 */
          vec2 path(float u, float k) {
            float x = (2. * u - 1.) * mix(.78, 1.15, k), t = uT;
            vec2 p = vec2(x, mix(-.4 + .62 * x * x, -.74 + .1 * x * x, k));
            float a = u * mix(58., 37., k) + k * 2. + 1.1 * sin(u * 11. + t * .07) - t * .1;
            float r = mix(.016, .056, noise(u * 7. + k * 9. + t * .05)) * (1. + .5 * k);
            p += r * vec2(sin(a), 1.25 * cos(a));
            p += vec2(.02, .03) * sin(vec2(u * 15. - t * .12, u * 9. + t * .09 + k));
            return p;
          }
          void main() {
            float k = position.z, u = position.x, v = position.y;
            vec2 p = path(u, k), d = path(u + .0008, k) - p;
            vN = vec3(-d.y, 0., d.x);
            // 소리: 왼쪽부터 낮은 음, 오른쪽으로 갈수록 높은 음
            float x = clamp(p.x / .6 * .5 + .5, 0., 1.) * 3.;
            vB = dot(max(1. - abs(vec4(0., 1., 2., 3.) - x), 0.), uBreath);
            vX = p.x;
            // 위로 갈수록 크게 일렁입니다
            p += v * v * vec2(.05 * sin(p.x * 5. + uT * .23 + k), .04 * cos(p.x * 6. - uT * .19));
            float y = v * mix(.44, .6, k);
            vW = vec3(p.x, uFloor + mix(y, -y, uFlip), p.y);
            vU = u; vV = v; vK = k; vE = cameraPosition - vW;
            gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.);
          }`,
        fragmentShader: `
          uniform float uOn, uT, uFlip, uFloor; uniform vec3 uTone[3];
          varying float vU, vV, vK, vB, vX; varying vec3 vN, vE, vW;
          ${HASH}
          float noise2(vec2 p) { float i = floor(p.y), f = fract(p.y); f = f * f * (3. - 2. * f); return mix(noise(p.x + i * 57.), noise(p.x + i * 57. + 57.), f); }
          void main() {
            float s = vK * 37., u = vU * mix(1., 1.4, vK), wet = 1.;
            if (uFlip > .5) { // 바닥의 잔물결이 비친 빛을 흩뜨립니다
              vec2 q = vW.xz + vE.xz * ((uFloor - vW.y) / vE.y);
              float r = noise2(q * vec2(90., 26.)) - .5;
              u += r * .02 * smoothstep(0., .3, vV);
              wet = (.55 + .75 * noise2(q * vec2(9., 14.) + 4.)) * (1. + .5 * r);
            }
            // 비스듬히 볼수록 얇은 면을 길게 지납니다. 꼭 옆에서 보이는 끝은 풀어 둡니다
            float face = abs(dot(normalize(vN), normalize(vE))), loose = uFlip * vV * 1.6;
            float fold = min(1. / (face + .13 + loose), 3.4) * smoothstep(0., .42 + loose, face);
            // 결: 느리게 옮겨 가는 빛살
            float broad = noise(u * 34. + s + uT * .19), fine = noise(u * 120. + s - uT * .42), hair = noise(u * 330. + s + uT * .6);
            float ray = mix(broad, mix(fine, hair, .45), .56 * (1. - .75 * uFlip));
            float wave = noise(u * 6. + s - uT * .11) * .62 + noise(u * 15. - s + uT * .15) * .38;
            float side = mix(.3 + .7 * smoothstep(.06, .4, abs(vX)), .6, vK);             // 가운데는 막이 걷힌 듯 옅습니다
            float tall = (.08 + .62 * wave * wave) * (.6 + .7 * vB) * (.35 + 1.3 * ray);
            float beam = exp(-vV / tall) * (.16 + 1.7 * ray * ray);
            float foot = exp(-vV * 22.) * (.5 + .8 * ray) * (1. - vK);                     // 바닥에 닿은 끝이 가장 밝습니다
            vec3 hue = mix(uTone[0], uTone[1], smoothstep(.0, .3, vV + .25 * (wave - .5)));
            hue = mix(hue, uTone[2], smoothstep(.28, .8, vV + .3 * (ray - .5)));
            hue = max(mix(vec3(dot(hue, vec3(.3, .55, .15))), hue, 1.3), 0.);
            vec3 c = (hue * beam * mix(1.05, .42, vK) + mix(uTone[0], vec3(1.), .22) * foot * .9) * fold * side * (.25 + 1.05 * wave) * (.65 + .9 * vB);
            c *= smoothstep(0., .08, vU) * (1. - smoothstep(.92, 1., vU)) * (1. - smoothstep(.55, 1., vV)) * uOn;
            if (uFlip > .5) c *= mix(.55, .9, vK) * wet * exp(-vV * mix(2.2, 3.4, vK));   // 멀수록 비스듬해 더 잘 비칩니다
            c = 1. - exp(-c * 1.2);
            c = pow(c, vec3(1. / 1.8)) + (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) - .5) / 255.;
            gl_FragColor = vec4(max(c, 0.), max(c.r, max(c.g, c.b)) * .9);
          }`,
      }));
      m.frustumCulled = false;
      m.renderOrder = flip ? 2 : 3;
      this.root.add(m);
    }
    this.root.visible = false;
  }

  /** on: 장면에 들어온 정도, level: 노래가 나오는 정도, voice(i): 네 음역의 세기, tones: 앨범의 빛깔 셋 */
  step(dt, on, level, voice, tones, calm) {
    this.root.visible = on > 0.002;
    if (!this.root.visible) return;
    const { u } = this;
    const idle = 1 - this.level;                       // 노래가 없을 때도 잔잔히 숨 쉽니다
    this.breath = this.breath.map((b, i) => { const to = voice(i) + idle * (0.36 + 0.16 * Math.sin(u.uT.value * 0.5 + i * 1.8)); return calm ? 0.4 : b + (to - b) * (1 - Math.exp(-dt / (to > b ? 0.5 : 1.5))); });
    this.level += (level - this.level) * (calm ? 1 : 1 - Math.exp(-dt / 0.9));
    u.uBreath.value.set(...this.breath);
    u.uOn.value = on * (0.8 + 0.2 * this.level);
    if (!calm) u.uT.value += dt * (0.7 + 1.1 * this.level + 0.8 * this.breath[0]);
    tones.forEach((c, i) => u.uTone.value[i].copy(c));
  }
}
