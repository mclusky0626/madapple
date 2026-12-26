/* 텐트처럼 세운 Duo의 바깥 화면에 뜨는 붉은 시계. 보고 있는 기기의 지금 시각입니다.

     const clock = new Clock();
     duo.outer(clock.map);
     clock.tell();          분이 바뀌었으면 다시 그립니다. clock.minute는 지금 그려져 있는 분
   기기를 가로로 돌려 세우므로 그림도 돌려서 그립니다. */
import { T } from './stage.js';

const [WIDE, TALL] = [1125, 774];
export class Clock {
  constructor() {
    const c = Object.assign(document.createElement('canvas'), { width: TALL, height: WIDE });
    this.ink = c.getContext('2d');
    this.map = new T.CanvasTexture(c);
    this.map.colorSpace = T.SRGBColorSpace;
    this.map.flipY = false;
    this.map.anisotropy = 8;
    this.font = getComputedStyle(document.body).fontFamily;
    this.minute = 0;
    this.tell();
    document.fonts.ready.then(() => { this.minute = 0; });
  }
  tell() {
    const now = new Date();
    const minute = Math.floor(now / 60000);
    if (minute === this.minute) return;
    this.minute = minute;
    const x = this.ink;
    x.setTransform(1, 0, 0, 1, 0, 0);
    x.fillStyle = '#000';
    x.fillRect(0, 0, TALL, WIDE);
    x.setTransform(0, -1, 1, 0, 0, WIDE);
    x.textAlign = 'center';
    x.textBaseline = 'alphabetic';
    const time = `${now.getHours() % 12 || 12}:${String(now.getMinutes()).padStart(2, '0')}`;
    const set = (size, weight) => { x.font = `${weight} ${size}px ${this.font}`; };
    set(400, 700);
    const size = Math.min(520, (400 * WIDE * 0.84) / x.measureText(time).width);
    set(size, 700);
    x.fillStyle = '#ff2d1c';
    x.fillText(time, WIDE / 2, TALL / 2 + size * 0.4);
    set(46, 600);
    x.fillStyle = '#b81f14';
    x.fillText(new Intl.DateTimeFormat('ko', { month: 'long', day: 'numeric', weekday: 'long' }).format(now), WIDE / 2, TALL / 2 - size * 0.4 - 34);
    this.map.needsUpdate = true;
  }
}
