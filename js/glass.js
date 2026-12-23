/*!
 * glass.js — 리퀴드 글래스 굴절 엔진
 *
 * 1. 요소의 크기·모서리 반경·베젤 폭으로 변위 맵(displacement map)을 캔버스에 그립니다.
 *    R 채널 = 가로 변위, G 채널 = 세로 변위, 128 = 움직이지 않음.
 * 2. 그 맵을 SVG <feImage>로 불러오고 <feDisplacementMap>으로 배경 픽셀을 밀어냅니다.
 * 3. backdrop-filter: url(#필터) 로 요소 뒤의 화면에 필터를 겁니다.
 *
 * SVG 필터를 backdrop-filter에 쓰는 기능은 Chromium 계열 브라우저에서만 동작합니다.
 * Safari(아이패드·아이폰의 모든 브라우저 포함)와 Firefox에서는 '거울' 방식을 씁니다.
 * 유리 뒤에 있는 요소(mirror 옵션)를 복제해 유리 안에 같은 위치로 깔고,
 * 그 복제본에 일반 filter: url(#필터)를 겁니다. 거울 대상이 없는 유리는 blur() 대체 스타일로 보입니다.
 *
 * pill 옵션을 켜면 양 끝이 반원인 알약 모양 전용 맵을 씁니다. 왼쪽 끝·가운데·오른쪽 끝 세 조각을 따로 그려 두고
 * 너비와 높이가 바뀌면 조각의 자리만 옮기므로, 탭 막대가 줄어드는 동안에도 맵을 다시 만들지 않습니다.
 *
 * ripple 옵션을 켜면 누른 자리에서 물결이 번집니다. 동심원 물결을 그린 두 번째 변위 맵을
 * 누른 점에 놓고, 크기를 키우면서 세기를 줄여 배경을 출렁이게 합니다.
 */
(function (global) {
  'use strict';

  const NS = 'http://www.w3.org/2000/svg';
  const DEFAULTS = { refraction: 60, bezel: 22, blur: 1.5, dispersion: 0.25, saturation: 1.6, active: true };
  const MAX_MAP_SIDE = 640;
  const mapCache = new Map();
  let defs = null;
  let uid = 0;

  // 주소에 ?lg=mirror 를 붙이면 Chromium에서도 거울 방식을 시험해 볼 수 있습니다
  const forceMirror = /[?&]lg=mirror\b/.test(location.search);

  const supported = !forceMirror && (() => {
    try {
      const brands = navigator.userAgentData && navigator.userAgentData.brands;
      if (!brands || !brands.some((b) => /Chrom|Edge|Opera|Brave/i.test(b.brand))) return false;
      return CSS.supports('backdrop-filter', 'url(#lg)');
    } catch (e) {
      return false;
    }
  })();

  const canMirror = (() => {
    try { return CSS.supports('filter', 'url(#lg)'); } catch (e) { return false; }
  })();
  const mirrorSupported = !supported && canMirror;

  const reducedMotion = () =>
    (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches) ||
    document.documentElement.classList.contains('reduce-motion') ||
    (document.body && document.body.classList.contains('reduce-motion'));

  function ensureDefs() {
    if (defs) return defs;
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('width', '0');
    svg.setAttribute('height', '0');
    svg.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden;pointer-events:none';
    defs = document.createElementNS(NS, 'defs');
    svg.appendChild(defs);
    document.body.prepend(svg);
    return defs;
  }

  /**
   * 둥근 사각형의 가장자리에서 안쪽으로 들어온 깊이에 따라 변위 크기를 정합니다.
   * 단면이 원호인 볼록한 테두리를 가정하므로 가장자리에서 가장 크게 꺾이고,
   * 베젤 폭보다 안쪽(평평한 가운데)은 전혀 움직이지 않습니다.
   * 변위 방향은 가장 가까운 가장자리의 안쪽(-법선)입니다.
   */
  function drawMap(w, h, radius, bezel) {
    const k = Math.min(1, MAX_MAP_SIDE / Math.max(w, h));
    const mw = Math.max(2, Math.round(w * k));
    const mh = Math.max(2, Math.round(h * k));
    const canvas = document.createElement('canvas');
    canvas.width = mw;
    canvas.height = mh;
    const ctx = canvas.getContext('2d');
    const img = ctx.createImageData(mw, mh);
    const data = img.data;
    const hw = w / 2;
    const hh = h / 2;
    const r = Math.max(0, Math.min(radius, hw, hh));
    const b = Math.max(1, bezel);

    for (let j = 0; j < mh; j++) {
      const py = ((j + 0.5) / mh) * h - hh;
      for (let i = 0; i < mw; i++) {
        const px = ((i + 0.5) / mw) * w - hw;
        const qx = Math.abs(px) - (hw - r);
        const qy = Math.abs(py) - (hh - r);
        let dist;
        let nx = 0;
        let ny = 0;
        if (qx > 0 && qy > 0) {
          const l = Math.hypot(qx, qy);
          dist = l - r;
          nx = (Math.sign(px) * qx) / l;
          ny = (Math.sign(py) * qy) / l;
        } else if (qx > qy) {
          dist = qx - r;
          nx = Math.sign(px);
        } else {
          dist = qy - r;
          ny = Math.sign(py);
        }
        const t = Math.max(0, Math.min(1, 1 + dist / b));
        const m = 1 - Math.sqrt(1 - t * t);
        const o = (j * mw + i) * 4;
        data[o] = 128 - nx * m * 127;
        data[o + 1] = 128 - ny * m * 127;
        data[o + 2] = 128;
        data[o + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    return canvas.toDataURL('image/png');
  }

  function getMap(w, h, r, bezel) {
    const key = w + 'x' + h + '|' + r.toFixed(1) + '|' + bezel.toFixed(1);
    let url = mapCache.get(key);
    if (!url) {
      url = drawMap(w, h, r, bezel);
      mapCache.set(key, url);
      if (mapCache.size > 48) mapCache.delete(mapCache.keys().next().value);
    }
    return url;
  }

  /* ---------- 알약 모양 맵 ----------
     지름이 PILL인 원을 한 번 그려 반으로 가르면 양 끝, 가운데 한 줄을 늘이면 몸통이 됩니다.
     ratio = 베젤 폭 ÷ 반지름. 높이가 달라도 비율이 같으면 같은 그림을 다시 씁니다. */
  const PILL = 256;
  const pillCache = new Map();
  function pillMaps(ratio) {
    const key = ratio.toFixed(2);
    let maps = pillCache.get(key);
    if (maps) return maps;
    const r = PILL / 2;
    const b = Math.max(1, r * +key);
    const paint = (w, fx) => {
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = PILL;
      const ctx = canvas.getContext('2d');
      const img = ctx.createImageData(w, PILL);
      const d = img.data;
      for (let j = 0; j < PILL; j++) {
        const py = j + 0.5 - r;
        for (let i = 0; i < w; i++) {
          const px = fx(i);
          const l = Math.hypot(px, py) || 1;
          const t = Math.max(0, Math.min(1, 1 + (l - r) / b));
          const m = 1 - Math.sqrt(1 - t * t);
          const o = (j * w + i) * 4;
          d[o] = 128 - (px / l) * m * 127;
          d[o + 1] = 128 - (py / l) * m * 127;
          d[o + 2] = 128;
          d[o + 3] = 255;
        }
      }
      ctx.putImageData(img, 0, 0);
      return canvas.toDataURL('image/png');
    };
    maps = { left: paint(r, (i) => i + 0.5 - r), mid: paint(4, () => 0), right: paint(r, (i) => i + 0.5) };
    pillCache.set(key, maps);
    return maps;
  }
  // 세 조각의 자리. 가운데 조각은 1px씩 겹쳐 이음매가 보이지 않게 합니다
  function pillSlices(w, h) {
    const cap = Math.min(w, h) / 2;
    return { left: [0, cap], mid: [cap - 1, Math.max(2, w - cap * 2 + 2)], right: [w - cap, cap] };
  }

  // el이 root 안에서 놓인 자리(px). 변형(transform)은 빼고 배치만 봅니다
  function placeIn(el, root) {
    let x = 0;
    let y = 0;
    for (let n = el; n && n !== root; n = n.offsetParent) {
      x += n.offsetLeft + (n === el ? 0 : n.clientLeft);
      y += n.offsetTop + (n === el ? 0 : n.clientTop);
    }
    return [x, y];
  }

  function readRadius(el, w, h) {
    const first = getComputedStyle(el).borderTopLeftRadius.split(' ')[0];
    let r = parseFloat(first) || 0;
    if (first.endsWith('%')) r = (Math.min(w, h) * r) / 100;
    return Math.min(r, w / 2, h / 2);
  }

  const CHANNELS = [
    ['r', -1, '1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0'],
    ['g', 0, '0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0'],
    ['b', 1, '0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0'],
  ];

  /* ---------- 파동 맵 ----------
     가운데에서 바깥으로 퍼지는 물결의 높이 H(ρ)를 정하고, 그 기울기만큼 픽셀을 바깥·안쪽으로 밉니다.
     ρ=1(바깥 가장자리)이 물결의 앞머리이고, 안쪽 고리일수록 먼저 생긴 물결이라 약합니다. */
  const RIPPLE_SIDE = 256;
  let rippleURL = '';
  const smooth = (a, b, x) => {
    const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
    return t * t * (3 - 2 * t);
  };
  function rippleMap() {
    if (rippleURL) return rippleURL;
    const height = (p) => (p <= 0 || p >= 1 ? 0 : Math.sin(2 * Math.PI * 2.6 * (1 - p)) * Math.pow(p, 2.2) * (1 - smooth(0.78, 1, p)));
    const N = 512;
    const slope = new Float32Array(N + 1);
    let max = 0;
    for (let i = 0; i <= N; i++) {
      const p = i / N;
      slope[i] = (height(p + 1 / N) - height(p - 1 / N)) * N / 2;
      max = Math.max(max, Math.abs(slope[i]));
    }
    const n = RIPPLE_SIDE;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = n;
    const ctx = canvas.getContext('2d');
    const img = ctx.createImageData(n, n);
    const d = img.data;
    for (let j = 0; j < n; j++) {
      const y = ((j + 0.5) / n) * 2 - 1;
      for (let i = 0; i < n; i++) {
        const x = ((i + 0.5) / n) * 2 - 1;
        const p = Math.hypot(x, y);
        const s = p > 0 && p < 1 ? slope[Math.round(p * N)] / max : 0;
        const o = (j * n + i) * 4;
        d[o] = 128 + (p ? (x / p) * s : 0) * 127;
        d[o + 1] = 128 + (p ? (y / p) * s : 0) * 127;
        d[o + 2] = 128;
        d[o + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    rippleURL = canvas.toDataURL('image/png');
    return rippleURL;
  }
  // 거울 속 그림을 계산하는 배율. 필터는 픽셀 수만큼 시간이 들고 WebKit은 대부분을 CPU로 계산합니다.
  // 유리 속 그림은 굴절시키기 전에 이미 blur만큼 흐리므로 1pt에 1.5픽셀, 거의 흐리지 않는 유리(blur 0.6 미만)도
  // 2픽셀이면 3배 화면에서 차이를 알아보기 어렵습니다. 렌즈를 이 배율로 줄여 그린 뒤 원래 크기로 늘립니다
  const lensScale = (o) => Math.min(1, Math.max(0.5, (o.blur < 0.6 ? 2 : 1.5) / (global.devicePixelRatio || 1)));
  const shrink = (o, k) => (k === 1 ? o : Object.assign({}, o, {
    refraction: o.refraction * k,
    blur: +(o.blur * k).toFixed(3),
    soft: o.soft && [o.soft[0] * k, o.soft[1], o.soft[2]],
  }));
  const rippleSlots = (o) => (o.ripple ? Math.max(1, Math.min(4, (o.ripple && o.ripple.slots) || 3)) : 0);

  /** 필터 안에 들어갈 프리미티브 목록. pretty=true면 사람이 읽기 좋게 줄을 나눕니다. */
  function primitives(o, w, h, href, pretty) {
    const S = +o.refraction.toFixed(1);
    const nl = pretty ? '\n  ' : '';
    const out = [];
    // 파동: 회색(128)을 깔고 그 위에 물결 맵을 얹어, 물결 밖은 움직이지 않게 합니다.
    // 쉬는 칸은 만들어만 두고 사슬에 잇지 않습니다. 이어지지 않은 단계는 브라우저가 계산하지 않습니다 (잇는 일은 linkRipples)
    const slots = rippleSlots(o);
    if (slots) {
      out.push('<feFlood flood-color="#808080" flood-opacity="1" result="rpn"/>');
      for (let i = 0; i < slots; i++) {
        out.push(`<feImage href="${rippleMap()}" x="0" y="0" width="1" height="1" preserveAspectRatio="none" result="rpi${i}"/>`);
        out.push(`<feMerge result="rpm${i}"><feMergeNode in="rpn"/><feMergeNode in="rpi${i}"/></feMerge>`);
        out.push(`<feDisplacementMap in="SourceGraphic" in2="rpm${i}" scale="0" xChannelSelector="R" yChannelSelector="G" result="rp${i}"/>`);
      }
    }
    out.push(`<feGaussianBlur in="SourceGraphic" stdDeviation="${o.blur}" edgeMode="duplicate" result="blur"/>`);
    // 굴절 없이 물결만 퍼지는 유리(수면 같은 것)는 렌즈 맵이 필요 없습니다
    const flat = slots > 0 && S <= 0 && !o.pill;
    if (flat && !o.soft && !o.tone && o.saturation === 1) return (pretty ? '  ' : '') + out.join(nl);
    if (flat) {
      /* 흐린 상을 그대로 씁니다 */
    } else if (o.pill) {
      const at = pillSlices(w, h);
      out.push('<feFlood flood-color="#808080" flood-opacity="1" result="flat"/>');
      for (const k of ['mid', 'left', 'right']) {
        out.push(`<feImage href="${typeof href === 'string' ? href : href[k]}" x="${at[k][0]}" y="0" width="${at[k][1]}" height="${h}" preserveAspectRatio="none" result="${k}"/>`);
      }
      out.push('<feMerge result="map"><feMergeNode in="flat"/><feMergeNode in="mid"/><feMergeNode in="left"/><feMergeNode in="right"/></feMerge>');
    } else {
      out.push(`<feImage href="${href}" x="0" y="0" width="${w}" height="${h}" preserveAspectRatio="none" result="map"/>`);
    }
    if (flat) {
      /* 밀어낼 것이 없습니다 */
    } else if (o.dispersion > 0 && S > 0) {
      const spread = o.dispersion * 0.18;
      for (const [n, dir, matrix] of CHANNELS) {
        const scale = (S * (1 + dir * spread)).toFixed(1);
        out.push(`<feDisplacementMap in="blur" in2="map" scale="${scale}" xChannelSelector="R" yChannelSelector="G" result="d${n}"/>`);
        out.push(`<feColorMatrix in="d${n}" type="matrix" values="${matrix}" result="c${n}"/>`);
      }
      out.push('<feBlend in="cr" in2="cg" mode="screen" result="rg"/>');
      out.push('<feBlend in="rg" in2="cb" mode="screen" result="refract"/>');
    } else {
      out.push(`<feDisplacementMap in="blur" in2="map" scale="${S}" xChannelSelector="R" yChannelSelector="G" result="refract"/>`);
    }
    // 번짐: 또렷한 상과 넓게 흐린 상을 섞습니다. soft = [흐림 반경, 어두운 곳에서 또렷한 상의 비율, 흰 곳에서의 비율]
    // 흰 화면 위의 검은 글자는 옅어지고, 색이 있는 곳에서는 무늬가 살아 있습니다.
    // 흐린 상은 가장자리에서 투명해지므로 불투명도를 1로 되돌려 색만 남깁니다
    let mixed = flat ? 'blur' : 'refract';
    if (o.soft) {
      const [radius, dark, light] = o.soft;
      const k = (v) => +v.toFixed(3);
      out.push(`<feGaussianBlur in="${mixed}" stdDeviation="${radius}" result="wide"/>`);
      out.push('<feComponentTransfer in="wide" result="soft"><feFuncA type="linear" slope="0" intercept="1"/></feComponentTransfer>');
      out.push(`<feComposite in="${mixed}" in2="soft" operator="arithmetic" k1="${k(light - dark)}" k2="${k(dark)}" k3="${k(1 - light)}" k4="0" result="mixed"/>`);
      mixed = 'mixed';
    }
    // 톤 곡선: 뒤가 어둡든 밝든 유리 위의 글자가 읽히도록 밝기 범위를 좁힙니다 (채널별 표, 0→1을 고르게 나눈 값).
    // 채도는 그다음에 올립니다. 흰 바탕은 그대로 두고 색만 진해집니다
    if (o.tone) {
      out.push(`<feComponentTransfer in="${mixed}" result="toned">` + ['R', 'G', 'B'].map((c) => `<feFunc${c} type="table" tableValues="${o.tone.join(' ')}"/>`).join('') + '</feComponentTransfer>');
      mixed = 'toned';
    }
    out.push(`<feColorMatrix in="${mixed}" type="saturate" values="${o.saturation}"/>`);
    return (pretty ? '  ' : '') + out.join(nl);
  }

  // 짜임이 같으면 값만 옮겨 적습니다. feImage를 새로 만들면 맵을 다시 읽는 동안 유리가 깜빡일 수 있습니다.
  // <template> 안에서는 그림을 불러오지 않으므로 견줘 보는 데에는 비용이 들지 않습니다
  function write(filter, markup) {
    const draft = document.createElement('template');
    draft.innerHTML = '<svg>' + markup + '</svg>';
    const now = Array.from(filter.querySelectorAll('*'));
    const next = Array.from(draft.content.firstChild.querySelectorAll('*'));
    const name = (n) => n.localName + '#' + n.getAttribute('result');
    if (now.length !== next.length || now.some((n, i) => name(n) !== name(next[i]))) {
      filter.innerHTML = markup;
      return;
    }
    now.forEach((n, i) => {
      for (const { name: key, value } of Array.from(next[i].attributes)) if (n.getAttribute(key) !== value) n.setAttribute(key, value);
    });
  }

  // 맵 그림을 다 읽은 뒤에 일을 이어 갑니다. WebKit은 feImage의 그림을 읽는 동안 필터 전체를 건너뛰므로,
  // 먼저 갈아 끼우면 크기나 베젤이 바뀔 때마다 유리가 깜빡입니다. 그림을 붙들고 있어야 feImage가 읽어 둔 것을 바로 씁니다
  const loaded = new Map();
  function whenLoaded(url, done) {
    let img = loaded.get(url);
    loaded.delete(url);
    if (!img) {
      img = new Image();
      img.src = url;
    }
    loaded.set(url, img);
    if (loaded.size > 12) loaded.delete(loaded.keys().next().value);
    if (img.complete) { done(); return; }
    img.addEventListener('load', done, { once: true });
    img.addEventListener('error', done, { once: true });
  }

  /* ---------- 거울 방식 (Safari · Firefox) ---------- */
  const mirrors = new Set();
  let mirrorRaf = 0;

  // 매 프레임 화면에 보이는 거울만 위치·스크롤을 맞춥니다 (이동, CSS 애니메이션, 스크롤을 모두 따라감)
  function mirrorLoop() {
    mirrorRaf = 0;
    let any = false;
    for (const g of mirrors) {
      if (!g._mirrorVisible) continue;
      any = true;
      g.syncMirror();
    }
    if (any) mirrorRaf = requestAnimationFrame(mirrorLoop);
  }
  function kickMirrors() {
    if (!mirrorRaf) mirrorRaf = requestAnimationFrame(mirrorLoop);
  }
  const mirrorIO = typeof IntersectionObserver === 'function'
    ? new IntersectionObserver((entries) => {
        for (const en of entries) {
          const g = en.target.__glass;
          if (g) g._mirrorVisible = en.isIntersecting;
        }
        kickMirrors();
      }, { rootMargin: '100px' })
    : null;

  // el이 root 안에서 몇 번째 자식을 따라 내려가는지 기록해 복제본에서 같은 요소를 찾습니다
  function pathFrom(root, el) {
    if (!root.contains(el)) return null; // 거울 대상 밖에 있는 유리: 복제본에서 지울 자기 자신이 없습니다
    const path = [];
    for (let n = el; n && n !== root; n = n.parentElement) {
      path.unshift(Array.prototype.indexOf.call(n.parentElement.children, n));
    }
    return path;
  }
  // 거울 틀의 기본 배치. :where()라서 페이지에 같은 이름의 규칙이 있으면 그쪽을 따릅니다.
  // WebKit 때문에 두 가지를 지킵니다.
  //  · 필터 안의 좌표(feImage의 x·y)를 요소가 아니라 합성 레이어의 왼쪽 위에서 잽니다. 거울마다 레이어를 하나씩 줍니다.
  //  · 복제본 안에 따로 합성되는 것(넘기는 칸, backdrop-filter, will-change, 움직이는 요소)이 있으면 필터를 건너뜁니다.
  //    복제본은 비추기만 하므로 모두 끕니다. overflow: hidden이어도 scrollTop은 그대로 옮길 수 있습니다.
  function mirrorStyle() {
    if (document.getElementById('lg-style')) return;
    const css = document.createElement('style');
    css.id = 'lg-style';
    css.textContent = ':where(.lg-mirror-on){position:relative;isolation:isolate}'
      + ':where(.lg-mirror){position:absolute;inset:0;z-index:-2;border-radius:inherit;overflow:hidden;pointer-events:none;will-change:transform}'
      + ':where(.lg-mirror[hidden]){display:none}'
      + ':where(.lg-mirror__lens){position:absolute;inset:0}'
      + '.lg-mirror__src,.lg-mirror__src *,.lg-mirror__src ::before,.lg-mirror__src ::after{will-change:auto!important;animation:none!important;transition:none!important;-webkit-backdrop-filter:none!important;backdrop-filter:none!important}';
    document.head.prepend(css);
  }
  // 거울 대상 안에서 넘길 수 있는 칸의 차례 번호. 한 화면을 여러 유리가 함께 비추므로 잠깐 기억해 둡니다.
  // 스크립트로만 넘기는 칸(overflow: hidden)은 스타일로 알 수 없으니 data-scroll을 붙여 둡니다
  const scrollCache = new WeakMap();
  function scrollersIn(src, nodes) {
    const now = performance.now();
    const old = scrollCache.get(src);
    if (old && old.size === nodes.length && now - old.at < 120) return old.list;
    const list = [];
    nodes.forEach((n, i) => {
      if (n.closest('.lg-mirror')) return;
      if (n.hasAttribute('data-scroll')) { list.push(i); return; }
      const s = getComputedStyle(n);
      if (/auto|scroll/.test(s.overflowX + s.overflowY)) list.push(i);
    });
    scrollCache.set(src, { at: now, size: nodes.length, list });
    return list;
  }
  // 거울 대상에 배경색이 없으면 그 밑에서 비치는 색을 찾습니다.
  // 비워 둔 채로 흐리면 빈 곳은 빠지고 그림의 색만 모여, 유리가 옆 그림 색으로 물듭니다
  function backing(el) {
    const clear = (c) => !c || c === 'transparent' || /,\s*0\)$/.test(c);
    if (!clear(getComputedStyle(el).backgroundColor)) return '';
    for (let n = el.parentElement; n; n = n.parentElement) {
      const c = getComputedStyle(n).backgroundColor;
      if (!clear(c)) return c;
    }
    return '#fff';
  }
  function follow(root, path) {
    if (!path) return null;
    let n = root;
    for (const i of path) n = n && n.children[i];
    return n;
  }

  const ro = typeof ResizeObserver === 'function'
    ? new ResizeObserver((entries) => {
        for (const entry of entries) if (entry.target.__glass) entry.target.__glass.schedule();
      })
    : null;

  class Glass {
    constructor(el, opts) {
      this.el = el;
      this.opts = Object.assign({}, DEFAULTS, opts);
      // copy: Chromium에서도 거울 방식을 씁니다. 뒤 화면과 다른 층으로 떨어져 있어 backdrop-filter가 닿지 않는 유리에 필요합니다
      this.mirrorSource = (mirrorSupported || (this.opts.copy && canMirror)) && this.opts.mirror ? this.opts.mirror : null;
      this.root = this.opts.root || null; // 지정하면 화면 좌표 대신 root 안의 배치로 자리를 맞춥니다 (3D로 기울어진 화면용)
      ['mirror', 'root', 'copy'].forEach((k) => delete this.opts[k]);
      this.id = 'lg-' + ++uid;
      this.mapURL = '';
      this.size = { w: 0, h: 0, r: 0, bezel: 0 };
      this._raf = 0;
      this.k = 1; // 거울 속 그림의 배율
      this._turn = 0; // 필터를 고쳐 적은 차례
      this._shown = 0;
      this._ripples = [];
      this._active = [];
      this._rippleRaf = 0;

      const f = document.createElementNS(NS, 'filter');
      f.setAttribute('id', this.id);
      f.setAttribute('x', '0');
      f.setAttribute('y', '0');
      f.setAttribute('width', '100%');
      f.setAttribute('height', '100%');
      f.setAttribute('color-interpolation-filters', 'sRGB');
      ensureDefs().appendChild(f);
      this.filter = f;

      el.__glass = this;
      if (this.mirrorSource) this.buildMirror();
      this.render();
      this.apply();
      if (ro) ro.observe(el);
      if (this.opts.ripple) this.bindRipple();
    }

    set(next) {
      if (next && ('mirror' in next || 'root' in next)) { next = Object.assign({}, next); ['mirror', 'root', 'copy'].forEach((k) => delete next[k]); }
      Object.assign(this.opts, next);
      this.render();
      this.apply();
      if (this.opts.ripple) this.bindRipple();
      return this;
    }

    setActive(on) {
      this.opts.active = !!on;
      this.apply();
      return this;
    }

    get mode() {
      // 굴절이 0인 유리(투명한 수면 같은 것)도 물결이 퍼지는 동안에는 필터를 겁니다
      if (!this.opts.active || (this.opts.refraction <= 0 && !this._ripples.some(Boolean))) return 'none';
      if (this.mirrorSource) return 'mirror';
      return supported ? 'backdrop' : 'none';
    }

    get refracting() {
      return this.mode !== 'none';
    }

    apply() {
      const mode = this.mode;
      this.el.style.backdropFilter = mode === 'backdrop' ? `url(#${this.id})` : '';
      this.el.classList.toggle('lg-refract', mode !== 'none');
      this.el.classList.toggle('lg-mirror-on', mode === 'mirror');
      if (this.mirrorWrap) {
        this.mirrorWrap.hidden = mode !== 'mirror';
        if (mode === 'mirror') this.syncMirror();
      }
    }

    // WebKit은 필터 안의 값이 바뀌어도 한 번 만든 필터를 계속 씁니다.
    // 필터의 이름을 바꾸고 그 이름으로 다시 가리키면 바뀐 값으로 새로 만듭니다
    refresh() {
      if (!this.mirrorLens || supported) return;
      this.filter.id = this.id + ((this._flip = !this._flip) ? 'b' : '');
      this.mirrorLens.style.filter = `url(#${this.filter.id})`;
    }

    // 렌즈의 배율을 정하고 틀을 맞춥니다. 크기는 %라서 유리가 늘고 줄 때 저절로 따라갑니다
    fitLens() {
      const k = this.mirrorLens && mirrorSupported ? lensScale(this.opts) : 1;
      if (k === this.k) return k;
      this.k = k;
      this._pillKey = '';
      this._mirrorPos = '';
      if (this.mirrorLens) {
        Object.assign(this.mirrorLens.style, k === 1
          ? { right: '', bottom: '', width: '', height: '', transform: '', transformOrigin: '' }
          : { right: 'auto', bottom: 'auto', width: k * 100 + '%', height: k * 100 + '%', transform: `scale(${1 / k})`, transformOrigin: '0 0' });
      }
      return k;
    }

    buildMirror() {
      // 바깥 span이 둥근 모서리로 자르고, 안쪽 span에 필터를 겁니다.
      // 같은 요소에 걸면 모서리 밖 픽셀이 굴절되어 들어와 네모난 가장자리가 생깁니다.
      mirrorStyle();
      const wrap = document.createElement('span');
      wrap.className = 'lg-mirror';
      wrap.setAttribute('aria-hidden', 'true');
      const lens = document.createElement('span');
      lens.className = 'lg-mirror__lens';
      lens.style.filter = `url(#${this.id})`;
      wrap.appendChild(lens);
      this.el.prepend(wrap);
      this.mirrorWrap = wrap;
      this.mirrorLens = lens;
      this.fitLens();
      this.reclone();

      this.watchMirror();
      mirrors.add(this);
      if (mirrorIO) mirrorIO.observe(this.el);
      else this._mirrorVisible = true;
      kickMirrors();
    }

    /** 유리 뒤의 화면이 통째로 바뀌었을 때(탭 이동 등) 거울 대상을 갈아 끼웁니다. */
    setMirror(source) {
      if (!this.mirrorSource || !source || source === this.mirrorSource) return this;
      this.mirrorSource = source;
      if (this._mo) this._mo.disconnect();
      this.reclone();
      this.watchMirror();
      kickMirrors();
      return this;
    }

    watchMirror() {
      // 뒤쪽 내용이 바뀌면(배경 교체, 사진 추가 등) 복제본을 다시 만듭니다
      let t = 0;
      this._mo = new MutationObserver((list) => {
        const relevant = list.some((m) => {
          const n = m.target.nodeType === 1 ? m.target : m.target.parentElement;
          if (m.attributeName === 'class' && n.classList.contains('press')) return false; // 누르는 동안의 크기 변화
          return n && !this.el.contains(n) && !n.closest('.lg-mirror, .lg-ripples');
        });
        if (!relevant) return;
        clearTimeout(t);
        t = setTimeout(() => this.reclone(), 60);
      });
      this._mo.observe(this.mirrorSource, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['class', 'style', 'src', 'hidden', 'playing'] });
    }

    reclone() {
      const src = this.mirrorSource;
      const clone = src.cloneNode(true);
      // 넘길 수 있는 칸끼리 짝을 지어 둡니다. 덜어내기 전이라 두 나무의 차례가 똑같습니다
      const every = (n) => [n].concat(Array.from(n.querySelectorAll('*')));
      const from = every(src);
      const to = every(clone);
      this._scrollers = scrollersIn(src, from).map((i) => [from[i], to[i]]);
      for (const [, n] of this._scrollers) n.style.setProperty('overflow', 'hidden', 'important');
      const self = follow(clone, pathFrom(src, this.el));
      if (self) self.remove();
      clone.querySelectorAll('.lg-mirror, .lg-ripples').forEach((n) => n.remove());
      clone.removeAttribute('id');
      clone.querySelectorAll('[id]').forEach((n) => n.removeAttribute('id'));
      clone.querySelectorAll('img[loading]').forEach((n) => { n.removeAttribute('loading'); n.decoding = 'sync'; }); // 다시 복제할 때 깜빡이지 않게
      clone.setAttribute('inert', '');
      clone.classList.add('lg-mirror__src');
      Object.assign(clone.style, {
        position: 'absolute',
        left: '0px',
        top: '0px',
        margin: '0px',
        width: src.offsetWidth + 'px',
        height: src.offsetHeight + 'px',
        transform: 'none',
        transformOrigin: '0 0',
        pointerEvents: 'none',
      });
      const under = backing(src);
      if (under) clone.style.backgroundColor = under;
      this.mirrorLens.replaceChildren(clone);
      this.mirrorClone = clone;
      this._mirrorPos = '';
      this.syncMirror();
    }

    // 유리의 '변형 전' 위치를 중심점으로 구해, 복제본을 원본과 정확히 겹치도록 옮깁니다
    syncMirror() {
      if (!this.mirrorClone || this.mirrorWrap.hidden) return;
      const src = this.mirrorSource;
      const el = this.el;
      let dx;
      let dy;
      if (this.root) {
        const [ax, ay] = placeIn(src, this.root);
        const [bx, by] = placeIn(el, this.root);
        dx = ax - bx;
        dy = ay - by;
      } else {
        const sr = src.getBoundingClientRect();
        const er = el.getBoundingClientRect();
        if (!er.width) return;
        const kx = er.width / el.offsetWidth || 1;
        const ky = er.height / el.offsetHeight || 1;
        const ex = er.left + er.width / 2 - (el.offsetWidth * kx) / 2;
        const ey = er.top + er.height / 2 - (el.offsetHeight * ky) / 2;
        dx = (sr.left - ex) / kx;
        dy = (sr.top - ey) / ky;
      }
      const pos = dx.toFixed(1) + ',' + dy.toFixed(1);
      if (pos !== this._mirrorPos) {
        this._mirrorPos = pos;
        this.mirrorClone.style.transform = (this.k === 1 ? '' : `scale(${this.k}) `) + `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px)`;
      }
      if (src.offsetWidth + 'px' !== this.mirrorClone.style.width) {
        this.mirrorClone.style.width = src.offsetWidth + 'px';
        this.mirrorClone.style.height = src.offsetHeight + 'px';
      }
      for (const [from, to] of this._scrollers) {
        if (to.scrollTop !== from.scrollTop) to.scrollTop = from.scrollTop;
        if (to.scrollLeft !== from.scrollLeft) to.scrollLeft = from.scrollLeft;
      }
    }

    schedule() {
      if (this._raf) return;
      this._raf = requestAnimationFrame(() => {
        this._raf = 0;
        this.render();
      });
    }

    /* ---------- 파동 ---------- */
    bindRipple() {
      if (this._rippleBound) return;
      this._rippleBound = true;
      const el = this.el;
      el.addEventListener('pointerdown', (e) => {
        if (!this.opts.ripple || e.button > 0) return;
        const r = el.getBoundingClientRect();
        if (!r.width || !r.height) return;
        this.ripple((e.clientX - r.left) * (el.offsetWidth / r.width), (e.clientY - r.top) * (el.offsetHeight / r.height));
      });
      // 키보드(Enter·Space)로 누르면 가운데에서 퍼집니다
      el.addEventListener('click', (e) => {
        if (this.opts.ripple && e.detail === 0) this.ripple();
      });
    }

    /** (x, y)는 요소 왼쪽 위 기준 px. 비우면 가운데. */
    ripple(x, y, o) {
      if (reducedMotion()) return this;
      const cfg = Object.assign({ strength: 1, bounce: true, ring: true }, typeof this.opts.ripple === 'object' ? this.opts.ripple : null, o);
      const el = this.el;
      const w = el.offsetWidth;
      const h = el.offsetHeight;
      if (!w || !h) return this;
      if (x == null || y == null) { x = w / 2; y = h / 2; }
      const far = Math.max(Math.hypot(x, y), Math.hypot(w - x, y), Math.hypot(x, h - y), Math.hypot(w - x, h - y));
      const rp = {
        x, y,
        reach: far + 28,
        dur: cfg.duration || Math.min(1800, Math.max(760, 560 + far * 1.5)),
        amp: 46 * cfg.strength,
        t0: performance.now(),
        slot: -1,
        ring: null,
      };
      const slots = rippleSlots(this.opts);
      if (slots) {
        // 빈 칸을 쓰고, 다 찼으면 가장 오래된 물결의 칸을 넘겨받습니다
        let slot = -1;
        for (let i = 0; i < slots; i++) if (!this._ripples[i]) { slot = i; break; }
        if (slot < 0) {
          slot = 0;
          for (let i = 1; i < slots; i++) if (this._ripples[i].t0 < this._ripples[slot].t0) slot = i;
          this._ripples[slot].slot = -1;
        }
        rp.slot = slot;
        this._ripples[slot] = rp;
      }
      if (cfg.ring) rp.ring = this.rippleRing();
      this._active.push(rp);
      if (cfg.bounce && el.animate) {
        el.animate([{ scale: '1' }, { scale: '1.035' }, { scale: '0.992' }, { scale: '1' }], { duration: 620, easing: 'cubic-bezier(.3, .7, .4, 1)' });
      }
      this.apply();
      if (!this._rippleRaf) this._rippleRaf = requestAnimationFrame((t) => this.rippleStep(t));
      return this;
    }

    rippleRing() {
      if (!this._rippleBox || this._rippleBox.parentNode !== this.el) {
        const box = document.createElement('span');
        box.className = 'lg-ripples';
        box.setAttribute('aria-hidden', 'true');
        box.style.cssText = 'position:absolute;inset:0;z-index:-1;border-radius:inherit;overflow:hidden;pointer-events:none';
        this.el.appendChild(box);
        this._rippleBox = box;
      }
      const ring = document.createElement('i');
      ring.style.cssText = 'position:absolute;left:0;top:0;width:0;height:0;border-radius:50%;opacity:0;box-shadow:inset 0 0 0 1.25px rgb(255 255 255 / .8)';
      this._rippleBox.appendChild(ring);
      return ring;
    }

    rippleStep(now) {
      this._rippleRaf = 0;
      this.drawRipples(now);
      this._active = this._active.filter((rp) => !rp.done);
      if (this._active.length) this._rippleRaf = requestAnimationFrame((t) => this.rippleStep(t));
      else this.apply();
    }

    // 퍼지는 물결만 차례로 잇습니다. 쉬는 칸은 사슬에서 빠져 있어 아무 비용도 들지 않습니다
    linkRipples() {
      const link = (name, src) => {
        const n = this.filter.querySelector(`[result="${name}"]`);
        if (n && n.getAttribute('in') !== src) n.setAttribute('in', src);
      };
      let src = 'SourceGraphic';
      this._ripples.forEach((rp, i) => {
        if (!rp) return;
        link('rp' + i, src);
        src = 'rp' + i;
      });
      link('blur', src);
    }

    drawRipples(now) {
      for (const rp of this._active) {
        // 프레임 시각이 누른 시각보다 살짝 이를 수 있어 0 아래로 내려가지 않게 막습니다
        const t = Math.max(0, Math.min(1, (now - rp.t0) / rp.dur));
        const R = 4 + (rp.reach - 4) * (1 - Math.pow(1 - t, 1.7));
        if (rp.slot >= 0) {
          const k = this.k;
          const img = this.filter.querySelector(`[result="rpi${rp.slot}"]`);
          const disp = this.filter.querySelector(`[result="rp${rp.slot}"]`);
          if (img && disp) {
            const on = t < 1;
            // 쉬는 자리도 유리 안쪽이어야 합니다. 유리 밖에 두면 WebKit이 필터 전체를 건너뜁니다
            img.setAttribute('x', on ? ((rp.x - R) * k).toFixed(1) : '0');
            img.setAttribute('y', on ? ((rp.y - R) * k).toFixed(1) : '0');
            img.setAttribute('width', on ? (2 * R * k).toFixed(1) : '1');
            img.setAttribute('height', on ? (2 * R * k).toFixed(1) : '1');
            disp.setAttribute('scale', on ? (k * rp.amp * Math.pow(1 - t, 1.25) * Math.min(1, t * 12)).toFixed(2) : '0');
          }
        }
        if (rp.ring) {
          // 하이라이트 고리는 가장 높은 물마루(맵의 바깥쪽 80% 지점)를 따라갑니다
          const r = R * 0.8;
          const s = rp.ring.style;
          s.left = (rp.x - r).toFixed(1) + 'px';
          s.top = (rp.y - r).toFixed(1) + 'px';
          s.width = s.height = (2 * r).toFixed(1) + 'px';
          s.opacity = (0.5 * (1 - t) * Math.min(1, t * 10)).toFixed(3);
        }
        if (t >= 1) {
          rp.done = true;
          if (rp.ring) rp.ring.remove();
          if (rp.slot >= 0 && this._ripples[rp.slot] === rp) this._ripples[rp.slot] = null;
        }
      }
      this.linkRipples();
      this.refresh();
    }

    render() {
      const el = this.el;
      const w = Math.round(el.offsetWidth);
      const h = Math.round(el.offsetHeight);
      if (!w || !h) return;
      const k = this.fitLens();
      if (this.opts.pill) { this.renderPill(w, h, k); return; }
      const r = readRadius(el, w, h);
      const bezel = Math.min(this.opts.bezel, Math.min(w, h) / 2);
      this.size = { w, h, r, bezel };
      this.mapURL = getMap(w, h, r, bezel);
      this.swap(this.mapURL, primitives(shrink(this.opts, k), w * k, h * k, this.mapURL, false));
    }

    // 맵이 준비되는 대로 필터를 고쳐 적습니다. 처음 한 번은 보여 줄 것이 없으니 기다리지 않습니다
    swap(url, markup, after) {
      const turn = ++this._turn;
      const run = () => {
        if (turn < this._shown) return; // 더 나중 것이 먼저 준비되었으면 그쪽을 둡니다
        this._shown = turn;
        write(this.filter, markup);
        if (after) after();
        // 퍼지던 물결이 있으면 이어서 그립니다
        if (this._active.length) this.drawRipples(performance.now());
        else this.refresh();
      };
      if (supported || !this._shown) run();
      else whenLoaded(url, run);
    }

    renderPill(w, h, k) {
      const { bezel, refraction, blur, dispersion, saturation } = this.opts;
      // 비율은 처음 크기에서 정해 두고, 크기가 변해도 바꾸지 않습니다
      if (!this._pillRatio || this._pillBezel !== bezel) {
        this._pillBezel = bezel;
        this._pillRatio = Math.min(1, bezel / (h / 2));
      }
      this.size = { w, h, r: h / 2, bezel: (this._pillRatio * h) / 2 };
      const key = [this._pillRatio.toFixed(2), refraction, blur, dispersion, saturation, this.opts.tone, this.opts.soft].join('|');
      const maps = pillMaps(this._pillRatio);
      this.mapURL = maps.left;
      const place = () => {
        const at = pillSlices(this.size.w * this.k, this.size.h * this.k);
        for (const [part, n] of this._slices) {
          n.setAttribute('x', at[part][0]);
          n.setAttribute('width', at[part][1]);
          n.setAttribute('height', this.size.h * this.k);
        }
      };
      if (key !== this._pillKey) {
        this._pillKey = key;
        this.swap(maps.left, primitives(shrink(this.opts, k), w * k, h * k, maps, false), () => {
          this._slices = ['left', 'mid', 'right'].map((part) => [part, this.filter.querySelector(`[result="${part}"]`)]);
          place(); // 기다리는 동안 크기가 바뀌었을 수 있습니다
        });
        return;
      }
      place();
      this.refresh();
    }

    /** 지금 적용된 필터를 사람이 읽을 수 있는 SVG 코드로 돌려줍니다 (맵 데이터는 줄여서 표시). */
    source() {
      const { w, h } = this.size;
      const kb = Math.max(1, Math.round((this.mapURL.length * 0.75) / 1024));
      const href = `data:image/png;base64,… (${kb}KB)`;
      return (
        `<filter id="liquid-glass" x="0" y="0" width="100%" height="100%"\n        color-interpolation-filters="sRGB">\n` +
        primitives(this.opts, w, h, href, true) +
        '\n</filter>'
      );
    }

    destroy() {
      if (this._rippleRaf) cancelAnimationFrame(this._rippleRaf);
      if (this._rippleBox) this._rippleBox.remove();
      if (ro) ro.unobserve(this.el);
      if (this._mo) this._mo.disconnect();
      if (mirrorIO) mirrorIO.unobserve(this.el);
      mirrors.delete(this);
      if (this.mirrorWrap) this.mirrorWrap.remove();
      this.el.style.backdropFilter = '';
      this.el.classList.remove('lg-refract', 'lg-mirror-on');
      this.filter.remove();
      delete this.el.__glass;
    }
  }

  global.LiquidGlass = {
    supported,
    mirrorSupported,
    DEFAULTS,
    drawMap,
    // 끌어서 옮긴 직후처럼 즉시 맞춰야 할 때 부릅니다 (거울 방식에서만 의미가 있음)
    sync(el) {
      if (el && el.__glass && el.__glass.mirrorClone) el.__glass.syncMirror();
    },
    attach(el, opts) {
      if (!el) return null;
      return el.__glass ? el.__glass.set(opts || {}) : new Glass(el, opts);
    },
    // 누른 자리에서 물결을 일으킵니다. attach 할 때 ripple 옵션을 주면 누를 때마다 저절로 일어납니다.
    ripple(el, x, y, opts) {
      return el && el.__glass ? el.__glass.ripple(x, y, opts) : null;
    },
  };
})(window);
