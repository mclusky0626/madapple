/* =====================================================================
   맥북 화면에 띄우는 AI와의 대화 (macbook-air.html). 답은 쓰는 만큼 늘어납니다.

     const chat = await loadChat();
     device.show(chat.map);
     chat.write(0.4);       0이면 아직 읽는 중, 1이면 답을 다 썼습니다. 글자가 늘었을 때만 다시 그립니다

   대화와 창은 설명을 위해 만든 것이고 실제 앱의 화면이 아닙니다.
   ===================================================================== */
import { picture, texture } from './stage.js';

const [W, H] = [1840, 1200];
const FONT = '"SF Pro KR", "SF Pro Display", -apple-system, "Apple SD Gothic Neo", "Noto Sans KR", "Malgun Gothic", sans-serif';
const ASK = '이 보고서를 읽고, 달의 뒷면이 왜 지구에서 안 보이는지 쉽게 알려 줘.';
const SAY = [
  ['b', '달은 늘 같은 얼굴을 보여 줍니다.'],
  ['p', '달이 스스로 한 바퀴 도는 시간과 지구를 한 바퀴 도는 시간이 약 27.3일로 같기 때문입니다. 지구를 도는 만큼 제 몸도 함께 돌려, 언제나 같은 쪽이 지구를 향합니다.'],
  ['b', '처음부터 그랬던 것은 아닙니다.'],
  ['p', '옛날의 달은 더 빨리 돌았습니다. 지구의 중력이 달을 조금씩 잡아당겨 늦추었고, 두 시간이 같아진 뒤로 그대로 멈추었습니다. 이것을 조석 고정이라고 합니다.'],
  ['b', '뒷면도 어둡지는 않습니다.'],
  ['p', '햇빛은 앞면과 똑같이 받습니다. 1959년에 루나 3호가 처음으로 찍었고, 어두운 바다가 적고 충돌구가 빽빽한 모습이 드러났습니다.'],
];
const TOTAL = SAY.reduce((n, [, t]) => n + t.length, 0);

export async function loadChat() {
  const moon = await picture('assets/mba/moon.webp').catch(() => null);
  await document.fonts.load(`600 40px "Noto Sans KR"`, '달').catch(() => {});
  const canvas = Object.assign(document.createElement('canvas'), { width: W, height: H });
  const c = canvas.getContext('2d');
  const map = texture(canvas);
  const font = (size, weight) => { c.font = `${weight} ${size}px ${FONT}`; };
  const box = (x, y, w, h, r, color) => { c.fillStyle = color; c.beginPath(); c.roundRect(x, y, w, h, r); c.fill(); };
  /** 낱말마다 줄을 바꿔 적습니다. 다음 줄의 높이를 돌려줍니다 */
  const wrap = (text, x, y, wide, line, last = text.length) => {
    let row = '', used = 0;
    const put = () => { c.fillText(row.slice(0, Math.max(0, last - used)), x, y); used += row.length; y += line; };
    for (const word of text.split(/(?<= )/)) { if (row && c.measureText(row + word.trimEnd()).width > wide) { put(); row = ''; } row += word; }
    put();
    return y;
  };
  let drawn = -1;
  const draw = (n) => {
    c.textBaseline = 'alphabetic';
    c.fillStyle = '#fbfbfd'; c.fillRect(0, 0, W, H);
    c.fillStyle = '#ececf1'; c.fillRect(0, 0, W, 92);
    [['#ff5f57', 46], ['#febc2e', 86], ['#28c840', 126]].forEach(([color, x]) => { c.fillStyle = color; c.beginPath(); c.arc(x, 50, 12, 0, 7); c.fill(); });
    c.fillStyle = '#55555c'; font(30, 600); c.fillText('내 MacBook Air에서 실행 중', 176, 60);
    // 물음
    font(34, 500);
    const wide = c.measureText(ASK).width;
    box(W - wide - 156, 134, wide + 88, 84, 42, '#0a7cff');
    c.fillStyle = '#fff'; c.fillText(ASK, W - wide - 112, 188);
    box(W - 560, 236, 492, 92, 26, '#e6e7ee');
    box(W - 540, 252, 48, 60, 9, '#e5484d'); c.fillStyle = '#fff'; font(17, 800); c.fillText('PDF', W - 533, 289);
    c.fillStyle = '#1d1d1f'; font(28, 600); c.fillText('달 탐사 보고서', W - 470, 277);
    c.fillStyle = '#6e6e73'; font(24, 500); c.fillText('8,000토큰', W - 470, 311);
    // 답
    if (moon) { const w = 540; c.save(); c.beginPath(); c.roundRect(W - w - 68, 372, w, 740, 36); c.clip(); c.drawImage(moon, W - w - 68, 372, w, 740); c.restore(); }
    let [y, left] = [420, n];
    if (!n) {
      c.fillStyle = '#6e6e73'; font(36, 600); c.fillText('보고서를 읽는 중', 72, y);
    }
    for (const [kind, text] of SAY) {
      if (left <= 0) break;
      const bold = kind === 'b';
      font(bold ? 46 : 38, bold ? 750 : 500);
      c.fillStyle = bold ? '#1d1d1f' : '#3a3a40';
      y = wrap(text, 72, y, 1080, bold ? 62 : 56, left) + (bold ? 2 : 24);
      left -= text.length;
    }
    map.needsUpdate = true;
  };
  draw(drawn = 0);
  return { map, canvas, write(k) { const n = Math.round(k * TOTAL / 3) * 3; if (n !== drawn) draw(drawn = n); return drawn; } };
}
