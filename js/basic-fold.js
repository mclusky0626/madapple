import { T, RAD, smooth, span } from './stage.js';

const half = .707 / 2;
const angles = [45, 22.5, 6.5].map(a => a * RAD);

// 종이 위쪽 가운데가 기수. x, y는 펼친 종이의 좌표, u, v는 앞선 접기를 마친 뒤의 좌표.
// 다음 접는 선이 이미 포개진 종이도 자르므로, 같은 모서리의 두 끝에서 같은 비율로 나눈다.
function split(points, angle, outside) {
  const s = Math.sin(angle), c = Math.cos(angle);
  const distance = p => p.u * c - p.v * s;
  const result = [];
  let a = points.at(-1), da = distance(a);
  for (const b of points) {
    const db = distance(b);
    if (da * db < 0 && Math.min(Math.abs(da), Math.abs(db)) > 1e-9) {
      const t = da / (da - db);
      const at = k => a[k] + t * (b[k] - a[k]);
      result.push({ x: at('x'), y: at('y'), u: at('u'), v: at('v') });
    }
    if ((outside ? db : -db) >= -1e-9) result.push(b);
    a = b;
    da = db;
  }
  if (outside) {
    for (let i = 0; i < result.length; i++) {
      const p = result[i], d = 2 * distance(p);
      result[i] = { ...p, u: p.u - d * c, v: p.v + d * s };
    }
  }
  return result;
}

function panels() {
  let pieces = [{ mask: 0, points: [[0, 0], [0, 1], [half, 1], [half, 0]].map(([x, y]) => ({ x, y, u: x, v: y })) }];
  angles.forEach((angle, i) => {
    const next = [];
    for (const { mask, points } of pieces) {
      for (let side = 0; side < 2; side++) {
        const part = split(points, angle, side);
        if (part.length >= 3) next.push({ mask: mask | side << i, points: part });
      }
    }
    pieces = next;
  });
  return pieces;
}

// 접은 자국과 겹친 종이 아래의 그림자는 원래 종이 좌표로 계산한다.
// 잉크는 앞면에만 남기고 뒷면에는 종이 너머로 살짝 비친다.
function paper(map, bends) {
  const m = new T.MeshStandardMaterial({ map, roughness: .92, side: T.DoubleSide });
  m.onBeforeCompile = shader => {
    shader.uniforms.bends = { value: bends };
    shader.vertexShader = 'varying vec2 sheet;\n' + shader.vertexShader.replace('#include <uv_vertex>', `
      #include <uv_vertex>
      sheet = vec2(uv.x, ${map.flipY ? '1.0 - uv.y' : 'uv.y'});
    `);
    shader.fragmentShader = 'varying vec2 sheet; uniform vec4 bends;\n' + shader.fragmentShader.replace('#include <map_fragment>', `
      #include <map_fragment>
      if (!gl_FrontFacing) diffuseColor.rgb = mix(vec3(.983,.984,1.), diffuseColor.rgb, .036);
      float x = abs(sheet.x - .5) * .707, y = sheet.y;
      vec2 p = vec2(min(x,y), max(x,y));
      float a = abs(x-y)*.707107;
      float b = dot(p, vec2(.92388,-.382683));
      if (b > 0.) p -= 2.*b*vec2(.92388,-.382683);
      float wing = dot(p, vec2(.993572,-.113203));
      float spine = max(p.x,0.);
      vec4 dist = abs(vec4(a,b,spine,wing));
      vec4 depth = exp(-dist * vec4(190.,150.,55.,95.));
      float shade = dot(bends, depth * vec4(.15,.16,.38,.19));
      shade += bends.x * .22 * exp(-abs(y-.3535)*92.) * step(.3535,y);
      shade += bends.z * .32 * (1.-smoothstep(-.008,.006,wing));
      shade -= bends.w * .18 * exp(-abs(wing)*490.);
      diffuseColor.rgb *= 1. - min(.78,shade) * vec3(1.,.937,.81);
    `);
  };
  m.customProgramCacheKey = () => 'basic-fold-' + map.flipY;
  return m;
}

export function paperPlane(map) {
  const root = new T.Group();
  const pieces = panels();
  const bends = new T.Vector4();
  const halves = [];
  const positions = [], uv = [];
  for (const sign of [1, -1]) {
    const parts = [];
    for (const { mask, points } of pieces) {
      const first = positions.length / 3;
      for (let i = 1; i < points.length - 1; i++) {
        for (const j of sign > 0 ? [0, i, i + 1] : [0, i + 1, i]) {
          const { x, y } = points[j];
          positions.push(sign * x, -y, 0);
          uv.push(.5 + sign * x / .707, map.flipY ? 1 - y : y);
        }
      }
      parts.push({ mask, first, end: positions.length / 3 });
    }
    const axes = [...angles, 0].map(a => new T.Vector3(sign * Math.sin(a), -Math.cos(a), 0));
    halves.push({ sign, parts, axes });
  }
  const geo = new T.BufferGeometry();
  const vertex = new T.Float32BufferAttribute(positions, 3).setUsage(T.DynamicDrawUsage);
  geo.setAttribute('position', vertex);
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  const page = new T.Mesh(geo, paper(map, bends));
  page.castShadow = true;
  page.receiveShadow = true;
  root.add(page);
  const point = new T.Vector3(), turn = new T.Quaternion();
  const q = Array.from({ length: 4 }, () => new T.Quaternion());
  let last;
  function fold(t) {
    if (last === t) return;
    last = t;
    const step = (a, b) => smooth(span(t, a, b));
    const spine = step(.56, .84), wings = step(.735, 1);
    for (const { sign, axes, parts } of halves) {
      const right = sign > 0;
      const corner = right ? .063 * step(0, .105) + .937 * step(.085, .311) : step(.112, .336);
      const edge = right ? step(.335, .57) : step(.31, .55);
      // 종이 두께만큼 덜 접어 겹친 면이 서로 뚫리지 않게 한다.
      q[0].setFromAxisAngle(axes[0], sign * 179.78 * RAD * corner);
      q[1].setFromAxisAngle(axes[1], -sign * 179.55 * RAD * edge);
      q[2].setFromAxisAngle(axes[2], -sign * 76 * RAD * wings);
      q[3].setFromAxisAngle(axes[3], sign * 83 * RAD * spine);
      for (const { mask, first, end } of parts) {
        turn.copy(q[3]);
        for (let i = 2; i >= 0; i--) if (mask & (1 << i)) turn.multiply(q[i]);
        for (let j = first; j < end; j++) {
          point.fromArray(positions, j * 3).applyQuaternion(turn);
          vertex.setXYZ(j, point.x, .5 + point.y, point.z);
        }
      }
    }
    bends.set(step(.07, .30), step(.33, .56), spine, wings);
    vertex.needsUpdate = true;
    geo.computeVertexNormals();
    geo.computeBoundingSphere();
  }
  fold(0);
  return { root, fold };
}
