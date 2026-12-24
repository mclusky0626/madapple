/* =====================================================================
   색 벽. 조리개 날 여섯 장이 돌면서 닫히면 벽의 색이 바뀝니다.

     const walls = new Walls(SHADES, glyphs);
     stage.scene.add(walls.root);
     walls.layout({ w, h, x, y });        x, y는 조리개의 한가운데 (px)
     walls.step(dt, 2);                   두 번째 색까지 닫기. 0이면 모두 열어 종이가 보입니다
     walls.at(x, y);                      그 점을 덮은 색의 번호
     walls.hang(x, y, w, h, edge, dim);   마지막 벽에 인화한 밤 사진의 자리 (js/night.js)
     walls.porthole(geometry);            그 사진이 내다보이는 창. 카메라 맨 안쪽에 냅니다 (js/optics.js)
     walls.picture(gl, target, 1);        첫 번째 색까지 닫힌 벽을 그림 한 장에 담습니다 (js/pool.js)

   층마다 진행도 t(0 열림 – 1 닫힘)를 따로 가집니다. 빠르게 넘기면 여러 층이 한꺼번에 돌며 겹치고,
   되돌아가면 같은 길을 거꾸로 밟아 열립니다.

   날 하나는 꼭짓점이 60°인 쐐기입니다. 육각형 구멍의 변을 한쪽으로만 길게 늘이면 바깥이 쐐기 여섯 개로
   빈틈없이 나뉘는데, 진짜 조리개의 날이 겹치는 모양과 같습니다. 글자와 사진은 자기가 놓일 날에 실려 함께 돕니다.
   ===================================================================== */
import { T, clamp, lerp, smooth } from './stage.js';
import { RES } from './fleet.js';
import { NIGHT } from './night.js';

const TIME = 0.95;       // 한 번 닫히는 데 걸리는 시간 (초)
const SHUT = 0.62;       // 이만큼 왔을 때 구멍이 다 닫힙니다. 나머지는 회전이 멎는 시간
const SWING = -2.5;      // 닫히는 동안 도는 각도 (라디안)
const SIXTH = Math.PI / 3;
const rgb = (hex) => new T.Vector3(...[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255));

// 구멍이 먼저 닫히고, 회전은 조금 지나쳤다가 제자리로 돌아오며 멎습니다
const shut = (t) => smooth(t / SHUT);
const swing = (t) => { const u = clamp(t) - 1; return 1 + 1.9 * u * u * u + 0.9 * u * u; };

/* 벽의 한 점 q에 인화된 사진 */
const PRINT = `
  ${NIGHT}
  uniform vec4 uHang, uEdge; uniform float uDim;
  vec3 print(vec2 q, vec2 e) {
    if (uExpose <= 0.) return uWall;
    vec2 at = vec2(q.x - uHang.x, uHang.y - q.y) / uHang.zw + .5;
    // 가장자리는 벽에 스며듭니다
    float ink = smoothstep(0., uEdge.x, min(at.x, 1. - at.x)) * smoothstep(0., uEdge.y, at.y) * smoothstep(0., uEdge.z, uEdge.w - at.y);
    ink *= 1. - uDim * smoothstep(.56, .3, e.y) * smoothstep(.62, .3, e.x);      // 글이 놓이는 왼쪽 아래는 한 번 더 눌러 둡니다
    return uWall + night(clamp(at, 0., 1.)) * ink * (1. - uWall.r);
  }
  vec3 grain() { return vec3((fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) - .5) * (1.6 / 255.)); } // 어두운 하늘에 층이 지지 않게`;

const PLACE = 'uniform vec2 uView, uMid; vec4 place(vec2 p) { return vec4((p + uMid) / uView * 2., 0., 1.); }';

function blades(shared, wall, photo) {
  return new T.ShaderMaterial({
    depthTest: false, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor,
    defines: photo ? { PHOTO: 1 } : {},
    uniforms: { ...shared, ...photo, uWall: { value: rgb(wall) }, uOpen: { value: 0 }, uSlide: { value: 0 }, uTurn: { value: 0 }, uRelief: { value: 0 }, uFade: { value: 1 }, uHang: { value: new T.Vector4(0, 0, 1, 1) }, uEdge: { value: new T.Vector4() }, uDim: { value: 0 } },
    vertexShader: `${PLACE} varying vec2 vP; void main() { vP = position.xy * uView * .5 - uMid; gl_Position = vec4(position.xy, 0., 1.); }`,
    fragmentShader: `
      varying vec2 vP; uniform vec3 uWall; uniform vec2 uView, uRes; uniform float uOpen, uTurn, uRelief, uFade;
      #ifdef PHOTO
        ${PRINT}
        uniform float uSlide; uniform vec2 uMid;
        // 날과 함께 밀려나고 돌아간 만큼을 되돌려, 이 점에 인화된 사진의 자리를 찾습니다
        vec3 paper(int blade) {
          float c = cos(uTurn), s = sin(uTurn), a = float(blade) * 1.0471976 - .5235988;
          vec2 q = vec2(vP.x * c + vP.y * s, vP.y * c - vP.x * s) - uSlide * vec2(cos(a), sin(a));
          return print(q, (q + uMid) / uView + .5);
        }
      #endif
      float tone(int k) { return 1. + uRelief * .1 * cos(uTurn + float(k) * 1.0471976 - 2.1); } // 빛은 왼쪽 위에서 옵니다
      void main() {
        float s[6], far = -1e9, px = uRes.x / uView.x, unit = uView.y;
        int hit = 0;
        for (int k = 0; k < 6; k++) { float a = uTurn + float(k) * 1.0471976; s[k] = dot(vP, vec2(cos(a), sin(a))) - uOpen; if (s[k] > far) { far = s[k]; hit = k; } }
        for (int k = 0; k < 6; k++) if (s[k] >= 0. && s[(k + 5) % 6] < 0.) { hit = k; break; }
        int over = (hit + 5) % 6;                                   // 이 날 위에 얹힌 이웃 날
        float under = 1. - uRelief * .34 * exp(s[over] / (unit * .055));
        float light = mix(tone(hit) * under + uRelief * .16 * exp(-abs(s[hit]) / 1.1), tone(over), clamp(s[over] * px + .5, 0., 1.));
        float cover = clamp(far * px + .5, 0., 1.);
        float shade = uRelief * .42 * exp(min(far, 0.) / (unit * .06)); // 구멍 속에 지는 그림자
        #ifdef PHOTO
          vec3 wall = paper(hit) + grain();
        #else
          vec3 wall = uWall;
        #endif
        gl_FragColor = vec4(wall * light * cover, cover + (1. - cover) * shade) * uFade;
      }`,
  });
}
function ink(shared, color, wall) {
  return new T.ShaderMaterial({
    depthTest: false, depthWrite: false,
    uniforms: { ...shared, uColor: { value: rgb(color) }, uWall: { value: rgb(wall) }, uSink: { value: 0 }, uAt: { value: new T.Vector4() }, uSize: { value: 1 } },
    vertexShader: `${PLACE} uniform vec4 uAt; uniform float uSize; void main() { gl_Position = place(mat2(uAt.z, uAt.w, -uAt.w, uAt.z) * (position.xy * uSize) + uAt.xy); }`,
    fragmentShader: 'uniform vec3 uColor, uWall; uniform float uSink; void main() { gl_FragColor = vec4(mix(uColor, uWall, uSink), 1.); }',
  });
}

export class Walls {
  /** shades: [{ name: '버건디', size: 0.33, wall: '#…', ink: '#…' }], glyphs: 글자 윤곽을 삼각형으로 나눈 것, photo: 마지막 벽에 붙일 사진 */
  constructor(shades, { em, glyphs }, photo) {
    this.root = new T.Group();
    this.shared = { uRes: RES, uView: { value: new T.Vector2(1, 1) }, uMid: { value: new T.Vector2() } };
    const plane = new T.PlaneGeometry(2, 2);
    const shapes = {};
    const shape = (c) => {
      if (shapes[c]) return shapes[c];
      const { p, i, w } = glyphs[c];
      const pos = new Float32Array((p.length / 2) * 3);
      // 원점을 글자 한가운데로 옮깁니다
      for (let n = 0; n < p.length / 2; n++) { pos[n * 3] = (p[n * 2] - w / 2) / em; pos[n * 3 + 1] = (p[n * 2 + 1] - 374) / em; }
      const g = new T.BufferGeometry();
      g.setAttribute('position', new T.BufferAttribute(pos, 3));
      g.setIndex(i);
      return (shapes[c] = g);
    };
    const add = (g, m, order) => {
      const mesh = new T.Mesh(g, m);
      mesh.frustumCulled = false;
      mesh.renderOrder = order;
      mesh.visible = false;
      this.root.add(mesh);
      return mesh;
    };
    this.drift = 0;   // 글자를 옆으로 미는 거리 (px)
    this.push = 0;    // 벽 속으로 들어가는 정도 (0 – 1). 글자가 커지며 벽에 스밉니다
    this.layers = shades.map((s, n) => ({
      ...s, t: 0,
      sheet: add(plane, blades(this.shared, s.wall, n === shades.length - 1 && photo ? photo.uniforms : null), n * 2 - 40),
      type: [...s.name].map((c) => add(shape(c), ink(this.shared, s.ink, s.wall), n * 2 - 39)),
    }));
  }
  /** 화면 크기와 조리개의 자리. type은 글자가 놓일 높이 (px) */
  layout({ w, h, x, y, type = y }) {
    Object.assign(this, { w, h });
    this.shared.uView.value.set(w, h);
    this.shared.uMid.value.set(x - w / 2, h / 2 - y);
    this.reach = Math.hypot(Math.max(x, w - x), Math.max(y, h - y)) + 8; // 다 열리면 구멍이 화면 밖으로 나갑니다
    for (const l of this.layers) {
      l.px = Math.min(l.size * w, 0.66 * h);
      const step = l.px * 0.845;
      const n = l.type.length;
      l.home = l.type.map((_, i) => {
        const p = [(i - (n - 1) / 2) * step + w / 2 - x, y - type];
        // 닫혔을 때 이 글자가 놓이는 날의 번호. 한가운데 글자는 아래쪽 날에 실립니다
        const a = Math.hypot(...p) < step * 0.2 ? -Math.PI / 2 : Math.atan2(p[1], p[0]);
        return { p, blade: Math.round((a - SIXTH) / SIXTH) };
      });
    }
  }
  /** 마지막 벽에 걸린 사진의 한가운데와 크기 (px). edge: 가장자리가 벽에 스미는 폭 [양옆, 위, 아래, 아래가 끝나는 자리], dim: 글이 놓이는 구석을 어둡게 누르는 정도 */
  hang(x, y, w, h, edge, dim) {
    const u = this.layers[this.layers.length - 1].sheet.material.uniforms;
    const mid = this.shared.uMid.value;
    u.uHang.value.set(x - this.w / 2 - mid.x, this.h / 2 - y - mid.y, w, h);
    u.uEdge.value.set(...edge);
    u.uDim.value = dim;
  }
  /** 마지막 벽의 사진이 화면의 같은 자리에 그대로 보이는 창. 창이 화면보다 커지면 벽과 이어진 자국이 없습니다.
      uExpose는 창에만 따로 있고, uRim은 창틀 둘레가 어두운 정도입니다. 도형의 uv.x는 창의 한가운데가 0, 테두리가 1입니다 */
  porthole(geometry) {
    const wall = this.layers[this.layers.length - 1].sheet.material.uniforms;
    const m = new T.Mesh(geometry, new T.ShaderMaterial({
      uniforms: { ...wall, uExpose: { value: 0 }, uRim: { value: 1 } },
      vertexShader: 'varying float vR; void main() { vR = uv.x; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: `
        varying float vR; uniform vec3 uWall; uniform vec2 uView, uRes, uMid; uniform float uRim;
        ${PRINT}
        void main() {
          vec2 e = gl_FragCoord.xy / uRes;
          vec3 c = print((e - .5) * uView - uMid, e) + grain();
          gl_FragColor = vec4(c * mix(1., smoothstep(1.02, .62, vR), uRim), 1.);
        }`,
    }));
    m.frustumCulled = false;
    return m;
  }
  picture(gl, target, n) {
    const was = [this.layers.map((l) => l.t), this.drift, this.push, gl.getRenderTarget()];
    this.drift = this.push = 0;
    this.jump(n);
    gl.setRenderTarget(target);
    gl.render(this.root, new T.PerspectiveCamera());
    gl.setRenderTarget(was[3]);
    [this.drift, this.push] = [was[1], was[2]];
    this.layers.forEach((l, i) => { l.t = was[0][i]; });
    this.pose(false);
  }
  /** want번째 색까지 닫습니다. 움직이는 동안 true. 벽이 다른 것에 가려져 있으면(hidden) 곧바로 닫거나 엽니다 */
  step(dt, want, calm, hidden = false) {
    const pace = dt / (calm ? 0.28 : TIME);
    let covered = hidden;
    let moving = false;
    for (let k = this.layers.length; k >= 1; k--) {
      const l = this.layers[k - 1];
      const to = k <= want ? 1 : 0;
      const was = l.t;
      const gone = to < was && was > SHUT && !calm ? pace * 4 : pace; // 열 때는 멎어 있던 구간을 얼른 지나 바로 벌어집니다
      if (covered) l.t = to;                                      // 위층에 가려 안 보이니 곧바로 옮깁니다
      else if (!(to === 1 && k < want && l.t === 0)) l.t = clamp(l.t + Math.sign(to - l.t) * Math.min(gone, Math.abs(to - l.t)));
      moving = moving || l.t !== was;
      covered = covered || was === 1 || l.t === 1;
    }
    this.pose(calm);
    return moving;
  }
  jump(want) { this.layers.forEach((l, i) => { l.t = i < want ? 1 : 0; }); this.pose(false); }
  /** 다 닫힌 층 가운데 맨 위 (없으면 0) */
  get base() { for (let k = this.layers.length; k >= 1; k--) if (this.layers[k - 1].t === 1) return k; return 0; }
  pose(calm) {
    const base = this.base;
    this.layers.forEach((l, i) => {
      const on = l.t > 0 && i + 1 >= base;
      l.sheet.visible = on;
      const u = l.sheet.material.uniforms;
      l.open = calm ? 0 : this.reach * (1 - shut(l.t));
      l.turn = calm ? 0 : SWING * (1 - swing(l.t));
      u.uOpen.value = l.t === 1 || calm ? -this.reach * 2 : l.open;
      u.uTurn.value = l.turn;
      u.uSlide.value = l.t === 1 || calm ? 0 : (l.open * 2) / Math.sqrt(3);
      u.uRelief.value = calm ? 0 : 1 - smooth((l.t - 0.62) / 0.38);
      u.uFade.value = calm ? smooth(l.t) : 1;
      l.type.forEach((m, n) => {
        m.visible = on && (!calm || l.t > 0.5) && this.push < 0.7;
        if (!m.visible) return;
        // 글자는 하나씩 조금 늦게 따라와 멎습니다
        const t = calm ? 1 : clamp(l.t * 1.12 - 0.04 * n);
        const { p, blade } = l.home[n];
        const turn = SWING * (1 - swing(t));
        const slide = (this.reach * (1 - shut(t)) * 2) / Math.sqrt(3);
        const a = blade * SIXTH - SIXTH / 2;
        const [x, y] = [p[0] + slide * Math.cos(a) + this.drift, p[1] + slide * Math.sin(a)];
        const [c, s] = [Math.cos(turn), Math.sin(turn)];
        const near = 1 + 2.4 * this.push;
        m.material.uniforms.uAt.value.set((x * c - y * s) * near, (x * s + y * c) * near, c, s);
        m.material.uniforms.uSize.value = l.px * near;
        m.material.uniforms.uSink.value = smooth(this.push * 1.5);
      });
    });
  }
  /** 화면의 한 점(px)을 덮고 있는 맨 위 색의 번호. 종이가 보이면 0 */
  at(x, y) {
    const [u, v] = [x - this.w / 2 - this.shared.uMid.value.x, this.h / 2 - y - this.shared.uMid.value.y];
    for (let k = this.layers.length; k >= 1; k--) {
      const l = this.layers[k - 1];
      if (l.t === 1) return k;
      if (l.t === 0) continue;
      for (let i = 0; i < 6; i++) if (u * Math.cos(l.turn + i * SIXTH) + v * Math.sin(l.turn + i * SIXTH) >= l.open) return k;
    }
    return 0;
  }
}
