/* =====================================================================
   화면 속으로 이어지는 방들.

   첫 방에는 iMac 일곱 대가 서고, 가운데 화면 너머가 다음 방입니다. 그 방의 iMac 화면 너머에는 또 다음 방이 있습니다.
   방은 모두 한 줄로 늘어서 있어, 카메라는 앞으로 가기만 해도 화면을 차례로 지납니다. 화면이 시야를 다 채우는 순간 바깥 방은 그리지 않습니다.

     const worlds = new Worlds(kit);
     worlds.photo('blue', texture);
     worlds.aim(stage);                     카메라가 정해진 다음에. 지금 어느 방에 있는지 고릅니다
     worlds.now                             지금 있는 방의 번호 (0 첫 방, 1 – 7 풍경, 8 흰 방)
     worlds.render(gl, cam);                가장 안쪽 방부터 바깥으로 겹쳐 그립니다

   풍경은 사진 한 장입니다. 사진의 지평선을 카메라의 눈높이에 맞추면 그 아래의 점은 모두 바닥의 어느 한 자리가 됩니다.
   눈에서 뻗은 선이 바닥이나 먼 벽의 어디에 닿는지 셈해 그 자리의 사진을 읽으므로, 다가가면 땅은 발밑으로 흐르고 산은 거의 그대로 있습니다.
   ===================================================================== */
import { T, clamp, smooth, span } from './stage.js';
import { COLORS, EYE } from './imac.js';

export const STEP = 1.95;                                  // 앞 화면에서 다음 iMac까지 (m)
export const LAST = 8;
const NEAR = 0.8;                                          // 사진을 찍은 자리로 삼을 곳: 화면에서 이만큼 앞
const DEEP = 3;                                            // 한 번에 겹쳐 그리는 안쪽 방의 수
const FAR = 9;                                             // 먼 벽까지의 거리
/* 방마다: 바닥이 비추는 정도, iMac에 닿는 빛깔(위에서, 땅에서), 그늘의 빛깔, 꽃과 풀이 자란 높이 (m) */
const PLACE = {
  blue: { shine: 0.5, air: [0.9, 1.0, 1.1], earth: [0.5, 0.75, 0.95], dark: [0.02, 0.1, 0.17] },
  purple: { air: [1.05, 0.96, 0.98], earth: [0.62, 0.42, 0.85], dark: [0.1, 0.03, 0.18], grow: 0.042 },
  pink: { shine: 0.55, air: [1.02, 0.84, 0.86], earth: [0.8, 0.42, 0.48], dark: [0.05, 0.02, 0.04] },
  orange: { air: [1.1, 1.0, 0.9], earth: [1.05, 0.82, 0.62], dark: [0.36, 0.2, 0.12] },
  yellow: { air: [1.04, 1.02, 0.98], earth: [1.0, 0.82, 0.3], dark: [0.2, 0.15, 0.01], grow: 0.042 },
  green: { air: [1.02, 1.04, 1.02], earth: [0.6, 0.85, 0.35], dark: [0.05, 0.13, 0.01], grow: 0.02 },
  silver: { shine: 0.5, air: [0.98, 1.0, 1.03], earth: [0.66, 0.72, 0.78], dark: [0.06, 0.08, 0.1] },
};
const PAPER = { air: [0.93, 0.93, 0.94], earth: [0.9, 0.9, 0.92], dark: [0.55, 0.55, 0.6] };

const LAND = `
  uniform sampler2D uPhoto; uniform vec3 uOrg, uRef, uDark, uWall; uniform vec2 uLens; uniform float uReal, uHave; uniform vec4 uFoot[7]; uniform int uFeet; varying vec3 vRay;
  float box(vec2 p, vec2 h, float r) { vec2 q = abs(p) - h + r; return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r; }
  float grain() { return (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) - .5) / 255.; }
  /** 눈길이 닿는 자리. w가 1이면 바닥입니다 */
  vec4 meet(vec3 ray) {
    float wall = (uOrg.z - ${FAR.toFixed(1)} - cameraPosition.z) / min(ray.z, -1e-4), t = ray.y < -1e-5 ? -cameraPosition.y / ray.y : 1e9;
    return t < wall || ray.z > -1e-4 ? vec4(cameraPosition + ray * t, 1.) : vec4(cameraPosition + ray * wall, 0.);
  }
  vec3 land(vec3 ray, out vec4 at, bool bare) {
    at = meet(ray);
    vec3 d = at.xyz - uRef, c = uWall;
    if (uReal > .5) { vec2 uv = .5 + d.xy / max(-d.z, 1e-3) * uLens; c = mix(c, texture2D(uPhoto, vec2(uv.x, 1. - uv.y)).rgb, uHave); }
    if (at.w > .5 && !bare) {
      float a = 0.;
      for (int i = 0; i < 7; i++) {
        if (i >= uFeet) break;
        vec4 f = uFoot[i]; vec2 p = at.xz - f.xy; float s = sin(f.z), k = cos(f.z); p = vec2(p.x * k - p.y * s, p.x * s + p.y * k);
        float b = box(p - vec2(0., .0), vec2(.064, .071), .008), w = box((p - vec2(0., .01)) * vec2(1., 1.7), vec2(.2, .02), .02);
        float q = .62 * (1. - smoothstep(-.004, .003, b)) + .38 * exp(-max(b, 0.) * 75.) + .16 * exp(-max(b, 0.) * 18.) + .17 * exp(-pow(max(w, 0.) * 7.5, 1.4));
        a = 1. - (1. - a) * (1. - min(q, .92) * f.w);
      }
      c = mix(c, c * uDark, a);
    }
    return c + grain();
  }`;
/* 겹쳐도 캔버스는 비치지 않습니다. 투명도까지 섞으면 뒤의 흰 종이가 배어 나옵니다 */
const OVER = { blending: T.CustomBlending, blendSrc: T.SrcAlphaFactor, blendDst: T.OneMinusSrcAlphaFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor };
const RAY = 'varying vec3 vRay;';

export class Worlds {
  constructor(kit) {
    this.kit = kit;
    this.scene = new T.Scene();
    this.photos = {};
    this.walls = {};
    this.product = null;
    this.now = 0;
    this.lens = new T.Vector2(1, 1);
    this.startWith(0);
    this.dark = { value: 0 };                              // 흰 방의 불이 꺼진 정도
    this.org = this.places.map(() => new T.Vector3());
    this.ref = this.places.map(() => new T.Vector3(0, EYE, 0));
    const none = new T.DataTexture(new Uint8Array([8, 8, 10, 255]), 1, 1);
    none.needsUpdate = true;
    this.none = none;
    const land = () => ({ uPhoto: { value: none }, uOrg: { value: new T.Vector3() }, uRef: { value: new T.Vector3() }, uDark: { value: new T.Vector3() }, uWall: { value: new T.Vector3() }, uLens: { value: this.lens }, uReal: { value: 0 }, uHave: { value: 0 }, uFoot: { value: Array.from({ length: 7 }, () => new T.Vector4()) }, uFeet: { value: 0 } });
    this.ground = land();
    this.beyond = land();                                  // 화면에 겹쳐 둘 다음 방의 빈 풍경

    /* 화면을 덮는 네모. 픽셀마다 눈에서 나가는 방향을 셈합니다 */
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    const full = (order, body, more, u = {}) => {
      const m = new T.Mesh(g, new T.ShaderMaterial({
        uniforms: { ...this.ground, uInv: { value: new T.Matrix4() }, ...u }, depthWrite: false, ...more,
        vertexShader: `uniform mat4 uInv; varying vec2 vFrame; ${RAY} void main() { vFrame = position.xy * .5 + .5; vec4 p = uInv * vec4(position.xy, 1., 1.); vRay = p.xyz / p.w; gl_Position = vec4(position.xy, 1., 1.); }`,
        fragmentShader: `${LAND} ${body}`,
      }));
      m.frustumCulled = false;
      m.renderOrder = order;
      this.scene.add(m);
      return m;
    };
    const WIN = 'uniform vec3 uCorner, uDown; uniform vec2 uSize; uniform float uWin; bool window(vec3 ray) { if (uWin < .5) return false; vec3 n = cross(vec3(1., 0., 0.), uDown); float t = dot(uCorner - cameraPosition, n) / dot(ray, n); vec3 p = cameraPosition + ray * t - uCorner; float y = dot(p, uDown); return t > 0. && p.x > 0. && p.x < uSize.x && y > 0. && y < uSize.y; }';
    const { v, w, h } = kit.face;
    this.win = { uCorner: { value: new T.Vector3() }, uDown: { value: new T.Vector3(...v) }, uSize: { value: new T.Vector2(w, h) }, uWin: { value: 0 } };
    this.wash = { value: new T.Vector4(1, 1, 1, 0) };
    this.back = full(-8, `varying vec2 vFrame; uniform vec4 uWash;
      void main() {
        vec4 at; vec3 c = land(normalize(vRay), at, false);
        if (uWash.a > 0.) {
          vec3 paper = mix(vec3(1.), uWash.rgb, smoothstep(.02, 1.4, vFrame.y + .32 * (1. - vFrame.x)));
          c *= mix(vec3(1.), paper / uWall, uWash.a);
        }
        gl_FragColor = vec4(c, 1.);
      }`, { blending: T.NoBlending }, { uWash: this.wash });
    // 비친 모습 위에 땅을 다시 얹습니다. 발치에서 멀수록 흐려집니다
    const MIX = { ...OVER, depthTest: false };
    this.veil = full(-5, `${WIN} uniform float uShine;
      void main() {
        vec3 ray = normalize(vRay); vec4 at; vec3 c = land(ray, at, false);
        if (at.w < .5 || window(ray)) discard;
        float high = max(at.z - uOrg.z, 0.) * cameraPosition.y / max(cameraPosition.z - at.z, .05);
        gl_FragColor = vec4(c, 1. - uShine * exp(-high * 3.2));
      }`, MIX, { ...this.win, uShine: { value: 0 } });
    // 꽃과 풀은 발치를 덮습니다
    this.grass = full(8, `uniform float uGrow;
      float hash(float n) { return fract(sin(n * 91.7) * 43758.5); }
      float blade(float x) { float i = floor(x), f = x - i; return mix(hash(i), hash(i + 1.), f * f * (3. - 2. * f)); }
      void main() {
        vec3 ray = normalize(vRay); float t = (uOrg.z + .085 - cameraPosition.z) / ray.z; vec3 q = cameraPosition + ray * t; q.x -= uOrg.x;
        if (t < 0. || abs(q.x) > .12 || q.y > .12) discard;
        vec4 at; vec3 c = land(ray, at, true);
        float lum = dot(c, vec3(.35, .5, .15)), top = uGrow * (.55 + .9 * blade(q.x * 70.) + .5 * blade(q.x * 210. + 9.) + 1.1 * (lum - .35));
        gl_FragColor = vec4(c, smoothstep(-.004, .004, top - q.y));
      }`, MIX, { uGrow: { value: 0 } });

    /* 화면에 뜨는 그림. uLand가 1이면 다음 방의 빈 풍경을 창밖처럼, 0이면 사진을 화면에 맞춰 보입니다 */
    const pane = (real) => {
      const uPic = { value: none };
      if (!real) return new T.ShaderMaterial({
        uniforms: { uPic },
        vertexShader: 'varying vec2 vUv; void main() { vUv = vec2(uv.x, 1. - uv.y); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
        fragmentShader: 'varying vec2 vUv; uniform sampler2D uPic; void main() { gl_FragColor = texture2D(uPic, vUv); }',
      });

      // 같은 깊이에 사진과 반사를 따로 그리면 회전 중 타일마다 반사가 빠집니다.
      // 유리의 반사광과 사진을 한 번에 씁니다. 창 너머가 보일 때도 반사광은 그대로 남깁니다.
      const m = new T.MeshStandardMaterial({
        color: 0, roughness: .09, ...OVER, blendSrc: T.OneFactor,
        polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
      });
      m.uniforms = { ...this.beyond, uPic, uGlare: { value: 0 }, uShow: { value: 1 }, uLand: { value: 0 }, uOn: { value: 1 }, uBand: { value: 1 }, uBeads: { value: 0 } };
      m.onBeforeCompile = (s) => {
        Object.assign(s.uniforms, m.uniforms);
        s.vertexShader = 'varying vec2 vScreen; varying vec3 vRay;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
          vScreen = uv; vRay = (modelMatrix * vec4(position, 1.)).xyz - cameraPosition;`);
        s.fragmentShader = s.fragmentShader
          .replace('#include <common>', `#include <common>
            varying vec2 vScreen; uniform sampler2D uPic; uniform float uGlare, uShow, uLand, uOn, uBand, uBeads;
            ${LAND}`)
          .replace('#include <dithering_fragment>', `{
          vec4 at; vec3 c = uLand > .5 ? land(normalize(vRay), at, true) : texture2D(uPic, vec2(vScreen.x, 1. - vScreen.y)).rgb;
          c = mix(vec3(.012, .012, .015), c, uOn);
          if (uBand < 1.) {                              // 한가운데의 한 줄로 모입니다. 다음 페이지의 조명 예순네 칸입니다
            float y = abs(vScreen.y - .5) * 2., e = fwidth(vScreen.y) * 2.;
            vec2 f = vec2(fract(vScreen.x * 64.) - .5, (vScreen.y - .5) * 36.);
            vec3 bead = vec3(.9, .95, 1.) * (1. - smoothstep(.2, .34, length(f)));
            c = mix(c, bead, uBeads) * (1. - smoothstep(uBand, uBand + e + .004, y));
          }
          gl_FragColor = vec4(c * uShow + gl_FragColor.rgb * uGlare, uShow);
        }`);
      };
      m.customProgramCacheKey = () => 'imac-screen';
      return m;
    };
    this.units = COLORS.map((c) => { const m = kit.make(c, pane); this.scene.add(m.root, m.twin); return m; });
    this.solo = kit.make('silver', pane);                  // 흰 방의 한 대. 색을 갈아입습니다
    this.scene.add(this.solo.root, this.solo.twin);
    this.all = [...this.units, this.solo];
    this.hero = COLORS.map(() => ({ x: 0, z: 0, yaw: 0, on: 1 }));
    this.free = { yaw: 0, lean: 0, on: 1, band: 1, beads: 0, shade: 1, glare: 1 };
    this.stay = false;                                     // 흰 방에 들어선 뒤에는 뒤로 물러나도 흰 방입니다
    this.ajar = 0;                                         // 첫 방의 화면에 걸린 사진이 다음 방으로 바뀐 정도
    this.lay(0.2, 1.4);
  }
  /** 방마다의 자리. aside는 다음 iMac이 오른쪽으로 비켜선 거리, stay와 white는 풍경과 흰 방의 iMac을 바라볼 거리 (m).
      세로로 긴 화면에서는 멀리서 봐야 하므로 방 사이도 벌립니다 */
  lay(aside, asp, stay = 0, white = 0) {
    const step = this.step = Math.max(STEP, stay - 0.24);
    const tan = Math.tan((11 * Math.PI) / 180) * 1.05;
    const { o, v, h } = this.kit.face;
    this.glassZ = o[2] + (v[2] * h) / 2;                   // 화면 한가운데의 깊이
    for (let k = 1; k <= LAST; k++) {
      const p = this.org[k - 1];
      this.org[k].set(p.x + aside * (k === LAST ? 0.6 : 1), 0, p.z + this.glassZ - (k === LAST ? Math.max(STEP, white + 0.1) : step));
      this.ref[k].set(p.x, EYE, p.z + this.glassZ + NEAR);
    }
    const high = Math.max(tan, (tan * asp) / (2304 / 1296));
    this.lens.set(0.5 / (high * (2304 / 1296)), 0.5 / high);
  }
  photo(color, map) { this.photos[color] = map; }
  /** 고른 마감이 맨 앞에 오도록 순서를 돌린다. 공간 좌표는 그대로 둔다. */
  startWith(first) {
    this.order = COLORS.map((_, i) => (first + i) % COLORS.length);
    this.places = [PAPER, ...this.order.map((i) => PLACE[COLORS[i]]), PAPER];
  }
  colorOf(k) { return k > 0 && k < LAST ? COLORS[this.order[k - 1]] : null; }
  /** k번째 방에서 다음 방으로 가는 iMac */
  door(k) { return k === 0 ? this.units[6] : k === LAST ? this.solo : this.units[k - 1]; }

  /** 바닥과 하늘의 값을 k번째 방의 것으로 */
  fill(u, k) {
    const p = this.places[k];
    const c = this.colorOf(k);
    const map = c && this.photos[c];
    u.uPhoto.value = map || this.none;
    u.uReal.value = c ? 1 : 0;
    u.uHave.value = map ? 1 : 0;
    u.uOrg.value.copy(this.org[k]);
    u.uRef.value.copy(this.ref[k]);
    u.uDark.value.set(...p.dark);
    const lit = k === LAST ? 1 - this.dark.value : 1;
    if (c) u.uWall.value.set(...p.air).multiplyScalar(0.7); else u.uWall.value.set(0.9608, 0.9608, 0.9686).multiplyScalar(lit);
  }
  /** 화면이 시야를 다 덮었는지 봅니다. 덮었으면 다음 방으로 넘어간 것입니다 */
  aim(stage) {
    // 제품 소개에서는 화면을 클로즈업해도 유리 너머의 풍경으로 들어가지 않습니다.
    if (this.product) { this.now = 0; return; }
    let k = 0;
    const cam = stage.view;
    if (this.stay || cam.z < this.org[LAST - 1].z + this.glassZ) k = LAST;
    else {
      while (k < LAST && cam.z < this.org[k].z + this.glassZ + 0.02) k++;
      if (k < LAST && this.faces(k) && this.covers(stage, k)) k++;
    }
    this.now = k;
  }
  faces(k) { return k > 0 || Math.abs(this.hero[6].yaw % 360) < 1e-3; }
  corners(k, stage) {
    const { o, v, w, h } = this.kit.face;
    const p = this.org[k];
    return [[0, 0], [1, 0], [1, 1], [0, 1]].map(([x, y]) => stage.project(p.x + o[0] + x * w, o[1] + v[1] * h * y, p.z + o[2] + v[2] * h * y));
  }
  covers(stage, k) {
    const c = this.corners(k, stage);
    const [w, h] = [stage.w, stage.h];
    return c[0][0] < -1 && c[3][0] < -1 && c[1][0] > w + 1 && c[2][0] > w + 1 && c[0][1] < -1 && c[1][1] < -1 && c[2][1] > h + 1 && c[3][1] > h + 1;
  }

  /** k번째 방 하나를 차립니다. deep이면 그 화면 너머까지 그려 둔 것입니다 */
  set(k, eye, open) {
    const place = this.places[k];
    this.fill(this.ground, k);
    const door = this.door(k);
    const hero = k === 0;
    const solo = k === LAST;
    const { free, product } = this;
    const single = hero && product?.single;
    if (hero && product) {
      const { x, y, z } = product.wash;
      this.wash.value.set(x, y, z, product.light);
    } else this.wash.value.w = 0;
    for (const m of this.all) {
      const i = this.units.indexOf(m);
      const on = m === door || (hero && !single && i >= 0);
      m.root.visible = on;
      m.twin.visible = on && !!place.shine;
      if (!on) continue;
      const p = hero ? this.hero[i] : solo ? { x: this.org[k].x, z: this.org[k].z, yaw: free.yaw, on: free.on } : { x: this.org[k].x, z: this.org[k].z, yaw: 0, on: 1 };
      if (!solo) {
        if (hero && p.weights) m.blend(p.weights);
        else m.wear(hero ? p.color || COLORS[i] : this.colorOf(k));
      }
      m.lean(solo ? free.lean : 0);
      m.place(p.x, p.z, p.yaw);
      m.air.value.set(...place.air);
      m.earth.value.set(...place.earth);
      if (solo) { m.air.value.multiplyScalar(1 - 0.975 * this.dark.value); m.earth.value.multiplyScalar(1 - 0.94 * this.dark.value); }
      const through = m === door && !solo;
      const far = eye.z - p.z;
      const u = m.pane.material.uniforms;
      u.uLand.value = through && !hero ? 1 : 0;
      u.uOn.value = p.on;
      u.uShow.value = !through || !open ? 1 : hero ? 1 - this.ajar : smooth(span(far, 6.1 + (this.step - STEP) * 3, 7.4 + (this.step - STEP) * 3));
      u.uBand.value = solo ? free.band : 1;
      u.uBeads.value = solo ? free.beads : 0;
      let pic = this.photos[hero ? p.color || COLORS[i] : m.color];
      if (single) pic = product.photo ? this.photos.purple || pic : this.walls[p.color] || this.walls.blue || pic;
      u.uPic.value = pic || this.none;
      u.uGlare.value = (solo ? free.glare * (1 - this.dark.value) : 1) * (through ? 0.1 * smooth(span(far, 0.9, 2.2)) : 0.16);
      m.pane.visible = u.uShow.value > 0 || u.uGlare.value > 0;
      m.pane.material.depthWrite = u.uShow.value === 1;
      m.hole.visible = through && open;
      if (m.twin.visible) m.twinPane.material.uniforms.uPic.value = this.photos[this.colorOf(k + 1)] || this.none;
      this.ground.uFoot.value[hero && !single ? i : 0].set(p.x, p.z, (p.yaw * Math.PI) / 180, solo ? free.shade * (1 - this.dark.value) : 1);
    }
    this.ground.uFeet.value = hero && !single ? 7 : 1;
    if (k < LAST) { this.fill(this.beyond, k + 1); this.beyond.uFeet.value = 0; }
    this.veil.visible = !!place.shine;
    this.veil.material.uniforms.uShine.value = place.shine || 0;
    this.grass.visible = !!place.grow;
    this.grass.material.uniforms.uGrow.value = place.grow || 0;
    const { o } = this.kit.face;
    this.win.uWin.value = open ? 1 : 0;
    this.win.uCorner.value.set(this.org[k].x + o[0], o[1], this.org[k].z + o[2]);
  }
  rays(cam) {
    const m = this.back.material.uniforms.uInv.value;
    // 눈을 원점에 둔 채 방향만 되돌립니다
    m.extractRotation(cam.matrixWorld).multiply(cam.projectionMatrixInverse);
    for (const q of [this.veil, this.grass]) q.material.uniforms.uInv.value.copy(m);
  }
  /** 몇 번째 방까지 보이는지 */
  reach(stage) {
    if (this.product) return 0;
    let k = this.now;
    while (k < LAST && k - this.now < DEEP && this.faces(k)) {
      const c = this.corners(k, stage);
      if (Math.abs(c[1][0] - c[0][0]) < 24 || c[0][2] > 1) break;
      if (Math.max(c[1][0], c[2][0]) < 0 || Math.min(c[0][0], c[3][0]) > stage.w) break;
      k++;
    }
    return k;
  }
  render(gl, cam, stage) {
    this.rays(cam);
    const end = this.reach(stage);
    gl.setScissorTest(false);
    gl.clear();
    for (let k = end; k >= this.now; k--) {
      if (k > this.now) {
        const c = this.corners(k - 1, stage);
        const [x0, x1] = [Math.min(c[0][0], c[3][0]), Math.max(c[1][0], c[2][0])];
        const [y0, y1] = [Math.min(c[0][1], c[1][1]), Math.max(c[2][1], c[3][1])];
        const [l, b] = [clamp(Math.floor(x0) - 2, 0, stage.w), clamp(Math.floor(stage.h - y1) - 2, 0, stage.h)];
        gl.setScissor(l, b, clamp(Math.ceil(x1) + 2, 0, stage.w) - l, clamp(Math.ceil(stage.h - y0) + 2, 0, stage.h) - b);
        gl.setScissorTest(true);
      } else gl.setScissorTest(false);
      if (k < end) gl.clearDepth();
      this.set(k, cam.position, k < end);
      gl.render(this.scene, cam);
    }
    gl.setScissorTest(false);
  }
}
