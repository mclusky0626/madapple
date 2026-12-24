/* =====================================================================
   화면 속 앱을 그림으로 찍습니다.

     git archive backup/2026-12-24-hands-on | tar -x -C ../hands-on
     node tools/screens/shoot.mjs ../hands-on [이름…]

   앱이 진짜 웹 요소로 돌아가던 판(backup/2026-12-24-hands-on)을 열어, 앱 하나하나를 반듯하게 펴 놓고 찍습니다.
   앨범 표지와 아티스트 사진은 저장소에 담지 않으므로, 그 자리를 검게 한 번, 희게 한 번 채워 두 장을 찍습니다.
   두 장이 다른 만큼이 표지가 비칠 구멍입니다. 구멍의 자리는 assets/screens/slots.json에 적습니다.
   표지는 페이지가 열릴 때 Apple 서버에서 받아 구멍 밑에 끼웁니다(js/print.js).

   설치된 Chrome을 DevTools 규약으로 다루므로 따로 받을 것이 없습니다. 글꼴은 저장소의 Inter와 이 컴퓨터의 Noto Sans KR, Cascadia Code입니다(모두 OFL).
   ===================================================================== */
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { existsSync, readFileSync } from 'node:fs';
import { mkdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { extname, join, normalize, resolve } from 'node:path';

const OUT = resolve(import.meta.dirname, '../../assets/screens');
const [from = '.', ...only] = process.argv.slice(2);
const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));

/* 찍을 것. el: 겹쳐 찍을 요소들, w × h: 크기(pt), k: 배율, clear: 바탕이 비치는 그대로 둘지, prep: 찍기 전에 할 일, crop: 그 가운데 남길 네모, mark: 함께 적어 둘 자리, q: webp 품질 */
const WIN = (id) => `document.querySelector('.win--${id}')`;
const DOTS = "for (const id of ['music', 'pages', 'photo', 'code', 'phone']) __page.stage && document.querySelectorAll('.dk').forEach((n) => { if (n.dataset.app === id) n.classList.add('is-on'); })";
const MENU = (id) => `${DOTS}; __page.desk.front('${id}')`;
const CODE = (on) => `const c = __page.apps.code;
  for (const k of ['lid', 'turn', 'apart']) { const n = c.at[k]; n.textContent = '\\u00a0'; n.style.cssText = 'min-width:0;width:64px'; }
  c.set('color', '${on ? 'space black' : 'silver'}'); c.set('gravity', ${on}); c.set('play', ${on});
  c.el.querySelectorAll('li').forEach((n) => n.classList.remove('is-at'))`;
const MAC = {
  desk: { el: ['.desk:not(.desk--over)', '.desk--over'], w: 1352, h: 882, k: 2, prep: MENU('music'), q: 0.92 },
  ...Object.fromEntries(['music', 'finder', 'pages', 'photo', 'code', 'phone'].map((id) => [`menu-${id}`, { el: ['.desk:not(.desk--over)', '.desk--over'], w: 520, h: 37, k: 2, prep: MENU(id), q: 0.92 }])),
  music: { el: ['.win--music'], w: 960, h: 661, k: 2 },
  pages: { el: ['.win--pages'], w: 900, h: 640, k: 2, prep: `__page.apps.pages.make(); ${WIN('pages')}.querySelector('.pd__top h2').textContent = 'madapple'; __page.apps.pages.caret.style.display = 'none'` },
  finder: { el: ['.win--finder'], w: 720, h: 440, k: 2 },
  photo: { el: ['.win--photo'], w: 800, h: 480, k: 2, prep: 'await __page.apps.photo.load(); __page.apps.photo.set(1.6)', q: 0.9 },
  // 코드의 값은 3D에서 숫자를 굴려 넣으므로 비워 두고, 칸의 너비를 고정합니다. code-on은 값이 뒤집혔을 때의 여덟째 – 열한째 줄, digits는 숫자 띠입니다
  code: { el: ['.win--code'], w: 640, h: 488, k: 2, prep: CODE(false), mark: "return Object.fromEntries(Object.entries(__page.apps.code.at).map(([k, n]) => { const r = n.getBoundingClientRect(); return [k, [r.left, r.top, r.width, r.height].map((v) => +v.toFixed(2))]; }));" },
  'code-on': { el: ['.win--code'], w: 640, h: 488, k: 2, prep: CODE(true), crop: 'return [0, 319, 640, 132];' },
  digits: { el: ['.win--code'], w: 640, h: 488, k: 4, prep: `${CODE(false)}; const n = c.at.turn; n.textContent = '0123456789\u2212'; n.style.width = 'max-content'`, crop: 'const n = __page.apps.code.at.turn, g = document.createRange(); g.selectNodeContents(n); const [b, p] = [g, n].map((x) => x.getBoundingClientRect()); return [b.left, p.top + 1, b.width, p.height - 2];', mark: 'return {};' },
  phone: { el: ['.device'], w: 375, h: 812, k: 3 },
};
/* iPad. now는 음악 앱에서 검은 바탕에 흰 단추만, words는 곡마다의 제목과 감상 노트만 남긴 것입니다. 밝은 만큼 흰색을 얹습니다. 바탕과 표지는 3D에서 그립니다.
   sheet는 숫자를 비운 표와 막대를 뺀 그래프입니다 */
const OPEN = (app) => `const { pad, music, numbers } = __page; pad.el.inert = false; pad.el.classList.remove('is-asleep'); pad.lock(false); pad.home(true); ${app ? `pad.open('${app}', null, true);` : ''}
  document.querySelector('.device__wake').style.display = 'none'`;
const HIDE = (q) => `document.head.insertAdjacentHTML('beforeend', '<style>${q} { visibility: hidden !important; opacity: 0 !important; }</style>')`;
const MASK = (at, q) => `${OPEN('music')}; music.at = ${at}; music.showTrack(); music.openNow('notes'); ${HIDE(`.pad__desk, .mus__main, .mus__side, .mus__bar, .np__bg, .np__art, ${q}`)}; document.head.insertAdjacentHTML('beforeend', '<style>.pad, .pad__win, .mus, .np { background: #000 !important; } .np__notes button { opacity: 1 !important; }</style>')`;
const PAD = {
  home: { el: ['.device'], w: 1376, h: 1032, k: 1.5, prep: OPEN(''), q: 0.9 },
  now: { el: ['.device'], w: 1376, h: 1032, k: 1.5, q: 0.92, prep: MASK(0, '.np__name, .np__notes, .np__time, .np__clock span:not(:nth-child(2)), .np__ctl .big') },
  ...Object.fromEntries(['value', 'idol', 'kickback', 'mayonaka'].map((id, i) => [`words-${id}`, { el: ['.device'], w: 1376, h: 1032, k: 1.5, q: 0.92, prep: MASK(i, '.np > :not(.np__left, .np__notes), .np__left > :not(.np__name), .pad__status, .pad__home') }])),
  // 공연 동안 화면을 가로지르는 큰 제목. 한 줄이 128pt입니다
  title: { el: ['.device'], w: 1024, h: 512, k: 2, q: 0.92, prep: `const d = document.querySelector('.device'); d.style.cssText = 'width:1024px;height:512px;background:#000;color:#fff'; d.innerHTML = [['Value', 158], ['Idol', 158], ['KICK BACK', 158], ['Mayonaka no Door', 112]].map(([t, n]) => '<div style="height:128px;line-height:128px;padding-left:8px;white-space:nowrap;font:900 ' + n + 'px/124px \\'Kit Inter\\';letter-spacing:-.05em">' + t + '</div>').join('')`,
    mark: "return [...document.querySelectorAll('.device > div')].map((n) => { const g = document.createRange(); g.selectNodeContents(n); return +g.getBoundingClientRect().width.toFixed(1); });" },
  sheet: { el: ['.device'], w: 1376, h: 1032, k: 2, q: 0.92, prep: `${OPEN('numbers')}; numbers.fill(); numbers.el.setAttribute('data-deep', ''); numbers.el.querySelectorAll('.is-on').forEach((n) => n.classList.remove('is-on')); ${HIDE('.tb__sel, .num [id$="-1"].c:not(.c--h) > *')}` },
};
/* iPhone. feed는 아래 막대와 상태 막대를 뺀 음악 앱을 끝까지 길게 편 것입니다. 넘기는 만큼 화면 속에서 흘러갑니다.
   bars는 유리에 얹힐 아이콘과 상태 막대만 비치는 바탕에 남긴 것입니다. 유리는 3D에서 만들고(js/pool.js), 곡의 이름은 그때그때 적습니다 */
const FEED = (h, open = '') => `const { app } = __page; ${open}; document.querySelector('.device').style.height = '${h}px';
  document.head.insertAdjacentHTML('beforeend', '<style>.mapp__bars, .mapp__status, .mapp__edge, .mapp__back, .device__wake, .device__casts { display: none !important; }</style>'); app.el.classList.remove('is-idle')`;
const PHONE = {
  'feed-home': { el: ['.device'], w: 375, h: 1682, k: 3, prep: FEED(1682), q: 0.9 },
  ...Object.fromEntries([['oshi', 1193], ['night', 1249], ['anime', 1379]].map(([id, h]) => [`feed-${id}`, { el: ['.device'], w: 375, h, k: 3, prep: FEED(h, `app.visit('list:${id}')`), q: 0.9 }])),
  bars: { el: ['.device'], w: 375, h: 812, k: 3, q: 0.92, clear: true, prep: `document.head.insertAdjacentHTML('beforeend', '<style>.device__app, .mapp { background: none !important; } .mapp__fit, .mapp__nav, .mapp__edge, .mapp__back, .device__wake, .device__casts, .gk, .tb__cap, glass-mini-player > * { display: none !important; }</style>')` },
};
const PAGES = { 'mac.html': MAC, 'ipad.html': PAD, 'iphone.html': PHONE };

/* ---------- 작은 서버와 Chrome ---------- */
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.glb': 'model/gltf-binary', '.m4a': 'audio/mp4', '.woff2': 'font/woff2' };
const root = resolve(from);
const server = await new Promise((ok) => {
  const s = createServer(async (q, r) => {
    try {
      let p = normalize(join(root, decodeURIComponent(new URL(q.url, 'http://x').pathname)));
      if (!p.startsWith(root)) throw 0;
      if ((await stat(p)).isDirectory()) p = join(p, 'index.html');
      const b = await readFile(p);
      r.writeHead(200, { 'content-type': TYPES[extname(p)] || 'application/octet-stream', 'cache-control': 'no-store' });
      r.end(b);
    } catch { r.writeHead(404); r.end(); }
  }).listen(0, '127.0.0.1', () => ok(s));
});
const url = `http://127.0.0.1:${server.address().port}/`;
const CHROME = ['C:/Program Files/Google/Chrome/Application/chrome.exe', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/opt/pw-browsers/chromium'].find(existsSync);
const home = join(tmpdir(), `screens-${process.pid}`);
await mkdir(home, { recursive: true });
const chrome = spawn(CHROME, [`--user-data-dir=${home}`, '--headless=new', '--remote-debugging-port=0', '--no-first-run', '--no-default-browser-check', '--mute-audio', '--window-size=1440,900', 'about:blank'], { stdio: 'ignore' });
let port;
for (let i = 0; i < 200 && !port; i++) { await wait(50); try { port = readFileSync(join(home, 'DevToolsActivePort'), 'utf8').split('\n'); } catch { /* 아직 */ } }
const ws = new WebSocket(`ws://127.0.0.1:${port[0]}${port[1]}`);
await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = no; });
const calls = new Map();
let n = 0;
ws.onmessage = (m) => { const d = JSON.parse(m.data); const c = calls.get(d.id); if (!c) return; calls.delete(d.id); if (d.error) c[1](new Error(d.error.message)); else c[0](d.result); };
const send = (method, params = {}, sessionId) => new Promise((ok, no) => { calls.set(++n, [ok, no]); ws.send(JSON.stringify({ id: n, method, params, sessionId })); });

/* 시계는 언제 찍어도 같게: 2007년 1월 9일 화요일 오전 9시 41분 */
const CLOCK = 'const Was = Date; window.Date = class extends Was { constructor(...a) { if (a.length) super(...a); else super(2007, 0, 9, 9, 41); } static now() { return Was.now(); } };';
/* 표지 자리의 이름. Apple 주소 속 그림 이름으로 찾습니다 */
const NAME = `(src) => { const d = Kit.data; for (const [k, a] of Object.entries(d.ALBUMS)) if (src.includes(a.pic)) return k; for (const [k, a] of Object.entries(d.LISTS)) { if (src.includes(a.live)) return '~' + k; if (a.pic !== (Object.values(d.FACES).find((f) => f.pic === a.pic) || {}).pic && src.includes(a.pic)) return k; } for (const [k, a] of Object.entries(d.FACES)) if (src.includes(a.pic)) return k; return ''; }`;

async function shoot(page, id, o) {
  const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
  const s = (m, p) => send(m, p, sessionId);
  const run = async (expression) => { const r = await s('Runtime.evaluate', { expression: `(async () => { ${expression} })()`, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(`${id}: ${r.exceptionDetails.exception?.description}`); return r.result.value; };
  await s('Page.enable');
  await s('Emulation.setDeviceMetricsOverride', { width: 1440, height: Math.max(1040, o.h), deviceScaleFactor: 1, mobile: false });
  await s('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  await s('Page.addScriptToEvaluateOnNewDocument', { source: CLOCK });
  await s('Page.navigate', { url: url + page });
  for (let i = 0; i < 300; i++) { await wait(100); try { if (await run('return !!window.__ready')) break; } catch { /* 넘어가는 중 */ } }
  if (o.prep) await run(o.prep);
  await wait(900);
  // 요소만 남기고 반듯하게 폅니다. 모서리는 3D 도형이 깎으므로 네모난 채로 둡니다
  await run(`
    const box = document.createElement('div');
    box.style.cssText = 'position:fixed;left:0;top:0;width:${o.w}px;height:${o.h}px;z-index:99999;overflow:hidden';
    const list = ${JSON.stringify(o.el)}.map((q) => document.querySelector(q));
    for (const el of list) { box.append(el); el.removeAttribute('hidden'); el.style.cssText += ';transform:none!important;visibility:visible!important;opacity:1!important;--r:0px;border-radius:0!important;box-shadow:none!important'; }
    for (const el of [...document.body.children]) if (!el.matches('svg')) el.style.setProperty('display', 'none', 'important'); // 유리를 굴절시키는 SVG 필터는 남겨 둡니다
    document.body.append(box);
    document.documentElement.style.background = document.body.style.background = 'transparent';
    document.head.insertAdjacentHTML('beforeend', '<style>.win::after { display: none !important; } .device__app, .mapp { border-radius: 0 !important; } *, *::before, *::after { animation: none !important; transition: none !important; }</style>');
    window.requestAnimationFrame = () => 0;
    return true;`);
  const slots = await run(`
    const name = ${NAME};
    const solid = (c) => 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8"><path fill="' + c + '" d="M0 0h8v8H0z"/></svg>');
    const out = [];
    const all = [...document.images].filter((n) => /mzstatic/.test(n.currentSrc || n.src) && n.checkVisibility({ opacityProperty: true, visibilityProperty: true }));
    window.__fill = async (c) => { for (const n of all) { n.loading = 'eager'; n.src = solid(c); } await Promise.all(all.map((n) => n.decode().catch(() => {}))); await new Promise((ok) => setTimeout(ok, 250)); };
    for (const n of all) {
      const r = n.getBoundingClientRect();
      if (r.width < 2 || r.right <= 0 || r.bottom <= 0 || r.left >= ${o.w} || r.top >= ${o.h}) continue;
      out.push([name(n.currentSrc || n.src), ...[r.left, r.top, r.width, r.height].map((v) => +v.toFixed(2))]);
    }
    return out;`);
  const box = o.crop ? await run(o.crop) : [0, 0, o.w, o.h];
  const marks = o.mark && await run(o.mark);
  await s('Emulation.setDefaultBackgroundColorOverride', { color: { r: 0, g: 0, b: 0, a: 0 } });
  const snap = async (c) => { await run(`await __fill('${c}'); return true;`); return (await s('Page.captureScreenshot', { format: 'png', clip: { x: box[0], y: box[1], width: box[2], height: box[3], scale: o.k } })).data; };
  const black = await snap('#000');
  const white = slots.length ? await snap('#fff') : black;
  // 두 장의 차이가 구멍입니다. 구멍이 아닌 곳은 또렷하게 남습니다
  const webp = await run(`
    const load = async (d) => { const i = new Image(); i.src = 'data:image/png;base64,' + d; await i.decode(); const c = new OffscreenCanvas(i.width, i.height); const x = c.getContext('2d'); x.drawImage(i, 0, 0); return x.getImageData(0, 0, i.width, i.height); };
    const [a, b] = [await load('${black}'), await load('${white}')];
    for (let i = 0; i < a.data.length; i += 4) {
      const gap = Math.max(b.data[i] - a.data[i], b.data[i + 1] - a.data[i + 1], b.data[i + 2] - a.data[i + 2]);
      const k = 1 - gap / 255;
      if (gap > 1) for (let c = 0; c < 3; c++) a.data[i + c] = k > 0 ? Math.min(255, a.data[i + c] / k) : 0;
      if (${!o.clear}) a.data[i + 3] = gap > 1 ? Math.round(k * 255) : 255;
    }
    const c = new OffscreenCanvas(a.width, a.height);
    c.getContext('2d').putImageData(a, 0, 0);
    const u = new Uint8Array(await (await c.convertToBlob({ type: 'image/webp', quality: ${o.q || 0.9} })).arrayBuffer());
    let t = ''; for (let i = 0; i < u.length; i += 8192) t += String.fromCharCode(...u.subarray(i, i + 8192));
    return btoa(t);`);
  const bytes = Buffer.from(webp, 'base64');
  await writeFile(join(OUT, `${id}.webp`), bytes);
  await send('Target.closeTarget', { targetId });
  console.log(`${id}: ${Math.round(box[2] * o.k)}×${Math.round(box[3] * o.k)}, ${(bytes.length / 1024).toFixed(0)}KB, 표지 ${slots.length}칸`);
  return { w: +box[2].toFixed(2), h: +box[3].toFixed(2), slots, ...(marks ? { marks } : {}) };
}

await mkdir(OUT, { recursive: true });
const book = await readFile(join(OUT, 'slots.json'), 'utf8').then(JSON.parse).catch(() => ({}));
try {
  for (const [page, list] of Object.entries(PAGES)) {
    const jobs = Object.entries(list).filter(([id]) => !only.length || only.includes(id));
    for (let i = 0; i < jobs.length; i += 3) await Promise.all(jobs.slice(i, i + 3).map(async ([id, o]) => { const r = await shoot(page, id, o); if (r.slots.length || r.marks) book[id] = r; else delete book[id]; }));
  }
  await writeFile(join(OUT, 'slots.json'), JSON.stringify(book).replace(/\]\]\}/g, ']]}\n').replace(/\],\[/g, '],\n['));
} finally {
  await send('Browser.close').catch(() => {});
  await wait(500);
  chrome.kill();
  server.close();
  await rm(home, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }).catch(() => {});
}
