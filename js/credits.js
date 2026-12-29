/* 제품을 다 본 자리에서 출처를 읽고 같은 구도로 돌아온다.
   스크립트나 dialog가 없으면 원래 HTML의 각주를 그대로 읽을 수 있다. */
const foot = document.querySelector('footer.foot');
if (foot && typeof HTMLDialogElement !== 'undefined' && HTMLDialogElement.prototype.showModal) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'credits-link';
  button.setAttribute('aria-haspopup', 'dialog');
  button.textContent = foot.dataset.credits || '사양 및 출처';

  const dialog = document.createElement('dialog');
  dialog.setAttribute('aria-labelledby', 'credits-title');
  dialog.innerHTML = '<form method="dialog"><button aria-label="닫기" autofocus>×</button></form><h2 id="credits-title"></h2>';
  dialog.querySelector('h2').textContent = button.textContent;
  dialog.append(...foot.childNodes);
  foot.classList.add('has-credits');
  // 색상 장면에서는 키보드로 다음 장면에 가기 전에 출처를 만난다.
  const next = foot.hasAttribute('data-finish') && document.querySelector('.finish .btn');
  if (next) next.before(button);
  else foot.append(button);
  foot.append(dialog);
  button.addEventListener('click', () => dialog.showModal());
}
