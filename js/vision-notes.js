import { views } from './vision-photos.js';

const initial = [
  ['새벽 출사', '해 뜨기 전, 물에 비친 산을 담자.', 'sunrise'],
  ['가방에 넣을 것', '카메라, 여분의 배터리, 장갑. 보온병에 따뜻한 차도 조금.'],
  ['리플렉션 아일랜드', '나무 계단을 내려오니 작은 선착장이 보였다. 어제는 구름에 가려 있던 산이 오늘은 물속에도 있다.', 'jetty'],
  ['촬영 메모', '나무 사이로 빛이 드는 시간에 한 번 더. 수면과 산이 반씩 보이게 렌즈를 조금만 낮춰 보자.'],
  ['다음 여행', '다음에는 산 반대편으로. 태즈먼산 아래 빙하 호수에 가 보고 싶다.', 'tasman']
];

// 메모와 편집 기록은 지금 열린 탭의 메모리에만 둔다.
export function notes(el, album) {
  const get = selector => el.querySelector(selector);
  const list = get('.note__items'), index = get('.note__index'), sidebar = get('.note__sidebar');
  const paper = get('.paper'), tools = get('.note__tools'), tasks = get('.note__tasks');
  const title = get('.note__title'), body = get('.note__body'), line = get('.note__line');
  const image = get('.note__image'), tool = name => get('[data-tool="' + name + '"]');
  let active, compact, collapsed = false, typing;

  function make(name = '', content = '', photo, checks = []) {
    return {
      title: name, body: content, line: '', photo, checks, large: false,
      button: document.createElement('button'), past: [], future: []
    };
  }
  const entries = initial.map(([name, text, photo]) => make(name, text, photo));
  entries[0].checks = [['배터리 충전하기', true], ['삼각대 챙기기', false], ['해 뜨기 전 출발', false]];

  function attach(entry, first = false) {
    const { button } = entry;
    button.type = 'button';
    button.append(document.createElement('strong'), document.createElement('span'), new Image());
    button.lastChild.alt = '';
    button.lastChild.draggable = false;
    button.addEventListener('click', () => {
      open(entry);
      if (compact) title.focus({ preventScroll: true });
    });
    if (first) list.prepend(button);
    else list.append(button);
    preview(entry);
  }

  function preview(entry) {
    const { button, title, body, photo } = entry;
    const thumb = button.lastChild;
    button.firstChild.textContent = title.trim() || '새 메모';
    button.children[1].textContent = body.trim() || entry.line || '추가 텍스트 없음';
    const view = views.find(view => view.name === photo);
    thumb.hidden = !view;
    if (view && thumb.getAttribute('src') !== view.thumb) thumb.src = view.thumb;
  }

  function showList(value) {
    sidebar.setAttribute('aria-expanded', value);
    index.hidden = !value;
    paper.hidden = tools.hidden = compact && value;
    el.classList.toggle('list-only', paper.hidden);
    fitText();
  }

  function fitText() {
    if (!body.clientWidth) return;
    const at = paper.scrollTop;
    body.style.height = '0px';
    body.style.height = body.scrollHeight + 'px';
    paper.scrollTop = at;
  }

  function controls() {
    tool('undo').disabled = !active.past.length;
    tool('redo').disabled = !active.future.length;
    tool('large').setAttribute('aria-pressed', active.large);
  }

  function snapshot() {
    const { title, body, line, photo, checks, large } = active;
    return { title, body, line, photo, checks: checks.map(pair => [...pair]), large };
  }

  function remember(input) {
    if (!input || input !== typing) {
      active.past.push(snapshot());
      if (active.past.length > 40) active.past.shift();
    }
    typing = input;
    active.future.length = 0;
    controls();
  }

  function restore(from, to) {
    if (!from.length) return;
    to.push(snapshot());
    Object.assign(active, from.pop());
    draw();
  }

  function row([text, done], i) {
    const check = document.createElement('input');
    check.type = 'checkbox';
    check.checked = done;
    const field = document.createElement('input');
    field.type = 'text';
    field.maxLength = 100;
    field.value = text;
    field.autocomplete = 'off';
    field.placeholder = '할 일';
    field.setAttribute('aria-label', '할 일 ' + (i + 1));
    check.setAttribute('aria-label', text || '할 일 ' + (i + 1));
    check.addEventListener('change', () => {
      remember();
      active.checks[i][1] = check.checked;
    });
    field.addEventListener('input', () => {
      remember(field);
      active.checks[i][0] = field.value;
      check.setAttribute('aria-label', field.value || '할 일 ' + (i + 1));
    });
    const item = document.createElement('div');
    item.append(check, field);
    tasks.append(item);
    return field;
  }

  function draw() {
    typing = null;
    title.value = active.title;
    body.value = active.body;
    line.value = active.line;
    paper.classList.toggle('large', active.large);
    const view = views.find(view => view.name === active.photo);
    image.hidden = !view;
    if (view) {
      image.src = view.thumb;
      image.alt = view.title;
    }
    tasks.replaceChildren();
    active.checks.forEach(row);
    preview(active);
    controls();
    fitText();
  }

  function open(entry) {
    active = entry;
    for (const item of entries) item.button.setAttribute('aria-pressed', entry === item);
    get('.note__index > span').textContent = '메모 ' + entries.length + '개';
    showList(!compact && !collapsed);
    draw();
    paper.scrollTop = 0;
  }

  for (const entry of entries) attach(entry);
  open(entries[0]);
  for (const [field, name] of [[title, 'title'], [body, 'body'], [line, 'line']]) {
    field.addEventListener('input', () => {
      remember(field);
      active[name] = field.value;
      if (field === body) fitText();
      preview(active);
    });
  }
  paper.addEventListener('focusout', () => { typing = null; });
  sidebar.addEventListener('click', () => {
    if (!compact) collapsed = !index.hidden;
    showList(index.hidden);
  });
  get('.note__new').addEventListener('click', () => {
    const entry = make();
    entries.unshift(entry);
    attach(entry, true);
    open(entry);
    list.scrollTop = 0;
    title.focus({ preventScroll: true });
  });

  tool('undo').addEventListener('click', () => restore(active.past, active.future));
  tool('redo').addEventListener('click', () => restore(active.future, active.past));
  tool('large').addEventListener('click', () => {
    remember();
    active.large = !active.large;
    draw();
  });
  tool('check').addEventListener('click', () => {
    remember();
    const item = ['', false];
    const field = row(item, active.checks.push(item) - 1);
    field.focus({ preventScroll: true });
    paper.scrollTop = paper.scrollHeight;
  });
  tool('photo').addEventListener('click', () => {
    remember();
    active.photo = active.photo === album.current.name ? null : album.current.name;
    draw();
    paper.scrollTop = Math.max(0, image.offsetTop - paper.clientHeight * .3);
  });
  new ResizeObserver(([entry]) => {
    if (!entry.contentRect.width) return;
    const small = entry.contentRect.width < 433;
    if (compact !== small) {
      compact = small;
      showList(!small && !collapsed);
    } else fitText();
  }).observe(el);
}
