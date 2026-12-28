// 비교표와 사진은 3D 모듈이 없어도 동작한다.
const $ = selector => document.querySelector(selector);
export const choices = { color: 0, storage: 0, zoom: undefined, wake() {} };

function pick(selector, change) {
  const group = [...$(selector).querySelectorAll('button')];
  let selected;
  const select = n => {
    if (selected === n) return;
    selected = n;
    group.forEach((el, i) => el.setAttribute('aria-pressed', i === n));
    change(n, group[n]);
  };
  group.forEach((el, i) => el.addEventListener('click', () => {
    if (selector === '.zoom') choices.zoom = i;
    select(i);
    choices.wake();
  }));
  return select;
}
pick('.colors', (n, el) => {
  choices.color = n;
  $('.colors span').textContent = el.getAttribute('aria-label');
});
pick('.upgrade', (_, el) => {
  const { cpu, gpu, time } = el.dataset;
  const values = [cpu + '배', gpu + '배', time + '시간'];
  $('.upgrade dl').querySelectorAll('dd').forEach((dd,i) => { dd.textContent = values[i]; });
});
pick('.storage', n => {
  choices.storage = n;
  $('.prices').querySelectorAll('dd').forEach((dd,i) => {
    dd.textContent = '₩' + (1150000 + (i + n) * 300000).toLocaleString('ko-KR');
  });
});
export const setZoom = pick('.zoom', n => {
  $('#focal').textContent = n ? '52mm · 12MP 망원' : '26mm · 48MP 메인';
  $('.zoom img').classList.toggle('near', !!n);
});
$('#main').classList.add('interactive');
