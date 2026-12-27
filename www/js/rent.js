// Calculadora de alquileres. Índices: { icl: {'AAAA-MM-DD': n}, ipc: {'AAAA-MM': n}, uva }.
// Contrato: { cents, start, every (meses), by: 'icl' | 'ipc' | 'fijo', pct, lag (meses entre el último IPC que toma y el del aumento), last }
const RENT_BY = { ipc: 'IPC', icl: 'ICL', fijo: 'Porcentaje' };
const newest = t => Object.keys(t || {}).sort().pop();

// Fechas del aumento anterior y del próximo (si cae hoy, es el próximo).
function rentDates(c, day) {
  let k = 1;
  while (addMonths(c.start, k * c.every) < day) k++;
  return { prev: k > 1 ? addMonths(c.start, (k - 1) * c.every) : null, next: addMonths(c.start, k * c.every), at: n => addMonths(c.start, n * c.every), k };
}
// Aumento de esa fecha. partial: el índice todavía no llega; ratio es lo acumulado hasta `to`. ratio null: falta el dato.
function rentRise(c, k, idx) {
  const on = addMonths(c.start, k * c.every), before = addMonths(c.start, (k - 1) * c.every);
  if (c.by === 'fijo') return { on, ratio: 1 + c.pct / 100 };
  const t = idx[c.by] || {}, back = n => shiftMonth(on.slice(0, 7), -n);
  const from = c.by === 'icl' ? before : back(c.lag + c.every), want = c.by === 'icl' ? on : back(c.lag);
  const last = newest(t), to = t[want] ? want : last < want ? last : null;
  if (!t[from] || !t[to] || to <= from) return { on, from, want, ratio: null, soon: !!t[from] || (!!last && from > last) };
  return { on, from, to, want, ratio: t[to] / t[from], partial: to !== want };
}

function makeRent({ $, S, write, typeAmount, store }) {
  let C, last = false, built = false; // last: mirar el aumento anterior en vez del próximo
  const longDay = iso => +iso.slice(8) + ' de ' + monthOf(iso) + (iso.slice(0, 4) === today().slice(0, 4) ? '' : ' de ' + iso.slice(0, 4));
  const month = ym => monthOf(ym) + (ym.slice(0, 4) === today().slice(0, 4) ? '' : ' de ' + ym.slice(0, 4));
  const pc = r => ((r - 1) * 100).toLocaleString('es-AR', { maximumFractionDigits: 2 }) + '%';
  function saved() {
    const c = S.rent || {}, whole = (n, a, b, d) => Number.isInteger(n) && n >= a && n <= b ? n : d;
    return { cents: Number.isSafeInteger(c.cents) && c.cents > 0 ? c.cents : 0, start: /^\d{4}-\d\d-\d\d$/.test(c.start) ? c.start : '', every: whole(c.every, 1, 12, 3), by: RENT_BY[c.by] ? c.by : 'ipc', pct: c.pct > 0 ? c.pct : 0, lag: whole(c.lag, 1, 2, 2) };
  }
  C = saved();
  const save = () => { S.rent = { ...C }; if (store()) write(() => store().put('cfg', 'alquiler', { ...C })); };

  // El formulario se arma una sola vez para no perder el foco al escribir.
  function render() {
    if (!built) {
      C = saved(); built = true;
      $('rAmt').value = C.cents ? plain(C.cents) : ''; $('rStart').value = C.start; $('rEvery').value = C.every;
      $('rPct').value = C.pct ? String(C.pct).replace('.', ',') : '';
    }
    draw();
  }
  function draw() {
    for (const b of $('rBy').children) b.setAttribute('aria-pressed', b.dataset.by === C.by);
    $('rPctL').hidden = C.by !== 'fijo';
    const d = C.start && rentDates(C, today());
    if (d && !d.prev) last = false;
    $('rWhen').hidden = !d?.prev;
    if (d?.prev) $('rWhen').innerHTML = [[true, d.prev], [false, d.next]].map(([l, x]) => '<button type="button" data-last="' + (l ? 1 : '') + '" aria-pressed="' + (l === last) + '">' + longDay(x) + '</button>').join('');
    $('rWhenH').hidden = !d?.prev;
    const k = d && (last ? d.k - 1 : d.k), r = d && rentRise(C, k, S.idx);
    $('rLag').hidden = $('rLagH').hidden = !d || C.by !== 'ipc';
    if (d) $('rLag').innerHTML = [2, 1].map(n => '<button type="button" data-lag="' + n + '" aria-pressed="' + (n === C.lag) + '">' + cap(monthOf(shiftMonth(r.on.slice(0, 7), -n))) + '</button>').join('');
    $('rAmtT').textContent = last ? 'Alquiler antes de ese aumento' : 'Alquiler que pagás hoy';
    show(r);
  }
  function show(r) {
    const hero = (lead, big, vs) => { $('sum').innerHTML = '<p class="lead">' + lead + '</p><p class="big' + (big.length > 12 ? ' l' : '') + '">' + big + '</p><p class="vs">' + vs + '</p>'; };
    const say = t => { $('rHow').innerHTML = t; };
    if (!C.cents || !r || (C.by === 'fijo' && !C.pct)) {
      hero('Tu próximo alquiler', '$\u00a0–', 'Completá los datos de tu contrato');
      return say('');
    }
    if (r.ratio === null) {
      hero('Aumento del ' + longDay(r.on), '$\u00a0–', r.soon ? 'Todavía no salió ningún índice de ese período' : 'No tengo el índice de esa fecha');
      return say(r.soon ? 'El cálculo toma el ' + RENT_BY[C.by] + ' desde ' + (C.by === 'icl' ? 'el ' + longDay(r.from) : month(r.from)) + '. Volvé a mirar cuando se publique.' : 'Guardo el ICL desde octubre de 2025 y el IPC desde julio de 2023. Probá con el próximo aumento.');
    }
    const now = Math.round(C.cents * r.ratio / 100) * 100;
    hero((r.partial ? 'Con lo publicado, desde el ' : r.on < today() ? 'Desde el ' : 'Vas a pagar desde el ') + longDay(r.on), money(now, 'ARS'), money(now - C.cents, 'ARS') + ' más, un ' + pc(r.ratio));
    const t = S.idx[C.by], num = x => x.toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    if (C.by === 'fijo') return say('Es el ' + pc(r.ratio) + ' de ' + money(C.cents, 'ARS') + ', sin índices.');
    let how;
    if (C.by === 'icl') how = 'ICL del ' + longDay(r.from) + ': ' + num(t[r.from]) + '<br>ICL del ' + longDay(r.to) + ': ' + num(t[r.to]);
    else {
      how = '';
      for (let m = shiftMonth(r.from, 1); m <= r.to; m = shiftMonth(m, 1)) how += (how && '<br>') + 'IPC de ' + month(m) + ': ' + (t[m] / t[shiftMonth(m, -1)] * 100 - 100).toLocaleString('es-AR', { maximumFractionDigits: 1 }) + '%';
    }
    say((r.partial ? '<b>Todavía no es el monto final.</b> Falta que se publique el ' + (C.by === 'icl' ? 'ICL del ' + longDay(r.want) : 'IPC hasta ' + month(r.want)) + ', así que va a cambiar.<br><br>' : '') + how + '<br>Acumulado: ' + pc(r.ratio));
  }

  $('rAmt').oninput = e => { typeAmount(e); C.cents = toCents(e.target.value); draw(); };
  $('rPct').oninput = e => { typeAmount(e); C.pct = Math.min(1000, toCents(e.target.value) / 100); draw(); };
  $('rStart').onchange = e => { C.start = /^(19|20)\d\d-\d\d-\d\d$/.test(e.target.value) ? e.target.value : ''; draw(); save(); };
  $('rEvery').onchange = e => { C.every = +e.target.value; draw(); save(); };
  $('rAmt').onchange = $('rPct').onchange = save;
  $('rForm').onsubmit = e => { e.preventDefault(); document.activeElement.blur(); };
  $('rForm').onclick = e => {
    const b = e.target.closest('button');
    if (!b) return;
    if ('last' in b.dataset) { last = !!b.dataset.last; return draw(); }
    if (b.dataset.by) C.by = b.dataset.by; else if (b.dataset.lag) C.lag = +b.dataset.lag;
    draw(); save();
  };
  return { render };
}
if (typeof module !== 'undefined') module.exports = { rentDates, rentRise };
