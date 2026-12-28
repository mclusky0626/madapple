/* Apple Pencil (USB-C). 펜촉을 원점에 놓고, 자석이 닿는 평평한 면을 +Z로 둔다. */
import { T, RAD } from './stage.js';

// apps/mac-icons.js와 같은 사과 윤곽. 작은 글씨만 별도 텍스처로 새긴다.
const apple = 'M12.15 6.9c-.95 0-2.42-1.08-3.96-1.04-2.04.03-3.91 1.18-4.96 3.01-2.12 3.68-.55 9.1 1.52 12.09 1.01 1.45 2.2 3.09 3.79 3.04 1.52-.07 2.09-.99 3.93-.99 1.83 0 2.35.99 3.96.95 1.64-.03 2.68-1.48 3.68-2.95 1.15-1.69 1.63-3.32 1.66-3.41-.04-.02-3.18-1.22-3.22-4.86-.03-3.04 2.48-4.5 2.6-4.56-1.43-2.09-3.63-2.32-4.4-2.38-2-.15-3.67 1.1-4.6 1.1zM15.53 3.83c.84-1.01 1.4-2.43 1.24-3.83-1.2.05-2.66.8-3.53 1.82-.78.9-1.45 2.34-1.27 3.71 1.34.1 2.72-.69 3.56-1.7';

function engraving() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 192;
  const c = canvas.getContext('2d');
  c.scale(8, 8);
  c.save();
  c.translate(4, 5);
  c.scale(.55, .55);
  c.fill(new Path2D(apple));
  c.restore();
  c.font = '500 16px "Helvetica Neue", Arial, sans-serif';
  c.translate(17, 18);
  c.scale(42 / c.measureText('Pencil').width, 1);
  c.fillText('Pencil', 0, 0);
  c.lineWidth = .28;
  c.strokeText('Pencil', 0, 0);
  const map = new T.CanvasTexture(canvas);
  map.anisotropy = 8;
  return map;
}

// 측면 윤곽을 회전한다. 지름 51, 길이 888. 펜촉과 캡 사이의 홈은 실제로 파여 있다.
function barrel() {
  const rings = [];
  for (let i = 0; i <= 10; i++) {
    const a = i * 7.8 * RAD;
    rings.push([4.8 * (1 - Math.cos(a)), 4.8 * Math.sin(a)]);
  }
  rings.push(
    [46.9, 14.05], [47.6, 14.12], [48, 13.9], [48.2, 13.3], [48.25, 12.6],
    [49.1, 12.6], [49.2, 13.63], [49.5, 14.12], [50, 14.44],
    [82, 21.38], [87, 22.45], [89, 22.85], [91, 23.22], [94, 23.73],
    [99, 24.45], [104, 24.98], [109, 25.35], [116, 25.5],
    [764.5, 25.5], [765, 25.4], [765.28, 25.03], [765.46, 24],
    [766.42, 24], [766.61, 25.02], [766.94, 25.4], [767.42, 25.5], [862.5, 25.5],
  );
  for (let i = 1; i <= 20; i++) {
    const a = i * Math.PI / 40;
    rings.push([862.5 + 25.5 * Math.sin(a), 25.5 * Math.cos(a)]);
  }
  const pos = [], norm = [], index = [];
  const slices = 112;
  rings.forEach(([x, r], i) => {
    const [x0, r0] = rings[i - 1] || [0, -1];
    const [x1, r1] = rings[i + 1] || [888, -1];
    const slope = (Math.atan2(r - r0, x - x0) + Math.atan2(r1 - r, x1 - x)) * .5;
    const cut = 22.8 + (x > 764 && x < 768 ? r - 25.5 : 0);
    for (let j = 0; j < slices; j++) {
      const a = j * 2 * Math.PI / slices, s = Math.sin(a), c = Math.cos(a);
      const flat = T.MathUtils.smoothstep(r * c - cut, -.42, .35);
      pos.push(x / 888 * .625, r * s * .018 / 25.5, Math.min(r * c, cut) * .018 / 25.5);
      const cos = Math.cos(slope);
      norm.push(-Math.sin(slope) * (x > 764 && x < 768 ? 1 : 1 - flat), cos * s * (1 - flat), cos * c * (1 - flat) + flat);
      if (i > 0) {
        const p = i * slices + j, q = i * slices + (j + 1) % slices;
        index.push(p - slices, p, q, p - slices, q, q - slices);
      }
    }
  });
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new T.Float32BufferAttribute(norm, 3));
  geo.setIndex(index);
  return geo;
}

export function pencil() {
  const root = new T.Group();
  const m = new T.ShaderMaterial({
    uniforms: { stamp: { value: engraving() } },
    vertexShader: /* glsl */`
      varying vec3 P, N, V;
      void main() {
        P = position * vec3(888. / .625, 25.5 / .018, 25.5 / .018);
        N = normalize(normalMatrix * normal);
        vec4 eye = modelViewMatrix * vec4(position, 1.);
        V = -eye.xyz;
        gl_Position = projectionMatrix * eye;
      }`,
    fragmentShader: /* glsl */`
      varying vec3 P, N, V;
      uniform sampler2D stamp;
      void main() {
        vec3 n = normalize(N), v = normalize(V);
        vec3 lamp = normalize(vec3(-.46,.84,.38));
        float key = dot(n, lamp), edge = 1. - max(0.,dot(n,v));
        float strip = max(0., dot(n, normalize(lamp + v)));
        float light = .78 + .175 * key - .17 * edge + .138 * pow(strip, 14.);
        vec3 color = vec3(.997,1.,1.009) * light + .12 * pow(edge,4.);
        // 멀리서도 펜촉과 슬라이딩 캡의 가느다란 경계가 끊기지 않게 한다.
        float pixel = max(.2, fwidth(P.x));
        float d = min(abs(P.x - 48.66), abs(P.x - 765.96));
        float gap = 1. - smoothstep(.35 - .45 * pixel, 1.18 + .42 * pixel, d);
        color *= 1. - gap * (.23 + .54 * min(1., 1.95 / pixel));
        color *= 1. - .065 * exp(-.48 * d);
        vec2 uv = vec2((P.x - 786.) / 64., P.y / 24. + .5);
        float ink = texture2D(stamp, uv).a * step(22., P.z);
        color *= mix(vec3(1.), vec3(.162,.17,.184), ink);
        gl_FragColor = vec4(color, 1.);
        #include <colorspace_fragment>
      }`,
  });
  const body = new T.Mesh(barrel(), m);
  body.castShadow = true;
  root.add(body);
  return root;
}
