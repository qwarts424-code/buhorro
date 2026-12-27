// Conversor. Cotizaciones: { oficial: {compra, venta, at}, mep: {compra, venta, at}, usd: {EUR: por dólar, ...}, usdAt }
const FX_CODES = 'ARS USD EUR BRL UYU CLP PYG BOB PEN COP MXN GBP CHF JPY CNY CAD AUD NZD SEK NOK DKK PLN CZK TRY ILS INR KRW THB SGD HKD ZAR AED DOP CRC GTQ'.split(' ');

// Convierte y dice con qué precio. Pesos a otra moneda: precio de venta. Otra moneda a pesos: los dos.
function convert(v, from, to, r, quote) {
  if (from === to) return { v };
  const usd = c => c === 'USD' ? 1 : r.usd[c];
  if (from === 'ARS') return { v: v / r[quote].venta * usd(to) };
  if (to === 'ARS') { const d = v / usd(from); return { v: d * r[quote].compra, buy: d * r[quote].venta }; }
  return { v: v / usd(from) * usd(to) };
}

// Fuera de claude.ai la app consulta directo. El MEP sale de Ámbito porque el
// "bolsa" general mostró compra y venta incoherentes con el mercado (26/12/2026).
async function liveRates() {
  const get = async u => { const r = await fetch(u); if (!r.ok) throw Error(r.status); return r.json(); };
  const [o, m, w] = await Promise.all([get('https://dolarapi.com/v1/dolares/oficial'), get('https://dolarapi.com/v1/ambito/dolares/bolsa'), get('https://open.er-api.com/v6/latest/USD')]);
  const q = d => ({ compra: d.compra, venta: d.venta, at: d.fechaActualizacion });
  return { oficial: q(o), mep: q(m), usd: w.rates, usdAt: new Date(w.time_last_update_utc).toISOString() };
}

// UVA e ICL del Banco Central (los publica por adelantado) e IPC nacional del INDEC. Si uno no responde, el resto sigue.
async function liveIndices() {
  const get = u => fetch(u).then(r => r.ok ? r.json() : null).catch(() => null);
  const bcra = (id, n) => get('https://api.bcra.gob.ar/estadisticas/v4.0/Monetarias/' + id + '?limit=' + n).then(r => Object.fromEntries((r?.results?.[0]?.detalle || []).map(x => [x.fecha, x.valor])));
  const [uva, icl, p] = await Promise.all([bcra(31, 60), bcra(40, 800), get('https://apis.datos.gob.ar/series/api/series?ids=148.3_INIVELNAL_DICI_M_26&last=40&format=json')]);
  return { uva, icl, ipc: Object.fromEntries((p?.data || []).map(([d, v]) => [d.slice(0, 7), v])) };
}

function makeRates({ $, S, write, typeAmount, store }) {
  let base = 'USD', amount = '100', built = false;
  const names = new Intl.DisplayNames('es-AR', { type: 'currency' });
  const name = c => c === 'ARS' ? 'Pesos argentinos' : cap(names.of(c));
  const list = () => Array.isArray(S.cfg.list) ? S.cfg.list.filter(c => FX_CODES.includes(c)) : ['ARS', 'USD', 'EUR', 'BRL'];
  const quote = () => S.cfg.quote === 'mep' ? 'mep' : 'oficial';
  const save = ch => { S.cfg = { list: list(), quote: quote(), ...ch }; const { id, ...d } = S.cfg; if (store()) write(() => store().put('cfg', 'cambio', d)); draw(); };
  const show = v => v && v < 1 ? v.toLocaleString('es-AR', { maximumSignificantDigits: 4 }) : v.toLocaleString('es-AR', { maximumFractionDigits: 2 });
  const when = iso => { const d = new Date(iso); return isNaN(d) ? 'sin fecha' : d.toLocaleString('es-AR', { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false }); };

  // El campo del monto se arma una sola vez para no perder el foco al escribir.
  function render() {
    if (!built || !$('fxIn')) {
      $('sum').innerHTML = '<p class="lead" id="fxName"></p><div class="fx"><input id="fxIn" inputmode="decimal" autocomplete="off" placeholder="0" aria-label="Monto a convertir"><b id="fxCode"></b></div><div class="seg quote" role="group" aria-label="Tipo de dólar"><button data-quote="oficial"></button><button data-quote="mep"></button></div><p class="fine" id="fxAt"></p>';
      $('fxIn').value = amount;
      $('fxIn').oninput = e => { typeAmount(e); amount = e.target.value; draw(); };
      built = true;
    }
    draw();
  }
  function draw() {
    const r = S.rates, k = quote();
    $('fxName').textContent = name(base); $('fxCode').textContent = base;
    for (const b of document.querySelectorAll('[data-quote]')) {
      const q = b.dataset.quote, x = r?.[q];
      b.setAttribute('aria-pressed', q === k);
      b.innerHTML = (q === 'mep' ? 'MEP' : 'Oficial') + '<small>' + (x ? x.compra === x.venta ? '$ ' + show(x.venta) : '$ ' + show(x.compra) + ' / ' + show(x.venta) : '') + '</small>';
    }
    $('fxAt').textContent = r ? (r[k].compra === r[k].venta ? 'Precio único' : 'Compra / venta') + ' del ' + when(r[k].at) : '';
    if (!r) { $('vCambio').innerHTML = '<div class="empty"><h2>Sin cotizaciones por ahora</h2><p>Todavía no pude traerlas. Probá de nuevo cuando tengas conexión.</p></div>'; return; }
    const v = toCents(amount) / 100, mine = list();
    const rows = mine.filter(c => c !== base).map(c => {
      const o = convert(v, base, c, r, k);
      const two = o.buy && Math.abs(o.buy - o.v) > .005;
      return '<div class="fxr"><button data-base="' + c + '"><span>' + esc(name(c)) + (two ? '<small>Si vendés, y si comprás</small>' : '') + '</span><b>' + show(o.v) + (two ? '<br>' + show(o.buy) : '') + '</b></button>' +
        '<button class="ic" data-off="' + c + '" aria-label="Quitar ' + esc(name(c)) + '"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>';
    }).join('');
    const rest = FX_CODES.filter(c => !mine.includes(c) && c !== base && (c === 'ARS' || c === 'USD' || r.usd[c]));
    $('vCambio').innerHTML = rows + '<select id="fxAdd" aria-label="Agregar una moneda"><option value="">Agregar una moneda</option>' + rest.map(c => '<option value="' + c + '">' + esc(name(c)) + '</option>').join('') + '</select>' +
      '<p class="hint" style="margin-top:14px">Tocá una moneda para convertir desde ella. Las que no son dólar se calculan con su valor internacional del ' + when(r.usdAt) + ', así que son aproximadas.</p><p class="hint src"><a href="https://www.exchangerate-api.com" target="_blank" rel="noopener">Cotizaciones de ExchangeRate-API</a></p>';
  }
  $('vCambio').onclick = e => {
    const b = e.target.closest('button');
    if (b?.dataset.off) save({ list: list().filter(c => c !== b.dataset.off) });
    else if (b) {
      const l = list(), old = base;
      base = b.dataset.base;
      if (!l.includes(old)) save({ list: [...l, old] }); else draw();
      $('main').scrollTop = 0;
    }
  };
  $('vCambio').onchange = e => { if (e.target.value) save({ list: [...list(), e.target.value] }); };
  $('sum').addEventListener('click', e => { const b = e.target.closest('[data-quote]'); if (b) save({ quote: b.dataset.quote }); });
  return { render };
}
if (typeof module !== 'undefined') module.exports = { convert };
