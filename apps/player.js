/* =====================================================================
   두 음악 앱(iPad, Mac)이 함께 쓰는 속: 곡 차례, 재생, 방송, 찾기, 표지로 만든 바탕.
   화면은 물려받은 쪽이 그립니다. 이 이름들을 채우면 됩니다.

     showTrack()      곡이 바뀜
     onplaying(on)    재생과 멈춤
     paintTime(초)    재생 위치
     toast(글)        짧은 알림
   ===================================================================== */
import { NAMES } from './music-notes.js';

const Kit = window.Kit;
export const { ALBUMS, TRACKS, LISTS, GENRES } = Kit.data;
export const esc = (v) => String(v ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
export const mix = (list) => list.map((v) => [Math.random(), v]).sort((a, b) => a[0] - b[0]).map((v) => v[1]);
export const ALL = Object.keys(TRACKS);
export const NEWEST = Object.keys(ALBUMS).reverse();
export const MAKERS = [...new Set(NEWEST.map((a) => ALBUMS[a].artist))].sort((a, b) => a.localeCompare(b, 'en'));
export const STATIONS = {
  you: ['나만의 스테이션', ALL], all: ['제이팝 온종일', ALL], oshi: ['최애 라디오', LISTS.oshi.tracks], roar: ['크게, 더 크게', LISTS.roar.tracks],
  night: ['새벽 두 시 라디오', LISTS.night.tracks], anime: ['오프닝만 골라서', LISTS.anime.tracks], city: ['되감기 라디오', LISTS.city.tracks],
};
export const nameOf = (ref) => { const [k, id] = ref.split(/:(.*)/); return k === 'album' ? ALBUMS[id].title : k === 'artist' ? id : NAMES[id]; };
export const byOf = (ref) => { const [k, id] = ref.split(/:(.*)/); return k === 'album' ? ALBUMS[id].artist : { list: 'madapple', genre: '장르', artist: '아티스트' }[k]; };
export const byTitle = (a, b) => TRACKS[a].title.localeCompare(TRACKS[b].title);
export const songsOf = (name) => ALL.filter((t) => TRACKS[t].artist === name);
export const tracksOf = (ref) => (ref.startsWith('artist:') ? songsOf(ref.slice(7)) : Kit.data.collection(ref).tracks);
/** 함께 들을 앨범: 같은 아티스트의 다른 앨범, 한 장뿐이면 같은 재생 목록에 든 앨범 */
export function kin(id) {
  const i = NEWEST.indexOf(id);
  const rest = [...NEWEST.slice(i + 1), ...NEWEST.slice(0, i)];
  const more = rest.filter((a) => ALBUMS[a].artist === ALBUMS[id].artist);
  const near = new Set(Object.values(LISTS).filter((l) => l.tracks.some((t) => TRACKS[t].album === id)).flatMap((l) => l.tracks.map((t) => TRACKS[t].album)));
  return { own: !!more.length, list: (more.length ? more : rest.filter((a) => near.has(a))).slice(0, 8) };
}
/** 낱말로 찾기 */
export function seek(k) {
  const hit = (...s) => s.some((v) => String(v).toLowerCase().includes(k));
  return {
    songs: ALL.filter((t) => hit(TRACKS[t].title, TRACKS[t].artist, TRACKS[t].by, TRACKS[t].also, ALBUMS[TRACKS[t].album].title)),
    refs: [...Object.keys(LISTS).filter((l) => hit(NAMES[l], LISTS[l].title, LISTS[l].also || '')).map((l) => 'list:' + l), ...NEWEST.filter((a) => hit(ALBUMS[a].title, ALBUMS[a].artist)).map((a) => 'album:' + a)],
  };
}

export class Player {
  constructor(el) {
    Object.assign(this, { el, queue: ALL.slice(), at: 0, playing: false, repeat: false, order: null, favs: new Set(['lemon', 'usseewa', 'robinson']) });
    const a = this.audio = new Audio();
    a.preload = 'none';
    // iPhone·iPad에서는 웹이 음량을 바꿀 수 없습니다. 그때는 음량 막대를 감춥니다
    a.volume = 0.5;
    this.loud = a.volume === 0.5;
    a.volume = 1;
    a.addEventListener('ended', () => this.step(1, true));
    a.addEventListener('pause', () => { if (this.playing && !a.ended && a.readyState > 2) this.setPlaying(false); });
  }
  get track() { return this.queue[this.at]; }
  get tint() { return ALBUMS[TRACKS[this.track].album].tint; }
  get length() { const d = this.audio.duration; return d > 0 && isFinite(d) ? d : 30; }

  play(id, queue, from) {
    if (queue) { this.queue = queue.slice(); this.order = null; this.from = from || ''; }
    let i = this.queue.indexOf(id);
    if (i < 0) { this.queue.splice(this.at + 1, 0, id); i = this.at + 1; }
    this.at = i;
    this.showTrack();
    this.start();
  }
  start() {
    const a = this.audio;
    const src = Kit.audio(this.track);
    if (this._src !== src) { this._src = src; a.src = src; }
    this.setPlaying(true);
    Kit.roll(a, () => this.toast('소리를 받지 못해 화면만 연주합니다')).catch(() => { this.setPlaying(false); this.toast('재생 단추를 한 번 더 눌러 주세요'); });
  }
  pause() { this.audio.pause(); this.setPlaying(false); }
  toggle() { if (this.playing) this.pause(); else this.start(); }
  step(d, auto) {
    if (d < 0 && this.audio.currentTime > 3) { this.audio.currentTime = 0; return; }
    if (auto && this.repeat) { this.audio.currentTime = 0; this.start(); return; }
    const go = this.playing || auto;
    this.at = (this.at + d + this.queue.length) % this.queue.length;
    this.showTrack();
    if (go) this.start(); else { this._src = ''; this.audio.removeAttribute('src'); }
  }
  /** 바로 다음 차례에 넣습니다 */
  after(id) {
    const cur = this.track;
    this.queue = this.queue.filter((t, i) => t !== id || i === this.at);
    this.queue.splice(this.queue.indexOf(cur) + 1, 0, id);
    this.at = this.queue.indexOf(cur);
    this.showTrack();
    this.toast('바로 다음 곡으로 넣었습니다');
  }
  station(id) {
    const who = id.startsWith('artist:') && id.slice(7);
    const [name, list] = who ? [`${who}와 비슷한 음악`, ALL] : STATIONS[id];
    const q = who ? [...mix(list.filter((t) => TRACKS[t].artist === who)), ...mix(list.filter((t) => TRACKS[t].artist !== who))] : mix(list);
    this.play(q[0], q, 'station:' + id);
    this.toast(`${name} 방송을 틀었습니다`);
  }
  shuffle(on = !this.order) {
    const cur = this.track;
    if (on && !this.order) { this.order = this.queue.slice(); this.queue = [cur, ...mix(this.queue.filter((t) => t !== cur))]; this.at = 0; } else if (!on && this.order) { this.queue = this.order; this.order = null; this.at = Math.max(0, this.queue.indexOf(cur)); }
    this.showTrack();
  }
  setPlaying(on) {
    this.playing = on;
    this.onplaying(on);
    if (on) this.follow();
    if ('mediaSession' in navigator) {
      navigator.mediaSession.playbackState = on ? 'playing' : 'paused';
      if (on) for (const [k, f] of [['play', () => this.start()], ['pause', () => this.pause()], ['previoustrack', () => this.step(-1)], ['nexttrack', () => this.step(1)]]) try { navigator.mediaSession.setActionHandler(k, f); } catch (_) { /* 지원하지 않는 동작 */ }
    }
    this.el.dispatchEvent(new CustomEvent('app-play', { bubbles: true, detail: { playing: on, track: this.track } }));
  }
  showTrack() {
    const t = TRACKS[this.track];
    if ('mediaSession' in navigator && window.MediaMetadata) navigator.mediaSession.metadata = new MediaMetadata({ title: t.title, artist: t.artist, album: ALBUMS[t.album].title, artwork: [{ src: Kit.cover(t.album), sizes: '600x600', type: 'image/jpeg' }] });
    this.el.dispatchEvent(new CustomEvent('app-track', { bubbles: true, detail: { track: this.track } }));
  }
  fav(id) {
    if (this.favs.has(id)) this.favs.delete(id); else this.favs.add(id);
    this.toast(this.favs.has(id) ? '즐겨찾는 노래에 넣었습니다' : '즐겨찾는 노래에서 뺐습니다');
    this.showTrack();
    this.paintTime(this.audio.currentTime);
    if (this.ref === 'favs') this.go('favs');
  }
  /** 재생 위치 옮기기 */
  jump(t) {
    if (!this._src) { this._src = Kit.audio(this.track); this.audio.src = this._src; }
    this.audio.currentTime = t;
  }
  follow() { if (this._raf) return; const f = () => { this._raf = 0; if (!this.playing) return; if (!this._drag) this.paintTime(this.audio.currentTime); this._raf = setTimeout(f, 100); }; f(); }

  /** 표지를 아주 작게 줄여 흐린 뒤 크게 늘립니다. 넓은 화면에 흐림 필터를 거는 것보다 훨씬 가볍습니다 */
  wash(c, album) {
    const img = new Image();
    img.crossOrigin = 'anonymous'; // Apple에서 받은 그림을 다시 읽으려면 필요합니다
    img.onerror = () => { const x = c.getContext('2d'); x.fillStyle = ALBUMS[album].tint; x.fillRect(0, 0, c.width, c.height); };
    img.onload = () => {
      if (TRACKS[this.track].album !== album) return;
      const [w, h] = [c.width, c.height];
      const x = c.getContext('2d', { willReadFrequently: true });
      x.save();
      x.translate(w / 2, h / 2);
      x.rotate(-0.5);
      x.drawImage(img, -w * 0.75, -w * 0.75, w * 1.5, w * 1.5);
      x.restore();
      const d = x.getImageData(0, 0, w, h);
      const p = Float32Array.from(d.data);
      const o = new Float32Array(p.length);
      const pass = (a, b, dx, dy) => { for (let y = 0; y < h; y++) for (let i = 0; i < w; i++) for (let k = 0; k < 3; k++) { let s = 0; for (let r = -4; r <= 4; r++) s += a[(clamp(y + dy * r, 0, h - 1) * w + clamp(i + dx * r, 0, w - 1)) * 4 + k]; b[(y * w + i) * 4 + k] = s / 9; } };
      for (let n = 0; n < 2; n++) { pass(p, o, 1, 0); pass(o, p, 0, 1); }
      for (let i = 0; i < p.length; i += 4) { const g = p[i] * 0.3 + p[i + 1] * 0.59 + p[i + 2] * 0.11; for (let k = 0; k < 3; k++) d.data[i + k] = clamp((g + (p[i + k] - g) * 1.5) * 0.5 + 6, 0, 150); }
      x.putImageData(d, 0, 0);
    };
    img.src = Kit.cover(album).replace('600x600', '80x80');
  }
}
