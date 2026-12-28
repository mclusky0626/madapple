/* iPhone Air의 A19 Pro. Apple의 제품 사진에서 각인을 읽고,
   덮개와 금속 테두리, 기판은 카메라가 옆까지 돌 수 있도록 단면을 쌓는다. */
import { T } from './stage.js';

function packageGeometry() {
  const pos = [], normals = [], kind = [], indices = [];
  const segments = 12, count = 4*(segments+1);

  // 둘레 한 줄의 단면은 [반폭, 높이, 법선의 경사각]. 서로 다른 재료 사이에는 모서리를 남긴다.
  function rim(id, center, profile) {
    const start = kind.length;
    for (const [width, z, slope] of profile) {
      const row = kind.length, r = width-center;
      const a = slope*Math.PI/180;
      for (let corner = 0; corner < 4; corner++) {
        const cx = corner === 0 || corner === 3 ? center : -center;
        const cy = corner < 2 ? center : -center;
        for (let i=0; i<=segments; i++) {
          const t = (corner+i/segments)*Math.PI/2;
          const x = Math.cos(t), y = Math.sin(t);
          pos.push(cx + x*r, cy + y*r, z);
          normals.push(x*Math.cos(a), y*Math.cos(a), Math.sin(a));
          kind.push(id);
        }
      }
      if (row > start) {
        for (let i=0; i<count; i++) {
          const u = row+i, v = row+(i+1)%count;
          indices.push(u-count,v-count,u, u,v-count,v);
        }
      }
    }
    const top = kind.length-count;
    for (let i=1; i<count-1; i++) {
      indices.push(start,start+i+1,start+i, top,top+i,top+i+1);
    }
  }
  rim(0,.476,[[.495,-.06,-90],[.499,-.057,-25],[.5,-.055,0],
    [.5,-.028,0],[.499,-.026,30],[.496,-.024,90]]);
  rim(1,.446,[[.467,-.0239,-90],[.469,-.022,0],[.469,-.017,0],[.467,-.015,90]]);
  rim(2,.445,[[.463,-.015,-90],[.466,-.013,0],[.466,-.003,0],[.463,-.001,90]]);
  rim(1,.443,[[.462,-.001,-90],[.464,.001,0],[.464,.004,0],[.462,.006,90]]);
  rim(3,.433,[[.452,.006,-90],[.456,.009,-30],[.457,.011,0],
    [.457,.048,0],[.456,.051,32],[.449,.058,48],[.447,.0595,65],[.445,.06,90]]);
  const g = new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  g.setAttribute('normal',new T.Float32BufferAttribute(normals,3));
  g.setAttribute('finish',new T.Float32BufferAttribute(kind,1));
  g.setIndex(indices);
  return g;
}

// 사진의 밝기는 아래로 갈수록 어두워진다. 줄마다 배경과 글자의 명암 차를 읽고
// 각인을 알파 채널에 저장한다. 남은 두 채널은 무광 금속의 결에 쓴다.
function stamp(image) {
  const canvas = document.createElement('canvas');
  canvas.width = 640;
  canvas.height = 400;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(image,1340,770,640,400,0,0,640,400);
  const { data } = ctx.getImageData(0,0,640,400);
  let seed = 381;
  for (let y=0; y<400; y++) {
    const offset = 640*y*4;
    let bright = 0;
    for (let i=0; i<24; i++) bright += data[offset+i*4]/24;
    const dark = Math.max(11, 134-y*.69);
    for (let i=offset; i<offset+640*4; i+=4) {
      data[i+3] = 158.5 + 436*((bright + dark)*.5 - data[i])/(bright-dark);
      seed = Math.imul(1664525,seed) + 1013904223;
      data[i] = seed >>> 24;
      data[i+1] = (seed >>> 16)&255;
    }
  }
  // 원본의 각인 안쪽에 남은 빛을 한 번 고른다. RGB 중 빈 채널을 임시로 쓴다.
  const row = canvas.width*4;
  for (const axis of [4,row]) {
    const source = axis === 4 ? 3 : 2;
    for (let i=4*row; i<data.length-4*row; i+=4) {
      const j=i+source;
      let sum = data[j]*.2;
      for (let k=1; k<=4; k++) sum += (data[j-k*axis]+data[j+k*axis])*(5-k)*.04;
      data[i+5-source] = sum;
    }
  }
  const map = new T.DataTexture(new Uint8Array(data.buffer),640,400);
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.generateMipmaps = true;
  map.magFilter = T.LinearFilter;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.anisotropy = 8;
  map.needsUpdate = true;
  return map;
}

const surface = /* glsl */`
  uniform sampler2D label;
  varying vec3 p;
  varying float part;

  float shine(float x,float width) {
    return exp(-x*x/(width*width));
  }
  float edge(float distance) {
    float feather = max(.00006,.6*fwidth(distance));
    return 1.-smoothstep(-feather,feather,distance);
  }
  // 기판의 앞면에는 가장자리를 따라 단자를 놓고 뒷면에는 격자로 접점을 깐다.
  vec3 board(vec2 q,float z,float light) {
    vec2 v = abs(q);
    float d = max(v.x,v.y);
    float along = min(v.x,v.y);
    vec3 base = vec3(.060,.077,.10);
    vec3 solder = vec3(.65,.71,.8);
    if(z < -.0599) {
      vec2 pin = fract(q*52.)-.5;
      float grid = edge((length(pin)-.31)/52.)*edge(d-.464);
      return mix(base,vec3(.81,.66,.40)*(.46+.25*pin.y+light),grid);
    }
    if(z < -.0241) {
      float band = max(shine(z+.05,.0011),shine(z+.032,.0011));
      return base + .055 + solder*(.35*band+.32*light);
    }
    float pin = along*90.;
    float u = (fract(pin)-.5)/90.;
    float id = floor(pin);
    float chip = step(3.,mod(id,7.));
    float len = .005+.003*chip;
    float pad = edge(max(abs(u)-.0037,abs(d-.482)-len))*edge(along-.453);
    float line = edge(abs(u)-.00072)*edge(d-.483);
    float end = edge(abs(abs(d-.482)-len+.0016)-.0014);
    vec3 metal = mix(vec3(.78,.61,.41),solder,chip);
    vec3 tabs = mix(metal*(.46+light),solder*(.84+light),end);
    return mix(base+vec3(.20,.18,.13)*line,tabs,pad)+.25*shine(d-.495,.00085);
  }
  vec3 packageColor(vec3 normal,vec3 eye,vec3 lit) {
    vec3 reflection = reflect(-eye,normal);
    vec2 q = p.xy;
    float s = dot(q,vec2(-.48,.88))+dot(reflection.xy,vec2(-.39,.58));
    float broad = shine(s-.24,.28)+.51*shine(s+.49,.12);
    float strip = shine(s-.42,.086)+.59*shine(s+.56,.055);
    float glint = .33*broad+.43*strip;
    vec3 studio = sqrt(clamp(lit,vec3(0.),vec3(2.)));
    vec3 steel = vec3(.86,.92,1.);
    if(part<.5) return board(q,p.z,glint);
    if(part<1.5) return steel*(.06+.38*glint+.62*studio);
    if(part<2.5) return steel*(.05+.15*studio);
    float bevel = smoothstep(.048,.052,p.z);
    float flash = .5+.5*sin(4.*reflection.y+5.*reflection.z + 2.*s);
    vec3 chrome = steel*(.038+.28*glint+.29*studio+bevel*(.16+.52*flash));
    if(p.z<.05) return chrome;
    float cap = edge(length(max(abs(q)-vec2(.433),vec2(0.)))-.012);
    float fine = texture2D(label,q*1.82).r-.5;
    float brush = texture2D(label,q*vec2(.044,3.75)).g-.5;
    float grain = fine*.079 + brush*.061;
    vec3 carbon = vec3(.043,.05,.065) + steel*(.145*broad+.028*strip+grain+.047*studio);
    vec2 uv = .5 + vec2(1.35,-2.16)*q;
    float alpha = texture2D(label,uv).a;
    alpha *= step(max(abs(uv.x-.5),abs(uv.y-.5)),.499);
    float aa = clamp(fwidth(alpha)*.67,.073,.5);
    float mark = smoothstep(.5-aa,.5+aa,alpha);
    float lip = (1.-abs(alpha*2.-1.))*(dFdy(alpha)-.67*dFdx(alpha));
    vec3 silver = mix(steel,vec3(1.),.45)*(.62+.26*broad+.14*strip+.18*studio+grain);
    return mix(chrome,mix(carbon,silver,mark)+.37*lip,cap);
  }
`;

export function processor(image) {
  const group = new T.Group();
  const badge = stamp(image);
  const finish = new T.MeshStandardMaterial({ metalness: .93, roughness: .22, toneMapped: false });
  finish.onBeforeCompile = shader => {
    shader.uniforms.label = { value: badge };
    shader.vertexShader = 'attribute float finish; varying float part; varying vec3 p;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', `
        #include <begin_vertex>
        p = position;
        part = finish;
      `);
    shader.fragmentShader = surface + shader.fragmentShader.replace('#include <opaque_fragment>', `
      vec3 metal = packageColor(normal,normalize(vViewPosition),outgoingLight);
      outgoingLight = pow(max(metal,vec3(0.)),vec3(2.2));
      #include <opaque_fragment>
    `);
  };
  finish.addEventListener('dispose', () => badge.dispose());
  const body = new T.Mesh(packageGeometry(), finish);
  body.castShadow = true;
  group.add(body);
  return group;
}
