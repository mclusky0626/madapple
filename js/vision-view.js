/* 두 렌즈 안과 착용 뒤의 화면은 같은 장면을 그린다. 한쪽 렌즈가 화면을
   완전히 채울 때만 광학계에서 전체 화면으로 넘어간다. */
import { T, picture, texture, span, smooth } from './stage.js';
import { studio } from './vision-room.js';

const environment = `
  uniform sampler2D room, lake;
  uniform vec2 size, look;
  uniform float immersion, through, lightOn, scrollTime;
  vec3 environmentAt(vec2 uv) {
    vec2 aspect = vec2(size.x / size.y, 1.);
    vec2 p = (uv - .5) * aspect;
    float radius = length(p) / (.5 * length(aspect));
    float blend = smoothstep(-.27, .27, 1.54*immersion - .27 - radius);
    vec3 c = vec3(0.);
    if (blend < 1.) c = texture2D(room, uv).rgb;
    if (blend > 0.) {
      vec2 at = vec2(.5, .48) + p * vec2(.66667,-1.) * (.89/max(1.,aspect.x/1.5));
      at += look * vec2(.026,-.021);
      // 수면 아래의 반사만 약하게 움직이고 산 능선은 그대로 둔다.
      float water = smoothstep(.5,.91,at.y);
      float wave = sin(410.*at.y - 6.*scrollTime + sin(at.x*41.))
                 + .55*sin(617.*at.y + 11.*scrollTime + sin(at.x*92.));
      at.y += .00125 * wave * water;
      at.x += .00064 * water * sin(at.y*375. + scrollTime*4.);
      c = mix(c, texture2D(lake, at).rgb, blend);
    }
    return c * (1.-.15*radius*radius);
  }`;

const reflection = `
  varying vec3 point, eye, norm;
  void main() {
    vec2 q = vec2((sign(point.x)*.034 - point.x)*48.,(point.y+.012)*59.);
    vec2 field = vec2(.5) + q*.46 * min(vec2(1.),vec2(size.y/size.x,size.x/size.y));
    field -= vec2(.018*sign(point.x),0.);
    vec2 screen = gl_FragCoord.xy / size;
    vec2 coord = mix(field, screen, through);
    vec3 r = reflect(-normalize(eye),normalize(norm));
    vec3 film = vec3(.028,.026,.048) + vec3(.045,.088,.18)*smoothstep(-.4,.82,r.y+.22*r.x);
    film += vec3(.32,.16,.44)*exp(-6.*length(q+vec2(.24,.58)));
    film += vec3(.35,.48,.67)*(1.-smoothstep(.0,.12,abs(r.y-.23+.12*r.x)))*.37;
    film += vec3(.21,.25,.4)*smoothstep(.6,1.15,length(q));
    vec3 c = film;
    if (lightOn > 0.) {
      float shade = 1. - smoothstep(.49, 1.12, length(q))*.96;
      vec3 interior = environmentAt(coord) * mix(shade, 1., through);
      c = mix(film, interior + film*(1.-through)*.45, lightOn);
    }
    gl_FragColor = vec4(c,1.);
  }`;

const ease = (s, a, b) => smooth(span(s, a, b));

export async function visionView(stage) {
  const [room, lake] = await Promise.all([
    studio().catch(() => null),
    picture('assets/vision/lake.webp').then(img => texture(img, false))
  ]);
  const uniforms = {
    room: { value: room?.view || lake }, lake: { value: lake },
    size: { value: new T.Vector2() }, look: { value: new T.Vector2() },
    lightOn: { value: 0 }, through: { value: 0 }, immersion: { value: 0 }, scrollTime: { value: 0 }
  };
  const material = new T.ShaderMaterial({
    uniforms, depthTest: false, depthWrite: false,
    vertexShader: 'void main(){ gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader: environment + `
      void main() {
        gl_FragColor = vec4(environmentAt(gl_FragCoord.xy / size),1.);
      }`
  });
  const sky = new T.Mesh(new T.PlaneGeometry(2, 2), material);
  sky.frustumCulled = false;
  sky.visible = false;
  stage.scene.add(sky);
  stage.onratio = (w, h) => uniforms.size.value.set(w, h);
  let travel = 0;
  stage.onrender = gl => {
    if (room && uniforms.lightOn.value && uniforms.immersion.value < 1) {
      const p = uniforms.look.value;
      room.render(gl, p.x, p.y, travel);
    }
  };
  return {
    lens: vertexShader => new T.ShaderMaterial({
      vertexShader, uniforms, side: T.DoubleSide, fragmentShader: environment + reflection
    }),
    select(img) {
      const previous = uniforms.lake.value;
      if (previous.image.src === img.src) return;
      uniforms.lake.value = texture(img, false);
      if (previous !== uniforms.room.value) previous.dispose();
    },
    show(s, x, y, immersion) {
      uniforms.look.value.set(x, y);
      uniforms.lightOn.value = ease(s, 6.4, 7.4) * (1 - ease(s, 12.64, 13.31));
      uniforms.through.value = ease(s, 7, 7.88) * (1 - ease(s, 12.07, 12.89));
      uniforms.immersion.value = room ? immersion : 1;
      uniforms.scrollTime.value = s;
      travel = ease(s, 7.2, 10.4);
      sky.visible = s >= 7.92 && s <= 12;
      return sky.visible;
    }
  };
}
