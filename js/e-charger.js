/* MagSafe 충전기의 접촉면 중심이 원점. 아래 치수는 mm, iPhone 높이가 1이다. */
import { T, RAD } from './stage.js';

const H = 146.7;
function shell() {
  const p = [], n = [], detail = [], index = [];
  // 흰 패드, 둘레의 가느다란 틈, 알루미늄 테두리와 등을 한 바퀴 돌린다.
  const rings = [
    // 반지름, 높이, 법선 기울기, 금속 비율, 홈의 밝기
    [0, 0, 0, 0], [25.64, 0, 0, 0], [25.82, -.03, 24, 0], [25.95, -.13, 58, 0],
    [26.02, -.26, 88, 0, .8], [26.02, -.46, 90, 0, .42], [26.14, -.46, -80, 1, .35],
    [26.2, -.25, -51, 1, .74], [26.36, -.16, 0, 1], [27.03, -.16, 0, 1],
    [27.31, -.2, 18, 1], [27.53, -.34, 43, 1], [27.72, -.57, 67, 1],
    [27.8, -.88, 90, 1], [27.8, -3.72, 90, 1],
    [27.75, -4.02, 109, 1], [27.59, -4.24, 134, 1],
    [27.36, -4.41, 157, 1], [27.06, -4.47, 180, 1], [0, -4.47, 180, 1],
  ];
  const count = 144;
  rings.forEach(([r,z,a,metal,shade = 1], i) => {
    for (let j = 0; j < count; j++) {
      const u = j * 2 * Math.PI / count, c = Math.cos(u), s = Math.sin(u);
      p.push(r*c/H, r*s/H, z/H);
      n.push(c*Math.sin(a*RAD), s*Math.sin(a*RAD), Math.cos(a*RAD));
      detail.push(metal,shade,0,0);
      const k = i*count + j, b = i*count + (j + 1)%count;
      if (i) index.push(k-count,k,b, k-count,b,b-count);
    }
  });

  // 케이블 중심선을 따라 단면을 회전한다. 커넥터에서 멀어지면서 서서히 휜다.
  const cable = [
    [27.34,2.03,.35], [27.87,2.03,.53], [28,1.93,.87], [28.18,1.95,1],
    [37.58,1.79,1], [37.7,1.75,.96], [37.76,1.67,.85], [37.76,1.49,.54],
    [37.82,1.47,.83], [38,1.48,1],
  ];
  for (let i = 1; i <= 46; i++) cable.push([38 + 4.8*i,1.48,1]);
  const base = p.length / 3, sides = 28;
  cable.forEach(([y,r,shade], i) => {
    const phase = Math.max(0,(y-41)/29);
    const x = 13*(Math.cos(phase)-1), angle = Math.atan(-13/29 * Math.sin(phase));
    for (let j = 0; j <= sides; j++) {
      const a = 2 * Math.PI * j / sides, c = Math.cos(a), s = Math.sin(a);
      const dx = c*Math.cos(angle), dy = c*Math.sin(angle);
      p.push((x+r*dx)/H,(-y+r*dy)/H,(-2.34+r*s)/H);
      n.push(dx,dy,s);
      detail.push(0,shade,j/sides,y);
      const k = base + i*(sides+1) + j;
      if (i && j) index.push(k-sides-2,k,k-1, k-sides-2,k-sides-1,k);
    }
  });
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3));
  g.setAttribute('normal', new T.Float32BufferAttribute(n, 3));
  g.setAttribute('detail', new T.Float32BufferAttribute(detail, 4));
  g.setIndex(index);
  return g;
}

export function charger() {
  const root = new T.Group();
  const surface = new T.ShaderMaterial({
    vertexShader: /* glsl */`
      attribute vec4 detail;
      varying vec3 P, N, V;
      varying vec4 trim;
      void main() {
        trim = detail;
        vec4 pos = modelViewMatrix * vec4(position,1.);
        P = position * ${H};
        N = normalMatrix * normal;
        V = -pos.xyz;
        gl_Position = projectionMatrix * pos;
      }`,
    fragmentShader: /* glsl */`
      varying vec3 P, N, V;
      varying vec4 trim;
      float band(float x, float w) { return exp(-x*x/(w*w)); }
      void main() {
        vec3 n = normalize(N), v = normalize(V);
        vec3 r = reflect(-v,n);
        float light = dot(n,normalize(vec3(-.36,.83,.5)));
        float rim = pow(1. - clamp(dot(n,v),0.,1.), 2.);
        // 부드러운 사광과 반사판이 테두리를 따라 흘러간다.
        float ray = dot(r, vec3(-.65,.71,.27)) + dot(P.xy,vec2(-.004,.005));
        float foil = .69 + .075*light + .115*ray - .14*rim;
        foil += .17*band(ray-.41,.32) + .16*band(ray-.86,.084);
        foil += .08*band(ray+.52,.143) - .18*band(ray+.2,.095);
        float grain = fract(52.982*fract(dot(gl_FragCoord.xy, vec2(.06711,.00584))))-.5;
        vec3 metal = vec3(.985,.997,1.022)*(foil + .031*grain);
        float edge = length(P.xy);
        float pad = .858 + light*.076 - .08*rim + .11*band(ray-.61,.43);
        pad -= .12*smoothstep(25.1,26.18,edge);
        vec3 color = mix(vec3(pad),metal,trim.x);
        //  두 방향으로 교차하는 흰 실. 한 땀이 한 픽셀보다 작아지면 평균색에 가깝게 둔다.
        if (trim.w > 0.) {
          float u = trim.z * 12., y = trim.w * 1.36;
          float width = fwidth(u)+fwidth(y);
          float warp = cos((u+y)*6.2832), weft = cos((u-y)*6.2832);
          float thread = mix(warp,weft,smoothstep(-.32,.32,sin(6.2832*u)*sin(6.2832*y)));
          float weave = smoothstep(37.76,38.,trim.w);
          float cotton = .77 + light*.2 - .23*rim;
          cotton -= weave*(.036+.084*thread*(1. - smoothstep(.19,1.1,width))-.025*grain);
          color = vec3(.993,.998,1.013) * cotton;
        }
        gl_FragColor = vec4(color*trim.y,1.);
      }`,
  });
  root.add(new T.Mesh(shell(), surface));
  return root;
}

// 본체 뒷면에 아주 가깝게 붙인다. 충전기가 멀어질수록 material.opacity를 낮춘다.
export function chargerShadow() {
  const shadow = new T.Mesh(new T.PlaneGeometry(.49,.49), new T.ShaderMaterial({
    side: T.BackSide, transparent: true, depthWrite: false,
    uniforms: { strength: { value: .35 } },
    vertexShader: 'varying vec2 p; void main() { p=position.xy; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `
      varying vec2 p;
      uniform float strength;
      void main() {
        float d = max(0.,length(p-vec2(-.003,-.008))-.186);
        float a = .53*exp(-d*176.)+.47*exp(-d*62.);
        gl_FragColor = vec4(.09,.07,.16,strength*a*(1.-smoothstep(.225,.245,length(p))));
      }`,
  }));
  shadow.material.opacity = .35;
  shadow.onBeforeRender = () => { shadow.material.uniforms.strength.value = shadow.material.opacity; };
  return shadow;
}
