import { paper } from './basic-paper.js';

// 철탑의 네 모서리를 높이별로 잇고, 각 면에 대각선으로 버팀대를 댄다.
export function tower(material) {
  const { box, beam, mesh } = paper(material);
  const red = '#fa4828', white = '#fff6e2', blue = '#30547a';
  const levels = [[0,68],[25,53],[58,39],[88,29],[116,21],[143,16],[176,13],[207,10],[236,8],[259,6],[280,4]];
  for (let i = 1; i < levels.length; i++) {
    const [y,a] = levels[i-1], [h,b] = levels[i];
    const ink = [5,7,9].includes(i) ? white : red;
    for (const side of [-1,1]) {
      for (const flip of [-1,1]) {
        const foot = [a*side,y,a*flip], top = [b*side,h,b*flip];
        beam(foot,top,i<5 ? 5.2 : 3.4,ink,.31);
        beam(foot,[-b*side,h,b*flip],2,ink,.14);
        beam(foot,[b*side,h,-b*flip],2,ink,.14);
      }
      box(0,h,b*side,b*2,2,2,ink,.24);
      box(b*side,h,0,2,2,b*2,ink,.24);
    }
  }
  for (const [y,w] of [[144,59],[251,29]]) {
    box(0,y,0,w,18,w,white,.16);
    box(0,y,0,w+1,10,w+1,blue,.74);
    box(0,y+10,0,w+4,4,w+4,red,.4);
    box(0,y-10,0,w+3,3,w+3,red,.41);
    for (let i=0; i<8; i++) {
      const q = (i/7-.5)*w;
      box(q,y,0,1.9,11,w+2,white);
      box(0,y,q,w+2,11,1.9,white);
    }
  }
  for (let i=0; i<8; i++) box(0,284+i*9,0,8-i*.7,9,8-i*.7,i%2 ? red : white,.3);
  box(0,358,0,2.6,12,2.6,red,.71);
  return mesh();
}

// 후지산의 눈, 겹쳐 놓은 산자락, 하늘에 매달린 얇은 구름.
export function hills(material) {
  const { cut, mesh } = paper(material);
  cut([[-120,0],[152,213],[201,213],[425,0]],-8,5,'#639dcc');
  cut([[152,213],[201,213],[282,136],[174,162]],-5,1,'#81b9d7');
  const snow = [[75,153],[128,169],[111,145],[161,169],[164,161],[184,177],[233,153],[225,168],[282,136]];
  for (let i=1;i<snow.length;i++) {
    cut([[152,213],[201,213],snow[i],snow[i-1]],-2+i*.24,.18,i<3 ? '#e2eef6' : '#fffdf5');
  }
  for (const [x,y,z,w,c] of [[-248,142,3,346,'#9bcbd0'],[-57,105,8,258,'#73aec4'],
    [273,103,13,286,'#559899'],[85,74,17,190,'#76b5a8'],[-320,92,20,132,'#64a796']]) {
    cut([[Math.max(-422,x-w),0],[x-31,y-15],[x,y],[x+26,y-8],[Math.min(422,x+w),0]],z,3,c);
  }
  return mesh();
}

export function sky(material) {
  const { disk,box,mesh } = paper(material);
  disk(294,220,-15,73,4,'#ff8458',.12,64);
  for (const [x,y,w,z] of [[-291,222,173,7],[37,235,111,5],[291,176,152,10],[-213,173,87,12]]) {
    box(x,y,z,w,11,3,'#fffaf0');
    for (const side of [-1,1]) disk(x+side*w/2,y,z+.25,5.5,3,'#fffaf0');
    disk(x-w*.17,y+6,z+1,w*.121,3,'#fffaf0');
    disk(x+w*.025,y+9,z+1.5,w*.172,3,'#fffaf0');
    disk(x+w*.224,y+6,z+2,w*.088,3,'#fffaf0');
  }
  return mesh();
}

export function skyline(material) {
  const { box, mesh } = paper(material);
  const paints = ['#92b3ce','#c3d4da','#92bac0','#aec9d5'];
  for (const [x,h,w,d] of [[-365,181,63,30],[-298,110,52,37],[-192,196,73,45],[-129,118,46,28],
    [-100,83,39,32],[42,110,47,25],[87,82,36,40],[260,118,67,40],[331,155,48,34],[376,91,34,32]]) {
    const c = paints[h%4];
    box(x,h/2,0,w,h,d,c);
    box(x,h,0,w+3,4,d+3,'#eaf0f0');
    box(x-6,h+5,0,w*.47,10,d*.85,c);
    for (let j=10; j<h-8; j+=12) {
      for (let i=8;i<w-3;i+=11) box(x-w/2+i,j,d/2+.5,7,6,1,'#587ca4',(j*3+i+h)%8<3 ? .65 : 0);
    }
  }
  return mesh();
}
