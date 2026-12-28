/* 칩 한 변이 1인 설명용 기판. 배선과 단자를 한 번만 그린 뒤 빛만 움직인다. */
import { T } from './stage.js';

function traces() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 1152;
  const pen = canvas.getContext('2d');
  pen.fillRect(0, 0, 1152, 1152);
  pen.translate(576, 576);
  pen.lineJoin = 'round';
  for (let side = 0; side < 4; side++) {
    // 8칸씩 비스듬히 뻗는 배선 다발. R은 구리, G는 납땜, B는 반사광을 받는 핀.
    for (let i = -45; i < 45; i++) {
      const x = i * 8 + 4, sign = Math.sign(x);
      const k = Math.floor(Math.abs(x) / 64);
      const j = Math.floor(Math.abs(x) / 8) % 8;
      const h = (side + k * 5 + (i < 0 ? 2 : 0)) % 7;
      const bend = 419 + (6 - j) * 1.25 + (h % 3) * 1.5;
      const streak = 10 + h * 5 + k * 6;
      const end = x + sign * streak;
      const stop = j === h || (j === 1 && h < 4);
      const y = stop ? bend + streak + 18 : 575;
      if (j !== 7) {
        pen.lineWidth = j === 3 ? 2.65 : 1.65;
        pen.strokeStyle = j % 3 === 0 ? '#c00000' : '#900000';
        pen.beginPath();
        pen.moveTo(x, 370);
        pen.lineTo(x, bend);
        pen.lineTo(end, bend + streak);
        pen.lineTo(end, y);
        pen.stroke();
        if (stop) {
          pen.lineWidth = 2.25;
          pen.strokeStyle = '#a0702e';
          pen.beginPath();
          pen.arc(end, y, 3.9, 0, Math.PI * 2);
          pen.fillStyle = '#180000';
          pen.fill();
          pen.stroke();
        }
      }
      pen.fillStyle = j === h ? '#70c8ff' : '#30552a';
      pen.fillRect(x - 2.3, 385, 4.6, 12 + (j % 3) * 2);
      pen.fillStyle = '#3b8450';
      pen.fillRect(x - 2.3, 397 + (j % 3) * 2, 4.6, 2.25);
    }
    pen.rotate(Math.PI / 2);
  }
  return new T.CanvasTexture(canvas);
}

export function board() {
  const map = traces();
  const material = new T.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { wiring: { value: map } },
    vertexShader: /* glsl */`
      varying vec2 p;
      varying vec3 reflection;
      void main() {
        vec4 eye = modelViewMatrix * vec4(position,1.);
        reflection = reflect(normalize(eye.xyz),normalize(normalMatrix*normal));
        p = position.xy;
        gl_Position = projectionMatrix * eye;
      }`,
    fragmentShader: /* glsl */`
      varying vec2 p;
      varying vec3 reflection;
      uniform sampler2D wiring;
      void main() {
        vec3 wire = texture2D(wiring, .5 + p / 1.5).rgb;
        float d = max(abs(p.x),abs(p.y));
        float ray = dot(p,vec2(-.72,.69)) + dot(reflection.xy,vec2(-.42,.63));
        float shine = exp(-22.*pow(abs(ray-.32),2.));
        float streak = exp(-510.*pow(abs(ray+.24),2.));
        vec3 copper = vec3(.68,.32,.27) * wire.r * (.65+.34*shine+.35*streak);
        vec3 pins = vec3(.87,.7,.55) * (wire.g*(.61+.36*shine) + wire.b*(.11+.89*streak));
        vec3 graphite = vec3(.066,.048,.078);
        float fade = (1.-smoothstep(.51,.747,d))*(1.-smoothstep(.72,.95,length(p)));
        gl_FragColor = vec4(graphite + copper + pins,fade);
      }`,
  });
  material.addEventListener('dispose', () => map.dispose());
  const plane = new T.Mesh(new T.PlaneGeometry(1.5, 1.5), material);
  plane.position.z = -.08;
  return plane;
}
