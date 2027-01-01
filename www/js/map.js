// Mapa de un índice: cada acción ocupa lo que pesa y se pinta según cuánto se movió en la última rueda.
// S&P 500 y Dow: data/indices.json, { at, of, asOf, list: [{ s, n, w (peso %), p, d }] }.
// Merval: los precios salen de S.market y los pesos de acá. Desde el 19/10/2026 es el MSCI Merval, de 19 acciones, y se revisa cada tres meses:
// actualizar con https://www.msci.com/indexes/index/768692/msci-merval-index, que publica solo las 10 más grandes.
// `rest` reparte lo que falta para 100 entre las otras 9: es una estimación nuestra, y la app lo dice.
const MERVAL = {
  asOf: '30-Nov-2026',
  top: { PAMP: 15.04, GGAL: 14.10, BMA: 13.44, YPFD: 13.31, TGSU2: 8.70, CEPU: 6.47, BBAR: 4.10, TXAR: 3.97, BYMA: 3.67, LOMA: 2.61 },
  rest: { CRES: 2.3, SUPV: 2.1, TRAN: 1.7, EDN: 1.6, TGNO4: 1.5, METR: 1.4, VALO: 1.4, ECOG: 1.3, ALUA: 1.3 }
};
const INDEXES = { merval: 'Merval', sp500: 'S&P 500', dow: 'Dow' };
const MAP_NAMES = { 'BRK.B': 'Berkshire Hathaway', GOOGL: 'Google (Alphabet A)', GOOG: 'Google (Alphabet C)', IBM: 'IBM', MCD: 'McDonald’s', MMM: '3M', ECOG: 'Ecogas', DIS: 'Disney', AMD: 'AMD', XOM: 'ExxonMobil', RTX: 'RTX', UNH: 'UnitedHealth', GEV: 'GE Vernova', BAC: 'Bank of America', ABBV: 'AbbVie', GE: 'GE Aerospace', PG: 'Procter & Gamble' };
// "HOME DEPOT INC" -> "Home Depot"
const tidyName = n => n.replace(/\/THE$/, '').replace(/\+/g, '&').replace(/\b(INCORPORATED|INC|CORP|CLASS [A-C]|CL [A-C]|SHARES|SHS [A-C]|PLC|LTD|COMPANY)\b\.?/g, '').replace(/( &)? (CO|COS)\.?\s*$/, '').replace(/ (HOLDINGS|GROUP)\b/g, '').replace(/ A\s*$/, '').replace(/\s+/g, ' ').trim()
  .toLowerCase().replace(/(^|[\s&.-])([a-z])/g, (m, a, b) => a + b.toUpperCase());

// Mapa de rectángulos lo más cuadrados posible (squarified). items: [{ w }] de mayor a menor. Devuelve [{ x, y, w, h }] en el mismo orden.
function squarify(weights, W, H) {
  const total = weights.reduce((a, b) => a + b, 0), areas = weights.map(v => v / total * W * H), out = [];
  let x = 0, y = 0, w = W, h = H, i = 0;
  const worst = (row, side) => { const s = row.reduce((a, b) => a + b, 0); return Math.max(side * side * row[0] / (s * s), s * s / (side * side * row[row.length - 1])); };
  while (i < areas.length) {
    const side = Math.min(w, h), row = [areas[i++]];
    while (i < areas.length && worst([...row, areas[i]], side) <= worst(row, side)) row.push(areas[i++]);
    const thick = row.reduce((a, b) => a + b, 0) / side;
    let at = 0;
    for (const a of row) {
      const len = a / thick;
      out.push(w >= h ? { x, y: y + at, w: thick, h: len } : { x: x + at, y, w: len, h: thick });
      at += len;
    }
    if (w >= h) { x += thick; w -= thick; } else { y += thick; h -= thick; }
  }
  return out;
}
// Gris si no se movió; verde o rojo pleno desde 3%.
function moveColor(d) {
  const zero = [91, 99, 112], end = d > 0 ? [0, 122, 61] : [198, 32, 26], k = d ? .5 + .5 * Math.min(1, Math.abs(d) / 3) : 0;
  return 'rgb(' + zero.map((c, i) => Math.round(c + (end[i] - c) * k)).join(' ') + ')';
}

function makeMap({ $, S, live }) {
  let which = 'merval', open = null;
  const enDate = s => { const [d, m, y] = s.split('-'); return +d + '/' + (['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'].indexOf(m) + 1) + '/' + y; };
  const pct = w => (w < .1 ? w.toFixed(2) : w.toFixed(1)).replace('.', ',') + '%';

  function data() {
    if (which !== 'merval') {
      const x = S.indexes?.[which];
      return x && { at: x.at, of: x.of, asOf: x.asOf, cur: 'USD', list: x.list.slice(0, 45).map(o => ({ ...o, n: MAP_NAMES[o.s] || PAPER_NAMES[o.s] || tidyName(o.n) })) };
    }
    if (!S.market) return null;
    const all = { ...MERVAL.top, ...MERVAL.rest };
    const list = Object.entries(all).map(([s, w]) => ({ s, w, n: MAP_NAMES[s] || PAPER_NAMES[s] || s, p: S.market[s]?.p, d: S.market[s]?.d, at: S.market[s]?.at, est: s in MERVAL.rest })).filter(o => o.p && o.d !== undefined).sort((a, b) => b.w - a.w);
    return list.length ? { at: list.map(o => o.at).sort().pop(), of: Object.keys(all).length, asOf: MERVAL.asOf, cur: 'ARS', list } : null;
  }
  function render() {
    $('hTabs').innerHTML = Object.entries(INDEXES).map(([k, n]) => '<button type="button" data-index="' + k + '" aria-pressed="' + (k === which) + '">' + esc(n) + '</button>').join('');
    const x = data();
    $('hMap').hidden = $('hKey').hidden = $('hMore').hidden = !x;
    if (!x) { $('hInfo').textContent = !S.indexes || !S.market ? 'Trayendo los datos…' : 'Todavía no pude traer los datos de este índice. Probá en un rato.'; $('hNote').textContent = ''; return; }
    const W = $('hMap').clientWidth || 320, H = Math.round(Math.min(460, Math.max(340, W * 1.05))), box = squarify(x.list.map(o => o.w), W, H);
    $('hMap').style.height = H + 'px';
    $('hMap').innerHTML = x.list.map((o, i) => {
      const b = box[i], w = b.w - 2, h = b.h - 2, fs = Math.min(26, w / (o.s.length * .72 + .5), h / 2.6), two = fs >= 10 && w >= 40;
      const one = !two && Math.min(w / (o.s.length * .72 + .4), h / 1.3);
      return '<button type="button" data-paper="' + esc(o.s) + '" aria-pressed="' + (open === o.s) + '" aria-label="' + esc(o.n) + ', ' + movePct(o.d) + ', pesa ' + pct(o.w) + '" style="left:' + b.x.toFixed(1) + 'px;top:' + b.y.toFixed(1) + 'px;width:' + w.toFixed(1) + 'px;height:' + h.toFixed(1) + 'px;background:' + moveColor(o.d) + '">' +
        (two ? '<b style="font-size:' + fs.toFixed(1) + 'px">' + esc(o.s) + '</b><span style="font-size:' + Math.max(8, Math.min(15, fs * .68, (w - 4) / (movePct(o.d).length * .6))).toFixed(1) + 'px">' + movePct(o.d) + '</span>' : one >= 8 ? '<b style="font-size:' + Math.min(12, one).toFixed(1) + 'px">' + esc(o.s) + '</b>' : '') + '</button>';
    }).join('');
    // los cuadros aparecen creciendo, de la acción más grande a la más chica
    const tiles = [...$('hMap').children];
    motion.run('map' + which, tiles.map(() => 1), v => {
      if (!tiles[0]?.isConnected) return false;
      tiles.forEach((b, i) => { b.style.transform = v[i] === 1 ? '' : 'scale(' + (.5 + v[i] / 2) + ')'; b.style.opacity = v[i] === 1 ? '' : v[i]; });
    }, { ms: 1000, stagger: 1.2 });
    info(x);
    const rest = x.of - x.list.length, sum = x.list.reduce((a, o) => a + o.w, 0);
    $('hNote').textContent = (which === 'merval' ? 'Pesos de MSCI al ' + enDate(x.asOf) + ': los de las 10 más grandes son oficiales y los otros 9, estimados.' :
      (rest > 0 ? 'Se ven las ' + x.list.length + ' más grandes de las ' + x.of + ', que juntas pesan el ' + Math.round(sum) + '%. ' : '') + 'Pesos del fondo ' + (which === 'dow' ? 'DIA' : 'SPY') + ', que copia el índice' + (x.asOf ? ', al ' + enDate(x.asOf) : '') + '. La variación es en dólares, en Nueva York.');
    $('hTable').innerHTML = '<tr><th scope="col">Acción</th><th scope="col">Peso</th><th scope="col">Se movió</th></tr>' + x.list.map(o => '<tr><td>' + esc(o.n) + '</td><td>' + (o.est ? '≈ ' : '') + pct(o.w) + '</td><td class="' + moveClass(o.d) + '">' + movePct(o.d) + '</td></tr>').join('');
  }
  function info(x) {
    const o = x.list.find(o => o.s === open), n = f => x.list.filter(f).length;
    $('hInfo').innerHTML = o ? '<b>' + esc(o.n) + '</b> (' + esc(o.s) + '): ' + movePct(o.d) + ', a ' + SIGN[x.cur] + '\u00a0' + o.p.toLocaleString('es-AR', { maximumFractionDigits: 2 }) + '. Pesa ' + (o.est ? 'cerca del ' : 'el ') + pct(o.w) + ' del índice.'
      : live.status(which === 'merval' ? 'arg_stocks' : 'usa_stocks', x.at) + ' ' + n(o => o.d > 0) + ' en alza y ' + n(o => o.d < 0) + ' en baja.';
  }
  $('hTabs').onclick = e => { const b = e.target.closest('[data-index]'); if (b) { which = b.dataset.index; open = null; render(); } };
  $('hMap').onclick = e => {
    const b = e.target.closest('[data-paper]');
    if (!b) return;
    open = open === b.dataset.paper ? null : b.dataset.paper;
    for (const c of $('hMap').children) c.setAttribute('aria-pressed', c.dataset.paper === open);
    info(data());
  };
  let wide = 0;
  new ResizeObserver(() => { const w = $('hMap').clientWidth; if (S.view === 'mercado' && w && w !== wide) { wide = w; render(); } }).observe($('hMap'));
  return { render };
}
if (typeof module !== 'undefined') module.exports = { squarify, tidyName, moveColor, MERVAL };
