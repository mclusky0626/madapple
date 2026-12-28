import { T, span, smooth, lerp, RAD } from './stage.js';
import { paper, paperLight, shadows } from './basic-paper.js';
import { park } from './basic-park.js';
import { hills, sky, skyline, tower } from './basic-skyline.js';
import { shops } from './basic-shops.js';
import { railroad, street, waves, yacht } from './basic-harbor.js';
import { train } from './basic-train.js';
import { sparks } from './basic-sparks.js';

const ramp = (s,a,b) => smooth(span(s,a,b));

// 문서 위에서 연 도시. 각 축은 유리와 함께 돌아가므로 멀리서 보아도
// 건물 밑면과 iPad 사이가 벌어지지 않는다.
export function postcard(scene, tablet, book) {
  const root = new T.Group();
  root.rotation.x = Math.PI/2;
  root.scale.setScalar(.001);
  root.position.z = .001;
  tablet.add(root);
  const night = { value: 0 };
  const stock = paperLight(night);
  const layers = [];

  // 두께가 있는 건물은 접히는 쪽 모서리를 경첩으로 삼는다. 접혀 있는 동안은
  // 종이의 옆면을 안으로 접어 유리 아래로 삐져나오지 않게 한다.
  function hinge(object,x,z,depth,when,angle=-83) {
    const pivot = new T.Group();
    const dir = Math.sign(angle);
    pivot.position.set(x,0,z+dir*depth/2);
    object.position.z = -dir*depth/2;
    pivot.add(object);
    root.add(pivot);
    layers.push({ pivot, when, angle });
    return pivot;
  }
  hinge(hills(stock),0,-240,20,9.24,-41);
  const sun = hinge(sky(stock),0,-265,36,9.36,-20);
  hinge(skyline(stock),0,-192,48,9.55,-64);
  hinge(tower(stock),-37,-99,140,9.77);
  const blocks = shops();
  const sites = [[-350,-47,9.87],[-250,-41,10],[-152,-53,10.13],
    [142,-53,9.94],[243,-42,10.07],[347,-52,10.2]];
  blocks.forEach(({root},i) => {
    const [x,z,when] = sites[i];
    hinge(root,x,z,68,when);
  });
  const shade = shadows(sites,night), garden = park(stock);
  root.add(shade.root,garden);
  hinge(street(stock),0,0,0,10.22);
  hinge(railroad(stock),0,105,68,10.4);
  const tide = {value: 0};
  const sea = waves(paperLight(night,tide));
  const boat = hinge(yacht(stock),-217,231,14,10.57);
  const cars = train();
  const rail = hinge(cars.root,0,105,42,10.79);
  root.add(sea);

  const drawing = paper(stock);
  const star = book.star;
  for (let i=1; i<star.length; i++) drawing.beam(star[i-1],star[i],2.8,'#1378ef',.96);
  const mark = drawing.mesh();
  root.add(mark);

  const fire = sparks();
  scene.add(fire.root);
  function update(s,aspect,center) {
    root.visible = s>9 && s<16.42;
    fire.update(span(s,14.06,15.94),aspect,center-.092*(1-ramp(aspect,.57,1)));
    if (!root.visible) return;
    const fade = ramp(s,15.43,16.42);
    const dusk = night.value = ramp(s,13.34,14.6);
    const time = s<15.43 ? s : lerp(12,9,fade);
    for (const {pivot,when,angle} of layers) {
      const rise = ramp(time,when,when+.73);
      pivot.visible = rise>.005;
      pivot.rotation.x = angle * (1-rise) * RAD;
      pivot.scale.y = .012+.988*rise;
      pivot.scale.z = .012+.988*smooth(rise*rise);
    }
    sun.position.y = -dusk*231;
    sun.scale.y *= 1-ramp(dusk,.81,1);
    if (dusk === 1) sun.visible = false;
    sea.visible = time>9.55;
    tide.value = s;
    garden.visible = time>9.7;
    garden.scale.y = ramp(time,9.7,10.15);
    const water = ramp(time,9.55,10.3);
    sea.position.z = 147*(1-water);
    sea.scale.set(1,water,water);
    boat.position.x = lerp(-248,111,ramp(s,10,15.8));
    boat.rotation.z = .05*Math.sin(s*7);
    boat.position.y = 4 + Math.sin(5*s);
    rail.position.y = 10.6*ramp(time,10.78,11.12);
    rail.position.x = -251 + 502*ramp(s,11.36,14.39);
    shade.update(time,rail.position.x,boat.position.x);
    cars.update(dusk);
    for (const block of blocks) block.update(dusk);
    const lift = ramp(s,9.03,10.34);
    mark.position.set(lerp(-97,-190,lift),lerp(1,290,lift)*(1-fade),lerp(120,-183,lift));
    mark.rotation.x = (-90+90*lift)*RAD;
    mark.rotation.z = Math.sin(lift*Math.PI)*-.42;
    mark.scale.setScalar((1+lift*.4)*(1-fade));
  }
  return { root, update };
}
