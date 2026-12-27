/* A16 패키지의 설명용 모형. 기판, 단자, 금속 테두리와 덮개를 쌓는다.
   Apple 제품 사양에 쓰인 A16 각인은 그대로 읽고, 기판의 배선은 묘사만 한다. */
import { T } from './stage.js';

// 둥근 모서리의 단면을 돌며 층마다 폭과 높이를 달리한다. 옆에서 본 두께까지 합쳐 한 번에 그린다.
function stack() {
  const pos = [], normal = [], part = [], indices = [];
  const corners = 12, size = 4 * (corners + 1);
  const ring = (half, radius, z, slope, kind) => {
    const start = part.length;
    for (let side = 0; side < 4; side++) {
      const dx = side === 0 || side === 3 ? 1 : -1, dy = side < 2 ? 1 : -1;
      for (let i = 0; i <= corners; i++) {
        const a = (side + i / corners) * Math.PI / 2;
        const x = Math.cos(a), y = Math.sin(a);
        pos.push(dx * (half - radius) + x * radius, dy * (half - radius) + y * radius, z);
        normal.push(x * Math.cos(slope), y * Math.cos(slope), Math.sin(slope));
        part.push(kind);
      }
    }
    return start;
  };
  function layer(half, radius, base, top, bevel, kind) {
    const back = part.length;
    let prev;
    function connect(start) {
      if (prev !== undefined) {
        for (let i = 0; i < size; i++) {
          const j = (i + 1) % size;
          indices.push(prev + i, prev + j, start + i, prev + j, start + j, start + i);
        }
      }
      prev = start;
    }
    for (const sign of [-1, 1]) {
      for (let i = 0; i <= 4; i++) {
        const a = (i + (sign < 0 ? -4 : 0)) * Math.PI / 8;
        const inset = bevel * (1 - Math.cos(a));
        const z = (sign < 0 ? base + bevel : top - bevel) + bevel * Math.sin(a);
        connect(ring(half - inset, radius - inset, z, a, kind));
      }
    }
    const front = prev;
    for (let i = 1; i < size - 1; i++) {
      indices.push(front, front + i, front + i + 1, back, back + i + 1, back + i);
    }
  }
  layer(.499, .023, -.065, -.023, .0032, 0);
  layer(.500, .024, -.055, -.051, .0013, 1);
  layer(.500, .024, -.036, -.032, .0013, 1);
  layer(.461, .023, -.023, -.014, .002, 1);
  layer(.456, .021, -.014, .004, .0037, 2);
  layer(.454, .021, .004, .011, .002, 1);
  layer(.449, .020, .011, .065, .009, 3);
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new T.Float32BufferAttribute(normal, 3));
  g.setAttribute('layer', new T.Float32BufferAttribute(part, 1));
  g.setIndex(indices);
  return g;
}

// 표면의 미세한 결은 밉맵으로 줄인다. 멀어지거나 비스듬히 볼 때도 무늬가 튀지 않는다.
function brushed() {
  const pixels = new Uint8Array(128 * 128 * 4);
  let seed = 841;
  for (let i = 0; i < pixels.length; i++) {
    seed = Math.imul(1664525, seed) + 1013904223;
    pixels[i] = seed >>> 24;
  }
  const map = new T.DataTexture(pixels, 128, 128);
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.magFilter = T.LinearFilter;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.anisotropy = 8;
  map.needsUpdate = true;
  return map;
}

const surface = /* glsl */`
  varying vec3 pChip;
  varying float vLayer;
  uniform sampler2D badge, grain;
  float beam(float x, float w) {
    return exp(-x*x/(w*w));
  }
  // 바깥쪽부터 네 변을 따라 작은 접점들이 이어진다.
  vec3 substrate(vec3 p, float gleam) {
    vec2 q = abs(p.xy);
    float t = max(q.x,q.y), u = min(q.x,q.y);
    vec3 base = vec3(.049,.067,.095);
    if (p.z < -.0231) {
      base += vec3(.074,.087,.112) * (.58 + .42 * sin(p.z * 1500.));
      base += gleam * .12;
      return base;
    }
    float x = u * 96.;
    float d = abs(fract(x) - .5);
    float aa = min(.42,fwidth(x)*.5);
    float pad = 1. - smoothstep(.285-aa,.315+aa,d);
    float stride = .012 + .006 * step(2.,mod(floor(x),5.));
    float y = abs(t - .478);
    float edge = 1. - smoothstep(stride*.5-.0008,stride*.5+.0008,y);
    float gaps = step(.5,mod(floor(x),11.)) * (1.-smoothstep(.455,.457,u));
    float line = 1.-smoothstep(.03,.085+aa,d);
    base += vec3(.11,.15,.20)*line*(1.-smoothstep(.478,.492,t));
    vec3 alloy = mix(vec3(.58,.52,.452),vec3(.44,.52,.62),step(2.,mod(floor(x),5.)));
    alloy *= .64 + .4*gleam + .30*beam(y-stride*.31,.0016);
    base = mix(base,alloy,pad*edge*gaps);
    base += vec3(.22,.274,.34) * beam(t-.493,.00084);
    return base;
  }
  vec3 graphite(vec3 p, vec3 n, vec3 view, vec3 lit) {
    vec3 r = reflect(-view,n);
    vec2 q = p.xy;
    float tilt = dot(r.xy,vec2(-.42,.63));
    float s = dot(q,vec2(-.72,.69)) + tilt;
    float light = beam(s-.32,.32) + .40*beam(s+.57,.13);
    float flash = beam(s-.51,.085) + .66*beam(s+.60,.046);
    float rim = 1.-clamp(dot(view,n),0.,1.);
    float glint = .24 + .56 * light + .51 * flash + .26 * pow(rim,3.);
    float dots = texture2D(grain, q*6.).r - .5;
    float brush = texture2D(grain, q*vec2(.18,8.)).g + texture2D(grain, q*vec2(.50,4.)).b - 1.;
    vec3 tint = vec3(.69,.767,.89) + .11 * cos(8.*s + vec3(0.,2.,4.));
    vec3 color;
    if (vLayer < .5) {
      color = substrate(p,glint);
    } else if (vLayer < 1.5) {
      color = tint * glint * (.82 + .18*cos(p.z*471.));
    } else if (vLayer < 2.5) {
      color = tint * (.067 + .12*glint);
    } else {
      float t = max(abs(q.x),abs(q.y));
      float satin = .068*brush + .058*dots;
      color = vec3(.048,.055,.069) + vec3(.122,.133,.15)*light;
      color += .024*flash + satin + vec3(.096,.117,.16)*pow(rim,2.);
      if (p.z < .06499) {
        float bevel = smoothstep(.055,.063,p.z);
        float gleam = .5 + .5 * sin(6.8*r.z + 4.*r.x - 3.*r.y + s*3.);
        color = tint * (.10 + .22*glint + .48*bevel*gleam) + dots*.035;
      } else {
        color += tint * beam(t-.439,.0016) * glint*.22;
        // 원본에서 A16 글자만 읽는다. 은색 각인의 반사는 몸체보다 좁고 밝다.
        vec2 uv = .5 + q*.883;
        vec2 dx = vec2(.00185,0.);
        float alpha = .4*texture2D(badge,uv).a +
          .15*(texture2D(badge,uv+dx).a + texture2D(badge,uv-dx).a +
               texture2D(badge,uv+dx.yx).a + texture2D(badge,uv-dx.yx).a);
        float w = clamp(fwidth(alpha)*.64,.13,.5);
        float cover = smoothstep(.5-w,.5+w,alpha);
        float edge = (1.-abs(alpha*2.-1.));
        float foil = .68 + .215*beam(s-.21,.188) + .18*beam(s+.19,.113) + .19*flash;
        vec3 silver = vec3(.963,.984,1.) * (foil + .035*brush + .03*dots);
        color = mix(color,silver,cover);
        color += edge * (dFdy(alpha)-dFdx(alpha))*.32;
      }
    }
    return max(vec3(0.),color * (vec3(.90) + .16 * sqrt(clamp(lit,0.,2.))));
  }
`;

export function chip(image) {
  const root = new T.Group();
  const stamp = new T.Texture(image);
  stamp.anisotropy = 8;
  stamp.needsUpdate = true;
  const noise = brushed();
  const material = new T.MeshStandardMaterial({ roughness: .44, metalness: .41, toneMapped: false });
  material.onBeforeCompile = shader => {
    shader.uniforms.badge = { value: stamp };
    shader.uniforms.grain = { value: noise };
    shader.vertexShader = 'attribute float layer; varying float vLayer; varying vec3 pChip;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', `
        #include <begin_vertex>
        pChip = position; vLayer = layer;
      `);
    shader.fragmentShader = surface + shader.fragmentShader.replace('#include <opaque_fragment>', `
      vec3 finish = graphite(pChip, normal, normalize(vViewPosition), outgoingLight);
      outgoingLight = pow(finish, vec3(2.2));
      #include <opaque_fragment>
    `);
  };
  material.addEventListener('dispose', () => {
    stamp.dispose();
    noise.dispose();
  });
  const body = new T.Mesh(stack(), material);
  body.castShadow = true;
  root.add(body);
  return root;
}
