import './product.js';
import { solo } from './solo.js';
import { MacPro } from './macpro.js';
import { airflow } from './airflow.js';

solo('mac-pro-wind', async (stage, cross) => {
  const pro = await new MacPro().load();
  stage.scene.add(pro.root);
  return { pro, ...airflow(stage, pro, cross) };
});
