/* 여행기에 들어가는 에노덴 300형 모형. +X가 진행 방향, 레일 위가 y=0.
   차체에서 팬터그래프까지 한 묶음으로 그리고 해 질 때 창과 전조등에 불을 켠다. */
import { T } from './stage.js';

const pine = 0x167455, bottle = 0x0a493e, cream = 0xffedba, gold = 0xe6b257;
const iron = 0x35434b, tire = 0x182832, roof = 0x899497, edge = 0xc3ccc9;
const white = 0xffffff, glass = 0x285574;
const v = (x,y,z) => new T.Vector3(x,y,z);

// 행선판과 차량 번호는 텍스처 한 장에서 읽는다. 글자를 좌우로 뒤집지 않도록 각 면의 오른쪽을 따로 잡는다.
function labels() {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const c = canvas.getContext('2d');
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  ['鎌 倉', '藤 沢', '３０５', '３５５'].forEach((name,i) => {
    const x = i % 2 * 512, y = i < 2 ? 0 : 256;
    c.fillStyle = i < 2 ? '#122529' : '#0b5545';
    c.fillRect(x,y,512,256);
    c.font = 'bold 138px "Hiragino Sans", "Noto Sans CJK JP", sans-serif';
    c.fillStyle = '#fff8df';
    c.fillText(name,x+256,y+(i<2 ? 88 : 122),430);
    if (i < 2) {
      c.font = 'bold 46px Arial, sans-serif';
      c.fillText(i === 0 ? 'KAMAKURA' : 'FUJISAWA', x+256,y+210);
    }
  });
  return new T.CanvasTexture(canvas);
}

function coaches() {
  const xyz = [], normals = [], rgb = [], data = [], indices = [];
  function quad(a,b,c,d,color,kind = 0) {
    const n = b.clone().sub(a).cross(d.clone().sub(a)).normalize();
    const i = xyz.length / 3;
    for (const p of [a,b,c,d]) {
      xyz.push(p.x,p.y,p.z);
      normals.push(n.x,n.y,n.z);
      rgb.push(color>>16,(color>>8)&255,color&255);
      data.push(+(p===b || p===c),+(p===c || p===d),kind);
    }
    indices.push(i,i+1,i+2, i,i+2,i+3);
  }
  function block(x,y,z,w,h,l,color) {
    const a = x-w/2, b = x+w/2, u = y-h/2, t = y+h/2, f = z-l/2, g = z+l/2;
    const A = v(a,u,f), B = v(b,u,f), C = v(b,t,f), D = v(a,t,f);
    const E = v(a,u,g), F = v(b,u,g), G = v(b,t,g), H = v(a,t,g);
    quad(E,F,G,H,color); quad(B,A,D,C,color);
    quad(A,E,H,D,color); quad(F,B,C,G,color);
    quad(D,H,G,C,color); quad(A,B,F,E,color);
  }
  function rod(a,b,r,color,count = 6,kind = 0) {
    const axis = b.clone().sub(a).normalize();
    const u = axis.clone().cross(Math.abs(axis.y) < .9 ? v(0,1,0) : v(1,0,0)).normalize().multiplyScalar(r);
    const w = axis.clone().cross(u);
    let last = u;
    for (let j = 1; j <= count; j++) {
      const angle = j * 2 * Math.PI / count;
      const s = v(0,0,0).addScaledVector(u,Math.cos(angle)).addScaledVector(w,Math.sin(angle));
      quad(a.clone().add(last),a.clone().add(s),b.clone().add(s),b.clone().add(last),color);
      if (kind) quad(b,b.clone().add(last),b.clone().add(s),b.clone().add(s),color,kind);
      last = s;
    }
  }

  for (const dir of [-1,1]) {
    const at = dir * 80;
    // 객차의 아랫단과 둥근 지붕을 수평 단면으로 쌓는다.
    let prev;
    function ring(y,inset,paint) {
      const pts = [];
      for (let c = 0; c < 4; c++) {
        const x = c === 0 || c === 3 ? 73 : -73, z = c < 2 ? 16 : -16;
        for (let j = 0; j <= 5; j++) {
          const a = (c+j/5)*Math.PI/2;
          pts.push(v(at+x+(4-inset)*Math.cos(a),y,z+(4-inset)*Math.sin(a)));
        }
      }
      if (prev) for (let i = 0; i < pts.length; i++) {
        const j = (i+1)%pts.length;
        quad(prev[i],pts[i],pts[j],prev[j],paint);
      }
      prev = pts;
    }
    ring(9,1); ring(10,0,bottle); ring(20.8,0,pine);
    ring(21.55,0,gold); ring(22,0,bottle); ring(41.2,0,cream);
    ring(41.8,0,gold); ring(43.6,0,pine); ring(44.2,-.3,bottle);
    ring(45,0,roof); ring(46,.8,roof); ring(46.75,2,roof); ring(47,3.95,edge);
    block(at,46.8,0,146,.4,32,roof);
    block(at,9,0,148,2,35,iron);
    block(at,6,0,56,5.2,29,iron);
    for (const dx of [-54,54]) {
      const x = at+dx;
      block(x,6,0,32,5,28,tire);
      for (const sign of [-1,1]) {
        for (const axle of [x-9,x+9]) {
          const point = z => v(axle,4.3,sign*z);
          rod(point(9.7),point(13.2),4.3,tire,14,1);
          rod(point(13.2),point(14.4),2.9,iron,12,1);
          rod(point(14.4),point(15),1.7,roof,8,1);
        }
        block(x,5.4,sign*15.4,24,1.8,1,iron);
      }
    }

    // 창틀, 미닫이문, 운전실. kind는 2가 유리, 3이 전조등, 4 이상이 표지판이다.
    for (const front of [false,true]) for (const sign of [-1,1]) {
      if (front && sign !== dir) continue;
      function point(x,y,d) {
        return front ? v(at+sign*(77+d),y,-x*sign) : v(at+x*sign,y,sign*(20+d));
      }
      function panel(x,y,w,h,d,color,kind = 0) {
        quad(point(x-w/2,y-h/2,d),point(x+w/2,y-h/2,d),
          point(x+w/2,y+h/2,d),point(x-w/2,y+h/2,d),color,kind);
      }
      function windowPane(x,y,w,h) {
        panel(x,y,w+1.2,h+1.2,.29,edge);
        panel(x,y,w+.72,h+.72,.36,tire);
        panel(x,y,w,h,.42,glass,2);
      }
      if (!front) {
        for (const x of [-65,-29,-14.5,0,14.5,29,65]) {
          const w = Math.abs(x) === 65 ? 11.5 : 12.6;
          windowPane(x,31.5,w,14.2);
          panel(x,34.7,w,.44,.52,edge);
        }
        for (const x of [-47,47]) {
          panel(x,26,20.5,30,.1,bottle);
          for (const d of [-1,1]) {
            const u = x + 5*d;
            panel(u,31.25,9.55,18.5,.18,cream);
            panel(u,16.35,9.55,9.25,.18,pine);
            windowPane(u,31.5,6.9,13.5);
            panel(u,21.2,9.55,.62,.26,gold);
          }
          panel(x,11.25,20.5,1,.36,edge);
          panel(x,40.92,21,.85,.38,roof);
        }
        panel(0,16.1,11.6,5.1,.2,white,dir>0?6:7);
        for (const x of [-25,25]) panel(x,15.8,22,.46,.18,gold);
      } else {
        panel(0,31,11.5,21,.14,bottle);
        for (const x of [-11.4,11.4]) {
          windowPane(x,31,8.9,15);
          const lens = d => point(x,16,d);
          rod(lens(0),lens(1.4),2.45,iron,14,1);
          rod(lens(1.4),lens(1.6),1.85,dir>0?0xffecb7:0xff5238,14,3);
        }
        windowPane(0,29.4,9.1,12.8);
        panel(0,39.5,11.3,5.6,.55,white,dir>0?4:5);
        panel(0,16.2,10.4,4.7,.24,white,dir>0?6:7);
        block(at+77.5*dir,10.5,0,2.1,2.5,32,bottle);
        block(at+77*dir,6,0,5,3,5,iron);
      }
    }

    // 환기구와 집전 장치.
    for (const dx of [-47,7,48]) {
      const x = at + dx*dir;
      block(x,48,0,23,2.1,25,iron);
      block(x,49.65,0,21.4,2.2,23.6,edge);
      for (let i=-3; i<=3; i++) block(x+i*2.5,50.86,0,1.15,.32,15,roof);
    }
    const x = at-21*dir;
    for (const z of [-6,6]) {
      block(x,48.8,z,22,1.9,1.75,iron);
      for (const d of [-1,1]) {
        const knee = v(x+d*11,56,z);
        rod(v(x+d*1.4,49.6,z),knee,.63,iron);
        rod(knee,v(x,63,z),.56,iron);
      }
    }
    rod(v(x,63,-11),v(x,63,11),.81,iron);
    block(x,64.1,0,2,.77,25,gold);
  }
  block(0,23,0,6.5,31,29,tire);
  for (const x of [-2,0,2]) block(x,23,0,.8,31.5,30,iron);
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
  geometry.setAttribute('normal',new T.Float32BufferAttribute(normals,3));
  geometry.setAttribute('paint',new T.BufferAttribute(new Uint8Array(rgb),3,true));
  geometry.setAttribute('pane',new T.Float32BufferAttribute(data,3));
  geometry.setIndex(indices);
  return geometry;
}

export function train() {
  const root = new T.Group(), night = { value: 0 };
  const map = labels();
  const body = new T.ShaderMaterial({
    side: T.DoubleSide,
    uniforms: { night, signs: { value: map } },
    vertexShader: /* glsl */`
      attribute vec3 paint, pane;
      varying vec3 tint, detail, N;
      void main() {
        tint=paint; detail=pane; N=normalMatrix*normal;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader: /* glsl */`
      varying vec3 tint, detail, N;
      uniform sampler2D signs;
      uniform float night;
      void main() {
        vec2 p=detail.xy;
        float part=detail.z;
        vec3 n=normalize(gl_FrontFacing?N:-N);
        float key=dot(n,normalize(vec3(-.37,.76,.61)));
        vec3 color=tint*(.81+.25*key)*mix(vec3(1.),vec3(.43,.49,.71),night);
        if (part>3.5) {
          vec2 square=vec2(mod(floor(part+.5),2.),step(5.5,part));
          color=texture2D(signs,vec2(0.,.5)+.5*(p+square*vec2(1.,-1.))).rgb;
        } else if (part>2.5) color=tint;
        else if (part>1.5) {
          float light=p.y+.19*p.x;
          float glint=smoothstep(.81,.85,light)-smoothstep(.94,.97,light);
          color=mix(tint*(.74+.33*light)+glint*.11, vec3(1.,.68,.31)+vec3(.03,.17,.22)*light, night);
        }
        gl_FragColor=vec4(color,1.);
      }`,
  });
  body.addEventListener('dispose',()=>map.dispose());
  root.add(new T.Mesh(coaches(),body));
  return { root, update(value) { night.value = value; } };
}
