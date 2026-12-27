/* 종이 상점 여섯 채. 간판과 옥외 광고는 한 장에 인쇄하고 건물마다 한 번에 그린다. */
import { T } from './stage.js';

const cream = '#fff3d5', red = '#ed4238', blue = '#1664a2', ink = '#253f59';
const mint = '#58bdae', gold = '#ffbc34', white = '#fffbeb';
// 너비, 높이, 깊이, 지붕 장식의 높이, 층수, 외벽, 간판, 글자, 두 간판의 이름
const blocks = [
  [88, 135, 60, 24, 4, red, red, white, '秋葉原電気街', 'ラジオ部品'],
  [76, 97, 52, 15, 2, '#ffdea5', mint, ink, '喫茶店', 'クリームソーダ'],
  [85, 164, 64, 14, 5, '#206bb7', gold, ink, 'ゲームセンター', 'ゲームの街'],
  [82, 119, 57, 22, 3, '#ffebc9', red, white, '写真館', 'カメラと写真'],
  [94, 152, 64, 18, 5, '#6ac7bd', blue, white, '古本と漫画', '本のまち'],
  [78, 85, 54, 12, 2, '#ffaf36', cream, red, 'かき氷', '手づくり甘味'],
];

function print() {
  const sheet = document.createElement('canvas');
  sheet.width = sheet.height = 1024;
  const c = sheet.getContext('2d');
  function rect(x, y, w, h, color) {
    c.fillStyle = color;
    c.fillRect(x, y, w, h);
  }
  const font = ' "Hiragino Kaku Gothic ProN","Yu Gothic","Noto Sans CJK JP","Apple SD Gothic Neo",sans-serif';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  for (const [i, [, , , , , , bg, fg, vertical, title]] of blocks.entries()) {
    const x = i * 101, y = 516 + i * 84;
    rect(x, 0, 100, 492, bg);
    rect(x + 7, 7, 86, 478, fg);
    rect(x + 10, 10, 80, 472, bg);
    c.font = '900 ' + Math.min(74, 461 / vertical.length) + 'px' + font;
    c.fillStyle = fg;
    [...vertical].forEach((v, j) => {
      c.save();
      c.translate(x + 50, 246 + (j - (vertical.length - 1) / 2) * Math.min(101, 443 / vertical.length));
      if (v === 'ー') c.rotate(Math.PI / 2);
      c.fillText(v, 0, 0);
      c.restore();
    });
    rect(0, y, 464, 82, bg);
    rect(11, y + 35, 27, 8, fg);
    rect(426, y + 35, 27, 8, fg);
    c.font = '900 63px' + font;
    c.fillStyle = fg;
    c.fillText(title, 232, y + 42, 370);
  }

  // 픽셀로 찍은 작은 우주 로봇과 번개, 카메라.
  rect(616, 0, 408, 480, '#182968');
  for (let i = 0; i < 34; i++) rect(635 + 27 * i % 357, 19 + 69 * i % 441, i % 3 ? 8 : 13, 8, mint);
  ['     ##     ', '   ######   ', '  ##    ##  ', '  ########  ', '###  ##  ###',
    '###  ##  ###', '  ########  ', ' ##  ##  ## ', '   ######   ', '  ###  ###  ']
    .forEach((row, y) => [...row].forEach((v, x) => {
      if (v === '#') rect(664 + x * 26, 62 + y * 26, 26, 26, y < 2 ? gold : y > 6 ? red : white);
    }));
  c.font = '900 69px monospace';
  c.fillStyle = gold;
  c.fillText('1UP!', 820, 393);
  rect(481, 510, 542, 190, red);
  c.fillStyle = gold;
  c.fill(new Path2D('M562 528H618L574 584H615L515 684L545 610H507Z'));
  c.font = '900 105px' + font;
  c.fillStyle = white;
  c.fillText('秋葉原', 803, 612, 361);
  rect(481, 720, 542, 220, cream);
  rect(515, 790, 244, 114, ink);
  rect(567, 768, 92, 43, ink);
  rect(692, 806, 41, 15, white);
  for (const [r, color] of [[71, red], [49, cream], [35, blue]]) {
    c.beginPath();
    c.arc(620, 846, r, 0, Math.PI * 2);
    c.fillStyle = color;
    c.fill();
  }
  c.fillStyle = red;
  c.font = '900 94px' + font;
  c.fillText('写真', 888, 833);
  const map = new T.CanvasTexture(sheet);
  map.flipY = false;
  return map;
}

// 인쇄된 종이 색은 그대로 쓰고, 창과 간판만 해가 질수록 따뜻하게 밝힌다.
function paper(map) {
  return new T.ShaderMaterial({
    uniforms: { sheet: { value: map }, night: { value: 0 } },
    vertexShader: `
      attribute vec4 paint;
      varying vec4 dye;
      varying vec2 st;
      varying vec3 point;
      varying float sunlight;
      void main() {
        st=uv; point=position; dye=paint;
        vec3 n=normalize(normalMatrix*normal);
        sunlight=.69+.34*max(0.,dot(n,normalize(vec3(-.42,.69,.78))));
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader: `
      varying vec4 dye;
      varying vec2 st;
      varying vec3 point;
      varying float sunlight;
      uniform sampler2D sheet;
      uniform float night;
      void main() {
        vec3 paint=dye.rgb;
        if(st.x>=0.) paint=texture2D(sheet,st).rgb;
        vec3 day=paint*sunlight;
        vec3 dusk=day*vec3(.38,.43,.68)+vec3(.012,.019,.058);
        if(dye.w>1.5) dusk=paint*vec3(1.,.92,.82);
        else if(dye.w>0.) dusk=mix(dusk,vec3(1.,.64+.23*dye.w,.32+.18*dye.w),dye.w);
        float grain=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005837))))-.5;
        float base=smoothstep(0.,7.,point.y);
        vec3 tint=mix(day,dusk,night)+paint*vec3(.082,.029,.006)*sin(night*3.14159);
        gl_FragColor=vec4(tint*(.84+.16*base)+grain*.028,1.);
      }`,
  });
}

function shop(i, map) {
  const [width, height, depth, crown, rows, wall, paint, letters] = blocks[i];
  const p = [], colors = [], normals = [], uvs = [], indices = [];
  const w = width - 6, h = height - crown, d = depth - 10;
  const edge = w / 2, front = d / 2 - 5, rear = front - d;
  const side = i % 2 ? -1 : 1;
  // 꼭짓점은 왼쪽 아래부터 반시계 방향. 종이의 앞면마다 다른 그림을 찍는다.
  function quad(a, b, c, e, n, color, lamp = 0, print) {
    const start = p.length / 3;
    const num = parseInt(color.slice(1), 16);
    for (const corner of [a, b, c, e]) {
      p.push(...corner);
      normals.push(...n);
      colors.push((num >> 16) / 255, ((num >> 8) & 255) / 255, (num & 255) / 255, lamp);
    }
    const [u, v, r, s] = print ? print.map(k => k / 1024) : [-1,-1,-1,-1];
    uvs.push(u,s,r,s,r,v,u,v);
    indices.push(start, start+1, start+2, start, start+2, start+3);
  }
  function box(x, y, z, width, height, depth, color, lamp = 0, art) {
    const l = x-width/2, r = x+width/2, t = y+height/2, b = y-height/2, f = z+depth/2, k = z-depth/2;
    quad([l,b,f],[r,b,f],[r,t,f],[l,t,f],[0,0,1],color,lamp,art);
    quad([r,b,k],[l,b,k],[l,t,k],[r,t,k],[0,0,-1],color);
    quad([l,t,f],[r,t,f],[r,t,k],[l,t,k],[0,1,0],color);
    quad([l,b,k],[r,b,k],[r,b,f],[l,b,f],[0,-1,0],color);
    quad([l,b,k],[l,b,f],[l,t,f],[l,t,k],[-1,0,0],color,lamp);
    quad([r,b,f],[r,b,k],[r,t,k],[r,t,f],[1,0,0],color,lamp);
  }
  // 창문을 한 면씩 그려 가려지는 삼각형을 줄인다.
  function pane(x,y,z,w,h,tone,lamp) {
    quad([x-w/2,y-h/2,z],[x+w/2,y-h/2,z],[x+w/2,y+h/2,z],[x-w/2,y+h/2,z],[0,0,1],tone,lamp);
  }
  const glass = ['#396184','#498296','#92bbc3','#34577c','#5a8391'];
  const light = q => [.98,.08,.87,.74,0,.12,1][(q + i * 3) % 7];
  box(0,h/2,-5,w,h,d,wall);
  box(0,1.2,-3,w+3,2.4,d+5,cream);
  box(0,h-.7,-5,w+3,2.1,d+2,cream);
  box(0,h-2.5,-5,w+1,1.3,d+1,ink);
  box(0,11,front+.2,w-6,18,.8,ink);
  // 진열창과 차양.
  for (let j=0; j<5; j++) {
    const span=(w-8)/5, x=(j-2)*span;
    pane(x,10.5,front+.99,span-1.1,15,glass[(i+j)%5],j===2 ? .51 : .94);
    pane(x,15.5,front+1.26,span-1,.85,cream);
    if(j!==2) pane(x,6.5,front+1.3,span-1,4,paint);
  }
  const ay=516+i*84;
  box(-side*1.45,25,front+1,w-3,10,2.65,paint,2,[2,ay+1,461,ay+80]);
  for (let j=0; j<11; j++) {
    const x0=(w-3)*(j/11-.5), x1=x0+(w-3)/11, z=front+2.5;
    const tone=j%2 ? cream : (i===5 ? red : paint);
    quad([x0,16.8,z+6],[x1,16.8,z+6],[x1,20.8,z],[x0,20.8,z],[0,6,4],tone);
    box((x0+x1)/2,15.93,z+6,x1-x0,1.82,.43,tone);
  }
  const floor=(h-32)/rows, cols=3+i%3;
  const mural=i===2;
  for(let j=0; j<rows; j++) {
    const y=31+floor*(j+.5), wh=floor*.66;
    for(let k=0;k<3;k++) {
      const z=rear+(k+.5)*d/3;
      const a=wh*.42, b=(d/3-5)*.5;
      for (const dir of [-1,1]) {
        const x=dir*(edge+.5), f=z+dir*b, r=z-dir*b;
        quad([x,y-a,f],[x,y-a,r],[x,y+a,r],[x,y+a,f],[dir,0,0],glass[(j+k)%4],light(k+j*3));
      }
    }
    if(mural && j>0) continue;
    const span=(w-9)/cols;
    box(0,y,front+.1,w-6,wh+1.9,.62,ink);
    for(let k=0;k<cols;k++) {
      const x=span*(k-(cols-1)/2);
      pane(x,y,front+.92,span-1.1,wh,glass[(i+j*2+k)%5],light(k+j*cols));
      pane(x,y+wh*.23,front+1.27,span-1,.7,ink);
    }
    box(0,y-wh/2-1,front+.88,w-4,1.7,2.7,i===4 ? blue : cream);
  }
  if (mural) {
    const bottom=31+floor;
    box(0,(h+bottom)/2,front+1.28,w-5,h-bottom-5,2.9,blue,2,[618,2,1022,478]);
    for (let j=0;j<9;j++) box(1+j*3.65,h-11,front+3.2,2.4,2.4,1,cream,1);
  }
  const signH=Math.min(86,h-34), sx=side*(edge-2), top=h-3;
  box(sx,top-signH/2,front+4.3,13,signH,3.2,cream);
  box(sx,top-signH/2,front+5.83,11.9,signH-1.5,1,paint,2,[101*i+1,1,101*i+98,490]);

  // 지붕의 난간, 실외기, 간판 뒤의 지지대.
  for(const k of [-1,1]) {
    box(k*(edge-1),h+5,-5,.87,.87,d-.9,ink);
    for(const z of [rear+1, -5, front-1]) box(k*(edge-1),h+2.6,z,.86,5.2,.86,ink);
  }
  box(0,h+5,rear+1,w-2,.87,.87,ink);
  if(i===0 || i===3) {
    const bh=crown-5;
    for(const k of [-1,1]) box(k*21,h+5,front-9,1.6,10,2,ink);
    box(0,height-bh/2,front-7,w-5,bh,3,paint,2,i===0 ? [482,512,1022,697] : [482,723,1022,938]);
  } else {
    box(side*12,h+crown*.5,-7,26,crown-1,18,i===1 ? cream : wall);
    box(side*12,height-.65,-7,28,1.3,20,white);
    for(let j=0;j<3;j++) box(side*12,h+3+1.7*j,2.2,18,.88,.45,ink);
  }
  box(-side*15,h+4,-4,12,8,12,cream);
  for(let j=0;j<4;j++) box(-side*15,h+2+1.46*j,2.28,9,.85,.67,ink);

  const geometry = new T.BufferGeometry();
  for(const [key, data, size] of [['position',p,3],['normal',normals,3],['paint',colors,4],['uv',uvs,2]]) {
    geometry.setAttribute(key, new T.Float32BufferAttribute(data, size));
  }
  geometry.setIndex(indices);
  // 접히는 축이 바닥 중심을 지나도록 돌출 간판과 차양까지 포함해 맞춘다.
  geometry.computeBoundingBox();
  const size = geometry.boundingBox.getSize(new T.Vector3());
  const center = geometry.boundingBox.getCenter(new T.Vector3());
  geometry.translate(-center.x, 0, -center.z);
  geometry.scale(width / size.x, 1, depth / size.z);
  const root = new T.Group(), material = paper(map);
  root.add(new T.Mesh(geometry, material));
  return { root, width, height, update(night) { material.uniforms.night.value = night; } };
}

export function shops() {
  const sheet = print();
  return blocks.map((_, i) => shop(i, sheet));
}
