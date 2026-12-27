/* 팝업 엽서의 색지. 접히는 축이 같은 조각을 한 묶음으로 만든다.
   좌표는 가로 1000인 iPad 기준. Y는 위쪽, Z는 관객 쪽이다. */
import { T } from './stage.js';

export function paperLight(night,tide) {
  return new T.ShaderMaterial({
    uniforms: tide ? { night, tide } : { night },
    defines: tide ? { WATER: 1 } : {},
    side: T.DoubleSide,
    vertexShader: `
      attribute vec4 pigment;
      varying vec4 ink;
      varying vec3 local;
      void main() {
        ink = pigment;
        local = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
      }`,
    fragmentShader: `
      uniform float night;
      #ifdef WATER
        uniform float tide;
      #endif
      varying vec4 ink;
      varying vec3 local;
      void main() {
        vec3 n = normalize(cross(dFdx(local),dFdy(local)));
        float light = .69 + .42*max(0.,dot(n,normalize(vec3(-.6,1.,.55))));
        float tooth = fract(52.982 * fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))));
        vec3 col = ink.rgb * light * (.966 + .068*tooth);
        vec3 dusk = col*vec3(.15,.205,.34) + vec3(.009,.013,.031);
        col = mix(col,dusk,night);
        col += vec3(.16,.052,.013)*ink.rgb*sin(night*3.14159);
        col += night * ink.a * vec3(1.,.605,.22);
        #ifdef WATER
          // 불꽃의 색은 층층이 자른 수면에만 비친다.
          float ripple = sin(1.26*local.z + sin(local.x*.058 + tide*5.)*1.65);
          float x = local.x + 35.*ripple;
          float rose = 1.-smoothstep(0.,142.,abs(x-242.));
          float amber = 1.-smoothstep(0.,146.,abs(x+182.));
          float ice = 1.-smoothstep(0.,105.,abs(x-54.));
          vec3 flare = rose*vec3(.59,.044,.12) + amber*vec3(.62,.26,.06) + ice*vec3(.035,.16,.39);
          col += flare * night * (.1+.8*smoothstep(.53,.96,ripple));
        #endif
        gl_FragColor = vec4(col,1.);
        #include <colorspace_fragment>
      }`,
  });
}

export function paper(material) {
  const positions = [], ink = [], indices = [];
  const color = new T.Color();
  function face(points, paint, lamp = 0) {
    const first = positions.length / 3;
    color.set(paint);
    for (const p of points) {
      positions.push(...p);
      ink.push(color.r, color.g, color.b, lamp);
    }
    for (let i = 2; i < points.length; i++) indices.push(first, first+i-1, first+i);
  }
  // XY 평면에서 자른 종이에 두께를 준다. 앞뒤 양면은 볼록한 다각형이다.
  function cut(points, z, d, paint, lamp) {
    const front = points.map(([x,y]) => [x,y,z+d/2]);
    face(front, paint, lamp);
    if (!d) return;
    const back = points.map(([x,y]) => [x,y,z-d/2]);
    face(back, paint, lamp);
    for (let i = 0; i < points.length; i++) {
      const j = (i+1) % points.length;
      face([front[i],back[i],back[j],front[j]],paint,lamp);
    }
  }
  function box(x,y,z,w,h,d,paint,lamp) {
    cut([[x-w/2,y-h/2],[x+w/2,y-h/2],[x+w/2,y+h/2],[x-w/2,y+h/2]],z,d,paint,lamp);
  }
  function disk(x,y,z,r,d,paint,lamp,segments=24) {
    cut(Array.from({length:segments},(_,i) => {
      const a = 2*Math.PI*i/segments;
      return [x + r*Math.cos(a),y+r*Math.sin(a)];
    }),z,d,paint,lamp);
  }
  function beam(a,b,w,paint,lamp) {
    const u = new T.Vector3(...a), v = new T.Vector3(...b);
    const along = v.clone().sub(u).normalize();
    const across = new T.Vector3(0,0,1);
    if (Math.abs(along.z) > .99) across.set(1,0,0);
    across.cross(along).setLength(w/2);
    const up = along.clone().cross(across).setLength(w/2);
    const ring = p => [[1,1],[-1,1],[-1,-1],[1,-1]].map(([x,y]) =>
      p.clone().addScaledVector(across,x).addScaledVector(up,y).toArray());
    const start = ring(u), end = ring(v);
    for (let i = 0; i < 4; i++) {
      const j = (i+1)%4;
      face([start[i],start[j],end[j],end[i]],paint,lamp);
    }
    face(start,paint,lamp);
    face(end,paint,lamp);
  }
  function mesh() {
    const g = new T.BufferGeometry();
    g.setIndex(indices);
    g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
    g.setAttribute('pigment',new T.Float32BufferAttribute(ink,4));
    return new T.Mesh(g,material);
  }
  return { box, beam, disk, cut, face, mesh };
}

// 접힌 선 아래의 좁고 진한 그늘과 광원 반대쪽으로 퍼진 그림자.
// 모두 한 번에 그리며 움직이는 전철과 돛단배만 좌표를 따로 받는다.
export function shadows(sites,night) {
  const points = [], style = [], corners = [], index = [];
  function shade(x,y,z,w,d,r,alpha,when,moving=0) {
    const start = points.length/3;
    for (const side of [-1,1]) for (const edge of [-1,1]) {
      points.push(x,y,z);
      corners.push(side*(w+r),edge*(d+r),w,d);
      style.push(r,alpha,when,moving);
    }
    index.push(start,start+1,start+2,start+1,start+2,start+3);
  }
  for (const [i,[x,z,when]] of sites.entries()) {
    const w = [42,36,40,38,44,36][i];
    shade(x,.52,z,w,27,13,.51,when);
    shade(x+21,.51,z-24,w+13,38,16,.26,when);
  }
  for (const x of [-365,-298,-192,-129,-100,42,87,260,331,376]) {
    shade(x,.5,-192,27,18,16,.4,9.62);
  }
  for (const x of [-105,31]) for (const z of [-167,-31]) {
    shade(x,4,z,5,6,14,.6,9.77);
  }
  shade(-33,4,-103,45,45,34,.14,9.77);
  for (const [i,x] of [-381,-282,-193,-118,-68,55,112,217,310,398].entries()) {
    shade(x+6,3.4,i%3===0 ? 57 : 7,10,6,12,.35,10.22);
  }
  shade(0,.56,106,418,27,9,.37,10.4);
  shade(0,10.9,105,148,18,9,.65,10.95,1);
  shade(0,5.1,231,22,6,13,.52,10.57,2);
  const geo = new T.BufferGeometry();
  geo.setIndex(index);
  for (const [key,values,n] of [['position',points,3],['corner',corners,4],['ink',style,4]])
    geo.setAttribute(key,new T.Float32BufferAttribute(values,n));
  const u = { time:{value:0}, night, train:{value:0}, boat:{value:0} };
  const mat = new T.ShaderMaterial({
    transparent:true, depthWrite:false, side:T.DoubleSide, uniforms:u,
    vertexShader:`
      attribute vec4 corner, ink;
      varying vec4 patchXY;
      varying vec2 shade;
      uniform float time, train, boat;
      void main(){
        vec3 p=position;
        p.xz+=corner.xy;
        if(ink.w>.5) p.x+=ink.w<1.5 ? train : boat;
        shade=vec2(ink.x,ink.y*smoothstep(ink.z+.12,ink.z+.75,time));
        patchXY=corner;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }`,
    fragmentShader:`
      varying vec4 patchXY;
      varying vec2 shade;
      uniform float night;
      void main(){
        vec2 d=max(vec2(0.),abs(patchXY.xy)-patchXY.zw);
        float a=1.-smoothstep(0.,shade.x,length(d));
        gl_FragColor=vec4(mix(vec3(.19,.16,.23),vec3(.013,.008,.052),night),shade.y*a);
      }`,
  });
  mat.forceSinglePass = true;
  const root = new T.Mesh(geo,mat);
  root.frustumCulled = false;
  return {root, update(t,x,y) {
    u.time.value=t;
    u.train.value=x;
    u.boat.value=y;
  }};
}
