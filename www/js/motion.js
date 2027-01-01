// Movimiento: los números cuentan y las barras crecen desde lo último que se vio. En cada pantalla nueva arrancan de cero.
// Con "quitar animaciones" en el teléfono, todo aparece directo en su valor final.
const motion = (() => {
  const still = matchMedia('(prefers-reduced-motion:reduce)');
  const ease = p => 1 - (1 - p) ** 3.4;
  let slots = new Map(), place = location.hash;

  // Lleva lo que se ve de `slot` hasta `to` (número o lista). Si se redibuja a mitad de camino, sigue por donde iba.
  // stagger: cuánto se demora el último de la lista respecto del primero (0 a 1).
  function run(slot, to, draw, { ms = 900, stagger = 0 } = {}) {
    if (location.hash !== place) { place = location.hash; slots = new Map(); }
    to = [].concat(to);
    const was = slots.get(slot), now = performance.now();
    let s = was;
    if (!was || was.to.length !== to.length || to.some((v, i) => v !== was.to[i])) {
      const from = was ? was.at(now) : [];
      s = { to, from: to.map((_, i) => from[i] ?? 0), t0: now, ms: was ? ms * .7 : ms };
      s.at = t => {
        const p = Math.min(1, (t - s.t0) / s.ms);
        return p === 1 ? s.to : s.to.map((v, i) => s.from[i] + (v - s.from[i]) * ease(Math.max(0, Math.min(1, p * (1 + stagger) - stagger * i / s.to.length))));
      };
      slots.set(slot, s);
    }
    const turn = s.turn = {};
    const step = () => {
      if (slots.get(slot) !== s || s.turn !== turn) return;
      const t = performance.now(), end = still.matches || t >= s.t0 + s.ms;
      if (end) s.t0 = -1e9;
      if (draw(end ? s.to : s.at(t), end) !== false && !end) requestAnimationFrame(step);
    };
    step();
  }

  // "US$ 1.234,50" -> partes, para contar sin perder el formato. Lo que no es un solo número queda como está.
  function number(el) {
    const n = el.firstChild;
    if (!n || n.nodeType !== 3 || n.nextSibling) return;
    const text = n.data, m = /^([^\d]*)(\d{1,3}(?:\.\d{3})*|\d+)(?:,(\d+))?(\D*)$/.exec(text);
    if (!m) return;
    const [, pre, whole, dec = '', post] = m, k = 10 ** dec.length, to = +(whole.replace(/\./g, '') + dec);
    if (!Number.isSafeInteger(to)) return;
    const box = el.closest('article,.bar,p,div'), name = el.classList.contains('big') ? 'big' : (el.closest('article')?.querySelector('h2')?.textContent || '') + '|' + (box.querySelector('.l span')?.textContent || box.firstChild?.textContent || '');
    const sign = pre.includes('−') ? -1 : 1, head = pre.replace('−', '');
    run('n|' + name + '|' + head, to * sign, ([v], end) => {
      if (!el.isConnected) return false;
      if (end) { n.data = text; return; }
      const c = Math.round(Math.abs(v)), w = Math.floor(c / k);
      n.data = (v < 0 && c ? '−' : '') + head + group(String(w)) + (dec ? ',' + String(c % k).padStart(dec.length, '0') : '') + post;
    });
  }
  function bar(el) {
    const to = parseFloat(el.style.width), name = (el.closest('article')?.querySelector('h2') || el.closest('.bar')?.querySelector('.l span'))?.textContent;
    if (!(to >= 0)) return;
    run('b|' + name, to, ([v]) => { if (!el.isConnected) return false; el.style.width = v + '%'; }, { ms: 1000 });
  }
  const NUMBERS = '.big:not(.calc),.two b,.left b,.sumup,.bar .l span:last-child,#yKey b', BARS = '.bar .t i,.prog i';
  const seen = new WeakSet();
  const scan = root => {
    for (const el of root.querySelectorAll(NUMBERS)) if (!seen.has(el)) { seen.add(el); number(el); }
    for (const el of root.querySelectorAll(BARS)) if (!seen.has(el)) { seen.add(el); bar(el); }
  };
  // corre antes de que se pinte la pantalla, así nunca se alcanza a ver el valor final de golpe
  new MutationObserver(() => { scan(document.getElementById('sum')); for (const v of document.querySelectorAll('.view:not([hidden])')) scan(v); })
    .observe(document.getElementById('main'), { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden'] });
  return { run, still };
})();
