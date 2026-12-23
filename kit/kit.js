/* =====================================================================
   Music Glass Kit — 컴포넌트
   Figma의 컴포넌트 세트처럼, 속성(attribute) 하나가 변형(variant) 하나에 대응합니다.

     <glass-tab-bar selected="home" state="regular"></glass-tab-bar>
     <glass-mini-player song="Usseewa" artist="Ado" art="kyougen" placement="expanded"></glass-mini-player>

   앱(kit/app.js)과 컴포넌트 시트(components.html)가 똑같은 이 요소들을 씁니다.
   glass-*  조작하는 층. 유리를 씁니다.
   music-*  내용 층. 유리를 쓰지 않습니다.
   ===================================================================== */
(function (global) {
  'use strict';

  const Kit = global.Kit;
  const LG = global.LiquidGlass;
  const icon = Kit.icon;
  const esc = (v) => String(v == null ? '' : v).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const mq = (q) => typeof matchMedia === 'function' && matchMedia(q).matches;
  const reduced = () => mq('(prefers-reduced-motion: reduce)');

  /* ---------- 재질 ----------
     애플뮤직 화면을 10배로 확대해 잰 값입니다.
     tone   배경 밝기 → 유리 밝기. 0에서 1까지를 고르게 나눈 값
     sharp  또렷한 상을 섞는 비율. [어두운 곳, 흰 곳]. 나머지는 넓게 흐린 상이 채웁니다 */
  const TONES = {
    light: { tone: [0.475, 0.53, 0.59, 0.64, 0.69, 0.78, 0.88, 0.95, 0.973], sharp: [0.55, 0.13], saturation: 1.3 },
    dark: { tone: [0, 0.272, 0.545, 0.82, 0.97], sharp: [0.13, 0.13], saturation: 1.05 },
  };
  /* refraction ÷ 2 = 맨 가장자리에서 밀리는 거리(pt), bezel = 굴절이 일어나는 테두리 폭(pt) */
  const SPEC = {
    bar: { refraction: 60, bezel: 16.5, blur: 0.7, wide: 18 },
    mini: { refraction: 54, bezel: 14.5, blur: 0.7, wide: 18 },
    button: { refraction: 44, bezel: 13, blur: 0.7, wide: 12 },
    card: { refraction: 48, bezel: 17, blur: 3, wide: 26, pill: false },
    lens: { refraction: 7, bezel: 10, blur: 0.25, clear: true },
  };
  Kit.TONES = TONES;
  Kit.SPEC = SPEC;

  const inMirror = (el) => !!el.closest('.lg-mirror');
  // 유리 뒤에 깔린 화면. 거울 방식(Safari·Firefox)에서 복제할 대상입니다
  const stageOf = (el) => el.closest('[data-glass-root]');
  const behindOf = (root) => (root ? (root.__behind ? root.__behind() : root.querySelector('[data-glass-behind]')) : null);

  /** .gk 요소에 굴절을 겁니다. 톤은 놓인 자리의 CSS 변수(--g-tone)를 따릅니다. */
  function glass(el) {
    if (!LG || !el || el.dataset.g === 'none' || inMirror(el)) return null;
    if (mq('(prefers-reduced-transparency: reduce)')) return null;
    const spec = SPEC[el.dataset.g || 'button'];
    const look = TONES[getComputedStyle(el).getPropertyValue('--g-tone').trim()] || TONES.light;
    const root = stageOf(el);
    const opts = { pill: spec.pill !== false, dispersion: 0, refraction: spec.refraction, bezel: spec.bezel, blur: spec.blur };
    // clear: 들어 올린 선택 표시처럼 색을 바꾸지 않고 비추기만 하는 유리
    Object.assign(opts, spec.clear ? { saturation: 1, tone: null, soft: null } : { saturation: look.saturation, tone: look.tone, soft: [spec.wide].concat(look.sharp) });
    if (!el.__glass) {
      const behind = el.closest('.mscreen') || behindOf(root);
      // __frame: 유리 층과 내용 층이 따로 떨어져 있을 때 둘을 함께 담은 틀 (kit/phone.js의 층 나누기)
      if (behind) Object.assign(opts, { mirror: behind, root: root.__frame || root, copy: !!root.__frame });
      // 렌즈는 바로 아래 아이콘을 비춰야 하므로 거울 방식으로는 만들지 않습니다
      if (el.dataset.g === 'lens' && !LG.supported) return null;
    }
    return LG.attach(el, opts);
  }
  const glassAll = (scope) => scope.querySelectorAll('.gk').forEach(glass);
  Kit.glass = glass;
  /** 바탕색이 바뀌었을 때 톤 곡선을 다시 고릅니다. */
  Kit.retone = (scope) => scope.querySelectorAll('.gk').forEach((g) => { if (g.__glass) glass(g); });
  /** 뒤 화면이 바뀌었을 때(탭 이동 · 화면 밀기) 거울 대상을 바꿉니다. */
  Kit.remirror = (root) => {
    const behind = behindOf(root);
    if (LG && behind) root.querySelectorAll('.gk').forEach((g) => { if (g.__glass && stageOf(g) === root && !g.closest('.mscreen')) g.__glass.setMirror(behind); });
  };

  /* ---------- 누르는 느낌 ---------- */
  function pressable(target, body = target) {
    body.classList.add('press');
    const up = () => body.classList.remove('is-down');
    target.addEventListener('pointerdown', (e) => { if (e.button <= 0) body.classList.add('is-down'); });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach((t) => target.addEventListener(t, up));
  }

  class Base extends HTMLElement {
    connectedCallback() {
      if (inMirror(this) || this._up) return;
      this._up = true;
      this.mount();
      if (this.update) this.update();
      glassAll(this);
    }
    attributeChangedCallback(name, old, now) {
      if (this._up && old !== now && this.update) this.update(name);
    }
    get(name, fallback = '') { return this.hasAttribute(name) ? this.getAttribute(name) : fallback; }
    emit(type, detail) { this.dispatchEvent(new CustomEvent(type, { bubbles: true, detail })); }
  }

  /* =====================================================================
     glass-tab-bar   selected = home | new | radio | library | search
                     state    = regular | minimized
     ===================================================================== */
  const TABS = [
    ['home', 'Home'],
    ['new', 'New'],
    ['radio', 'Radio'],
    ['library', 'Library'],
    ['search', 'Search'],
  ];
  Kit.TABS = TABS;

  class TabBar extends Base {
    static get observedAttributes() { return ['selected', 'state']; }
    mount() {
      const cells = (tag) => TABS.map(([id, label], i) => (tag === 'button'
        ? `<button class="tb__tab" type="button" role="tab" data-id="${id}" style="--i:${i}">${icon(id)}<span>${label}</span></button>`
        : `<div class="tb__tab" data-id="${id}" style="--i:${i}">${icon(id)}<span>${label}</span></div>`)).join('');
      this.innerHTML =
        '<span class="gk tb__body" data-g="bar"></span><span class="gk tb__split" data-g="bar"></span><span class="tb__cap"></span>' +
        `<div class="tb__row" role="tablist" aria-label="Tabs">${cells('button')}</div>` +
        `<div class="tb__row tb__row--on" aria-hidden="true">${cells('div')}</div>` +
        '<span class="tb__lens"><span class="gk" data-g="lens"></span></span>';
      this.tabs = Array.from(this.querySelectorAll('button.tb__tab'));
      this.tints = Array.from(this.querySelectorAll('div.tb__tab'));
      this.s = { x: 4, v: 0, to: 4 };
      this.bind();
      if (typeof ResizeObserver === 'function') new ResizeObserver(() => this.settle()).observe(this);
    }
    get index() { return Math.max(0, TABS.findIndex(([id]) => id === this.get('selected', 'home'))); }
    // 선택 표시의 왼쪽 자리: 처음과 끝 표시가 막대 안쪽 4pt에 맞게 고르게 나눕니다
    capAt(i) {
      const w = this.offsetWidth;
      const cw = w * 0.242;
      return 4 + (i * (w - 8 - cw)) / (TABS.length - 1);
    }
    update(name) {
      const i = this.index;
      const mini = this.get('state') === 'minimized';
      this.tabs.forEach((t, k) => {
        const on = k === i;
        t.classList.toggle('is-on', on);
        this.tints[k].classList.toggle('is-on', on);
        t.setAttribute('aria-selected', String(on));
        t.tabIndex = on || (mini && TABS[k][0] === 'search') ? 0 : -1;
      });
      if (name === 'state') {
        this.classList.add('is-morphing');
        clearTimeout(this._morph);
        this._morph = setTimeout(() => this.classList.remove('is-morphing'), 640);
      }
      if (!name || name === 'state') this.settle();
      else this.go(this.capAt(i));
    }
    settle() {
      if (!this.s) return;
      this.s.x = this.s.to = this.capAt(this.index);
      this.s.v = 0;
      this.classList.add('is-rest');
      this.paint();
    }
    paint() {
      const { x, v } = this.s;
      const w = this.offsetWidth * 0.242;
      // 빠를수록 옆으로 길어지고 위아래로 눌립니다
      const st = clamp(Math.abs(v) / 2600, 0, 0.32);
      const st2 = this.style;
      st2.setProperty('--x', x.toFixed(2) + 'px');
      st2.setProperty('--sx', (1 + st).toFixed(3));
      st2.setProperty('--sy', (1 - st * 0.42).toFixed(3));
      const grow = (w * st) / 2 + (this._held ? w * 0.05 : 0); // 들어 올린 렌즈는 10% 더 넓습니다
      st2.setProperty('--clip-l', (x - grow).toFixed(2) + 'px');
      st2.setProperty('--clip-r', (x + w + grow).toFixed(2) + 'px');
    }
    go(to) {
      this.s.to = to;
      this.classList.toggle('is-rest', !this._held && reduced());
      if (reduced()) { this.s.x = to; this.s.v = 0; this.paint(); return; }
      if (this._raf) return;
      let last = 0;
      const step = (now) => {
        const dt = last ? Math.min(0.032, (now - last) / 1000) : 1 / 60;
        last = now;
        const s = this.s;
        for (let k = 0; k < 4; k++) {
          const h = dt / 4;
          s.v += ((s.to - s.x) * 260 - s.v * 25) * h;
          s.x += s.v * h;
        }
        if (Math.abs(s.to - s.x) < 0.1 && Math.abs(s.v) < 4 && !this._held) {
          s.x = s.to;
          s.v = 0;
          this._raf = 0;
          this.classList.add('is-rest');
          this.paint();
          return;
        }
        this.paint();
        this._raf = requestAnimationFrame(step);
      };
      this._raf = requestAnimationFrame(step);
    }
    choose(i) {
      const id = TABS[clamp(i, 0, TABS.length - 1)][0];
      const same = id === this.get('selected', 'home');
      this.setAttribute('selected', id);
      if (same) this.go(this.capAt(this.index));
      this.emit('tab-select', { id, same });
    }
    bind() {
      let drag = null;
      // 3D로 기울거나 줄어든 화면에서도 맞도록, 요소 자신의 좌표로 바꿉니다
      const local = (e) => {
        const r = this.getBoundingClientRect();
        return ((e.clientX - r.left) * this.offsetWidth) / (r.width || 1);
      };
      const follow = (x) => {
        const cw = this.offsetWidth * 0.242;
        this.go(clamp(x - cw / 2, 0, this.offsetWidth - cw));
      };
      this.addEventListener('pointerdown', (e) => {
        if (e.button > 0 || this.get('state') === 'minimized') return;
        drag = { id: e.pointerId, x: local(e), moved: false };
        this._held = true;
        this.classList.add('is-lifted');
        try { this.setPointerCapture(e.pointerId); } catch (_) { /* 합성 이벤트 */ }
        follow(drag.x);
      });
      this.addEventListener('pointermove', (e) => {
        if (!drag || e.pointerId !== drag.id) return;
        const x = local(e);
        if (Math.abs(x - drag.x) > 4) drag.moved = true;
        follow(x);
      });
      const end = (e, cancel) => {
        if (!drag || e.pointerId !== drag.id) return;
        const x = local(e);
        drag = null;
        this._held = false;
        this.classList.remove('is-lifted');
        this._skipClick = true;
        setTimeout(() => { this._skipClick = false; }, 60);
        if (cancel) { this.go(this.capAt(this.index)); return; }
        const pitch = this.capAt(1) - this.capAt(0);
        this.choose(Math.round((x - this.capAt(0) - this.offsetWidth * 0.121) / pitch));
      };
      this.addEventListener('pointerup', (e) => end(e, false));
      this.addEventListener('pointercancel', (e) => end(e, true));
      this.addEventListener('click', (e) => {
        const t = e.target.closest('button.tb__tab');
        if (!t || this._skipClick) return;
        const i = this.tabs.indexOf(t);
        if (this.get('state') === 'minimized') {
          if (i === this.index) { this.emit('tab-expand'); return; }
        }
        this.choose(i);
      });
      this.addEventListener('keydown', (e) => {
        const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
        if (!d && e.key !== 'Home' && e.key !== 'End') return;
        e.preventDefault();
        const n = e.key === 'Home' ? 0 : e.key === 'End' ? TABS.length - 1 : (this.index + d + TABS.length) % TABS.length;
        this.choose(n);
        this.tabs[n].focus();
      });
    }
  }

  /* =====================================================================
     glass-mini-player   song, artist, art, playing, placement = expanded | inline
     ===================================================================== */
  class MiniPlayer extends Base {
    static get observedAttributes() { return ['song', 'artist', 'art', 'playing', 'placement']; }
    mount() {
      this.innerHTML =
        '<span class="gk" data-g="mini"></span>' +
        '<button class="mp__open" type="button" aria-label="Open Now Playing"><img class="mp__art" alt="" width="30" height="30"><span class="mp__text"><b class="clamp1"></b><i class="clamp1"></i></span></button>' +
        `<button class="mp__btn mp__btn--play press" type="button">${icon('play')}</button>` +
        `<button class="mp__btn mp__btn--next press" type="button" aria-label="Next">${icon('next')}</button>`;
      const [open, play, next] = this.querySelectorAll('button');
      open.addEventListener('click', () => this.emit('player-open'));
      play.addEventListener('click', () => this.emit('player-toggle'));
      next.addEventListener('click', () => this.emit('player-next'));
      pressable(play);
      pressable(next);
    }
    update() {
      const playing = this.hasAttribute('playing');
      const q = (s) => this.querySelector(s);
      const src = Kit.cover(this.get('art', 'kyougen'), true);
      if (q('.mp__art').getAttribute('src') !== src) q('.mp__art').src = src;
      q('.mp__text b').textContent = this.get('song', 'Not Playing');
      q('.mp__text i').textContent = this.get('artist');
      const play = q('.mp__btn--play');
      if (this._icon !== playing) {
        this._icon = playing;
        play.innerHTML = icon(playing ? 'pause' : 'play');
        play.setAttribute('aria-label', playing ? 'Pause' : 'Play');
      }
    }
  }

  /* =====================================================================
     glass-button         icon, label
     glass-button-group   icons = "아이콘:라벨, 아이콘:라벨"
     glass-avatar         src
     ===================================================================== */
  class GlassButton extends Base {
    static get observedAttributes() { return ['icon', 'label']; }
    mount() {
      this.innerHTML = '<span class="gk" data-g="button"></span><button type="button"></button>';
      this.classList.add('press');
      pressable(this);
    }
    update() {
      const b = this.querySelector('button');
      b.innerHTML = icon(this.get('icon', 'more'));
      b.setAttribute('aria-label', this.get('label', this.get('icon', 'More')));
    }
  }
  class GlassGroup extends Base {
    static get observedAttributes() { return ['icons']; }
    mount() { pressable(this); }
    update() {
      const items = this.get('icons', 'person-add:Add People, share:Share').split(',').map((s) => s.trim().split(':'));
      this.innerHTML = '<span class="gk" data-g="button"></span>' + items.map(([i, l]) => `<button type="button" data-act="${esc(i)}" aria-label="${esc(l || i)}">${icon(i)}</button>`).join('');
      glassAll(this);
    }
  }
  class GlassAvatar extends Base {
    static get observedAttributes() { return ['src']; }
    mount() {
      this.innerHTML = '<span class="gk" data-g="none"></span><img alt="" width="40" height="40"><button type="button" aria-label="Account"></button>';
      pressable(this);
    }
    update() { this.querySelector('img').src = this.get('src', Kit.img('avatar.jpg')); }
  }

  /* =====================================================================
     glass-menu   items = JSON  [{ icon, label, id, quick?, rule? }]
     ===================================================================== */
  class GlassMenu extends Base {
    static get observedAttributes() { return ['items']; }
    mount() {}
    update() {
      let items = [];
      try { items = JSON.parse(this.get('items', '[]')); } catch (e) { /* 잘못 적은 속성 */ }
      const quick = items.filter((i) => i.quick);
      const rest = items.filter((i) => !i.quick);
      this.innerHTML = '<span class="gk gk--card" data-g="card"></span><div class="gm__list" role="menu">' +
        (quick.length ? `<div class="gm__quick">${quick.map((i) => `<button type="button" role="menuitem" data-id="${esc(i.id)}">${icon(i.icon)}${esc(i.label)}</button>`).join('')}</div><div class="gm__rule"></div>` : '') +
        rest.map((i) => (i.rule ? '<div class="gm__rule"></div>' : `<button class="gm__item" type="button" role="menuitem" data-id="${esc(i.id)}">${icon(i.icon)}<span>${esc(i.label)}</span></button>`)).join('') + '</div>';
      if (!this.hasAttribute('morphing')) glassAll(this);
    }
  }

  /* =====================================================================
     내용 층
     ===================================================================== */
  function define(tag, attrs, html, after) {
    customElements.define(tag, class extends Base {
      static get observedAttributes() { return attrs; }
      mount() {}
      update() {
        const a = {};
        attrs.forEach((k) => { a[k] = esc(this.get(k)); });
        this.innerHTML = html(a, this);
        if (after) after(this, a);
      }
    });
  }
  const img = (src, cls = '', lazy = true) => `<img class="${cls}" src="${src}" alt=""${lazy ? ' loading="lazy"' : ''} decoding="async" draggable="false">`;

  define('music-section', ['name', 'link'], (a, el) => (el.hasAttribute('link')
    ? `<h2 style="margin:0"><button class="ms__title" type="button">${a.name}${icon('chevron')}</button></h2>`
    : `<h2 class="ms__title">${a.name}</h2>`));

  const canDictate = !!(global.SpeechRecognition || global.webkitSpeechRecognition);
  define('music-search-field', ['placeholder', 'value'], (a) =>
    `${icon('search')}<input type="search" placeholder="${a.placeholder || 'Artists, Songs &amp; More'}" value="${a.value}" aria-label="Search" autocomplete="off" autocapitalize="none" spellcheck="false" enterkeyhint="search"><button type="button" aria-label="Dictate" data-act="mic"${canDictate ? '' : ' hidden'}>${icon('mic')}</button><button type="button" aria-label="Clear" data-act="clear">${icon('close')}</button>`);

  // tint를 주면 네모난 표지가 아래로 갈수록 그 색에 스며듭니다
  define('music-top-pick', ['img', 'kicker', 'name', 'sub', 'tint'], (a) =>
    `<button type="button"${a.tint ? ` class="is-cover" style="--tint:${a.tint}"` : ''}>${img(Kit.pic(a.img || 'station', 'picks'), '', false)}<span class="txt"><i class="clamp1">${a.kicker}</i><b class="clamp1">${a.name}</b><i class="clamp1">${a.sub}</i></span></button>`);

  define('music-cell', ['art', 'name', 'sub'], (a) =>
    `<button type="button">${img(Kit.cover(a.art || 'kyougen'), 'art')}<span class="txt"><span class="clamp1">${a.name}</span><i class="clamp1">${a.sub}</i></span></button>`);

  define('music-feature', ['kicker', 'name', 'sub', 'img', 'caption'], (a) =>
    `<button type="button"><span class="top"><span class="eyebrow-k clamp1">${a.kicker}</span><span class="clamp1">${a.name}</span><i class="clamp1">${a.sub}</i></span><span class="pic">${img(Kit.pic(a.img || 'roar', 'features'))}<span class="clamp2">${a.caption}</span></span></button>`);

  define('music-live', ['img', 'name'], (a) => `<button type="button">${img(Kit.pic(a.img || 'all', 'radio'))}<span class="clamp1">${a.name}</span></button>`);

  define('music-hero', ['img', 'time', 'name', 'text', 'panel'], (a, el) => {
    if (a.panel) el.style.setProperty('--panel', a.panel);
    return `<button type="button">${img(Kit.pic(a.img || 'all', 'radio'))}<span class="txt"><small>${a.time}</small><b class="clamp1">${a.name}</b><span class="clamp2">${a.text}</span></span></button>`;
  });

  const dots = `<button class="dots" type="button" aria-label="More" data-act="menu">${icon('more')}</button>`;

  define('music-episode', ['art', 'kicker', 'name', 'text'], (a) =>
    `<button type="button" aria-label="${a.name}">${img(Kit.cover(a.art || 'kyougen'), 'art')}<span class="txt"><span class="eyebrow-k clamp1">${a.kicker}</span><b class="clamp2">${a.name}</b><span class="clamp2">${a.text}</span></span></button>${dots}`);

  define('music-song', ['art', 'name', 'artist', 'mark'], (a, el) =>
    `<button type="button">${img(Kit.cover(a.art || 'kyougen', true), 'art')}<span class="eq" aria-hidden="true"><span><i></i><i></i><i></i><i></i></span></span><span class="txt"><b class="clamp1">${a.name}</b><span class="clamp1">${a.artist}</span></span></button>${el.hasAttribute('mark') ? `<span class="mark">${icon('download').replace('class="ic ', 'style="width:18px;height:18px" class="ic ')}</span>` : ''}${dots}`);

  define('music-tile', ['art', 'name', 'color'], (a, el) => {
    el.style.setProperty('--tile', a.color || '#f40f3c');
    return `<button type="button">${img(Kit.pic(a.art || 'kyougen', 'tiles'))}<span>${a.name}</span></button>`;
  });

  define('music-actions', ['playing', 'saved', 'shuffled'], (a, el) => {
    const on = el.hasAttribute('playing');
    return `<button class="round press" type="button" data-act="shuffle" aria-label="Shuffle" aria-pressed="${el.hasAttribute('shuffled')}">${icon('shuffle')}</button>` +
      `<button class="wide press" type="button" data-act="play">${icon(on ? 'pause' : 'play')}${on ? 'Pause' : 'Play'}</button>` +
      `<button class="round press" type="button" data-act="save" aria-label="${el.hasAttribute('saved') ? 'In Library' : 'Add to Library'}">${icon(el.hasAttribute('saved') ? 'check' : 'plus')}</button>`;
  }, (el) => el.querySelectorAll('button').forEach((b) => pressable(b)));

  customElements.define('glass-tab-bar', TabBar);
  customElements.define('glass-mini-player', MiniPlayer);
  customElements.define('glass-button', GlassButton);
  customElements.define('glass-button-group', GlassGroup);
  customElements.define('glass-avatar', GlassAvatar);
  customElements.define('glass-menu', GlassMenu);

  Kit.util = { esc, clamp, reduced, pressable, mq };
})(window);
