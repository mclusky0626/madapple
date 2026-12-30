// 매서슨 호수의 사진 한 장을 골라 창과 몰입 환경에 함께 쓴다.
export const views = [
  ['lookout', '전망대에서 내려다본 매서슨 호수', '2024년 10월 14일'],
  ['jetty', '리플렉션 아일랜드 선착장', '2024년 10월 14일'],
  ['mist', '햇살이 스며드는 물안개', '2024년 10월 14일'],
  ['lake', '매서슨 호수에 비친 새벽 산봉우리', '2017년 6월 2일'],
  ['sunrise', '해가 뜨며 피어오르는 물안개', '2024년 10월 14일'],
  ['shore', '아오라키가 보이는 매서슨 호숫가', '2024년 10월 14일'],
  ['tasman', '물가의 숲 너머로 보이는 태즈먼산', '2014년 10월 10일']
].map(([name, title, date]) => ({
  name, title, date, src: 'assets/vision/' + name + '.webp',
  thumb: 'assets/vision/' + name + '-thumb.webp'
}));

export function photos(el, change, enlarge) {
  const get = selector => el.querySelector(selector);
  const image = get('#photo'), strip = get('.gallery__strip');
  const viewer = get('.gallery__viewer'), canvas = get('.gallery__canvas');
  const library = get('.library'), grid = get('.library__grid'), filter = get('.library__filter');
  const opener = get('.library-open'), more = get('.details-toggle'), details = get('#details');
  const favorite = get('.favorite'), message = get('.gallery__message');
  const favorites = new Set();
  let current = views.find(view => view.name === 'lake'), request = 0, filtered = false;

  function describe() {
    get('.gallery__caption span').textContent = current.date;
    get('#details strong').textContent = current.title;
    get('#details span').textContent = current.date + ' · ' + (current.name === 'lake' ? 'Jingwei Ke' : 'Pseudopanax');
    favorite.setAttribute('aria-pressed', favorites.has(current));
    for (const button of strip.children) {
      button.setAttribute('aria-pressed', button.dataset.name === current.name);
    }
  }

  function showDetails(open) {
    more.setAttribute('aria-expanded', open);
    details.hidden = !open;
  }

  function filterLibrary(value) {
    filtered = value;
    filter.firstElementChild.setAttribute('aria-pressed', !value);
    filter.lastElementChild.setAttribute('aria-pressed', value);
    const count = value ? favorites.size : views.length;
    grid.classList.toggle('filtered', count < views.length);
    grid.style.setProperty('--columns', count <= 2 ? count || 1 : Math.ceil(count / 2));
    grid.style.setProperty('--rows', count <= 2 ? 1 : 2);
    let first = true;
    [...grid.children].forEach((button, i) => {
      button.hidden = value && !favorites.has(views[i]);
      button.classList.toggle('portrait', first && (count === 3 || count === 5) && !button.hidden);
      if (!button.hidden) first = false;
    });
    get('.library p').hidden = !value || favorites.size !== 0;
  }

  function collection(open) {
    showDetails(false);
    viewer.hidden = strip.hidden = open;
    library.hidden = filter.hidden = !open;
    el.classList.toggle('browsing', open);
    if (open) filterLibrary(filtered);
  }

  function controls(show) {
    showDetails(false);
    el.classList.toggle('clean', !show);
    canvas.setAttribute('aria-label', show ? '사진 도구 가리기' : '사진 도구 보기');
    get('.gallery__actions').inert = strip.inert = !show;
  }

  async function select(view) {
    const id = ++request;
    message.textContent = '';
    showDetails(false);
    if (current !== view) {
      const original = new Image();
      original.src = view.src;
      el.setAttribute('aria-busy', 'true');
      try {
        await original.decode();
      } catch {
        if (request !== id) return;
        message.textContent = '사진을 불러오지 못했습니다.';
        return false;
      } finally {
        if (request === id) el.removeAttribute('aria-busy');
      }
      // 빠르게 넘길 때 늦게 도착한 원본이 지금 선택한 사진을 덮지 않도록 한다.
      if (request !== id) return;
      current = view;
      image.src = original.src;
      image.alt = view.title;
      change(original);
      describe();
    } else el.removeAttribute('aria-busy');
    const back = library.contains(document.activeElement);
    collection(false);
    controls(true);
    if (back) opener.focus({ preventScroll: true });
    return true;
  }

  for (const view of views) {
    const button = document.createElement('button');
    button.type = 'button';
    button.setAttribute('aria-label', view.title);
    button.dataset.name = view.name;
    const thumb = new Image();
    thumb.alt = '';
    thumb.draggable = false;
    thumb.src = view.thumb;
    button.append(thumb);
    const tile = button.cloneNode(true);
    grid.append(tile);
    strip.append(button);
    for (const item of [button, tile]) item.addEventListener('click', () => select(view));
  }
  describe();
  opener.addEventListener('click', () => {
    collection(true);
    get('.library-back').focus({ preventScroll: true });
  });
  get('.library-back').addEventListener('click', () => {
    collection(false);
    opener.focus({ preventScroll: true });
  });
  filter.firstElementChild.addEventListener('click', () => filterLibrary(false));
  filter.lastElementChild.addEventListener('click', () => filterLibrary(true));
  favorite.addEventListener('click', () => {
    if (favorites.has(current)) favorites.delete(current);
    else favorites.add(current);
    describe();
  });
  more.addEventListener('click', () => showDetails(details.hidden));
  canvas.addEventListener('click', () => controls(el.classList.contains('clean')));
  get('.panorama').addEventListener('click', enlarge);
  document.addEventListener('pointerdown', e => {
    if (!details.hidden && !e.target.closest('#details, .details-toggle')) showDetails(false);
  });
  el.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      if (!details.hidden) {
        showDetails(false);
        more.focus({ preventScroll: true });
      } else if (!library.hidden) get('.library-back').click();
      else if (el.classList.contains('clean')) controls(true);
      else return;
      e.stopPropagation();
    }
    if (!e.target.closest('.gallery__strip, .gallery__canvas')) return;
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    e.preventDefault();
    const index = e.target === canvas ? views.indexOf(current) : [...strip.children].indexOf(e.target);
    const next = (index + (e.key === 'ArrowRight' ? 1 : -1) + views.length) % views.length;
    if (e.target !== canvas) strip.children[next].focus({ preventScroll: true });
    select(views[next]);
  });
  return {
    select,
    browse(open) {
      controls(true);
      collection(open);
      if (open) get('.library-back').focus({ preventScroll: true });
    },
    get current() { return current; }
  };
}
