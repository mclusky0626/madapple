/* 하나의 기기에서 색, 구도, 충전 표시를 바꾼다. 화면은 원래 유리에 직접 그린다. */
import { T, texture, smooth, span, lerp } from './stage.js';
import { charger, chargerShadow } from './e-charger.js';

const ramp = (s, a, b) => smooth(span(s, a, b));

// 기기 모델과 같은 순서로 읽은 Apple의 iPhone 17e AR 재질. 소프트 핑크와 달라지는 행만 보관한다.
// 각 행은 선형 RGB, 거칠기, 금속성. 원본의 투명도와 틈새 보정은 유지한다.
const white = {
  1: [0.8502, 0.8502, 0.8502, 0.1, 0.0],
  2: [0.5225, 0.5139, 0.4882, 1.0, 0],
  3: [0.42, 0.4135, 0.3926, 0.5, 0],
  5: [0.3153, 0.3087, 0.2985, 0.65, 1.0],
  6: [0.3303, 0.3303, 0.3303, 0.6, 0],
  7: [0.403, 0.3965, 0.3768, 0.6, 0.0],
  13: [0.6296, 0.6296, 0.6155, 0.498, 0.901],
  15: [0.0024, 0.0039, 0.0084, 0.65, 0.0],
  19: [0.8678, 0.8678, 0.8485, 0.498, 0.1],
  25: [0.63, 0.619, 0.589, 0.1, 0.6],
  26: [0.477, 0.477, 0.477, 0.8, 0],
};
const black = {
  1: [0.022, 0.024, 0.026, 0.1, 0.0],
  2: [0.007, 0.007, 0.006, 0.5, 0],
  3: [0.0184, 0.0185, 0.02, 0.5, 0],
  5: [0.04, 0.04, 0.04, 0.65, 1.0],
  6: [0.0055, 0.0055, 0.0055, 0.6, 0],
  7: [0.04, 0.04, 0.04, 0.6, 0.0],
  8: [0.125, 0.125, 0.125, 0.5, 0.1],
  11: [0.7991, 0.7084, 0.5457, 0.33, 0.0],
  12: [0.0069, 0.0069, 0.0067, 0.757, 0.179],
  13: [0.0331, 0.0331, 0.0331, 0.399, 0.901],
  19: [0.0333, 0.0333, 0.0333, 0.498, 0.25],
  25: [0.04, 0.04, 0.04, 0.15, 0.4],
  26: [0.008, 0.008, 0.008, 0.6, 0],
};
function paint(device, weights) {
  for (const key in black) {
    const original = device.mats[key], silver = white[key] || original;
    const v = i => original[i] * weights[0] + silver[i] * weights[1] + black[key][i] * weights[2];
    device.table[key * 2].set(v(0), v(1), v(2), v(3));
    device.table[key * 2 + 1].x = v(4);
  }
}

function panel(device, images) {
  const u = { weights: { value: new T.Vector3(1, 0, 0) }, shot: { value: 0 }, zoom: { value: 0 }, power: { value: 0 } };
  for (const n of ['pink', 'white', 'black', 'shades']) {
    const map = texture(images[n]);
    map.anisotropy = 1;
    u[n] = { value: map };
  }
  device.part.screen.material = new T.ShaderMaterial({
    uniforms: u,
    vertexShader: `
      varying vec2 st;
      void main(){
        st=uv;
        gl_Position=projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }`,
    fragmentShader: `
      varying vec2 st;
      uniform sampler2D pink, white, black, shades;
      uniform vec3 weights;
      uniform float shot, zoom, power;

      vec3 charge(vec2 p,vec3 bg) {
        float r = length(p);
        float w = max(fwidth(r),.001);
        vec3 col = bg*.044 + vec3(.003,.003,.006);
        col *= .48+.52*smoothstep(.26,.65,r);
        col += .016 * exp(-abs(r-.292)*13.);
        float start = atan(p.x,-p.y);
        float sweep = mod(start+6.283185,6.283185)/6.283185;
        vec3 light = mix(vec3(.015,.71,.175),vec3(.15,1.,.44),sweep);
        float progress = .64*smoothstep(.06,.98,power);
        float head = length(p-vec2(sin(progress*6.283185),-cos(progress*6.283185))*.292);
        float lit = max(1.-smoothstep(progress-.001,progress+.001,sweep),
                       1.-smoothstep(.016-w,.016+w,min(head,length(p-vec2(0.,-.292)))));
        col = mix(col,vec3(.68,.67,.74),1.-smoothstep(.005-w,.005+w,abs(r-.355)));
        col = mix(col,mix(vec3(.055,.058,.068),light,lit),1.-smoothstep(.016-w,.016+w,abs(r-.292)));
        // 번개 표시
        p.x += p.y*.25;
        float top = max(max(-.143-p.y,p.y-.014),max(p.x-.002,-p.x-.06-p.y*.41));
        float bottom = max(max(-.014-p.y,p.y-.143),max(-p.x-.002,p.x-.06+p.y*.41));
        return mix(col,vec3(.99),1.-smoothstep(-w,w,min(top,bottom)));
      }
      void main(){
        vec3 col = texture2D(pink,st).rgb*weights.x + texture2D(white,st).rgb*weights.y
                 + texture2D(black,st).rgb*weights.z;
        if(shot>0.) {
          // 26mm에서 52mm로 넘어갈 때 선글라스를 가운데로 맞추며 센서 중앙 절반에 다가간다.
          vec2 center=mix(vec2(.54,.5),vec2(.61,.53),zoom);
          vec2 crop=center+(st-.5)*vec2(.691,1.)/(1.+zoom);
          vec3 image=texture2D(shades,crop).rgb;
          col=mix(col,image,shot);
        }
        if(power>0.) col=mix(col,charge((st-.5)*vec2(1.,2.171),col),smoothstep(0.,.29,power));
        gl_FragColor=vec4(col,1.);
        #include <colorspace_fragment>
      }`,
  });
  return u;
}

// 화면 안의 사진을 중심으로 다른 컷들이 부채처럼 펼쳐진다.
// 책상에서 살짝 띄운 인화지 색과 모서리, 겹치면서 드리우는 그늘까지 한 면으로 그린다.
function print(image) {
  const map = texture(image);
  map.anisotropy = 1;
  return new T.Mesh(new T.PlaneGeometry(.506, .71), new T.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { photo: { value: map } },
    vertexShader: `
      varying vec2 p;
      void main(){ p=position.xy; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: `
      varying vec2 p;
      uniform sampler2D photo;
      float rect(vec2 d,vec2 size,float corner){
        vec2 q=abs(d)-size+corner;
        return min(max(q.x,q.y),0.)+length(max(q,0.))-corner;
      }
      void main(){
        float dist=rect(p,vec2(.208,.304),.016);
        float edge=fwidth(dist);
        vec2 uv = (p-vec2(0.,.007))*vec2(1./.39,-1./.585)+.5;
        vec3 ink = texture2D(photo,uv).rgb;
        vec3 paper=mix(ink,vec3(.995,.989,.98),smoothstep(-edge,edge,rect(p-vec2(0.,.007),vec2(.195,.284),.002)));
        float shade=exp(-max(0.,rect(p+vec2(-.005,.012),vec2(.207,.302),.021))*88.);
        float fill = 1.-smoothstep(-edge,edge,dist);
        gl_FragColor=vec4(mix(vec3(.027,.006,.028),paper,fill),mix(.26*shade,1.,fill));
        #include <colorspace_fragment>
      }`,
  }));
}

export function phone(device, images) {
  const root = new T.Group(), rear = new T.Group();
  const u = panel(device, images);
  const model = device.root;
  model.position.y = -.5;
  model.scale.setScalar(1/.1471);
  root.add(model);
  // 뒷면 모델에도 같은 재질을 써서 빠르게 색상을 바꿔도 두 기기에 차이가 생기지 않는다.
  const back = new T.Group();
  for (const name of ['body', 'glass:body']) {
    const part = device.part[name];
    const copy = new T.Mesh(part.geometry, part.material);
    copy.renderOrder = part.renderOrder;
    back.add(copy);
  }
  back.position.copy(model.position);
  back.scale.copy(model.scale);
  rear.add(back);

  const cable = charger(), shadow = chargerShadow();
  const glass = -.00305158 / .1471;
  shadow.position.z = glass - .0003;
  const shots = ['mask', 'beanie', 'party', 'portrait'].map(name => print(images[name]));
  root.add(cable, shadow, ...shots);

  function update(s, weights, zoom, storage) {
    paint(device, weights);
    u.weights.value.fromArray(weights);
    u.shot.value = ramp(s, 4.42, 4.94) * (1 - ramp(s, 8.24, 8.72));
    u.zoom.value = zoom * (1 - ramp(s, 6.44, 7.08));
    u.power.value = ramp(s, 10.04, 10.88) * (1 - ramp(s, 11.37, 11.92));
    const snap = ramp(s, 8.48, 9.32) * (1 - ramp(s, 11.42, 12.19));
    cable.visible = snap > 0;
    if (cable.visible) {
      const gap = 1 - snap;
      cable.position.set(.67*gap, -1.7*gap, glass - .0006 - .72*gap);
      cable.rotation.set(-.52*gap, .38*gap, -.18*gap);
    }
    shadow.visible = snap > .95;
    shadow.material.opacity = .34 * ramp(snap, .95, 1);
    // 512GB를 고르면 뒤의 두 장까지 펼쳐 보인다.
    shots.forEach((m, i) => {
      const side = i % 2 ? 1 : -1;
      const inner = i >= 2;
      const extra = inner ? 1 : storage;
      const reach = ramp(s, 6.44+i*.036, 7.12+i*.049) * (1 - ramp(s, 7.99-i*.03, 8.52-i*.055)) * extra;
      m.visible = reach > .005;
      if (!m.visible) return;
      m.renderOrder = inner ? 2 : 1;
      const spread = inner ? lerp(.31,.255,storage) : .49;
      m.position.set(side*spread*reach, .038 + (inner ? .084 : -.036) * reach, inner ? -.13 : -.255);
      m.rotation.set(.08, -.12*side*reach, -side*reach*(inner ? .238 : .56));
    });
  }
  return { root, rear, update, device, u };
}
