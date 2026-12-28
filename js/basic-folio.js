/* iPad(A16)의 Magic Keyboard Folio. 자판은 가로 670칸, iPad와 같은 너비입니다.
   키마다 모서리가 둥근 단면을 이어 붙인 뒤 한 번에 그립니다. 각인과 키 밑 그늘도 한 장에 담습니다. */
import { T, RAD, clamp } from './stage.js';

const W = 670, H = 482, TILT = 17 * RAD;
const edge = .7216 / 2, base = -.014, depth = .043;
const ink = '#40414c';

function layout() {
  const keys = [];
  function row(y, h, list) {
    const pitch = 638 / list.reduce((a, k) => a + (k[1] || 1), 0);
    let x = 16;
    for (const [name, units = 1, mark] of list) {
      const w = pitch * units;
      if (name === '↑') {
        keys.push({ x: x + 2, y, w: w - 4, h: 20, name });
        keys.push({ x: x + 2, y: y + 22, w: w - 4, h: 20, name: '↓' });
      } else {
        const low = name === '←' || name === '→';
        keys.push({ name, x: x + 2, y: y + (low ? 22 : 0), w: w - 4, h: low ? 20 : h, mark });
      }
      x += w;
    }
  }
  const letters = (ascii, ko) => [...ascii].map((c, i) => [c, 1, ko[i]]);
  row(40, 30, 'esc dim bright grid search mic moon prev play next quiet lo hi lock'.split(' ').map(k => [k]));
  row(76, 42, [['₩', .61, '~'], ...letters('1234567890-=', '!@#$%^&*()_+'), ['del', 1.24]]);
  row(124, 42, [['tab', .86], ...letters('QWERTYUIOP', 'ㅂㅈㄷㄱㅅㅛㅕㅑㅐㅔ'), ['['], [']', .68], ['\\', .68]]);
  row(172, 42, [['한/A', 1.12], ...letters('ASDFGHJKL', 'ㅁㄴㅇㄹㅎㅗㅓㅏㅣ'), [';'], ["'"], ['enter', 1.12]]);
  row(220, 42, [['shift', 1.61], ...letters('ZXCVBNM', 'ㅋㅌㅊㅍㅠㅜㅡ'), [','], ['.'], ['/'], ['shift', 1.61]]);
  row(268, 42, [['globe', .82], ['control'], ['option'], ['cmd'], [' ', 4.63], ['cmd'], ['opt', .82], ['←'], ['↑'], ['→']]);
  return keys;
}

/** 기능 키의 도상과 편집 키. 운영체제에 따라 빠지는 글리프는 선으로 그립니다. */
function legend(c, { name: k, x, y, w, h, mark }) {
  c.save();
  c.translate(x + w / 2, y + h / 2);
  c.fillStyle = c.strokeStyle = ink;
  c.lineCap = c.lineJoin = 'round';
  c.lineWidth = 1.05;
  const text = (s, xx = 0, yy = 0, size = 9) => {
    c.font = '500 ' + size + 'px -apple-system, "Helvetica Neue", Arial, "Noto Sans CJK KR", sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(s, xx, yy);
    c.lineWidth = .32;
    c.strokeText(s, xx, yy);
    c.lineWidth = 1.05;
  };
  const line = d => c.stroke(new Path2D('M' + d));
  const circle = (r, a = r) => { c.beginPath(); c.ellipse(0, 0, r, a, 0, 0, 7); c.stroke(); };
  const box = (a, b, d, e, r) => { c.beginPath(); c.roundRect(a, b, d, e, r); c.stroke(); };
  if (k === 'bright' || k === 'dim') {
    if (k === 'dim') c.scale(.8, .8);
    circle(2.5);
    for (let i = 0; i < 8; i++) { c.rotate(Math.PI / 4); line('0 4v1'); }
  } else if (k === 'search') { c.translate(-1, -1); circle(3.3); line('2.5 2.5l3 3'); }
  else if (k === 'grid') { for (const i of [-4, .6]) for (const j of [-4, .6]) box(i, j, 3.4, 3.4, .7); }
  else if (k === 'mic') { box(-1.6, -5, 3.2, 6.5, 1.6); line('-3.5 0a3.5 3.5 0 0 0 7 0M0 3.5v1.6'); }
  else if (k === 'moon') line('-1.4 -4.2A4.4 4.4 0 1 0 4.2 1.4A4.6 4.6 0 0 1 -1.4 -4.2Z');
  else if (k === 'prev' || k === 'next') { if (k === 'prev') c.scale(-1, 1); line('-5 -3.2V3.2L0 0Z M0 -3.2V3.2L5 0Z'); }
  else if (k === 'play') line('-4 -3.2V3.2L1 0Z M3 -3.2V3.2 M5 -3.2V3.2');
  else if (['quiet', 'lo', 'hi'].includes(k)) {
    c.translate(k === 'quiet' ? 1.5 : 0, 0);
    line('-5 -1.5h2L0 -3.8V3.8L-3 1.5h-2Z');
    if (k !== 'quiet') line('2 -2Q4 0 2 2');
    if (k === 'hi') line('4 -3.3Q7 0 4 3.3');
  } else if (k === 'lock') { box(-3, -.5, 6, 5, 1); line('-2 -.5v-2a2 2 0 0 1 4 0v2'); }
  else if (k === 'globe') { c.translate(-4, 9); circle(5); circle(2.2, 5); line('-5 0H5M-4 -2.7H4M-4 2.7H4'); }
  else if (k === 'shift') { c.translate(x < 60 ? -w / 2 + 12 : w / 2 - 12, 9); line('-5 0L0 -5L5 0H2.5V4H-2.5V0Z'); }
  else if (k === 'del') { c.translate(w / 2 - 12, 9); line('-5 0L-2 -3.5H5V3.5H-2Z M0 -1.5L3 1.5M0 1.5L3 -1.5'); }
  else if (k === 'tab') { c.translate(0, 9); line('-6 0H3M0 -3L3 0L0 3M5 -3V3'); }
  else if (k === 'enter') { c.translate(w / 2 - 12, 9); line('4 -4V0H-5L-2 -3 M-5 0L-2 3'); }
  else if ('↑↓←→'.includes(k)) { c.rotate('↑→↓←'.indexOf(k) * Math.PI / 2); c.fill(new Path2D('M-2.3 2L0 -3L2.3 2Z')); }
  else if (['cmd', 'control', 'option', 'opt'].includes(k)) {
    text(k, 0, 10, 8.5);
    c.translate(x > W / 2 ? -9 : 9, -10);
    if (k === 'cmd') line('-2 -2V2H2V-2H-2C-6 -2 -6 -6 -4 -5Q-2 -5 -2 -2 M2 -2C6 -2 6 -6 4 -5Q2 -5 2 -2 M-2 2C-6 2 -6 6 -4 5Q-2 5 -2 2 M2 2C6 2 6 6 4 5Q2 5 2 2');
    else if (k === 'control') line('-4 1L0 -3L4 1');
    else line('-5 -4H-2L2 4H5M1 -4H5');
  } else if (/^[A-Z]$/.test(k)) {
    text(k, 9, -9, 13);
    text(mark, -9, 9, 12);
    const shifted = 'ㅃㅉㄸㄲㅆㅒㅖ'['QWERTOP'.indexOf(k)];
    if (shifted) text(shifted, -9, -9, 11);
  } else if (k === '한/A') text(k, -6, 9, 10);
  else if (k === 'esc') text(k, -6);
  else {
    text(mark || ('{}|:"<>?'["[]\\;',./".indexOf(k)] || ''), 0, -9, 10);
    text(k, 0, 9, 13);
  }
  c.restore();
}

function surface(keys) {
  const canvas = document.createElement('canvas');
  canvas.width = W * 4;
  canvas.height = H * 4;
  const c = canvas.getContext('2d');
  c.scale(4, 4);
  const fill = (x, y, w, h, r, color) => {
    c.beginPath();
    c.roundRect(x, y, w, h, r);
    c.fillStyle = color;
    c.fill();
  };
  const grad = c.createLinearGradient(0, 0, 0, 96);
  grad.addColorStop(0, '#b4b0ae');
  grad.addColorStop(.34, '#e7e6e5');
  grad.addColorStop(1, '#f5f4f3');
  fill(0, 0, W, H, 0, grad);
  fill(11, 32, 648, 283, 11, '#95959a');
  fill(12, 33, 646, 281, 10, '#c1bfc0');
  fill(201, 322, 268, 149, 7, '#777878');
  fill(202, 323, 266, 147, 6, '#f6f5f4');
  for (const key of keys) {
    const { x, y, w, h } = key;
    c.save();
    c.shadowColor = 'rgba(47,40,35,.56)';
    c.shadowOffsetY = 6;
    c.shadowBlur = 10;
    fill(x - 1, y - 1, w + 2, h + 2, 6.8, '#474747');
    c.restore();
    fill(x, y, w, h, 6, '#fdfdfc');
    legend(c, key);
  }
  const shade = c.createLinearGradient(0, 0, 0, 126);
  shade.addColorStop(0, 'rgba(38,42,61,.16)');
  shade.addColorStop(.32, 'rgba(38,42,61,.084)');
  shade.addColorStop(1, 'rgba(38,42,61,0)');
  fill(0, 0, W, 126, 0, shade);
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 8;
  return map;
}

/** 자판, 유리 트랙패드, 키캡. 면과 모서리의 기울기를 따로 두어 얇은 반사가 돕니다. */
function keyboard(press) {
  const keys = layout();
  const p = [], n = [], uv = [], color = [], ix = [], note = [];
  const count = 24; // 한 바퀴의 꼭짓점 수
  function slab(x, y, w, h, radius, rings, key = [-1, -1, -1]) {
    for (let i = 0; i < rings.length; i++) {
      const [z, inset, tilt, light] = rings[i];
      const r = radius - inset, a = tilt * RAD;
      const start = p.length / 3;
      for (let j = 0; j < count; j++) {
        const q = Math.floor(j / 6), t = (q + (j % 6) / 5) * Math.PI / 2;
        const cs = Math.cos(t), sn = Math.sin(t);
        const u = x + (q === 1 || q === 2 ? radius : w - radius) + r * cs;
        const v = y + (q < 2 ? radius : h - radius) - r * sn;
        p.push(u / W - .5, -v / W, z / W);
        n.push(cs * Math.sin(a), sn * Math.sin(a), Math.cos(a));
        // WebKit에서 이방성 필터가 한 점만 읽으면 줄이 생겨 바닥도 빈 면적에 맞춥니다.
        if (z <= 3.9) uv.push(.03 + .22 * u / W, .07 + .17 * v / H);
        else uv.push(u / W, 1 - v / H);
        note.push(...key);
        color.push(light, light, light);
        const b = start + j, d = start + (j + 1) % count;
        if (i) ix.push(b - count, d - count, d, b - count, d, b);
      }
      if (i === 0 || i === rings.length - 1) {
        for (let j = 1; j < count - 1; j++) {
          if (i) ix.push(start, start + j, start + j + 1);
          else ix.push(start, start + j + 1, start + j);
        }
      }
    }
  }

  slab(0, 0, W, H, 36, [
    [0, 4, 180, .89], [.7, 1.65, 137, .55], [2.3, .35, 113, .62], [3.9, 0, 90, .85], [3.91, 0, 90, .85],
    [4.5, .38, 90, .64], [5, .1, 90, .84], [6.6, .32, 63, .94], [7.8, 1.6, 25, .98], [8, 3.4, 0, .93],
  ]);
  slab(202, 323, 266, 147, 6, [[7.7, .25, 180, .54], [8.3, 0, 90, .58], [8.55, .55, 0, .81]]);

  const guide = [[11.9, 0, 90, .56], [12.23, 0, 60, .8], [12.5, .45, 0, 1]];
  const caps = [[7.7, .5, 180, .12], [8.3, 0, 90, .22], [10.5, .15, 80, .56],
    [11.45, .6, 57, .77], [11.9, 1.35, 20, .99], [12, 2.55, 0, .98]];
  // 한 줄을 입력할 때 손가락이 닿는 순서입니다. 같은 간격으로 줄 전체를 누르지 않습니다.
  const order = [...'DUGODDML RLFHR']; // 여행의 기록
  for (const { x, y, w, h, name } of keys) {
    const times = [-1, -1, -1];
    let j = 0;
    order.forEach((letter, i) => { if (name === letter) times[j++] = i; });
    slab(x, y, w, h, 6, caps, times);
    if (name === 'F' || name === 'J') slab(x + w / 2 - 4, y + h - 6, 8, 1.3, .6, guide, times);
  }
  const g = new T.BufferGeometry();
  for (const [attr, values, size] of [['position', p, 3], ['normal', n, 3], ['uv', uv, 2], ['color', color, 3], ['stroke', note, 3]]) {
    g.setAttribute(attr, new T.Float32BufferAttribute(values, size));
  }
  g.setIndex(ix);
  const mat = new T.MeshStandardMaterial({ map: surface(keys), roughness: .58, color: 0xb4b4b6, vertexColors: true });
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uStroke = press;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 stroke; uniform float uStroke;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        if (stroke.x >= 0.) {
          vec3 dt = abs(uStroke * ${order.length + 1}. - stroke - 1.);
          float d = min(dt.x, min(dt.y, dt.z));
          transformed.z -= .0041 * (1. - smoothstep(.0, .86, d));
        }`);
  };
  const mesh = new T.Mesh(g, mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(0, base, depth);
  return mesh;
}

/** 얇은 폴리우레탄 덮개. 뒷판의 카메라 자리는 외곽에서 둥글게 파냅니다. */
function panel(w, h, thick, r, color, notch = false) {
  const x = w / 2;
  const s = new T.Shape();
  s.moveTo(-x + r, -h);
  s.lineTo(x - r, -h);
  s.absarc(x - r, r - h, r, -Math.PI / 2, 0);
  if (notch) {
    s.lineTo(x, -.103);
    s.absarc(x - .009, -.103, .009, 0, Math.PI / 2);
    s.lineTo(x - .054, -.094);
    s.absarc(x - .054, -.054, .04, -Math.PI / 2, -Math.PI, true);
    s.lineTo(x - .094, -.009);
    s.absarc(x - .103, -.009, .009, 0, Math.PI / 2);
  } else s.absarc(x - r, -r, r, 0, Math.PI / 2);
  s.lineTo(r - x, 0);
  s.absarc(r - x, -r, r, Math.PI / 2, Math.PI);
  s.absarc(r - x, r - h, r, Math.PI, Math.PI * 1.5);
  const bevel = Math.min(.0018, thick * .28);
  const g = new T.ExtrudeGeometry(s, { depth: thick - bevel * 2, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 3, curveSegments: 10 });
  g.translate(0, 0, bevel - thick / 2);
  return new T.Mesh(g, new T.MeshStandardMaterial({ color, roughness: .65 }));
}

/** iPad의 앞 유리가 z=0, 두께 .028입니다. 거치할 때 둘을 함께 X축으로 -17° 기울입니다. */
export function folio() {
  const root = new T.Group(), deck = new T.Group(), back = new T.Group();
  const press = { value: 0 };
  const keys = keyboard(press);
  const ribbon = panel(.79, depth + .015, .005, .009, 0xb2b1b4);
  ribbon.rotation.x = -Math.PI / 2;
  ribbon.position.set(0, -.0065, -.004);
  const hinge = panel(.80, .013, .024, .006, 0xb1b1b4);
  hinge.position.set(0, .0001, .002);
  deck.rotation.x = TILT;
  deck.add(keys, ribbon, hinge);
  const pivot = .076, rear = -.037, lean = 22 * RAD;
  const top = panel(.993, edge - pivot - .005, .008, .033, 0xd9d9db, true);
  top.position.set(0, edge - .003, -.0326);
  const liner = panel(.989, 2 * edge - .009, .003, .047, 0xaaa9aa, true);
  liner.position.set(0, edge - .004, -.0299);
  // 뒷다리 끝과 키보드 밑면이 같은 바닥에 닿도록 기울기에서 길이를 구합니다.
  const height = (pivot + edge) * Math.cos(TILT) + (rear - base) * Math.sin(TILT) - base;
  const stand = panel(.993, height / Math.cos(lean) - .003, .008, .027, 0xd1d1d4);
  stand.position.set(0, pivot, rear);
  stand.rotation.x = TILT + lean;
  back.add(liner, top, stand);
  root.add(back, deck);
  function open(t) {
    const gap = 1 - clamp(t);
    root.visible = gap < 1;
    deck.position.set(0, -edge - gap * 2.25, base + gap * .44);
    back.position.set(0, -gap * 2.25, -gap * .62);
  }
  open(0);
  return { root, open, type(t) { press.value = clamp(t); } };
}
