/* 한 시점에서 잰 깊이를 정점으로 복원한다. 의자 뒤의 가려진 바닥도 따로 있어
   고개를 움직이면 열린 틈 너머로 바닥이 더 보인다. 좌표와 거리는 미터 단위다. */
import { T, RAD, Watch, asset, picture, texture } from './stage.js';

const pieces = ['walls', 'books', 'tree', 'table', 'chair'];

function surface(name, img, data, layer) {
  const [x, y, w, h] = data;
  const count = (w + 1) * (h + 1);
  const coords = new Float32Array(count * 3);
  const uv = new Float32Array(count * 2);
  const indices = [];
  for (let j = 0; j <= h; ++j) {
    for (let i = 0; i <= w; ++i) {
      const a = j * (w + 1) + i;
      const z = data[4 + a] * .0001;
      coords[3 * a] = ((i + x) / 288 - .5) * 2.48 * z;
      coords[3 * a + 1] = (.5 - (j + y) / 216) * 1.86 * z;
      coords[3 * a + 2] = -z;
      uv[2 * a] = i / w;
      uv[2 * a + 1] = j / h;
      if (!z || j === h || i === w) continue;
      const b = a + 1, c = a + w + 1, d = c + 1;
      if (data[4 + b] && data[4 + c] && data[4 + d]) indices.push(a, c, b, b, c, d);
    }
  }
  const geo = new T.BufferGeometry();
  geo.setIndex(indices);
  geo.setAttribute('position', new T.BufferAttribute(coords, 3));
  geo.setAttribute('uv', new T.BufferAttribute(uv, 2));
  const material = new T.MeshBasicMaterial({
    map: texture(img, false), toneMapped: false,
    transparent: layer > 0, depthWrite: !layer
  });
  const mesh = new T.Mesh(geo, material);
  mesh.name = name;
  mesh.renderOrder = layer;
  return mesh;
}

export async function studio() {
  const base = 'assets/vision/room/';
  const [depth, ...images] = await Promise.all([
    fetch(asset(base + 'depth.bin')).then(r => {
      if (!r.ok) throw Error('작업실 깊이 정보를 읽을 수 없습니다.');
      return r.arrayBuffer();
    }),
    ...pieces.map(name => picture(base + name + '.webp'))
  ]);
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(60, 1, .05, 12);
  const target = new T.WebGLRenderTarget(1, 1);
  const cache = new Watch();
  let at = 0;
  for (const [i, name] of pieces.entries()) {
    const data = new Uint16Array(depth, at);
    const count = (data[2] + 1) * (data[3] + 1);
    if (!(count > 0 && count + 4 <= data.length)) throw Error('작업실 표면을 읽을 수 없습니다.');
    scene.add(surface(name, images[i], data, i));
    at += (count + 4) * 2;
  }

  return {
    view: target.texture,
    render(gl, x, y, travel) {
      const { width, height } = gl.domElement;
      if (!cache.moved([x, y, travel, width, height])) return;
      const scale = Math.min(1, Math.sqrt(3e6 / (width * height)));
      target.setSize(Math.round(width * scale), Math.round(height * scale));
      camera.aspect = width / height;
      camera.fov = 2 * Math.atan(Math.min(.795, .94 / camera.aspect) * (.925 + .075 * travel)) / RAD;
      camera.updateProjectionMatrix();
      camera.position.set(x * .092 + (travel - .5) * .14, y * .048, -.14 * travel);
      camera.rotation.set(y * .038, -.052 * x + .046 * (1 - travel), 0, 'YXZ');
      gl.setRenderTarget(target);
      gl.render(scene, camera);
      gl.setRenderTarget(null);
    }
  };
}
