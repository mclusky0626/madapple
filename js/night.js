/* =====================================================================
   밤 사진. 한자리에서 조리개만 바꿔 찍은 사진 여덟 장이 바탕입니다.

   여덟 장을 겹쳐 흐리면 불빛의 가장자리가 두 겹으로 보입니다. 그래서 사진마다 '번지기 전의 빛'을 되찾아
   그 사이 크기의 구멍으로 다시 번지게 한 중간 장면 마흔 장을 미리 만들어 끼웠습니다.
   이웃한 두 장은 빛망울의 지름이 1%도 다르지 않으므로, 이제 둘을 섞기만 하면 빛망울이 매끄럽게 줄어듭니다.

     const night = new Night();
     night.load(stage.gl);        그림 세 장 받기
     night.set(u);                0(활짝 연 조리개) – 3(다 조인 조리개)
     night.uniforms, NIGHT        사진을 그릴 셰이더에 넣는 값과 함수
   ===================================================================== */
import { T, asset, clamp } from './stage.js';

/* 장면은 그림 세 장에 바둑판처럼 놓여 있습니다. 크게 번진 앞쪽은 절반 크기로도 충분합니다 */
export const SHEETS = [
  { file: 'night-1.webp', from: 0, cols: 4, cell: [480, 320], pad: [4, 2], size: [472, 315], soft: 1 },
  { file: 'night-2.webp', from: 28, cols: 2, cell: [960, 640], pad: [8, 5], size: [944, 630], soft: 0 },
  { file: 'night-3.webp', from: 38, cols: 2, cell: [960, 640], pad: [8, 5], size: [944, 630], soft: 0 },
];
const LAST = 47;
export const RATIO = 944 / 630;
/* 조리개 눈금 0·1·2·3이 놓일 장면과 그 자리의 기울기 */
const STOPS = [[0, 19.5], [19, 18], [36, 14], [47, 8]];

const sheetOf = (n) => (n < 28 ? 0 : n < 38 ? 1 : 2);
/** 조리개 눈금(0 – 3)에 맞는 장면. 소수는 다음 장면과 섞을 비율입니다 */
export function frameAt(u) {
  const i = Math.min(2, Math.floor(u));
  const t = u - i;
  const [[a, m], [b, n]] = [STOPS[i], STOPS[i + 1]];
  return clamp((1 + 2 * t) * (1 - t) ** 2 * a + t * (1 - t) ** 2 * m + t * t * (3 - 2 * t) * b + t * t * (t - 1) * n, 0, LAST);
}
/** 장면이 놓인 그림과 그 안의 자리 [그림 번호, x, y, 너비, 높이] */
export function cellOf(frame) {
  const n = sheetOf(frame);
  const { from, cols, cell, pad, size } = SHEETS[n];
  const c = frame - from;
  return [n, (c % cols) * cell[0] + pad[0], Math.floor(c / cols) * cell[1] + pad[1], ...size];
}

/* 사진 한 점의 색. at은 사진 안의 자리 (0 – 1, 왼쪽 위에서) */
export const NIGHT = `
  uniform sampler2D uNightA, uNightB; uniform vec4 uCellA, uCellB; uniform vec3 uKindA, uKindB; uniform float uNightMix, uExpose;
  // 크게 늘려도 각이 지지 않게 이웃 네 칸을 곡선으로 잇습니다. 흐린 장면은 더 매끄럽게, 또렷한 장면은 더 또렷하게
  vec3 grain4(sampler2D t, vec4 cell, vec3 kind, vec2 at) {
    vec2 px = vec2(textureSize(t, 0)), p = cell.xy + clamp(at * cell.zw, vec2(1.5), cell.zw - 1.5);
    vec2 i = floor(p - .5) + .5, f = p - i, g = 1. - f; vec3 o;
    if (kind.z > .5) {
      vec2 w0 = g * g * g / 6., w3 = f * f * f / 6., w1 = 2. / 3. - f * f * (2. - f) * .5, w2 = 1. - w0 - w1 - w3;
      vec2 a = w0 + w1, b = w2 + w3, u = i - 1. + w1 / a, v = i + 1. + w3 / b;
      o = texture2D(t, u / px).rgb * a.x * a.y + texture2D(t, vec2(v.x, u.y) / px).rgb * b.x * a.y + texture2D(t, vec2(u.x, v.y) / px).rgb * a.x * b.y + texture2D(t, v / px).rgb * b.x * b.y;
    } else {
      vec2 w0 = f * (-.5 + f * (1. - .5 * f)), w1 = 1. + f * f * (-2.5 + 1.5 * f), w2 = f * (.5 + f * (2. - 1.5 * f)), w3 = f * f * (-.5 + .5 * f), w = w1 + w2;
      vec2 a = i - 1., b = i + w2 / w, c = i + 2.;
      vec4 s = vec4(texture2D(t, vec2(b.x, a.y) / px).rgb, 1.) * w.x * w0.y + vec4(texture2D(t, vec2(a.x, b.y) / px).rgb, 1.) * w0.x * w.y + vec4(texture2D(t, b / px).rgb, 1.) * w.x * w.y
        + vec4(texture2D(t, vec2(c.x, b.y) / px).rgb, 1.) * w3.x * w.y + vec4(texture2D(t, vec2(b.x, c.y) / px).rgb, 1.) * w.x * w3.y;
      o = clamp(s.rgb / s.a, 0., 1.);
    }
    return o;
  }
  vec3 night(vec2 at) {
    vec3 c = mix(grain4(uNightA, uCellA, uKindA, at), grain4(uNightB, uCellB, uKindB, at), uNightMix);
    if (uExpose < .999) { // 셔터가 열리듯, 밝은 불빛부터 먼저 떠오릅니다
      vec3 l = -log(1. - .985 * pow(c, vec3(2.2)));
      c = pow((1. - exp(-l * uExpose)) / .985, vec3(1. / 2.2));
    }
    return c;
  }`;

export class Night {
  constructor() {
    const blank = new T.DataTexture(new Uint8Array([20, 20, 22, 255]), 1, 1);
    blank.needsUpdate = true;
    this.uniforms = {
      uNightA: { value: blank }, uNightB: { value: blank }, uCellA: { value: new T.Vector4(0, 0, 1, 1) }, uCellB: { value: new T.Vector4(0, 0, 1, 1) },
      uKindA: { value: new T.Vector3() }, uKindB: { value: new T.Vector3() }, uNightMix: { value: 0 }, uExpose: { value: 0 },
    };
    this.ready = false;
    this.u = 0;
  }
  /** 그림을 받아 하나씩 GPU에 올립니다. 한꺼번에 올리면 화면이 잠깐 멎습니다 */
  load(gl) {
    if (!this._load) {
      this._load = Promise.all(SHEETS.map(async (s) => {
        const r = await fetch(asset(`assets/iphone/${s.file}`));
        const img = await createImageBitmap(await r.blob());
        const t = new T.Texture(img);
        t.flipY = false;
        t.generateMipmaps = false;
        t.minFilter = t.magFilter = T.LinearFilter;
        t.needsUpdate = true;
        return t;
      })).then(async (list) => {
        for (const t of list) {
          await new Promise((ok) => (window.requestIdleCallback ? requestIdleCallback(ok, { timeout: 300 }) : setTimeout(ok, 60)));
          gl.initTexture(t);
        }
        this.sheets = list;
        this.ready = true;
        this.set(this.u);
      }).catch(() => { this._load = null; });
    }
    return this._load;
  }
  /** 조리개 눈금 (0 – 3) */
  set(u) {
    this.u = clamp(u, 0, 3);
    if (!this.ready) return;
    const at = frameAt(this.u);
    const lo = Math.min(LAST - 1, Math.floor(at));
    [['A', lo], ['B', lo + 1]].forEach(([k, frame]) => {
      const [n, ...cell] = cellOf(frame);
      this.uniforms[`uNight${k}`].value = this.sheets[n];
      this.uniforms[`uCell${k}`].value.set(...cell);
      this.uniforms[`uKind${k}`].value.set(0, 0, SHEETS[n].soft);
    });
    this.uniforms.uNightMix.value = at - lo;
  }
}
