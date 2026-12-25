/* =====================================================================
   화면 속 앱의 그림.

   앱을 웹 요소로 띄워 3D에 겹치면, 카메라가 조금만 움직여도 브라우저가 그 앱을 통째로 다시 칠합니다. 그래서 앱은 미리 찍어 둔 그림으로 두고
   (tools/screens) 3D 면에 바로 붙입니다. 화면은 한 장이라 창이 몇 개여도 무겁지 않습니다.

     const prints = new Prints(stage);
     const map = await prints.load('music');            T.Texture. { srgb: true }면 조명을 받는 재질에 쓸 색으로 읽습니다
                                                        { slow: true }면 넘기는 중에도 끊기지 않게 한 프레임에 몇 줄씩 나누어 올립니다
     prints.step();                                     프레임마다. 새로 채운 것이 있으면 true

   앨범 표지는 저장소에 담지 않습니다. 그림에는 표지 자리가 뚫려 있고, 표지는 Apple 서버에서 받는 대로 한 프레임에 한 칸씩 끼웁니다.
   ===================================================================== */
import { T, asset, picture } from './stage.js';

const Kit = window.Kit;
const canvas = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });
/** 곧 3D로 옮길 그림을 그릴 붓. 그래픽카드를 쓰는 2D 캔버스는 바탕 그림을 통째로 올렸다 내리느라 0.05초씩 멈추므로, 작은 조각은 CPU로 그립니다 */
const brush = (c) => c.getContext('2d', { willReadFrequently: true });
/** 표지의 주인: 앨범, 재생 목록, 아티스트 */
export const owner = (id) => { const d = Kit.data; return d.ALBUMS[id] || d.LISTS[id] || d.FACES[id] || d.LISTS.oshi; };

/** 찍어 둔 그림에 글을 더 적을 때의 글꼴. 그림 속의 글과 같은 Inter이고, Apple 기기에서는 이미 들어 있는 글꼴이라 받지 않습니다 */
export const FONT = '-apple-system, BlinkMacSystemFont, "SF Pro Text", "Kit Inter", system-ui, sans-serif';
let face = null;
export function letters() {
  if (!face) face = /Mac|iP(hone|ad|od)/.test(navigator.platform) ? Promise.resolve() : new FontFace('Kit Inter', `url(${asset('kit/fonts/inter-latin.woff2')})`, { weight: '100 900' }).load().then((f) => { document.fonts.add(f); }, () => {});
  return face;
}

/** 표지 한 장. 받지 못하면 그 앨범의 색으로 만든 음반을 돌려줍니다. side: 화면 가득 다가오는 표지라면 받을 한 변의 크기 (보통은 600) */
const kept = new Map();
export function cover(id, small = false, side = 0) {
  const key = id + small + side;
  if (!kept.has(key)) {
    kept.set(key, new Promise((ok) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';                    // 3D에 붙이려면 필요합니다
      img.onload = () => img.decode().catch(() => {}).then(() => ok(img));
      img.onerror = () => ok(side ? cover(id) : record(id, small ? 120 : 600));
      img.src = side ? Kit.cover(id).replace('600x600', `${side}x${side}`) : Kit.cover(id, small);
    }));
  }
  return kept.get(key);
}
export function record(id, n) {
  const c = canvas(n, n);
  const x = brush(c);
  const { tint, accent } = owner(id);
  x.fillStyle = tint;
  x.fillRect(0, 0, n, n);
  for (const [r, k] of [[0.31, accent], [0.04, tint]]) { x.fillStyle = k; x.beginPath(); x.arc(n / 2, n / 2, n * r, 0, 7); x.fill(); }
  return c;
}
/** 모서리가 둥근 네모를 그을 길에 더합니다. Safari 15에는 roundRect가 없습니다 */
export function round(x, l, t, w, h, r) {
  if (x.roundRect) { x.roundRect(l, t, w, h, r); return; }
  x.moveTo(l + r, t);
  for (const [a, b, c, d] of [[l + w, t, l + w, t + h], [l + w, t + h, l, t + h], [l, t + h, l, t], [l, t, l + w, t]]) x.arcTo(a, b, c, d, r);
  x.closePath();
}
/** 모서리를 미리 둥글린 작은 표지의 주소. CSS로 둥글리면 브라우저가 그 그림을 처음 칠하는 순간에 0.1초 멈춥니다 */
export async function chip(id, curve) {
  const img = await cover(id, true);
  const c = canvas(128, 128);
  const x = brush(c);
  x.beginPath();
  round(x, 0, 0, 128, 128, 128 * curve);
  x.clip();
  fill(x, img, 0, 0, 128, 128);
  return c.toDataURL();
}
/** 네모 (x, y, w, h)에 그림을 넘치지 않게 채웁니다 */
export function fill(c, img, x, y, w, h) {
  const [iw, ih] = [img.naturalWidth || img.width, img.naturalHeight || img.height];
  const k = Math.max(w / iw, h / ih);
  c.drawImage(img, (iw - w / k) / 2, (ih - h / k) / 2, w / k, h / k, x, y, w, h);
}
/** 색을 다듬지 않고 찍힌 그대로 내보낼 그림 */
export function plain(img, srgb = false) {
  const t = new T.Texture(img);
  if (srgb) t.colorSpace = T.SRGBColorSpace;
  t.flipY = false;
  t.anisotropy = 8;
  t.needsUpdate = true;
  return t;
}

/** 크기만 잡아 둔 빈 그림. 내용은 strips로 한 조각씩 채웁니다. mips면 멀리서 볼 작은 그림들도 함께 둡니다 */
export function empty(w, h, { srgb = false, mips = false } = {}) {
  const t = new T.FramebufferTexture(w, h);
  if (srgb) t.colorSpace = T.SRGBColorSpace;
  t.magFilter = T.LinearFilter;
  t.minFilter = mips ? T.LinearMipmapLinearFilter : T.LinearFilter;
  t.flipY = false;
  if (mips) t.anisotropy = 8;
  return t;
}
/** 큰 그림 img를 위에서부터 몇 줄씩 map에 올립니다. 한 번에 올리면 화면이 0.03초씩 멎으므로 조각마다 쉬어 갈 수 있게 했습니다. under(x, y, h)는 그림 밑에 먼저 칠할 것입니다 */
export function* strips(gl, img, map, under) {
  const [W, H] = [img.width, img.height];
  const rows = Math.max(16, Math.round(288000 / W));
  const c = canvas(W, rows);
  const x = brush(c);
  const strip = plain(c, map.colorSpace === T.SRGBColorSpace);
  gl.initTexture(map);
  yield;
  for (let y = 0; y < H; y += rows) {
    const h = Math.min(rows, H - y);
    if (under) under(x, y, h);
    x.drawImage(img, 0, y, W, h, 0, 0, W, h);
    map.generateMipmaps = y + h >= H && map.minFilter !== T.LinearFilter;    // 작은 그림들은 마지막 조각을 올릴 때 한 번만 만듭니다
    gl.copyTextureToTexture(strip, map, { min: { x: 0, y: 0 }, max: { x: W, y: h } }, O.set(0, y));
    yield;
  }
}

let slots = null;
const O = new T.Vector2();

export class Prints {
  constructor(stage) { this.stage = stage; this.todo = []; }
  /** 그림 속 표지와 값의 자리 (tools/screens가 적은 slots.json). load가 끝난 뒤에 읽습니다 */
  page(name) { return this.book[name]; }
  async load(name, { srgb = false, slow = false } = {}) {
    slots = slots || fetch(asset('assets/screens/slots.json')).then((r) => r.json());
    const src = `assets/screens/${name}.webp`;
    const [img, book] = await Promise.all([slow ? fetch(asset(src)).then((r) => r.blob()).then((b) => createImageBitmap(b)) : picture(src), slots]);
    this.book = book;
    const page = book[name];
    if (!page || !page.slots.length) { const t = plain(img, srgb); this.stage.gl.initTexture(t); return t; }
    // 표지가 오기 전에는 그 앨범의 색을 깔아 둡니다
    const [W, H] = [img.naturalWidth || img.width, img.naturalHeight || img.height];
    const k = W / page.w;
    const box = page.slots.map(([id, l, t, w, h]) => {
      const [x0, y0] = [Math.max(0, Math.floor(l * k)), Math.max(0, Math.floor(t * k))];
      const [x1, y1] = [Math.min(W, Math.ceil((l + w) * k)), Math.min(H, Math.ceil((t + h) * k))];
      return { id, small: w * k < 130, at: [x0, y0, x1 - x0, y1 - y0], put: [l * k - x0, t * k - y0, w * k, h * k] };
    });
    const map = await (slow ? this.pour(img, box, srgb) : this.whole(img, box, W, H, srgb));
    for (const b of box) if (b.at[2] > 0 && b.at[3] > 0) cover(b.id, b.small).then((art) => this.todo.push(() => {
      const [sx, sy, w, h] = b.at;
      const p = canvas(w, h);
      const y = brush(p);
      fill(y, art, ...b.put);
      y.drawImage(img, sx, sy, w, h, 0, 0, w, h);
      const patch = plain(p, srgb);
      this.stage.gl.copyTextureToTexture(patch, map, null, O.set(sx, sy));
      patch.dispose();
      return true;
    }));
    return map;
  }
  /** 한 번에 올립니다 */
  whole(img, box, W, H, srgb) {
    const c = canvas(W, H);
    const x = c.getContext('2d');
    for (const b of box) { x.fillStyle = owner(b.id).tint; x.fillRect(...b.at); }
    x.drawImage(img, 0, 0);
    const map = plain(c, srgb);
    this.stage.gl.initTexture(map);
    return map;
  }
  /** 한 프레임에 한 조각씩 올립니다. 다 올린 뒤에 돌려줍니다 */
  pour(img, box, srgb) {
    const map = empty(img.width, img.height, { srgb, mips: true });
    const job = strips(this.stage.gl, img, map, (x, y, h) => {
      for (const b of box) if (b.at[1] < y + h && b.at[1] + b.at[3] > y) { x.fillStyle = owner(b.id).tint; x.fillRect(b.at[0], b.at[1] - y, b.at[2], b.at[3]); }
    });
    return new Promise((ok) => {
      const turn = () => { if (job.next().done) ok(map); else this.todo.unshift(turn); };
      this.todo.push(turn);
    });
  }
  /** 받아 둔 것을 하나 끼웁니다 */
  step() { const f = this.todo.shift(); return f ? !!f() : false; }
}
