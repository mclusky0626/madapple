/* Xeon W의 코어 수를 보여 주는 설명용 모형. 금속 받침 위에 배선과 코어 28개를 따로 올립니다.
   타일의 무늬와 배치는 실제 회로도가 아닙니다. */
import { T } from './stage.js';

function pattern(w, h, paint) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const c = canvas.getContext('2d');
  const box = (x, y, a, b, color) => { c.fillStyle = color; c.fillRect(x, y, a, b); };
  paint(c, box);
  const map = new T.CanvasTexture(canvas);
  return map;
}

// 네 변의 접점과 작은 소자들. 회전시켜도 각 변을 따라 같은 간격으로 이어집니다.
function board() {
  const map = pattern(1200, 1050, (c, box) => {
    box(0, 0, 1200, 1050, '#152331');
    c.translate(600, 525);
    for (let side = 0; side < 4; side++) {
      c.rotate(Math.PI / 2);
      const w = side % 2 ? 600 : 525;
      const y = 1125 - w;
      box(-w, y - 6, 2 * w, 2, '#7e97a2');
      for (let i = -w + 21; i < w - 21; i += 6) {
        box(i, y - 23, 3, 10, '#bc9867');
        box(i, y - 19, 3, 3, '#ffe4b3');
        box(i, y - 164, 1, 126, '#355168');
      }
      for (let i = -w + 56; i < w - 70; i += 24) {
        const d = (i + w - 56) / 24;
        for (let j = 0; j < 2; j++) {
          if ((d + j * 2) % 9 === 0) continue;
          const a = y - 60 - j * 33;
          box(i, a, 14, 23, '#070d19');
          box(i, a, 12, 20, '#93a5b4');
          box(i, a + 4, 12, 12, j ? '#435469' : '#856645');
          box(i, a + 5, 12, 2, '#c6ced1');
        }
      }
      box(-w + 28, y - 46, 13, 13, '#e7bd7a');
    }
  });
  map.colorSpace = T.SRGBColorSpace;
  return map;
}

// 캐시와 연산부를 그린 타일 한 장을 모든 코어가 함께 씁니다.
function circuit() {
  return pattern(384, 384, (c, box) => {
    box(0, 0, 384, 384, '#123366');
    const trace = (x, y, w, h, tint, step) => {
      box(x, y, w, h, '#080f2e');
      box(x + 2, y + 2, w - 4, h - 4, tint);
      for (let a = 5; a < w - 2; a += step) box(x + a, y + 2, 2, h - 4, '#042753');
      for (let b = 6; b < h - 2; b += 10) box(x + 2, y + b, w - 4, 1, '#82eaff');
    };
    for (let i = 0; i < 4; i++) {
      trace(9 + 92 * i, 9, 89, 62, '#398dff', 6);
      trace(9 + 92 * i, 311, 89, 64, '#5aafff', 5);
      trace(9, 78 + 58 * i, 57, 54, '#3864be', 4);
      trace(318, 78 + 58 * i, 57, 54, '#85b7fc', 7);
    }
    for (let i = 0; i < 16; i++) {
      const x = 77 + i % 4 * 58, y = 79 + Math.floor(i / 4) * 57;
      trace(x, y, 55, 53, ['#2964be', '#72e2ff', '#527dee'][i % 3], 5 + i % 4);
      box(x + 4, y + 4, 16, 5, '#a9ffff');
    }
    c.strokeStyle = '#b7efff';
    c.lineWidth = 3;
    c.strokeRect(3, 3, 378, 378);
    c.strokeRect(72, 74, 239, 234);
  });
}

// 가운데 줄의 양 끝은 코어와 구별되도록 구리색 배선을 둡니다.
function contacts() {
  const map = pattern(256, 256, (c, box) => {
    box(0, 0, 256, 256, '#17293d');
    for (let i = 0; i < 3; i++) {
      const y = 5 + i * 84;
      box(2, y, 252, 77, '#0a1422');
      box(7, y + 4, 242, 69, '#4f5964');
      for (let x = 12; x < 248; x += 8) {
        box(x, y + 6, 5, 65, '#15263c');
        box(x, y + 12, 4, 53, '#b18855');
        box(x, y + 16, 4, 10, '#ffdfa7');
      }
      box(8, y + 33, 240, 6, '#293b52');
    }
  });
  map.colorSpace = T.SRGBColorSpace;
  return new T.MeshBasicMaterial({ map, toneMapped: false });
}

export function processor() {
  const root = new T.Group();
  const plate = (w, h, z, depth, color, metalness) => {
    const shape = new T.Shape();
    const x = w / 2, y = h / 2, r = .018;
    shape.moveTo(-x + r, -y);
    shape.lineTo(x - r, -y); shape.quadraticCurveTo(x, -y, x, -y + r);
    shape.lineTo(x, y - r); shape.quadraticCurveTo(x, y, x - r, y);
    shape.lineTo(-x + r, y); shape.quadraticCurveTo(-x, y, -x, y - r);
    shape.lineTo(-x, -y + r); shape.quadraticCurveTo(-x, -y, -x + r, -y);
    const g = new T.ExtrudeGeometry(shape, { depth, bevelSize: .006, bevelThickness: .004, bevelSegments: 3 });
    const m = new T.Mesh(g, new T.MeshStandardMaterial({ color, metalness, roughness: .26 }));
    m.position.z = z;
    root.add(m);
  };
  plate(1, .88, -.075, .045, 0x394b60, .92);
  plate(.998, .878, -.023, .016, 0x84939b, .8);
  const pcb = new T.Mesh(new T.PlaneGeometry(.98, .858), new T.MeshStandardMaterial({ map: board(), metalness: .54, roughness: .46 }));
  root.add(pcb);
  plate(.80, .68, .002, .016, 0xcaaf84, .89);
  plate(.79, .67, .023, .015, 0x0e1e33, .68);

  const count = { value: 28 };
  const tile = new T.ShaderMaterial({
    uniforms: { uChip: { value: circuit() }, uCount: count },
    vertexShader: `
      varying vec2 vTile, vFace;
      flat varying float vIndex;
      void main() {
        vTile = uv;
        vec4 p = instanceMatrix * vec4(position, 1.);
        vFace = p.xy;
        vIndex = float(gl_InstanceID);
        gl_Position = projectionMatrix * modelViewMatrix * p;
      }`,
    fragmentShader: `
      uniform sampler2D uChip;
      uniform float uCount;
      varying vec2 vTile, vFace;
      flat varying float vIndex;
      void main() {
        float light = smoothstep(0., 1., uCount - vIndex);
        vec3 c = texture2D(uChip, vTile).rgb;
        float ray = dot(vFace, vec2(.66, -.81));
        float shine = .5 + .5 * cos(8. * ray + uCount * .075);
        c *= mix(vec3(.55,.76,1.24), vec3(1.1,1.32,1.18), shine);
        vec2 d = abs(vTile - .5);
        c += vec3(.02,.22,.4) * smoothstep(.29, .5, max(d.x,d.y));
        c += vec3(.5,.7,1.) * pow(shine, 14.) * .44;
        gl_FragColor = vec4(mix(vec3(.035,.062,.1) + c * .19, c, light), 1.);
      }`,
  });
  const unit = new T.PlaneGeometry(.123, .123), links = contacts();
  const cells = new T.InstancedMesh(unit, tile, 28);
  const matrix = new T.Matrix4();
  let i = 0;
  for (let y = 2; y >= -2; y--) {
    for (let x = -2.5; x <= 2.5; x++) {
      if (!y && Math.abs(x) > 2) {
        const contact = new T.Mesh(unit, links);
        contact.position.set(x * .129, 0, .044);
        root.add(contact);
        continue;
      }
      cells.setMatrixAt(i++, matrix.makeTranslation(x * .129, y * .129, .044));
    }
  }
  root.add(cells);
  return { root, count };
}
