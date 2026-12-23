/* 표의 셈. =SUM(B2:B8)/7 같은 식을 읽습니다 */
export const letters = (c) => (c > 25 ? String.fromCharCode(64 + Math.floor(c / 26)) : '') + String.fromCharCode(65 + (c % 26));
const FN = {
  SUM: (a) => a.reduce((x, y) => x + y, 0),
  AVERAGE: (a) => { if (!a.length) throw Error('빈 범위'); return FN.SUM(a) / a.length; },
  MIN: (a) => (a.length ? Math.min(...a) : 0),
  MAX: (a) => (a.length ? Math.max(...a) : 0),
  COUNT: (a) => a.length,
  PRODUCT: (a) => a.reduce((x, y) => x * y, 1),
  ROUND: (a) => { const k = 10 ** (a[1] || 0); return Math.round(a[0] * k) / k; },
  ABS: (a) => Math.abs(a[0]),
  SQRT: (a) => Math.sqrt(a[0]),
};
/** 글자를 숫자로. 숫자가 아니면 null */
export const number = (s) => { const t = String(s ?? '').trim().replace(/,/g, ''); return /^[-+]?(\d+\.?\d*|\.\d+)%?$/.test(t) ? parseFloat(t) / (t.endsWith('%') ? 100 : 1) : null; };
export const show = (v) => (typeof v === 'number' ? (Number.isInteger(v) ? String(v) : String(Math.round(v * 100) / 100)) : v);

/** @param get (r, c) => 그 칸의 값 */
export function evaluate(src, get) {
  const t = src.toUpperCase().match(/\s+|\d+\.?\d*|\.\d+|\$?[A-Z]{1,2}\$?\d+|[A-Z]+|[-+*/^(),:%×÷]|./g).filter((x) => x.trim());
  let i = 0;
  const eat = (x) => (t[i] === x ? (i++, true) : false);
  const need = (x) => { if (!eat(x)) throw Error(`${x} 없음`); };
  const ref = (s) => { const m = /^\$?([A-Z]{1,2})\$?(\d+)$/.exec(s || ''); return m && [m[2] - 1, [...m[1]].reduce((a, ch) => a * 26 + ch.charCodeAt(0) - 64, 0) - 1]; };
  const cells = () => {
    const a = ref(t[i]);
    if (!a) return null;
    i++;
    if (!eat(':')) return [get(a[0], a[1])];
    const b = ref(t[i++]);
    if (!b) throw Error('범위');
    const out = [];
    for (let r = Math.min(a[0], b[0]); r <= Math.max(a[0], b[0]); r++) for (let c = Math.min(a[1], b[1]); c <= Math.max(a[1], b[1]); c++) out.push(get(r, c));
    return out;
  };
  const prim = () => {
    if (eat('(')) { const v = expr(); need(')'); return v; }
    if (FN[t[i]] && t[i + 1] === '(') {
      const f = FN[t[i]];
      i += 2;
      const args = [];
      while (t[i] && t[i] !== ')') { const save = i; const c = cells(); if (c && (t[i] === ',' || t[i] === ')')) args.push(...c); else { i = save; args.push(expr()); } if (!eat(',')) break; }
      need(')');
      return f(args.filter((v) => typeof v === 'number'));
    }
    const c = cells();
    if (c) { const v = c[0]; if (typeof v === 'string' && v) throw Error('글자'); return v || 0; }
    if (/^[\d.]+$/.test(t[i] || '')) return parseFloat(t[i++]);
    throw Error('식');
  };
  const unary = () => { if (eat('-')) return -unary(); eat('+'); let v = prim(); while (eat('%')) v /= 100; return v; };
  const pow = () => { const v = unary(); return eat('^') ? v ** pow() : v; };
  const term = () => { let v = pow(); for (;;) { if (eat('*') || eat('×')) v *= pow(); else if (eat('/') || eat('÷')) { const d = pow(); if (!d) throw Error('0으로 나눔'); v /= d; } else return v; } };
  const expr = () => { let v = term(); for (;;) { if (eat('+')) v += term(); else if (eat('-')) v -= term(); else return v; } };
  const v = expr();
  if (i < t.length) throw Error('식');
  return v;
}
