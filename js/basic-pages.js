/* Pages의 좌표계는 가로 1180×820, 인쇄할 문서는 846×1196.
   펜촉, 잉크, 유리 안의 문서와 엽서 위의 별이 같은 좌표를 쓴다. */
import { T, lerp, span, smooth, texture } from './stage.js';

const ramp = (s, a, b) => smooth(span(s, a, b));
const points = [[149, 873], [258, 847], [185, 931], [195, 816], [247, 914], [149, 873]];

function trace(ctx, t) {
  ctx.lineWidth = 5;
  ctx.strokeStyle = '#1378ef';
  ctx.lineJoin = ctx.lineCap = 'round';
  ctx.beginPath();
  let [x, y] = points[0];
  ctx.moveTo(x, y);
  for (let i = 1; i < points.length; i++) {
    const k = span(t * 5, i - 1, i);
    x = lerp(x, points[i][0], k);
    y = lerp(y, points[i][1], k);
    ctx.lineTo(x, y);
    if (k < 1) break;
  }
  if (t > 0) ctx.stroke();
  return [x, y];
}

function surface(w, h) {
  const c = document.createElement('canvas');
  c.width = 2 * w;
  c.height = 2 * h;
  const ctx = c.getContext('2d');
  ctx.scale(2, 2);
  return ctx;
}

export function pages(pad, pictures, colors, pen) {
  const { letter, day, night, edit, draw } = pictures;
  const ink = surface(160,160);
  ink.translate(-124, -794);
  const u = {};
  for (const [key, img] of Object.entries({ day, night, edit, draw, letter, ink: ink.canvas, ...colors })) {
    const value = texture(img);
    value.anisotropy = 1;
    u[key] = { value };
  }
  Object.assign(u, {
    weights: { value: new T.Vector4(1, 0, 0, 0) },
    tip: { value: new T.Vector4() }, box: { value: new T.Vector4() }, s: { value: 0 }, dusk: { value: 0 },
  });
  pad.part.screen.material = new T.ShaderMaterial({
    uniforms: u,
    vertexShader: `
      varying vec2 portrait;
      void main() {
        portrait = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }`,
    fragmentShader: `
      varying vec2 portrait;
      uniform sampler2D pink, blue, yellow, silver, day, night, letter, edit, draw, ink;
      uniform vec4 weights, box, tip;
      uniform float s, dusk;
      float inside(vec2 uv) {
        return step(0., min(uv.x,uv.y)) * step(max(uv.x,uv.y),1.);
      }
      vec3 wallpaper() {
        return texture2D(pink,portrait).rgb * weights.x + texture2D(blue,portrait).rgb * weights.y
             + texture2D(yellow,portrait).rgb * weights.z + texture2D(silver,portrait).rgb * weights.w;
      }
      vec3 app(vec2 uv) {
        vec2 px = uv * vec2(1180.,820.);
        vec2 p = (px - box.xy) / box.zw;
        float fit = smoothstep(8.33,8.98,s);
        vec3 desk = mix(vec3(1.),vec3(.78,.8,.84),fit);
        vec2 d = abs(px-vec2(590.,418.)) - vec2(239.,338.);
        desk -= .12*exp(-length(max(d,0.))*.07)*fit;
        vec3 col = texture2D(letter,p).rgb;
        vec2 paper = p * vec2(846.,1196.);
        vec2 q = (paper - vec2(124.,794.))/160.;
        vec4 stroke = texture2D(ink,q);
        col = mix(col,stroke.rgb,stroke.a*inside(q)*(1.-smoothstep(9.,9.04,s)));

        // 글이 차례로 입력된 뒤 사진을 선택한다.
        if (s < 6.56) {
          float run = smoothstep(5.02,6.24,s) * 3.;
          float row = paper.y < 126. ? 0. : (paper.y < 164. ? 1. : 2.);
          float len = row == 0. ? 289. : (row == 1. ? 620. : 468.);
          float x = 81. + clamp(run-row,0.,1.)*len;
          if (paper.y < 204.) {
            if (run <= row+1. && paper.x > x) col = vec3(1.);
            if (abs(paper.x-x)<1.5 && run>=row && run<row+1. &&
               abs(paper.y-(row == 0. ? 90. : 120.+row*28.)) < (row==0. ? 24. : 13.)) col = vec3(1.,.25,.016);
          } else col = mix(vec3(1.),col,smoothstep(6.21,6.55,s));
        }
        vec3 result = mix(desk,col,inside(p));
        vec4 tools = texture2D(edit,uv);
        if (px.y>80. || px.x>846.) tools.a *= smoothstep(6.35,6.59,s);
        if (px.y<80. && px.x>846.) result=mix(result,vec3(.95,.95,.98),1.-fit);
        vec4 palette = texture2D(draw,uv);
        float painting = smoothstep(6.99,7.34,s);
        result = mix(result,tools.rgb,tools.a*(1.-painting));
        result=mix(result,palette.rgb,palette.a*painting*(1.-fit));
        // 유리와 펜 사이의 거리가 멀어질수록 흐려지는 펜 그림자.
        vec2 fromTip = px - tip.xy;
        float along = clamp(dot(fromTip,vec2(.933,-.36)),0.,590.);
        float dist = length(fromTip-vec2(.933,-.36)*along);
        float pen = exp(-pow(dist/(5.+along*.12),2.))*(1.-along/595.);
        return result*(1.-tip.z*.26*pen);
      }
      void main() {
        vec2 uv = vec2(1.-portrait.y,portrait.x);
        vec3 col = vec3(0.);
        if (s<2.65 || s>16.9) col=wallpaper();
        else if (s>=9. && s<16.46) {
          float dusk = smoothstep(13.34,14.6,s);
          vec3 page = mix(vec3(.99,.943,.82),vec3(.067,.102,.177),dusk);
          float open = smoothstep(9.12,9.9,s);
          col = open<1. ? mix(app(uv),page,open) : page;
          if(s>15.97) col=mix(col,texture2D(night,vec2(.02+uv.x*.96,uv.y)).rgb,smoothstep(15.97,16.46,s));
        }
        else {
          vec2 photo = vec2(.02+uv.x*.96,uv.y);
          col=mix(texture2D(day,photo).rgb,texture2D(night,photo).rgb,s>=16. ? 1. : dusk);
          if (s>=16.) col = mix(col,wallpaper(),smoothstep(16.6,16.9,s));
          else if (s>4.47) col=mix(col,app(uv),smoothstep(4.47,4.88,s));
        }
        gl_FragColor=vec4(col,1.);
        #include <colorspace_fragment>
      }`,
  });
  const w = pad.face.h / .2489, h = pad.face.w / .2489;
  let last, tip;
  function show(s, dusk, weights) {
    u.weights.value.fromArray(weights);
    u.dusk.value = dusk;
    u.s.value = s;
    const drawer = ramp(s, 6.25, 6.57), draw = ramp(s, 7, 7.59), fit = ramp(s, 8.33, 8.98);
    const width = lerp(846 + 316 * draw, 478, fit);
    const x = lerp(lerp(167 * (1 - drawer), 9, draw), 351, fit);
    const y = lerp(lerp(80, -752, draw), 72, fit);
    u.box.value.set(x, y, width, width * 1196 / 846);

    const t = ramp(s, 7.59, 8.22);
    if (t !== last) {
      ink.clearRect(124, 794, 160, 160);
      tip = trace(ink, t);
      u.ink.value.needsUpdate = true;
      last = t;
    }
    const lift = 1 - ramp(s, 7.05, 7.59) + ramp(s, 8.22, 8.74);
    pen.visible = lift < 1;
    u.tip.value.z = 0;
    if (pen.visible) {
      const px = x + tip[0] * width / 846, py = y + tip[1] * width / 846;
      u.tip.value.set(px + 1.65 * lift / w * 1180, py - .4 * lift / h * 820, 1 - lift, 0);
      pen.position.set((px / 1180 - .5) * w + 1.65 * lift, (.5 - py / 820) * h + .4 * lift, .001 + .17 * lift);
      pen.rotation.set(0, -.5 - lift * .18, .49 + .08 * t + .23 * lift, 'ZYX');
    }
  }
  // 화면 밖으로 올라갈 때도 손으로 그린 다섯 획을 그대로 잇는다.
  const scale = 478/846 * w*1000/1180;
  const star = points.map(([x,y]) => [(x-199)*scale,(874-y)*scale,0]);
  return { star, show };
}
