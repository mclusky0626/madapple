/* 두벌식 한글 조합기. 글쇠 하나를 받을 때마다 지금 만들고 있는 글자를 돌려줍니다 */
const CHO = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ';
const JUNG = 'ㅏㅐㅑㅒㅓㅔㅕㅖㅗㅘㅙㅚㅛㅜㅝㅞㅟㅠㅡㅢㅣ';
const JONG = ' ㄱㄲㄳㄴㄵㄶㄷㄹㄺㄻㄼㄽㄾㄿㅀㅁㅂㅄㅅㅆㅇㅈㅊㅋㅌㅍㅎ';
const PAIR = { ㅗㅏ: 'ㅘ', ㅗㅐ: 'ㅙ', ㅗㅣ: 'ㅚ', ㅜㅓ: 'ㅝ', ㅜㅔ: 'ㅞ', ㅜㅣ: 'ㅟ', ㅡㅣ: 'ㅢ', ㄱㅅ: 'ㄳ', ㄴㅈ: 'ㄵ', ㄴㅎ: 'ㄶ', ㄹㄱ: 'ㄺ', ㄹㅁ: 'ㄻ', ㄹㅂ: 'ㄼ', ㄹㅅ: 'ㄽ', ㄹㅌ: 'ㄾ', ㄹㅍ: 'ㄿ', ㄹㅎ: 'ㅀ', ㅂㅅ: 'ㅄ' };
const KEYS = { KeyQ: 'ㅂㅃ', KeyW: 'ㅈㅉ', KeyE: 'ㄷㄸ', KeyR: 'ㄱㄲ', KeyT: 'ㅅㅆ', KeyY: 'ㅛ', KeyU: 'ㅕ', KeyI: 'ㅑ', KeyO: 'ㅐㅒ', KeyP: 'ㅔㅖ', KeyA: 'ㅁ', KeyS: 'ㄴ', KeyD: 'ㅇ', KeyF: 'ㄹ', KeyG: 'ㅎ', KeyH: 'ㅗ', KeyJ: 'ㅓ', KeyK: 'ㅏ', KeyL: 'ㅣ', KeyZ: 'ㅋ', KeyX: 'ㅌ', KeyC: 'ㅊ', KeyV: 'ㅍ', KeyB: 'ㅠ', KeyN: 'ㅜ', KeyM: 'ㅡ' };
const one = (s) => PAIR[s] || s;

export const jamo = (code, shift) => { const k = KEYS[code]; return k ? k[shift && k.length > 1 ? 1 : 0] : ''; };

export class Hangul {
  constructor() { this.c = this.v = this.t = ''; }
  /** 아직 완성되지 않은 글자 */
  get text() {
    if (!this.v) return this.c;
    const v = one(this.v);
    if (!this.c) return v;
    return String.fromCharCode(0xac00 + (CHO.indexOf(this.c) * 21 + JUNG.indexOf(v)) * 28 + (this.t ? JONG.indexOf(one(this.t)) : 0));
  }
  /** 글자를 마무리하고 돌려줍니다 */
  flush(c = '', v = '') { const out = this.text; this.c = c; this.v = v; this.t = ''; return out; }
  /** 낱자를 하나 더합니다. 이번에 완성되어 앞으로 밀려난 글자를 돌려줍니다 */
  add(j) {
    if (!JUNG.includes(j)) {
      if (!this.c && !this.v) { this.c = j; return ''; }
      if (this.c && this.v && !this.t && JONG.includes(j)) { this.t = j; return ''; }
      if (this.t.length === 1 && PAIR[this.t + j]) { this.t += j; return ''; }
      return this.flush(j);
    }
    if (this.t) { const last = this.t.slice(-1); this.t = this.t.slice(0, -1); return this.flush(last, j); }
    if (!this.v) { this.v = j; return ''; }
    if (this.v.length === 1 && PAIR[this.v + j]) { this.v += j; return ''; }
    return this.flush('', j);
  }
  /** 마지막 낱자를 지웁니다. 지울 것이 없었으면 false */
  back() {
    for (const k of ['t', 'v', 'c']) if (this[k]) { this[k] = this[k].slice(0, -1); return true; }
    return false;
  }
}
