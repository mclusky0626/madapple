/* =====================================================================
   iPad 화면 속의 앱. 웹 요소를 겹치지 않고 화면의 셰이더 안에서 바로 그립니다. 그래서 카메라가 화면에 바짝 붙어도 느려지지 않습니다.

     const screen = await loadScreen(prints);
     loadTablet({ app: screen.part });            화면 재질에 끼웁니다 (js/fleet.js의 screenMaterial)
     screen.set({ home, open, app, ui });         배경화면에서 홈 화면으로 (0 – 1), Dock의 아이콘에서 앱이 자란 정도 (0 – 1),
                                                  'music'이나 'sheet', 음악 앱의 글과 단추가 보이는 정도 (0 – 1)
     screen.song(a, b, k);                        곡 a에서 곡 b로. k가 0에서 1로 가는 동안 새 빛깔과 표지와 글이 화면 밑에서 둥글게 번집니다
     screen.play(dt, song, voices);               소리에 맞춰 흐르는 빛과 재생 막대
     screen.table(fill, big);                     표에 적힌 칸의 수 (0 – 7)와, 금요일이 5에서 99로 바뀐 정도 (0 – 1)

   음악 앱의 바탕은 앨범의 네 빛깔이 서로 말려 드는 액체입니다. 공연 동안에는 글과 단추가 물러나고, 곡의 제목이 유리처럼 액체를 휘며 지나갑니다.
   글과 단추는 tools/screens가 찍은 흰 그림이고, 다섯 장을 그림 두 장의 빨강, 초록, 파랑에 나눠 담아 씁니다.
   큰 제목은 색 대신 윤곽까지의 거리를 적은 그림이라, 카메라가 바짝 다가가도 가장자리가 매끈합니다 (tools/screens/title.mjs).
   ===================================================================== */
import { T, clamp, picture } from './stage.js';
import { FONT, cover, letters, plain } from './print.js';

const Kit = window.Kit;
/** 무대에 오르는 곡의 차례 */
export const SONGS = ['value', 'idol', 'kickback', 'mayonaka'];
/** 음악 앱에서 표지가 놓인 자리: 한가운데와 너비의 절반 (pt) */
export const ART = { x: 329, y: 388, h: 230 };
const SIDE = 1000;                                             // 받을 표지의 한 변. 떠오른 표지는 화면 높이의 절반을 채우므로 표지 속 글자까지 또렷하게 받습니다
const ICON = { music: [636, 951], sheet: [740, 951] };        // Dock 속 아이콘의 한가운데 (pt)
const [W, H] = [2064, 1548];                                   // 글을 담는 그림의 크기. 1pt에 한 칸 반
const LINE = 256;                                              // 큰 제목 한 줄의 높이 (칸)
const TITLE = [2048, 1024];                                    // 큰 제목을 담은 그림의 크기
const CLOCK = { y: 1060, w: 120, h: 40 };                      // 재생 시각을 적어 둔 자리와 한 칸의 크기
/** 하루에 마신 커피. 금요일은 나중에 99잔이 됩니다 */
export const CUPS = [3, 2, 4, 3, 5, 1, 2];
export const FRI = { row: 4, big: 99 };
const CELL = { y: 1240, w: 240, h: 72 };                       // 표에 적을 수: 윗줄은 요일마다의 값, 아랫줄은 그때까지의 평균
const mean = (list) => String(+(list.reduce((a, b) => a + b, 0) / list.length).toFixed(2));

const canvas = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });
/** 흰 글자만 남긴 그림을 빨강, 초록, 파랑에 나눠 담습니다 */
function pack(list) {
  const out = canvas(W, H);
  const x = out.getContext('2d');
  x.fillRect(0, 0, W, H);
  x.globalCompositeOperation = 'lighter';
  list.forEach((img, i) => {
    const c = canvas(W, H);
    const y = c.getContext('2d');
    y.drawImage(img, 0, 0);
    y.globalCompositeOperation = 'multiply';
    y.fillStyle = ['#f00', '#0f0', '#00f'][i];
    y.fillRect(0, 0, W, H);
    x.drawImage(c, 0, 0);
  });
  return out;
}
/** 0:00부터 0:30까지의 시각과, 표에 적을 수 */
function lines() {
  const c = canvas(W, H);
  const x = c.getContext('2d');
  x.fillRect(0, 0, W, H);
  x.fillStyle = '#fff';
  x.font = `500 19px ${FONT}`;
  x.textBaseline = 'middle';
  for (let i = 0; i < 31; i++) {
    const at = `0:${String(i).padStart(2, '0')}`;
    x.textAlign = 'left';
    x.fillText(at, (i % 16) * CLOCK.w + 2, CLOCK.y + Math.floor(i / 16) * CLOCK.h + CLOCK.h / 2);
    x.textAlign = 'right';
    x.fillText(`-${at}`, (i % 16 + 1) * CLOCK.w - 2, CLOCK.y + (2 + Math.floor(i / 16)) * CLOCK.h + CLOCK.h / 2);
  }
  x.textAlign = 'left';
  x.font = `400 35.6px ${FONT}`;
  const full = CUPS.map((v, i) => (i === FRI.row ? FRI.big : v));
  [...CUPS.map((v, i) => [v, mean(CUPS.slice(0, i + 1))]), [FRI.big, mean(full)]].forEach((two, i) => two.forEach((t, j) => x.fillText(t, i * CELL.w + 2, CELL.y + (j + 0.5) * CELL.h)));
  return c;
}

const HEAD = `
  uniform sampler2D uHome, uWords, uMore, uTitle, uArtA, uArtB, uSheet;
  uniform vec4 uApp;                    // 홈 화면, 앱이 열린 정도, 앱 (0 음악, 1 표), 음악 앱의 글과 단추
  uniform vec4 uWhoA, uWhoB, uRow;      // 앞 곡과 다음 곡의 글, 큰 제목: 앞 곡의 줄과 너비, 다음 곡의 줄과 너비 (칸)
  uniform vec3 uTone[8];                // 앞 곡의 네 빛깔과 다음 곡의 네 빛깔
  uniform vec4 uTurn, uBeat, uOver;     // uTurn: 다음 곡이 번진 반지름 (pt), 표지의 크기, 눕혀 둔 표지, 큰 제목이 지나간 만큼. uBeat: 흐른 때, 소리, 지나온 만큼, 초. uOver: 떠오른 표지의 자리, 너비의 절반, 높이 (pt)
  uniform vec4 uIcon; uniform vec2 uPlay, uTable;
  float far(vec2 p) { return max(0., log2(max(fwidth(p.x), fwidth(p.y)) * 1.5) - .4); }      // 글을 담은 그림을 얼마나 흐린 판에서 읽을지
  float appBox(vec2 p, vec2 h, float r) { vec2 q = abs(p) - h + r; return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r; }
  /* 앨범의 빛깔이 말려 드는 액체. z는 접힌 자리에 모인 빛 */
  vec3 liquid(vec2 p, float on, out float fold) {
    vec2 q = (p - vec2(688., 516.)) / 560.; float t = uBeat.x;
    for (int i = 1; i < 6; i++) { float k = float(i); q = mat2(.8, .6, -.6, .8) * q; q += vec2(sin(q.y * (.9 + .62 * k) + t * (.16 + .05 * k) + k * 1.9), cos(q.x * (.8 + .66 * k) - t * (.14 + .04 * k) + k * 2.7)) * (.74 / k); }
    float a = .5 + .5 * sin(q.x * 1.9 + q.y * .7), b = .5 + .5 * sin(q.y * 2.3 - q.x * .8 + 1.7), c = .5 + .5 * sin((q.x + q.y) * 1.5 + 4.);
    vec3 col = mix(uTone[0], uTone[4], on) * (.3 + .5 * a);
    col = mix(col, mix(uTone[1], uTone[5], on), smoothstep(.36, .96, a) * .9);
    col = mix(col, mix(uTone[2], uTone[6], on), smoothstep(.58, 1., b) * .55);
    col = mix(col, mix(uTone[3], uTone[7], on), smoothstep(.62, 1., c) * .6);
    float w = q.x * .62 + q.y * .5; fold = 1. - abs(2. * fract(w) - 1.); fold *= fold; fold *= fold; fold *= fold;
    return col;
  }
  /* 큰 제목 한 줄: 화면의 자리 p에서 윤곽까지의 거리 (칸, 안쪽이 +)와 부드럽게 흐린 글자 */
  vec2 title(vec2 p, vec2 row) {
    float s = 2.05, lap = row.y + 150.;                          // 한 칸이 몇 pt인지, 되풀이되는 너비
    vec2 q = vec2(mod(p.x / s + uTurn.w, lap), (p.y - 330.) / s);
    vec2 in2 = step(vec2(0.), q) * step(q, vec2(row.y, ${LINE - 2}.));
    return in2.x * in2.y > 0. ? (textureLod(uTitle, (q + vec2(0., row.x * ${LINE}.)) / vec2(${TITLE}), 0.).rg - vec2(.5, 0.)) * vec2(16., 1.) : vec2(-8., 0.);
  }
  vec3 music(vec2 p) {
    vec2 from = p - vec2(688., 1080.); float r = length(from);
    float on = 1. - smoothstep(uTurn.x - 130., uTurn.x, r), rim = on * (1. - on) * 4. * step(1., uTurn.x) * smoothstep(1500., 1150., uTurn.x);
    p += from / max(r, 1.) * rim * 46.;                            // 번지는 물결이 앞의 그림을 밀어냅니다
    float show = 1. - uApp.w, fold;
    vec3 c = liquid(p, on, fold);
    c *= mix(.3, 1.25, show) * (1. + .35 * uBeat.y);
    c += fold * mix(uTone[2], uTone[6], on) * mix(.05, .5, show);
    if (show > 0.) { // 유리로 된 큰 제목
      float w = mix(title(p, uRow.xy).x, title(p, uRow.zw).x, on), px = clamp(length(vec2(dFdx(w), dFdy(w))) * .75, .02, 4.);
      w = smoothstep(-px, px, w) * smoothstep(.15, .75, show);
      if (w > .001) {
        vec2 row = on > .5 ? uRow.zw : uRow.xy; const float e = 9.;
        vec2 g = vec2(title(p + vec2(e, 0.), row).y - title(p - vec2(e, 0.), row).y, title(p + vec2(0., e), row).y - title(p - vec2(0., e), row).y);
        float f; vec3 in1 = liquid(p + vec2(210., -140.) - g * 420., on, f);
        float edge = length(g);
        in1 = in1 * 1.7 + f * mix(uTone[2], uTone[6], on) * .8 + vec3(.9) * smoothstep(.18, .75, edge) * (.35 + .65 * smoothstep(-.3, .5, -g.y - g.x * .4));
        c = mix(c, in1, w);
      }
    }
    c += rim * mix(uTone[1], uTone[5], .7) * 1.6;
    // 떠오른 표지가 화면에 드리운 그늘
    if (uOver.z > 0.) c *= 1. - .6 * exp(-max(appBox(p - uOver.xy, vec2(uOver.z), 14.), 0.) / (10. + uOver.w * .5)) / (1. + uOver.w * .006);
    vec2 a = p - vec2(${ART.x}., ${ART.y}.); float h = ${ART.h}. * uTurn.y;
    if (uTurn.z > 0.) {
      c *= 1. - .42 * uTurn.z * exp(-max(appBox(a - vec2(0., 16.), vec2(h * .97), 13.), 0.) / 24.);
      float d = appBox(a, vec2(h), 13.), e = fwidth(d); vec2 q = clamp(a / h * .5 + .5, 0., 1.);
      c = mix(c, mix(texture2D(uArtA, q).rgb, texture2D(uArtB, q).rgb, on), uTurn.z * (1. - smoothstep(-e, e, d)));
    }
    if (uApp.w > 0.) {
      vec2 at = p / vec2(1376., 1032.); vec3 t = texture2D(uWords, at, -.5).rgb, m = texture2D(uMore, vec2(0.), 0.).rgb; m.rg = texture2D(uMore, at, -.5).rg;
      vec4 all = vec4(t, m.r); float lod = far(p), k = mix(dot(all, uWhoA), dot(all, uWhoB), on);
      // 감상 노트는 노래가 지나는 만큼 한 줄씩 밝아집니다
      float line = exp(-pow((p.y - mix(170., 830., uBeat.z)) / 74., 2.)) * uPlay.x;
      k *= mix(1., mix(mix(.72, .4, uPlay.x), 1., line), step(640., p.x));
      k = max(k, m.g);
      vec2 b = p - vec2(329., 790.); float bar = appBox(b, vec2(277., 3.5), 3.5), px = fwidth(p.x) + fwidth(p.y);
      k = max(k, (1. - smoothstep(-px * .5, px * .5, bar)) * mix(.3, .82, step(b.x, -277. + 554. * uBeat.z)));
      // 시각
      vec2 l = p - vec2(52., 803.), s = p - vec2(526., 803.);
      float sec = floor(uBeat.w), left = step(0., l.x) * step(l.x, 60.), right = step(0., s.x) * step(s.x, 80.), tall = step(0., l.y) * step(l.y, 26.);
      if ((left + right) * tall > 0.) {
        float n = left > .5 ? sec : 30. - sec; vec2 q = left > .5 ? l : s;
        k = max(k, .56 * textureLod(uMore, (vec2(mod(n, 16.) * ${CLOCK.w}., ${CLOCK.y}. + (floor(n / 16.) + 2. * right) * ${CLOCK.h}.) + q * 1.5) / vec2(${W}., ${H}.), lod).b);
      }
      // 재생 단추
      vec2 o = p - vec2(329., 858.);
      float tri = max(max(-o.x - 13., dot(o - vec2(19., 0.), normalize(vec2(.58, 1.)))), dot(o - vec2(19., 0.), normalize(vec2(.58, -1.)))) - 2., two = appBox(vec2(abs(o.x) - 9.5, o.y), vec2(4.6, 18.), 3.);
      k = max(k, 1. - smoothstep(-px * .6, px * .6, mix(tri, two, uPlay.y)));
      c = mix(c, vec3(1.), pow(k, 1.55) * uApp.w);
    }
    return c;
  }
  /* 표: 그림의 검은 모서리를 메우고, 칸에 수를 적고, 고른 칸에 테두리를 두릅니다 */
  vec3 sheet(vec2 p) {
    vec3 c = texture2D(uSheet, p / vec2(1376., 1032.), -.4).rgb; float lod = far(p);
    c = mix(c, p.y < 500. ? vec3(.939, .93, .991) : vec3(1.), step(-2., appBox(p - vec2(688., 516.), vec2(688., 516.), 37.)));
    vec2 q = p - vec2(251.2, 299.07); float row = floor(q.y / 47.07), now = min(floor(uTable.x), 6.);
    if (q.x > 0. && q.x < 160. && row >= 0. && row < 8.) {
      float avg = step(7., row), n = avg > .5 ? floor(uTable.x) - 1. : row, on = avg > .5 ? step(1., uTable.x) : step(row + .5, uTable.x);
      if (uTable.y > .5 && (avg > .5 || row == ${FRI.row}.)) n = 7.;
      vec2 at = vec2(n * ${CELL.w}., ${CELL.y}. + avg * ${CELL.h}.) + vec2((q.x - 9.) * 1.5 + 2., clamp((q.y - row * 47.07) * 1.5, 1., ${CELL.h - 1}.));
      c *= pow(1. - on * step(8., q.x) * textureLod(uMore, at / vec2(${W}., ${H}.), min(lod, 2.5)).b, 2.2);
    }
    if (uTable.x > 0.) {
      float d = abs(appBox(q - vec2(93.6, (mix(now, ${FRI.row}., step(.001, uTable.y)) + .5) * 47.07), vec2(93.6, 23.5), 1.)) - 1.5, e = fwidth(d);
      c = mix(vec3(.028, .159, .631), c, smoothstep(-e, e, d));
    }
    return c;
  }`;
/* pic은 배경화면까지 그린 빛의 양입니다. 그 위에 홈 화면과 앱을 얹습니다 */
const BODY = `
  if (uApp.x > 0. || uApp.y > 0.) {
    vec2 p = at * vec2(1376., 1032.);
    if (uApp.y < 1.) pic = mix(pic, mix(pic, texture2D(uHome, at).rgb, step(appBox(p - vec2(688., 516.), vec2(688., 516.), 36.), -2.)), uApp.x) * (1. - .55 * uApp.y);
    if (uApp.y > 0.) {
      vec2 h = mix(vec2(41.), vec2(688., 516.), uApp.y), o = p - mix(uIcon.xy, vec2(688., 516.), uApp.y);
      float d = uApp.y < 1. ? appBox(o, h, mix(18., 34., uApp.y)) : -9., e = fwidth(d) + 1e-4;
      vec2 q = vec2(o.x, o.y + h.y) * 688. / h.x + vec2(688., 0.);          // 앱은 창의 너비에 맞춰 커집니다
      vec3 c; if (uApp.z < .5) c = music(q); else c = sheet(q);
      c = mix(uApp.z < .5 ? vec3(.93, .04, .09) : vec3(.03, .55, .12), c, smoothstep(.02, .3, uApp.y));
      pic = mix(pic, c, 1. - smoothstep(-e, e, d));
    }
  }`;

/** 거리를 적은 그림은 줄여 둔 그림을 쓰지 않습니다 */
const sharp = (img) => Object.assign(plain(img), { minFilter: T.LinearFilter, generateMipmaps: false });

export async function loadScreen(prints) {
  const [, home, sheet, now, title, ...words] = await Promise.all([
    letters(), prints.load('home', { srgb: true }), prints.load('sheet', { srgb: true }), ...['now', 'title', ...SONGS.map((s) => `words-${s}`)].map((n) => picture(`assets/screens/${n}.webp`)),
  ]);
  const book = prints.page('title').marks;
  return new Screen(prints.stage, { home, sheet, words: plain(pack(words.slice(0, 3))), more: plain(pack([words[3], now, lines()])), title: sharp(title) }, book);
}

class Screen {
  constructor(stage, maps, wide) {
    this.stage = stage;
    this.wide = wide.map((w) => w * 2 + 18);
    this.arts = SONGS.map((s) => { // 표지가 오기 전에는 앨범의 색입니다
      const { tint } = Kit.data.ALBUMS[Kit.data.TRACKS[s].album];
      const t = new T.DataTexture(new Uint8Array([1, 3, 5].map((i) => parseInt(tint.slice(i, i + 2), 16)).concat(255)), 1, 1);
      t.colorSpace = T.SRGBColorSpace;
      t.needsUpdate = true;
      return t;
    });
    this.tones = SONGS.map((s) => Kit.data.ALBUMS[Kit.data.TRACKS[s].album].tones.map((c) => new T.Color(c)));
    const four = () => ({ value: new T.Vector4() });
    const u = this.u = {
      uHome: { value: maps.home }, uSheet: { value: maps.sheet }, uWords: { value: maps.words }, uMore: { value: maps.more }, uTitle: { value: maps.title }, uArtA: { value: this.arts[0] }, uArtB: { value: this.arts[0] },
      uApp: four(), uWhoA: four(), uWhoB: four(), uRow: four(), uTurn: { value: new T.Vector4(0, 1, 1, 0) }, uBeat: four(), uOver: four(), uIcon: four(), uPlay: { value: new T.Vector2() }, uTable: { value: new T.Vector2() },
      uTone: { value: Array.from({ length: 8 }, () => new T.Color()) },
    };
    this.part = { key: 'apps', uniforms: u, head: HEAD, body: BODY };
    this.time = 0;
    this.level = 0;
    for (const t of [maps.words, maps.more, maps.title]) stage.gl.initTexture(t);
    this.song(0, 0, 0);
  }
  /** 표지를 Apple 서버에서 받습니다 */
  load(changed) {
    SONGS.forEach((s, i) => cover(Kit.data.TRACKS[s].album, false, SIDE).then((img) => { const t = plain(img, true); this.stage.gl.initTexture(t); this.arts[i] = t; this.pair = null; changed(); }));
  }
  set({ home, open, app, ui }) { this.u.uApp.value.set(home, open, app === 'music' ? 0 : 1, ui); this.u.uIcon.value.set(...ICON[app], 0, 0); }
  song(a, b, k) {
    const { u } = this;
    if (this.pair !== a * 8 + b) {
      this.pair = a * 8 + b;
      [u.uArtA.value, u.uArtB.value] = [this.arts[a], this.arts[b]];
      u.uWhoA.value.set(...[0, 1, 2, 3].map((i) => +(i === a)));
      u.uWhoB.value.set(...[0, 1, 2, 3].map((i) => +(i === b)));
      u.uRow.value.set(a, this.wide[a], b, this.wide[b]);
      for (let i = 0; i < 4; i++) { u.uTone.value[i].copy(this.tones[a][i]); u.uTone.value[i + 4].copy(this.tones[b][i]); }
    }
    u.uTurn.value.x = k <= 0 ? 0 : k >= 1 ? 3000 : k * 1500;
  }
  /** 표지: 크기 (1 재생 중), 화면에 누워 있는 정도, 큰 제목이 지나간 만큼 (칸) */
  art(size, flat, ran) { const t = this.u.uTurn.value; [t.y, t.z, t.w] = [size, flat, ran]; }
  /** 떠오른 표지가 드리우는 그늘: 자리, 너비의 절반, 높이 (pt) */
  over(x = 0, y = 0, half = 0, high = 0) { this.u.uOver.value.set(x, y, half, high); }
  table(fill, big) { this.u.uTable.value.set(fill, big); }
  play(dt, song, voices, calm) {
    const { audio } = song;
    const long = clamp(audio.duration || 30, 1, 30);
    const now = song.playing ? clamp(audio.currentTime, 0, long) : 0;
    this.level += ((song.playing ? voices.at(0) * 0.7 + voices.at(1) * 0.5 : 0) - this.level) * (1 - Math.exp(-dt / 0.18));
    if (!calm) this.time += dt * (0.55 + 0.9 * voices.level + 1.1 * this.level);
    this.u.uBeat.value.set(this.time, this.level, now / long, Math.min(30, Math.round(now)));
    this.u.uPlay.value.set(voices.level, song.playing ? 1 : 0);
  }
}
