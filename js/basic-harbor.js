import { paper } from './basic-paper.js';

const slate = '#3d4d5e', ochre = '#ffbc31', white = '#fff8e8';

// 앞바다와 평행한 노선. 표면에서부터 침목, 레일, 팬터그래프가 닿는 전선 순이다.
export function railroad(material) {
  const { box, beam, disk, mesh } = paper(material);
  box(0,2.6,0,846,5.2,57,'#b6a28a');
  box(0,4,27,850,6,4,'#e2d4bc');
  for (let j=-416; j<=416; j+=13) box(j,6,0,5,3,36,'#625352');
  for (const side of [-1,1]) {
    box(0,8,side*11,848,3,2.5,slate);
    box(0,10,side*11,848,1.2,3.5,'#c4c7c7');
  }
  for (let x=-399; x<=399; x+=266) {
    box(x,46,-28,4,92,4,'#677584');
    box(x,83,-12,3,3,43,slate);
    beam([x,91,-28],[x,83,-2],1.6,slate);
    box(x,79,0,1,8,1,slate);
    for (const y of [23,29,35]) box(x,y,-28,4.5,3,4.5,ochre);
    if (x<399) for (let i=0;i<8;i++) {
      const point = k => [x+266*k/8,90-9*Math.sin(Math.PI*k/8),0];
      beam(point(i),point(i+1),1,slate);
    }
  }
  box(0,75.5,0,798,1,1,slate);
  for (const x of [-362,330]) {
    for (let i=0; i<11; i++) box(x,3+i*6,36,4.5,6,4.5,i%2 ? slate : ochre);
    for (const dir of [-1,1]) {
      beam([x-12,64+11*dir,36],[x+12,64-11*dir,36],5,ochre);
      disk(x+dir*5.4,44,38,6,6,slate);
      disk(x+dir*5.4,44,42,4,2,dir>0 ? '#ff3119' : '#6f3336',dir>0 ? .7 : .03);
    }
  }
  return mesh();
}

export function street(material) {
  const { box, disk, mesh } = paper(material);
  box(0,1,44,847,2,54,'#939b9e');
  for (const z of [20,68]) box(0,2.3,z,844,.9,1.8,white);
  for (let x=-411;x<=412;x+=35) box(x,2.5,44,17,1,2,white);
  for (const x of [-94,88]) {
    for (let k=0;k<9;k++) box(x,2.6,24+k*5,28,1,2.5,'#fffcf2');
  }
  // 가로수는 둥근 색지 두 겹을 비껴 붙인다.
  for (const [i,x] of [-381,-282,-193,-118,-68,55,112,217,310,398].entries()) {
    const h = 42 + i%4*5, z = i%3===0 ? 62 : 10;
    box(x,h*.33,z,5,h*.63,4,'#694b3d');
    disk(x,h*.75,z,15+i%4,8,'#247973');
    disk(x-4,h*.83,z+4,13,4,i%2 ? '#85b75c' : '#58ad7a');
    box(x,2,z,18,4,15,'#c6b199');
  }
  for (const x of [-329,-140,137,368]) {
    box(x,22,61,2,44,2,slate);
    box(x,44,57,2,2,11,slate);
    box(x,42,52,6,4,7,white,1);
  }
  return mesh();
}

// 한 줄씩 포개지는 물결. 종이 끝에만 얇은 흰 물마루를 얹는다.
export function waves(material) {
  const { box, cut, mesh } = paper(material);
  const bands = ['#76d5d2','#40b9ca','#2999b9','#2582aa'];
  for (const [row,paint] of bands.entries()) {
    const z = 147 + row*34;
    box(0,2.4-row*.42,z+17,847,4-row*.84,34,paint);
    for (let i=0;i<12;i++) {
      const x = -391 + i*68 + (row%2)*19;
      const h = 8+(i*13+row*5)%8;
      cut([[x-28,3],[x+27,3],[x+11,h],[x+5,h+1]],z+23,2,paint);
      cut([[x-16,6],[x+5,h+1],[x+11,h],[x+4,h+4]],z+23,2,white);
    }
  }
  return mesh();
}

export function yacht(material) {
  const { box, cut, mesh } = paper(material);
  cut([[-32,12],[34,12],[22,1],[-22,1]],0,13,'#c74331');
  box(0,13,0,64,3,14,white);
  box(1,38,0,2,58,2,slate);
  cut([[4,18],[4,65],[28,18]],0,2,white);
  cut([[-25,18],[-2,18],[-2,53]],0,2,'#ffcc4b');
  cut([[0,68],[0,59],[-13,64]],0,2,'#f25432');
  return mesh();
}
