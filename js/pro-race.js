/* =====================================================================
   견주는 장면에 쓰는 것들: 그림을 그려 나가는 화면, 다 그린 그림, 막대.

     const paint = await loadPaint();             그림과, 그림을 칸으로 나눈 차례
     const glass = paint.glass(wall);             iPad 화면의 재질. glass.uniforms.uDone에 다 그린 만큼(0–1)을 적습니다
     const card = paint.card(w, h);               다 그려서 화면에서 떨어져 나온 그림 한 장
     const rods = new Rods(3);                    일마다 두 개씩 놓이는 막대. 긴 쪽이 M5입니다

   그림은 광선을 1개씩만 쏜 것과 160개씩 쏜 것 두 장입니다(tools/pro/render.py). 화면은 가운데에서 바깥으로 192칸을 차례로 채웁니다.
   ===================================================================== */
import { T, picture, texture } from './stage.js';

export const TILES = [16, 12];
const PAINT = /* glsl */`
  uniform sampler2D uPic, uNoise, uOrder;
  const vec2 TILES = vec2(${TILES.join('.,')}.);
  vec3 paint(vec2 uv, float done) {
    vec3 fine = texture2D(uPic, uv).rgb;
    if (done >= 1.) return fine;
    vec2 g = uv * TILES, f = fract(g);
    float mine = texture2D(uOrder, (floor(g) + .5) / TILES).r * 255. / 192.;
    float left = (done - mine) * 192. / 7.;                    // 한 번에 일곱 칸쯤을 함께 그립니다
    vec3 rough = texture2D(uNoise, uv).rgb;
    float grey = dot(rough, vec3(.3, .59, .11));
    vec3 c = mix(rough, vec3(grey), .55) * .42;
    if (left <= 0.) return c;
    if (left >= 1.) return fine;
    c = mix(rough, fine, smoothstep(0., 1., left));
    vec2 e = min(f, 1. - f) * vec2(1., TILES.x * .75 / TILES.y);   // 그리는 중인 칸의 네 귀퉁이
    float px = fwidth(g.x) * 1.4;
    float rim = 1. - smoothstep(px, px * 1.8, min(e.x, e.y));
    return mix(c, vec3(1., .74, .32), rim * step(max(e.x, e.y), .3) * step(px, .16));
  }`;

/** 가운데에서 네모나게 말려 나가는 차례 */
function order() {
  const [w, h] = TILES;
  const a = new Uint8Array(w * h * 4);
  let [x, y, dx, dy, n, step, turn] = [w / 2 - 1, h / 2, 1, 0, 0, 1, 0];
  while (n < w * h) {
    for (let k = 0; k < step; k++) {
      if (x >= 0 && x < w && y >= 0 && y < h) a.set([n, n, n, 255], ((y * w + x) * 4)), n++;
      x += dx; y += dy;
    }
    [dx, dy] = [dy, -dx];
    if (++turn % 2 === 0) step++;
  }
  const t = new T.DataTexture(a, w, h);
  t.minFilter = t.magFilter = T.NearestFilter;
  t.needsUpdate = true;
  return t;
}

export async function loadPaint() {
  const [pic, noise, lava] = await Promise.all(['island', 'island-1', 'lava'].map((n) => picture(`assets/pro/${n}.webp`)));
  const map = (img) => { const t = texture(img, false); t.generateMipmaps = true; t.minFilter = T.LinearMipmapLinearFilter; return t; };
  const rough = texture(noise, false);
  rough.generateMipmaps = false;
  rough.minFilter = T.LinearFilter;
  const all = { uPic: { value: map(pic) }, uNoise: { value: rough }, uOrder: { value: order() }, uLava: { value: map(lava) } };
  return {
    all,
    /** iPad의 화면. uWall 배경화면, uRace 그리는 중인 그림, uLight 화면이 켜진 정도 */
    glass(wall) {
      return new T.ShaderMaterial({
        uniforms: { ...all, uWall: { value: wall }, uDone: { value: 0 }, uRace: { value: 0 }, uLight: { value: 1 }, uSheen: { value: 1 } },
        vertexShader: 'varying vec2 vUv; varying vec3 vN, vW; void main() { vUv = uv; vN = mat3(modelMatrix) * normal; vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
        fragmentShader: `uniform sampler2D uWall; uniform float uDone, uRace, uLight, uSheen; varying vec2 vUv; varying vec3 vN, vW; ${PAINT}
          void main() {
            vec3 c = uRace < 1. ? texture2D(uWall, vUv).rgb : vec3(0.);
            if (uRace > 0.) c = mix(c, paint(vUv, uDone), uRace);
            c *= uLight;
            vec3 N = normalize(vN), V = normalize(cameraPosition - vW), R = reflect(-V, N);
            c += vec3(.9, .95, 1.) * (smoothstep(.62, .9, dot(R, normalize(vec3(-.6, .62, .5)))) * .05 + pow(1. - max(dot(N, V), 0.), 5.) * .2) * uSheen;
            gl_FragColor = vec4(c, 1.);
          }`,
      });
    },
    card(w, h) {
      const r = 0.045 * w;
      const s = new T.Shape();
      const [x, y] = [w / 2, h / 2];
      s.moveTo(-x + r, -y).lineTo(x - r, -y).quadraticCurveTo(x, -y, x, -y + r).lineTo(x, y - r).quadraticCurveTo(x, y, x - r, y).lineTo(-x + r, y).quadraticCurveTo(-x, y, -x, y - r).lineTo(-x, -y + r).quadraticCurveTo(-x, -y, -x + r, -y);
      const g = new T.ExtrudeGeometry(s, { depth: 0.02 * w, bevelEnabled: false, curveSegments: 6 });
      const m = new T.Mesh(g, new T.ShaderMaterial({
        uniforms: { ...all, uShow: { value: 0 } }, transparent: true,
        vertexShader: `varying vec2 vUv; varying vec3 vN, vM, vW; void main() { vUv = vec2(.5 + position.x / ${w.toFixed(5)}, .5 - position.y / ${h.toFixed(5)}); vM = normal; vN = mat3(modelMatrix) * normal; vec4 p = modelMatrix * vec4(position, 1.); vW = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }`,
        fragmentShader: `uniform sampler2D uPic; uniform float uShow; varying vec2 vUv; varying vec3 vN, vM, vW;
          void main() {
            vec3 N = normalize(vN), V = normalize(cameraPosition - vW), R = reflect(-V, N);
            vec3 c = texture2D(uPic, vUv).rgb;
            if (vM.z < .5) c = c * .7 + vec3(.22, .25, .3);                          // 유리판의 옆면은 그림의 빛이 새어 나옵니다
            c += vec3(1.) * smoothstep(.6, .95, dot(R, normalize(vec3(-.5, .55, .66)))) * .14;
            gl_FragColor = vec4(c, 1.) * uShow;
          }`,
      }));
      m.material.premultipliedAlpha = true;
      m.frustumCulled = false;
      return m;
    },
    /** 겹치면 밝기가 더해지는 빛의 막 한 장 */
    film(w, h) {
      return new T.Mesh(new T.PlaneGeometry(w, h), new T.ShaderMaterial({
        uniforms: { ...all, uLight: { value: 0 }, uRim: { value: 0 }, uAsp: { value: w / h } },
        transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor,
        vertexShader: 'varying vec2 vUv; void main() { vUv = vec2(uv.x, 1. - uv.y); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
        fragmentShader: `uniform sampler2D uLava; uniform float uLight, uRim, uAsp; varying vec2 vUv;
          void main() {
            vec2 p = abs(vUv - .5) * vec2(uAsp, 1.), h = vec2(uAsp, 1.) * .5, q = p - h + .035;
            float d = length(max(q, 0.)) + min(max(q.x, q.y), 0.) - .035, px = fwidth(d);
            float in1 = smoothstep(px * .5, -px * .5, d);
            vec3 c = texture2D(uLava, vUv).rgb * uLight + vec3(.45, .55, .75) * uRim * (smoothstep(-px * 2.4, -px, d) * .8 + .035);
            gl_FragColor = vec4(c * in1, 0.);
          }`,
      }));
    },
  };
}

/* ---------- 막대 ----------
   길이는 같은 시간에 해낸 양입니다. 짧은 쪽이 M1, 긴 쪽이 M5입니다 */
export class Rods {
  constructor(n) {
    this.root = new T.Group();
    const r = 0.5;
    const s = new T.Shape();
    const k = 0.16;
    s.moveTo(-r + k, -r).lineTo(r - k, -r).quadraticCurveTo(r, -r, r, -r + k).lineTo(r, r - k).quadraticCurveTo(r, r, r - k, r).lineTo(-r + k, r).quadraticCurveTo(-r, r, -r, r - k).lineTo(-r, -r + k).quadraticCurveTo(-r, -r, -r + k, -r);
    const g = new T.ExtrudeGeometry(s, { depth: 1, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 3, curveSegments: 6 });
    g.rotateY(Math.PI / 2);                                          // 길이가 x를 따라 뻗습니다
    this.all = Array.from({ length: n * 2 }, (_, i) => {
      const u = { uLong: { value: 0 }, uShow: { value: 0 }, uNew: { value: i % 2 }, uFull: { value: 1 } };
      const m = new T.Mesh(g, new T.ShaderMaterial({
        uniforms: u, transparent: true,
        vertexShader: 'uniform float uLong; varying vec3 vN, vW; varying float vX, vY; void main() { vec3 p = position; float far = step(.5, p.x); p.x = (p.x - far) + far * uLong; vX = p.x; vY = position.y; vN = mat3(modelMatrix) * normal; vec4 w = modelMatrix * vec4(p, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
        fragmentShader: `uniform float uLong, uShow, uNew, uFull; varying vec3 vN, vW; varying float vX, vY;
          void main() {
            vec3 N = normalize(vN), V = normalize(cameraPosition - vW), R = reflect(-V, N);
            float t = clamp(vX / uFull, 0., 1.);
            vec3 a = mix(vec3(.45, .88, .86), vec3(.30, .72, .95), smoothstep(0., .3, t));
            a = mix(a, vec3(.22, .42, .95), smoothstep(.25, .68, t)); a = mix(a, vec3(.42, .20, .86), smoothstep(.65, 1., t));
            vec3 base = mix(vec3(.30, .31, .34), a, uNew);
            float up = .5 + .5 * N.y;
            vec3 c = base * (.66 + .34 * up);
            c += (.10 + .35 * uNew) * base * smoothstep(1.4, 0., uLong - vX) ;            // 자라는 끝이 더 밝습니다
            c += vec3(1.) * smoothstep(.72, .97, dot(R, normalize(vec3(-.2, .9, .4)))) * .28;
            gl_FragColor = vec4(min(c, 1.), 1.) * uShow;
          }`,
      }));
      m.material.premultipliedAlpha = true;
      m.frustumCulled = false;
      this.root.add(m);
      return m;
    });
  }
}
