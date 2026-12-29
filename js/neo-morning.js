import './product.js';
import { solo } from './solo.js';
import { Family } from './family.js';
import { picture, texture } from './stage.js';
import { meadow, morning } from './morning.js';

solo('neo-morning', async (stage, cross) => {
  const family = new Family();
  const [sky, wall] = await Promise.all([meadow(), picture('assets/neo/wall-0.webp'), family.load('neo', 'assets/neo')]);
  const { neo } = family.of;
  stage.scene.add(family.root);
  return { neo, ...morning(stage, neo, cross, sky, [texture(wall)]) };
});
