/* 위쪽 막대: 지나는 벽이 어두우면 글자를 희게, 음악이 나오면 멈춤 단추를 보입니다 */
const nav = document.getElementById('nav');
let dark = null;
export function ink(isDark) {
  if (isDark === dark) return;
  dark = isDark;
  nav.classList.toggle('is-light', isDark);
}
/** 무대 뒤와 브라우저의 위쪽 막대까지 같은 색으로 물들입니다. 색을 비우면 종이로 돌아갑니다 */
const bar = document.querySelector('meta[name="theme-color"]');
const paper = bar.content;
export function tint(color, host) {
  if ((color || paper) === bar.content) return;
  bar.content = color || paper;
  if (host) host.style.backgroundColor = color;
}
export function sound(app) {
  const btn = document.getElementById('sound');
  const bars = btn.querySelectorAll('b');
  btn.addEventListener('click', () => app.toggle());
  let used = false;
  app.el.addEventListener('app-play', (e) => {
    used = used || e.detail.playing;
    btn.hidden = !used;
    btn.setAttribute('aria-label', e.detail.playing ? '음악 멈추기' : '음악 이어 듣기');
  });
  return (env) => { if (used) bars.forEach((b, i) => b.style.setProperty('--v', (0.2 + 0.8 * env(i)).toFixed(2))); };
}

/* 지나간 글은 위쪽 막대에 닿기 전에 옅어져 사라집니다. 멈춰 읽는 글은 건드리지 않고, 제자리를 떠난 것만 한 줄씩 물러납니다.
   가리개(mask)로 녹이면 처음 씌우는 순간 0.1초 넘게 멈추고 지나는 내내 화면만 한 그림을 다시 그리므로, 진하기만 바꿉니다 */
const lines = [...document.querySelectorAll('.show :is(.over, .under):not(.card, .shades__ui, .home__name), .card__text')].map((el) => ({ el, on: false, rows: [] }));
/** 큰 제목은 줄마다, 이미 한 글자씩 나눈 제목은 글자마다, 나머지는 문단과 단추마다 따로 옅어집니다 */
function rows(n) {
  if (n.matches('.title')) {
    const cut = n.querySelectorAll('.ch');
    if (cut.length) return [...cut];
    if (n.querySelector('br') && !n.children[1]) return [...n.childNodes].filter((c) => c.nodeType === 3).map((c) => { const row = document.createElement('span'); c.replaceWith(row); row.append(c); return row; });
    const made = n.querySelectorAll(':scope > span');
    if (made.length) return [...made];
  }
  return n.matches('h1, h2, h3, p, a, button, label') || !n.children.length ? [n] : [...n.children].flatMap(rows);
}
function rests() {
  for (const l of lines) {
    const css = getComputedStyle(l.el);
    const top = l.el.getBoundingClientRect().top + scrollY;
    l.rest = css.position === 'sticky' ? parseFloat(css.top) || 0 : top < innerHeight ? top : 0;
    for (const { n } of l.rows) { n.style.opacity = ''; n.classList.remove('is-passing'); }
    l.on = false;
  }
}
function melt() {
  const bar = nav.offsetHeight - 16;
  for (const l of lines) {
    const box = l.el.getBoundingClientRect();
    const gone = l.rest - box.top;
    const on = gone > 0.5 && box.bottom > 0;
    if (!on && !l.on) continue;
    if (on && !l.on) l.rows = rows(l.el).map((n) => { const r = n.getBoundingClientRect(); return { n, y: r.top - box.top + r.height * 0.12, o: 1 }; });
    const deep = Math.min(84, 18 + gone * 0.6);
    for (const r of l.rows) {
      const o = on ? Math.min(1, Math.max(0, (box.top + r.y - bar) / deep)) : 1;
      if (on !== l.on) r.n.classList.toggle('is-passing', on);
      if (o !== r.o) r.n.style.opacity = o < 1 ? (r.o = o).toFixed(3) : (r.o = 1, '');
    }
    l.on = on;
  }
}
const settle = () => { rests(); melt(); };
addEventListener('scroll', melt, { passive: true });
addEventListener('resize', settle);
addEventListener('load', settle);
settle();

/** 끌던 손을 떼는 순간 따라오는 누름은 버립니다. 손가락으로 끌면 누름이 따라오지 않으므로 곧 거둡니다. 거두지 않으면 다음에 진짜로 누른 단추가 듣지 않습니다 */
export function unclick(show) {
  const stop = (e) => { if (show.contains(e.target)) { e.stopPropagation(); e.preventDefault(); } };
  addEventListener('click', stop, { capture: true, once: true });
  setTimeout(() => removeEventListener('click', stop, { capture: true }), 60);
}

/** 3D를 켤 수 없는 브라우저에서는 정지 그림과 까닭을 대신 보입니다 */
export function flat(show, name, width, height) {
  const title = [...show.querySelectorAll('h1')].pop(); // 앞의 것들은 화면 속 앱의 제목입니다
  title.className = 'title';
  show.className = 'flat';
  ink(false);
  tint('');
  document.querySelector('#sound')?.setAttribute('hidden', '');
  show.replaceChildren(title, ...sorry(name, width, height));
}
export function sorry(name, width, height) {
  return [Object.assign(document.createElement('p'), { className: 'lead', textContent: '이 브라우저에서는 3D를 켤 수 없어 그림으로 대신합니다. 최신 브라우저에서 하드웨어 가속을 켜면 3D로 볼 수 있습니다.' }),
    Object.assign(new Image(width, height), { src: `assets/still/${name}.jpg`, alt: '' })];
}

/* 곡마다 네 음역의 세기 (미리 잰 값, 1초에 20번). 소리에 맞춰 움직일 때 씁니다 */
const ABC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
export class Voices {
  constructor(app) { this.app = app; this.level = 0; }
  async load() { if (!this.data) { this.data = {}; this.data = await (await fetch(new URL('../assets/music/bands.json', import.meta.url))).json(); } }
  step(dt) {
    if (this.app.playing) this.load();
    this.level += ((this.app.playing ? 1 : 0) - this.level) * Math.min(1, dt * 5);
    if (this.level < 0.002) this.level = 0;
  }
  /** voice: 0 낮은 소리 – 3 높은 소리, lag: 몇 초 늦게 */
  at(voice, lag = 0) {
    const s = this.level && this.data && this.data[this.app.track];
    if (!s) return 0;
    const t = Math.max(0, (this.app.audio.currentTime - lag) * 20);
    const i = Math.min(s.length / 4 - 2, Math.floor(t));
    if (i < 0) return 0;
    const [a, b] = [ABC.indexOf(s[i * 4 + voice]), ABC.indexOf(s[i * 4 + 4 + voice])];
    return ((a + (b - a) * Math.min(1, t - i)) / 63) * this.level;
  }
}
