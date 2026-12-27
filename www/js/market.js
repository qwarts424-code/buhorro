// Panel de mercado: dólar, acciones, CEDEARs y bonos, con el precio de la última rueda.
// S.market: { SYM: { p, per, cur, at, d } }, d es la variación del día en %. Las listas son los papeles más conocidos; el resto se busca.
const PAPERS = {
  acciones: { GGAL: 'Grupo Galicia', YPFD: 'YPF', PAMP: 'Pampa Energía', BMA: 'Banco Macro', BBAR: 'BBVA Argentina', SUPV: 'Grupo Supervielle', CEPU: 'Central Puerto', TGSU2: 'Transportadora de Gas del Sur', TGNO4: 'Transportadora de Gas del Norte', EDN: 'Edenor', TRAN: 'Transener', LOMA: 'Loma Negra', TXAR: 'Ternium Argentina', ALUA: 'Aluar', CRES: 'Cresud', IRSA: 'IRSA', COME: 'Comercial del Plata', TECO2: 'Telecom Argentina', BYMA: 'Bolsas y Mercados', VALO: 'Banco de Valores', METR: 'MetroGAS' },
  cedears: { SPY: 'S&P 500', QQQ: 'Nasdaq 100', DIA: 'Dow Jones', EWZ: 'Bolsa de Brasil', EEM: 'Mercados emergentes', GLD: 'Oro', AAPL: 'Apple', MSFT: 'Microsoft', NVDA: 'Nvidia', AMZN: 'Amazon', GOOGL: 'Google (Alphabet)', META: 'Meta', TSLA: 'Tesla', MELI: 'Mercado Libre', KO: 'Coca-Cola', PEP: 'PepsiCo', MCD: 'McDonald’s', WMT: 'Walmart', DISN: 'Disney', NFLX: 'Netflix', AMD: 'AMD', JPM: 'JPMorgan', V: 'Visa', BRKB: 'Berkshire Hathaway', VIST: 'Vista Energy', GLOB: 'Globant', BABA: 'Alibaba', NU: 'Nubank', PBR: 'Petrobras' },
  bonos: { AL29D: 'Bonar 2029', AL30D: 'Bonar 2030', GD30D: 'Global 2030', AL35D: 'Bonar 2035', GD35D: 'Global 2035', AE38D: 'Bonar 2038', GD38D: 'Global 2038', AL41D: 'Bonar 2041', GD41D: 'Global 2041', GD46D: 'Global 2046' }
};
const PAPER_NAMES = Object.assign({}, ...Object.values(PAPERS));
const movePct = d => (d > 0 ? '▲ ' : d < 0 ? '▼ ' : '') + Math.abs(d).toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + '%';
const moveClass = d => d > 0 ? 'up' : d < 0 ? 'down' : '';

// Papeles que coinciden con lo escrito: primero el código exacto, después los conocidos.
function findPapers(list, text, max = 40) {
  const q = fold(text.trim());
  if (!q) return [];
  const score = s => { const c = fold(s), n = fold(PAPER_NAMES[s] || ''); return c === q ? 0 : n && (n.includes(q) || c.startsWith(q)) ? 1 : c.startsWith(q) ? 2 : 9; };
  return Object.keys(list).filter(s => list[s].per !== 1000 && !list[s].missing).map(s => [score(s), s]).filter(x => x[0] < 9)
    .sort((a, b) => a[0] - b[0] || a[1].length - b[1].length || (a[1] < b[1] ? -1 : 1)).slice(0, max).map(x => x[1]);
}

function makeMarket({ $, S, write, store }) {
  const live = makeLive({ S, redraw: () => { if (S.view === 'mercado') draw(); } }), map = makeMap({ $, S, live });
  let chosen = null; // la pestaña que tocó; si no tocó ninguna depende de si sigue algo
  const price = x => SIGN[x.cur] + '\u00a0' + x.p.toLocaleString('es-AR', { minimumFractionDigits: x.p % 1 ? 2 : 0, maximumFractionDigits: x.p < 10 ? 3 : 2 });
  const short = iso => +iso.slice(8, 10) + '/' + +iso.slice(5, 7);
  // hoy, hace cuánto; si no, de qué día es
  const when = iso => isoDay(new Date(iso)) === today() ? agoText(Date.now() - Date.parse(iso)) : short(isoDay(new Date(iso)));
  // lo que la persona tiene en Inversiones, sin repetir
  const mine = () => [...new Set(S.inv.filter(v => v.sym && !v.closed && S.market?.[v.sym] && S.market[v.sym].per !== 1000).map(v => v.sym))];

  function hero() {
    const r = S.rates, p = v => money(Math.round(v * 100), 'ARS');
    if (!r) { $('sum').innerHTML = '<p class="lead">Dólar MEP</p><p class="big">$\u00a0–</p><p class="vs">Todavía no pude traer las cotizaciones</p>'; return; }
    const move = q => q.prev ? movePct((q.venta / q.prev - 1) * 100) : '', big = p(r.mep.venta);
    $('sum').innerHTML = '<p class="lead">Dólar MEP</p><p class="big' + (big.length > 12 ? ' l' : '') + '">' + big + '</p><p class="vs">' + [move(r.mep), when(r.mep.at)].filter(Boolean).join(' · ') + '</p>' +
      '<div class="two"><p>Oficial<b>' + p(r.oficial.venta) + '</b>' + [move(r.oficial), when(r.oficial.at)].filter(Boolean).join(' · ') + '</p><p>Diferencia<b>' + ((r.mep.venta / r.oficial.venta - 1) * 100).toLocaleString('es-AR', { maximumFractionDigits: 1 }) + '%</b>entre MEP y oficial</p></div>';
  }
  function draw() { hero(); map.render(); list(); }
  function render() { draw(); live.refresh(); }
  function list() {
    const all = S.market, own = all ? mine() : [], fav = S.fav.filter(s => all?.[s]);
    const tabs = [['seguidos', 'Seguidos'], ['acciones', 'Acciones'], ['cedears', 'CEDEARs'], ['bonos', 'Bonos']];
    const tab = chosen || (fav.length || own.length ? 'seguidos' : 'acciones');
    const q = $('xQ').value;
    $('xTabs').hidden = !all || !!q.trim();
    $('xTabs').innerHTML = tabs.map(([k, n]) => '<button type="button" data-tab="' + k + '" aria-pressed="' + (k === tab) + '">' + n + '</button>').join('');
    if (!all) { $('xSum').textContent = 'Todavía no pude traer los precios. Probá en un rato.'; $('xList').innerHTML = ''; return; }
    const syms = q.trim() ? findPapers(all, q) : tab === 'seguidos' ? [...new Set([...fav, ...own])] : Object.keys(PAPERS[tab]).filter(s => all[s]);
    if (!syms.length) {
      $('xSum').textContent = q.trim() ? 'No encontré ese papel. Probá con su código, por ejemplo GGAL.' : 'Tocá la estrella de un papel para seguirlo. Acá también aparecen los que cargues en Inversiones.';
      $('xList').innerHTML = '';
      return;
    }
    const day = syms.map(s => all[s].at).sort().pop(), moves = syms.map(s => all[s].d).filter(d => d !== undefined), n = f => moves.filter(f).length;
    // los bonos cierran antes y vienen aparte
    const feed = syms.every(s => all[s].per === 100) ? 'arg_bonds' : tab === 'cedears' && !q.trim() ? 'arg_cedears' : 'arg_stocks';
    $('xSum').textContent = live.status(feed, day) + (moves.length > 1 && !q.trim() ? ' ' + n(d => d > 0) + ' en alza y ' + n(d => d < 0) + ' en baja.' : '') + (syms.some(s => all[s].per === 100) ? ' Bonos: precio cada 100 nominales.' : '');
    $('xList').innerHTML = syms.map(s => {
      const x = all[s], on = S.fav.includes(s), name = PAPER_NAMES[s];
      return '<div class="xr"><button class="ic" data-fav="' + esc(s) + '" aria-pressed="' + on + '" aria-label="Seguir ' + esc(name || s) + '">' + icon('M12 4l2.500 5.200 5.700.8-4.100 4 1 5.700-5.100-2.700-5.100 2.700 1-5.700-4.100-4 5.700-.8z') + '</button>' +
        '<div><b>' + esc(name || s) + '</b><small>' + (name ? esc(s) : '') + (own.includes(s) ? (name ? ' · ' : '') + 'Lo tenés' : '') + (x.at !== day ? ' · ' + short(x.at) : '') + '</small></div>' +
        '<div><b>' + price(x) + '</b><small class="' + moveClass(x.d) + '">' + (x.d === undefined ? '' : movePct(x.d)) + '</small></div></div>';
    }).join('');
  }
  $('xQ').oninput = list;
  $('xTabs').onclick = e => { const b = e.target.closest('[data-tab]'); if (b) { chosen = b.dataset.tab; list(); } };
  $('xList').onclick = e => {
    const b = e.target.closest('[data-fav]');
    if (!b || !S.loaded) return;
    const s = b.dataset.fav;
    S.fav = S.fav.includes(s) ? S.fav.filter(x => x !== s) : [...S.fav, s].slice(-60);
    chosen ??= $('xTabs').querySelector('[aria-pressed=true]').dataset.tab;
    write(() => store().put('cfg', 'mercado', { fav: S.fav }));
    list();
    $('xList').querySelector('[data-fav="' + CSS.escape(s) + '"]')?.focus();
  };
  return { render };
}
if (typeof module !== 'undefined') module.exports = { findPapers, movePct };
