// Cápsula de cristal de los menús: marca lo elegido, sigue al mouse o al dedo y vuelve a su lugar.
// Son dos capas: `under`, el vidrio detrás del texto, y `over`, el brillo y la refracción por encima.
{
  const BOX = '.seg,nav', ITEM = ':scope>button,:scope>a', ON = '[aria-pressed=true],[aria-current]';
  const all = new Map(); // contenedor -> estado
  const svgNS = 'http://www.w3.org/2000/svg';
  const defs = document.createElementNS(svgNS, 'svg');
  defs.setAttribute('width', 0); defs.setAttribute('height', 0); defs.setAttribute('aria-hidden', 'true'); defs.style.position = 'absolute';
  document.body.append(defs);
  const refracts = CSS.supports('backdrop-filter', 'url(#x)') && !!window.chrome;
  let count = 0;

  // Mapa de desplazamiento: neutro en el centro y curvo en el borde, como una lente. Solo refracta en movimiento: quieta, el texto se lee tal cual.
  function lens(g, w, h) {
    if (!refracts || (g.lw === w && g.lh === h)) return;
    g.lw = w; g.lh = h; g.bend = 0; g.over.style.backdropFilter = '';
    const r = Math.min(h / 2, g.round), b = Math.min(9, h / 4);
    const map = '<svg xmlns="' + svgNS + '" width="' + w + '" height="' + h + '"><defs><linearGradient id="x" x1="1" x2="0"><stop stop-color="#000"/><stop offset="1" stop-color="#f00"/></linearGradient><linearGradient id="y" x1="0" x2="0" y1="1" y2="0"><stop stop-color="#000"/><stop offset="1" stop-color="#00f"/></linearGradient></defs>' +
      '<rect width="100%" height="100%"/><rect width="100%" height="100%" fill="url(#x)"/><rect width="100%" height="100%" fill="url(#y)" style="mix-blend-mode:screen"/>' +
      '<rect x="' + b + '" y="' + b + '" width="' + (w - 2 * b) + '" height="' + (h - 2 * b) + '" rx="' + Math.max(2, r - b) + '" fill="#808080" style="filter:blur(' + b / 2 + 'px)"/></svg>';
    g.filter.innerHTML = '<feImage href="data:image/svg+xml,' + encodeURIComponent(map) + '" x="0" y="0" width="' + w + '" height="' + h + '" preserveAspectRatio="none" result="m"/><feDisplacementMap in="SourceGraphic" in2="m" scale="0" xChannelSelector="R" yChannelSelector="B"/>';
  }
  function make(box) {
    const g = { box, under: document.createElement('i'), over: document.createElement('i'), x: 0, w: 0, vx: 0, vw: 0, placed: false, px: null, press: 0, run: false, last: 0, round: box.matches('nav') ? 26 : 12 };
    g.under.className = 'g-under'; g.over.className = 'g-over';
    for (const e of [g.under, g.over]) e.setAttribute('aria-hidden', 'true');
    if (refracts) {
      g.filter = document.createElementNS(svgNS, 'filter');
      g.filter.id = 'lens' + ++count;
      for (const [k, v] of [['x', 0], ['y', 0], ['width', '100%'], ['height', '100%'], ['color-interpolation-filters', 'sRGB']]) g.filter.setAttribute(k, v);
      defs.append(g.filter);
    }
    all.set(box, g);
    return g;
  }
  const items = g => [...g.box.querySelectorAll(ITEM)].filter(b => b.id !== 'add' && !b.hidden && b.offsetWidth);
  const at = (g, x) => items(g).find(b => x >= b.offsetLeft && x <= b.offsetLeft + b.offsetWidth);

  function aim(g) {
    // el menú puede redibujarse u ocultarse con el puntero encima
    if (!g.box.offsetWidth) return null;
    const ok = b => b?.isConnected && b.offsetWidth ? b : null;
    const it = g.px === null ? ok(g.sel) : at(g, g.px) || ok(g.near) || ok(g.sel);
    if (!it) return null;
    g.near = g.px === null ? null : it;
    const c = it.offsetLeft + it.offsetWidth / 2, w = it.offsetWidth;
    if (g.px === null) return { x: c, w, y: it.offsetTop, h: it.offsetHeight };
    // sigue al puntero con un leve imán hacia el centro de cada opción, sin salirse del menú
    const l = items(g), lo = l[0].offsetLeft + w / 2, hi = l.at(-1).offsetLeft + l.at(-1).offsetWidth - w / 2;
    return { x: Math.max(Math.min(lo, c), Math.min(Math.max(hi, c), c + (g.px - c) * .6)), w, y: it.offsetTop, h: it.offsetHeight };
  }
  function paint(g, t) {
    const fast = Math.min(.16, Math.abs(g.vx) / 9000), sx = 1 + fast + g.press * .05, sy = 1 - fast * .8 + g.press * .07;
    for (const e of [g.under, g.over]) {
      e.style.width = g.w.toFixed(1) + 'px'; e.style.height = t.h + 'px';
      e.style.transform = 'translate(' + (g.x - g.w / 2).toFixed(2) + 'px,' + t.y + 'px) scale(' + sx.toFixed(4) + ',' + sy.toFixed(4) + ')';
    }
    if (refracts) {
      const bend = Math.round(Math.min(18, Math.abs(g.vx) / 45));
      if (bend !== g.bend) { g.bend = bend; g.filter.lastChild?.setAttribute('scale', -bend); g.over.style.backdropFilter = bend ? 'url(#' + g.filter.id + ')' : ''; }
    }
    g.over.style.setProperty('--gx', (g.px === null ? 30 : Math.max(0, Math.min(100, (g.px - g.x + g.w / 2) / g.w * 100))).toFixed(1) + '%');
    for (const b of items(g)) b.classList.toggle('near', b === (g.near || g.sel));
  }
  function tick(g, now) {
    const t = g.box.isConnected && aim(g);
    if (!t) { g.run = false; return; }
    const dt = Math.min(.032, (now - g.last) / 1000 || .016); g.last = now;
    for (let i = 0; i < 2; i++) {
      const d = dt / 2;
      g.vx += ((t.x - g.x) * 420 - g.vx * 32) * d; g.x += g.vx * d;
      g.vw += ((t.w - g.w) * 420 - g.vw * 36) * d; g.w += g.vw * d;
    }
    g.press += ((g.down ? 1 : 0) - g.press) * .25;
    const rest = Math.abs(t.x - g.x) < .1 && Math.abs(g.vx) < 2 && Math.abs(t.w - g.w) < .1 && Math.abs(g.vw) < 2 && Math.abs((g.down ? 1 : 0) - g.press) < .01;
    if (rest) { g.x = t.x; g.w = t.w; g.vx = g.vw = 0; g.press = g.down ? 1 : 0; }
    paint(g, t);
    if (rest) g.run = false; else requestAnimationFrame(n => tick(g, n));
  }
  const wake = g => { if (!g.run) { g.run = true; g.last = 0; requestAnimationFrame(n => tick(g, n)); } };

  // Pone la cápsula donde corresponde; la primera vez, sin recorrido.
  function sync(box) {
    const g = all.get(box) || make(box);
    if (!box.offsetWidth) { g.placed = false; return; }
    if (g.under.parentNode !== box) box.append(g.under, g.over);
    g.sel = items(g).find(b => b.matches(ON));
    box.classList.add('g');
    box.classList.toggle('none', !g.sel && g.px === null);
    const t = aim(g);
    if (!t) { g.placed = false; return; }
    lens(g, Math.round(t.w), Math.round(t.h));
    if (!g.placed || motion.still.matches) { g.placed = true; g.x = t.x; g.w = t.w; g.vx = g.vw = 0; paint(g, t); }
    else wake(g);
  }
  const syncAll = () => { for (const b of all.keys()) if (!b.isConnected) { all.get(b).filter?.remove(); all.delete(b); } document.querySelectorAll(BOX).forEach(sync); };
  new MutationObserver(l => { if (l.some(m => m.type !== 'childList' || [...m.addedNodes].some(n => n.nodeType === 1 && !/^g-/.test(n.className)))) syncAll(); })
    .observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['aria-pressed', 'aria-current', 'hidden', 'open'] });
  const resnap = () => { for (const g of all.values()) g.placed = false; syncAll(); };
  addEventListener('resize', resnap); document.fonts?.ready.then(resnap); document.fonts?.addEventListener?.('loadingdone', resnap);

  /* ---------- mouse y dedo ---------- */
  let hot = null, from = null;
  const leave = () => { if (!hot) return; const g = hot; hot = null; from = null; g.px = null; g.near = null; g.down = false; if (!g.sel) g.box.classList.add('none'); wake(g); };
  const inside = (g, e) => e.clientX - g.box.getBoundingClientRect().left - g.box.clientLeft;
  const follow = e => {
    const box = e.target.closest?.(BOX), g = box && all.get(box);
    if (hot && hot !== g) leave();
    if (!g) return null;
    hot = g;
    if (!motion.still.matches) { g.px = inside(g, e); g.box.classList.remove('none'); }
    const t = aim(g); if (t) lens(g, Math.round(t.w), Math.round(t.h));
    wake(g);
    return g;
  };
  document.addEventListener('pointermove', e => { if (e.pointerType === 'mouse' || from) follow(e); });
  document.addEventListener('pointerdown', e => { if (e.button) return; const g = follow(e); if (g) { g.down = true; from = { x: e.clientX, item: at(g, inside(g, e)) }; } });
  document.addEventListener('pointerup', e => {
    const g = hot, f = from; from = null;
    if (!g) return;
    g.down = false;
    // arrastrar hasta otra opción y soltar también la elige
    const r = g.box.getBoundingClientRect(), to = at(g, inside(g, e));
    if (f && to && to !== f.item && Math.abs(e.clientX - f.x) > 10 && e.clientY > r.top - 30 && e.clientY < r.bottom + 30 && !to.disabled) to.click();
    if (e.pointerType === 'mouse') wake(g); else leave();
  });
  document.addEventListener('pointercancel', leave);
  document.documentElement.addEventListener('pointerleave', leave);
  document.addEventListener('dragstart', e => { if (e.target.closest?.('nav')) e.preventDefault(); });
  syncAll();
}
