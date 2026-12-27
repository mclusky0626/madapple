import { paper } from './basic-paper.js';

// 도쿄 타워 아래의 작은 광장. 잔디와 산책로는 바닥에 붙이고 관목은 세워 겹친다.
export function park(material) {
  const { face, cut, box, mesh } = paper(material);
  const path = '#f6dda8';
  function lawn(x,z,w,d,r,y,color) {
    const a = x-w/2, b = x+w/2, c = z-d/2, e = z+d/2;
    face([[a+r,c],[b-r,c],[b,c+r],[b,e-r],[b-r,e],[a+r,e],[a,e-r],[a,c+r]]
      .map(([u,v]) => [u,y,v]),color);
  }
  lawn(-4,-81,200,168,14,1,'#77aa68');
  lawn(-4,-81,194,162,13,1.4,'#b1d57a');
  lawn(-37,-98,75,75,22,2,path);
  lawn(-37,-29,23,64,2,2.4,path);
  lawn(46,-98,100,19,3,2.4,path);
  lawn(71,-50,18,105,2,2.8,path);
  lawn(-37,-98,51,51,15,3,'#88c783');
  lawn(-37,-98,39,39,12,3.5,'#68bfcc');

  function bush(x,z,h,base) {
    const crown = (u,v,r,color) => {
      const points = [[-1,0],[-.9,.63],[-.52,.92],[0,1],[.5,.94],[.92,.64],[1,0]];
      cut(points.map(([a,b]) => [u+a*r,base+b*r*1.24]),v,3,color);
    };
    crown(x,z,h,'#297969');
    crown(x-h*.63,z+3.5,h*.72,'#5ca662');
    crown(x+h*.54,z+4,h*.6,'#92c64c');
  }
  for (const [x,z,h] of [[-81,-132,13],[-66,-144,11],[4,-141,10],[49,-142,14],
    [74,-131,13],[45,-74,11],[46,-53,9],[-77,-64,12],[1,-56,10],
    [-85,-12,11],[-67,-9,9],[16,-11,12],[32,-9,9],[85,-31,8]]) bush(x,z,h,1.5);
  for (const x of [-297,-203,190,299]) bush(x,-8,8,0);

  for (const x of [-54,-20,56,86]) {
    box(x,7,-18,2,11,2,'#435164');
    box(x,14,-18,5,5,5,'#fff4cc',1);
    box(x,17,-18,6,1.5,6,'#325467');
  }
  return mesh();
}
