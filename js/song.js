/* =====================================================================
   노래 한 곡. 소리는 iTunes의 30초 미리듣기입니다.

     const song = new Song(el, 'idol');
     song.toggle();
     song.play('value');               다른 곡으로 바꿔 틉니다
     song.playing, song.track, song.audio

   틀고 멈출 때마다 el에서 app-play를 알립니다. 위쪽 막대의 단추(js/site.js)와 소리에 맞춘 빛이 이것을 듣습니다.
   ===================================================================== */
const Kit = window.Kit;

export class Song {
  constructor(el, track) {
    Object.assign(this, { el, track, playing: false });
    const a = this.audio = new Audio();
    a.preload = 'none';
    a.loop = true;
    a.addEventListener('pause', () => { if (this.playing && a.readyState > 2) this.tell(false); });
  }
  start() {
    const a = this.audio;
    const src = Kit.audio(this.track);
    if (this.src !== src) a.src = this.src = src;
    this.tell(true);
    Kit.roll(a, () => {}).catch(() => this.tell(false));   // 못 받으면 같은 길이의 침묵으로 이어 갑니다
    if ('mediaSession' in navigator && window.MediaMetadata) {
      const t = Kit.data.TRACKS[this.track];
      navigator.mediaSession.metadata = new MediaMetadata({ title: t.title, artist: t.artist, album: Kit.data.ALBUMS[t.album].title, artwork: [{ src: Kit.cover(t.album), sizes: '600x600', type: 'image/jpeg' }] });
      for (const [k, f] of [['play', () => this.start()], ['pause', () => this.pause()]]) try { navigator.mediaSession.setActionHandler(k, f); } catch { /* 지원하지 않는 동작 */ }
    }
  }
  pause() { this.audio.pause(); this.tell(false); }
  play(track) { if (track !== this.track) { this.track = track; this.playing = false; } this.start(); }
  toggle() { if (this.playing) this.pause(); else this.start(); }
  tell(on) {
    if (on === this.playing) return;
    this.playing = on;
    if ('mediaSession' in navigator) navigator.mediaSession.playbackState = on ? 'playing' : 'paused';
    this.el.dispatchEvent(new CustomEvent('app-play', { detail: { playing: on, track: this.track } }));
  }
}
