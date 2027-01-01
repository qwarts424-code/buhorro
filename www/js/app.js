{
const $ = id => document.getElementById(id);
const S = { movs: [], cats: [], creds: [], cards: [], inv: [], goals: [], saves: [], prices: {}, cfg: {}, rent: null, fav: [], rates: null, idx: {}, loaded: false, view: 'resumen', ym: today().slice(0, 7), cur: 'ARS', cat: null, q: '' };
const GROUPS = [[['tarjetas', 'Tarjetas'], ['creditos', 'Créditos']], [['metas', 'Metas'], ['inversiones', 'Inversiones'], ['mercado', 'Mercado'], ['cambio', 'Cambio']], [['calculadora', 'Calculadora'], ['interes', 'Interés'], ['alquiler', 'Alquiler']]];
let F = null;           // formulario abierto
let store = null;
let downloads = null;

const allCats = () => CATS.concat(S.cats);
const catOf = id => allCats().find(c => c.id === id) || NONE;
const sum = l => l.reduce((a, m) => a + m.cents, 0);
const pick = (ym, type) => S.movs.filter(m => m.cur === S.cur && m.type === type && m.date.startsWith(ym));

// Descarta lo que no se pueda sumar ni mostrar bien.
const okMov = m => Number.isSafeInteger(m.cents) && m.cents > 0 && SIGN[m.cur] &&
  (m.type === 'gasto' || m.type === 'ingreso') && /^\d{4}-\d\d-\d\d$/.test(m.date);

/* ---------- resumen ---------- */
function running(list, days) {
  const by = Array(days + 1).fill(0);
  for (const m of list) by[+m.date.slice(8)] += m.cents;
  for (let i = 1; i <= days; i++) by[i] += by[i - 1];
  return by;
}

function render() {
  const now = today().slice(0, 7);
  $('monthName').textContent = cap(monthOf(S.ym)) + (S.ym.slice(0, 4) === now.slice(0, 4) ? '' : ' ' + S.ym.slice(0, 4));
  const both = S.movs.some(m => m.cur === 'USD');
  $('curSeg').hidden = !both && S.cur === 'ARS';
  $('monthRow').hidden = !['resumen', 'movimientos', 'tarjetas'].includes(S.view);
  const pair = GROUPS.find(g => g.some(([h]) => h === S.view));
  $('subs').hidden = !pair;
  if (pair) $('subs').innerHTML = pair.map(([h, n]) => '<button data-go="' + h + '" aria-pressed="' + (h === S.view) + '">' + n + '</button>').join('');
  for (const b of $('curSeg').children) b.setAttribute('aria-pressed', b.dataset.cur === S.cur);
  for (const [t, v, n] of [['tResumen', 'vResumen', 'resumen'], ['tMovs', 'vMovs', 'movimientos'], ['tPagar', 'vCards', 'tarjetas'], ['tPagar', 'vCred', 'creditos'], ['tTools', 'vCalc', 'calculadora'], ['tTools', 'vGrow', 'interes'], ['tTools', 'vRent', 'alquiler'], ['tAhorro', 'vMetas', 'metas'], ['tAhorro', 'vInv', 'inversiones'], ['tAhorro', 'vMkt', 'mercado'], ['tAhorro', 'vCambio', 'cambio']]) {
    $(v).hidden = S.view !== n;
    if (S.view === n || pair?.some(([h]) => h === n)) $(t).setAttribute('aria-current', 'page'); else $(t).removeAttribute('aria-current');
  }
  renderRemind();
  $('add').disabled = !S.loaded;
  $('csv').hidden = !downloads || !S.movs.length;
  if (S.view === 'cambio') return fx.render();
  if (S.view === 'mercado') return mkt.render();
  if (S.view === 'calculadora' || S.view === 'interes') return tools.render();
  const own = { creditos: credits, tarjetas: cards, inversiones: invest, metas: goals, alquiler: rent }[S.view];
  if (own && S.loaded) return own.render();
  renderHero(now);
  if (S.view === 'resumen') renderCats(); else if (S.view === 'movimientos') renderList();
}

// Recordatorio de ahorro: aparece cada vez que se abre la app, hasta que se cierra.
let reminded = false;
const reminder = () => S.loaded && !reminded && !['metas', 'calculadora', 'interes'].includes(S.view) ? goalTips({ goals: S.goals, saves: S.saves, movs: S.movs, day: today() })[0] : null;
function renderRemind() {
  const t = reminder();
  $('remind').hidden = !t;
  $('remind').innerHTML = t ? '<div class="in">' + owl() + '<div><p>' + esc(t) + '</p><button data-metas>Anotar ahorro</button></div><button class="ic" data-shut aria-label="Cerrar recordatorio">' + icon('M6 6l12 12M18 6L6 18') + '</button></div>' : '';
}
$('remind').onclick = e => {
  if (e.target.closest('[data-shut]')) { reminded = true; render(); }
  else if (e.target.closest('[data-metas]')) location.hash = 'metas';
};

function renderHero(now) {
  if (!S.loaded) { $('sum').innerHTML = '<p class="lead">Abriendo tus datos…</p><p class="big">&nbsp;</p>'; return; }
  const out = pick(S.ym, 'gasto'), spent = sum(out), got = sum(pick(S.ym, 'ingreso'));
  const total = money(spent, S.cur);
  let html = '<p class="lead">' + (S.ym < now ? 'Gastaste' : 'Llevás gastado') + '</p><p class="big' + (total.length > 12 ? ' l' : '') + '">' + total + '</p>';
  if (S.view === 'resumen') {
    const pm = shiftMonth(S.ym, -1), prev = pick(pm, 'gasto');
    const day = S.ym === now ? Math.min(+today().slice(8), daysIn(pm)) : daysIn(pm);
    const before = sum(prev.filter(m => +m.date.slice(8) <= day));
    const mine = S.ym === now ? sum(out.filter(m => m.date <= today())) : spent;
    let vs = '';
    if (before && S.ym <= now) {
      const d = mine - before;
      vs = d ? money(Math.abs(d), S.cur) + (d > 0 ? ' más' : ' menos') + ' que ' + (S.ym === now ? 'a esta altura de ' : 'en ') + monthOf(pm) : 'Igual que ' + (S.ym === now ? 'a esta altura de ' : 'en ') + monthOf(pm);
    }
    html += '<p class="vs">' + vs + '</p>';
    if (spent || prev.length) {
      html += '<svg id="chart" role="img" aria-label="Gasto acumulado día por día. Total ' + total + '"></svg><div class="legend" id="legend"></div>';
    }
    const kept = setAside(S.saves, S.goals, S.cur, S.ym), put = invested(S.inv, S.cur, S.ym), rest = got - spent - kept - put;
    // lo más importante después del total: cuánto queda y para cuánto alcanza
    const days = S.ym === now ? daysIn(now) - +today().slice(8) + 1 : 0, each = days > 1 ? Math.floor(rest / days / 1e4) * 1e4 : 0;
    html += '<div class="left' + (rest < 0 ? ' short' : '') + '"><p>' + (rest >= 0 ? 'Te queda' : 'Te falta cubrir') + '</p><b>' + money(Math.abs(rest), S.cur) + '</b>' + (each > 0 ? '<small>Alcanza para unos ' + money(each, S.cur) + ' por día</small>' : '') + '</div>';
    html += '<div class="two"><p>Entró<b>' + money(got, S.cur) + '</b></p>' +
      (kept ? '<p>' + (kept > 0 ? 'Ahorraste' : 'Sacaste del ahorro') + '<b>' + money(Math.abs(kept), S.cur) + '</b></p>' : '') +
      (put ? '<p>' + (put > 0 ? 'Invertiste' : 'Volvió de inversiones') + '<b>' + money(Math.abs(put), S.cur) + '</b></p>' : '') + '</div>';
    $('sum').innerHTML = html;
    if ($('chart')) drawChart(out, prev, pm, now);
  } else $('sum').innerHTML = html;
}

function drawChart(out, prev, pm, now) {
  const svg = $('chart'), W = svg.clientWidth, H = 118, B = 22, T = 10, X = 8;
  const n = daysIn(S.ym), a = running(out, n);
  const last = S.ym === now ? Math.max(+today().slice(8), ...out.map(m => +m.date.slice(8))) : n;
  const p = running(prev, daysIn(pm)), hasPrev = prev.length > 0;
  const max = Math.max(a[n], hasPrev ? p.at(-1) : 0, 1);
  const x = d => X + (d - 1) / 30 * (W - 2 * X), y = v => T + (1 - v / max) * (H - B - T);
  const line = (r, to) => r.slice(1, to + 1).map((v, i) => (i ? 'L' : 'M') + x(i + 1).toFixed(1) + ' ' + y(v).toFixed(1)).join('');
  // cada día sube desde la base, de izquierda a derecha; al cargar un gasto, la curva pasa de la forma vieja a la nueva
  const pad32 = r => Array.from({ length: 32 }, (_, d) => (r[Math.min(d, r.length - 1)] || 0) / max);
  let day = last, grown = a;
  svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
  svg.innerHTML =
    '<path d="M0 ' + (H - B) + 'H' + W + '" stroke="#fff" stroke-opacity=".35" stroke-width="1"/>' +
    '<path id="cFill" fill="#fff" fill-opacity=".14" stroke="none"/>' +
    (hasPrev ? '<path id="cPrev" stroke="#fff" stroke-opacity=".75" stroke-dasharray="2 5"/>' : '') +
    '<path id="cOwn" stroke="#fff" stroke-width="3"/>' +
    '<path id="hair" stroke="#fff" stroke-width="1"/><circle id="dot" r="6" fill="#fff" stroke="none"/>' +
    [1, 10, 20, n].map(d => '<text y="' + (H - 4) + '" x="' + x(d) + '" text-anchor="' + (d === 1 ? 'start' : d === n ? 'end' : 'middle') + '">' + d + '</text>').join('');
  const point = d => { day = d; $('dot').setAttribute('cx', x(d)); $('dot').setAttribute('cy', y(grown[d])); };
  motion.run('chart', [...pad32(a), ...pad32(p)], v => {
    if (!svg.isConnected || svg !== $('chart')) return false;
    grown = v.slice(0, 32).map(o => o * max);
    const own = line(grown, last);
    $('cOwn').setAttribute('d', own); $('cFill').setAttribute('d', own + 'L' + x(last) + ' ' + (H - B) + 'L' + x(1) + ' ' + (H - B) + 'Z');
    if (hasPrev) $('cPrev').setAttribute('d', line(v.slice(32).map(o => o * max), p.length - 1));
    point(day);
  }, { ms: 1100, stagger: .5 });
  const rest = () => {
    $('hair').setAttribute('d', '');
    point(last);
    $('legend').innerHTML = '<span><i></i>' + cap(monthOf(S.ym)) + '</span>' + (hasPrev ? '<span><i class="p"></i>' + cap(monthOf(pm)) + '</span>' : '');
  };
  svg.onpointermove = svg.onpointerdown = e => {
    const f = (e.clientX - svg.getBoundingClientRect().left - X) / (W - 2 * X);
    const d = Math.max(1, Math.min(last, Math.round(f * 30) + 1));
    $('hair').setAttribute('d', 'M' + x(d) + ' ' + T + 'V' + (H - B));
    point(d);
    $('legend').textContent = 'Hasta el ' + d + ': ' + money(a[d], S.cur) + (hasPrev ? ' (' + monthOf(pm) + ': ' + money(p[Math.min(d, p.length - 1)], S.cur) + ')' : '');
  };
  svg.onpointerleave = svg.onpointercancel = rest;
  rest();
}

function renderCats() {
  const v = $('vResumen');
  if (!S.loaded) { v.innerHTML = ''; return; }
  const can = '<section class="do" aria-label="Qué podés hacer"><div class="main"><button class="primary" data-new="gasto">' + icon('M12 19V5M6 11l6-6 6 6') + 'Cargar gasto</button><button class="soft" data-new="ingreso">' + icon('M12 5v14M6 13l6 6 6-6') + 'Cargar ingreso</button></div><div class="more">' +
    [['metas', 'Ahorrar', 'M12 3v18M17 7H9.500a3 3 0 0 0 0 6h5a3 3 0 0 1 0 6H6'], ['tarjetas', 'Pagar', 'M3 6h18v12H3zM3 10h18M7 14h4'], ['cambio', 'Convertir', 'M4 8h15l-4-4M20 16H5l4 4'], ['mercado', 'Mercado', 'M4 17l6-6 4 4 6-8M15 7h5v5']]
      .map(([h, n, d]) => '<button data-to="' + h + '"><span class="cat">' + icon(d) + '</span>' + n + '</button>').join('') + '</div></section>';
  const tip = can + mango.card(!!reminder()), out = pick(S.ym, 'gasto');
  if (!out.length) {
    v.innerHTML = tip + '<div class="empty"><h2>' + (S.movs.length ? 'No hay gastos en ' + monthOf(S.ym) : 'Cargá tu primer gasto') + '</h2><p>' +
      (S.movs.length ? 'Cuando cargues uno, acá vas a ver en qué se fue la plata.' : 'Poné el monto, elegí en qué fue y listo. Acá vas a ver en qué se va la plata cada mes.') +
      '</p></div>';
    return;
  }
  v.innerHTML = tip + '<h2>En qué se fue</h2>' + bars(out, S.cur, 'gasto');
}

// Barras por categoría de una lista con { cat, cents }
function bars(list, cur, word, tag = 'button') {
  const by = {}, all = sum(list);
  for (const m of list) (by[m.cat] ||= []).push(m);
  const rows = Object.entries(by).map(([id, l]) => ({ id, n: l.length, t: sum(l) })).sort((a, b) => b.t - a.t);
  return rows.map(r => {
    const c = catOf(r.id), pc = Math.round(r.t / all * 100);
    return '<' + tag + ' class="bar" data-cat="' + esc(r.id) + '"><span class="cat">' + icon(c.d || TAG) + '</span><span><span class="l"><span>' + esc(c.name) + '</span><span>' + money(r.t, cur) + '</span></span>' +
      '<span class="t"><i style="width:' + r.t / rows[0].t * 100 + '%"></i></span><small>' + (pc || 'Menos de 1') + '% · ' + r.n + ' ' + word + (r.n === 1 ? '' : 's') + '</small></span></' + tag + '>';
  }).join('');
}

/* ---------- movimientos ---------- */
function small(m, c) {
  const card = S.cards.find(k => k.id === m.card);
  const t = [m.note && c.name, card && card.name + (m.fees > 1 ? ' en ' + m.fees + ' cuotas' : '')].filter(Boolean).join(' · ');
  return t && '<small>' + esc(t) + '</small>';
}
function renderList() {
  const q = fold(S.q.trim());
  $('chip').hidden = !S.cat;
  if (S.cat) $('chip').textContent = catOf(S.cat).name + '  ×';
  let l = S.movs.filter(m => (!S.cat || m.cat === S.cat) && (q ? fold(m.note + ' ' + catOf(m.cat).name + ' ' + plain(m.cents) + ' ' + m.cents / 100).includes(q) : m.cur === S.cur && m.date.startsWith(S.ym)));
  l.sort((a, b) => b.date.localeCompare(a.date) || b.at - a.at);
  const more = l.length - 300;
  l = l.slice(0, 300);
  if (!l.length) {
    $('list').innerHTML = S.loaded ? '<div class="empty"><h2 style="margin-top:20px">' + (q ? 'No encontré nada' : 'Sin movimientos en ' + monthOf(S.ym)) + '</h2><p>' + (q ? 'Probá con otra palabra, una categoría o un monto.' : 'Tocá el botón + para cargar uno.') + '</p></div>' : '';
    return;
  }
  let html = '', d = '';
  for (const m of l) {
    if (m.date !== d) {
      d = m.date;
      const t = l.filter(o => o.date === d && o.type === 'gasto' && o.cur === S.cur);
      html += '<div class="day"><span>' + dayLabel(d) + '</span><span>' + (t.length ? money(sum(t), S.cur) : '') + '</span></div>';
    }
    const c = catOf(m.cat), inc = m.type === 'ingreso';
    html += '<button class="mov" data-id="' + esc(m.id) + '"><span class="cat">' + icon(c.d || TAG) + '</span><span class="n">' + esc(m.note || c.name) + small(m, c) + '</span><span class="v' + (inc ? ' i' : '') + '">' + (inc ? '+' : '') + money(m.cents, m.cur) + '</span></button>';
  }
  $('list').innerHTML = html + (more > 0 ? '<p>Hay ' + more + ' más. Buscá algo más específico para verlos.</p>' : '');
}

/* ---------- cargar y editar ---------- */
function openForm(f) {
  F = f;
  F.pay ||= F.card ? 'card' : 'cash';
  $('fAmount').value = f.amount; $('fNote').value = f.note; $('fDate').value = f.date || today();
  $('newCat').hidden = true; $('fNewCat').value = ''; $('err').hidden = true;
  $('sheetT').textContent = f.id ? 'Editar movimiento' : f.credit ? 'Pagar cuota' : 'Nuevo movimiento';
  $('del').hidden = !f.id;
  $('fFees').value = f.fees > 1 ? f.fees : '';
  $('typeSeg').hidden = !!f.credit; $('fCur').disabled = !!f.credit;
  renderForm();
  if (!$('sheet').open) $('sheet').showModal();
  if (!f.id && !f.credit) $('fAmount').focus();
}
// date queda vacía si no se tocó, así se toma el día en que se guarda.
const blank = () => ({ id: null, type: 'gasto', cur: S.cur, cat: null, amount: '', note: '', date: '', card: '', fees: 1 });

function renderForm() {
  for (const b of document.querySelectorAll('[data-type]')) b.setAttribute('aria-pressed', b.dataset.type === F.type);
  $('fCur').textContent = SIGN[F.cur];
  $('cats').innerHTML = allCats().filter(c => c.type === F.type && (!c.hidden || c.id === F.cat))
    .map(c => '<button type="button" data-pick="' + esc(c.id) + '" aria-pressed="' + (c.id === F.cat) + '">' + icon(c.d || TAG) + esc(c.name) + '</button>').join('') +
    '<button type="button" id="openCat">' + icon('M12 5v14M5 12h14') + 'Nueva</button>';
  renderPay();
  $('hideCat').hidden = !S.cats.some(c => c.id === F.cat && !c.hidden);
}
function renderPay() {
  const on = F.pay === 'card';
  $('payRow').hidden = F.type !== 'gasto' || !!F.credit;
  for (const b of $('paySeg').children) b.setAttribute('aria-pressed', (b.dataset.pay === 'card') === on);
  $('cardBox').hidden = !on;
  const gone = F.card && !S.cards.some(c => c.id === F.card);
  $('cardPick').innerHTML = S.cards.concat(gone ? { id: F.card, name: 'Tarjeta borrada' } : []).map(c => '<button type="button" data-card="' + esc(c.id) + '" aria-pressed="' + (c.id === F.card) + '">' + esc(c.name) + '</button>').join('') +
    '<button type="button" data-card="+">+ Agregar tarjeta</button>';
  $('feesL').hidden = !F.card;
  feesHint();
}
const newCard = () => cards.open({ id: null }, id => { if (F) { F.pay = 'card'; F.card = id; $('err').hidden = true; renderPay(); } });
function feesHint() {
  const n = +$('fFees').value, c = toCents($('fAmount').value), on = !$('payRow').hidden && F.pay === 'card' && F.card && n > 1 && c > 0;
  $('feesHint').hidden = !on;
  if (on) $('feesHint').textContent = 'El monto es el total: ' + n + ' cuotas de ' + money(Math.floor(c / n), F.cur);
}
function fail(t) { $('err').textContent = t; $('err').hidden = false; $('err').scrollIntoView({ block: 'center' }); }

// Guarda, avisa si tarda y deja reintentar si falla: nunca se pierde en silencio.
function write(op, okText, undo) {
  const slow = setTimeout(() => toast('Hay poca señal. Dejá la app abierta hasta que termine de guardar.', null, null, true), 6000);
  return op().then(() => { clearTimeout(slow); if (okText) toast(okText, undo && 'Deshacer', undo); return true; }, () => {
    clearTimeout(slow);
    toast('No se pudo guardar.', 'Reintentar', () => write(op, okText, undo), true);
    return false;
  });
}
let tt;
function toast(text, label, act, stay) {
  const [s, b] = $('toast').children;
  clearTimeout(tt);
  s.textContent = text; b.hidden = !label; b.textContent = label || '';
  b.onclick = () => { $('toast').hidden = true; act(); };
  $('toast').hidden = false;
  if (!stay) tt = setTimeout(() => { $('toast').hidden = true; }, 5000);
}
const body = ({ id, ...m }) => m;

$('form').onsubmit = e => {
  e.preventDefault();
  if (!store) return fail('Todavía no se abrieron tus datos. Probá de nuevo en un momento.');
  const cents = toCents($('fAmount').value);
  if (!cents) { fail('Poné el monto.'); $('fAmount').focus(); return; }
  if (!F.cat) return fail(F.type === 'gasto' ? 'Elegí en qué fue.' : 'Elegí de dónde vino.');
  if (F.type === 'gasto' && !F.credit && F.pay === 'card' && !F.card) return fail('Elegí con qué tarjeta pagaste.');
  const old = S.movs.find(m => m.id === F.id), id = F.id || newId();
  const doc = { type: F.type, cur: F.cur, cat: F.cat, cents, note: $('fNote').value.trim(), date: F.date || today(), at: old ? old.at : Date.now() };
  const isNew = !F.id, credit = F.credit;
  if (credit) doc.credit = credit;
  const card = doc.type === 'gasto' && !credit && F.pay === 'card' && S.cards.find(c => c.id === F.card);
  if (card) { doc.card = card.id; doc.fees = Math.min(60, Math.max(1, +$('fFees').value || 1)); }
  // si la tarjeta se borró, la compra conserva la referencia por si se recupera
  else if (F.pay === 'card' && old?.card && F.card === old.card && doc.type === 'gasto') { doc.card = old.card; doc.fees = old.fees; }
  $('sheet').close();
  S.ym = doc.date.slice(0, 7); S.cur = doc.cur;
  write(() => store.put('movs', id, doc), isNew ? credit ? 'Cuota pagada' : (card ? 'Gasto guardado. Entra en el resumen de ' + monthOf(firstStatement(card, doc.date)) : doc.type === 'gasto' ? 'Gasto guardado' : 'Ingreso guardado') : 'Cambios guardados');
  render();
};
$('del').onclick = () => {
  const m = S.movs.find(o => o.id === F.id);
  $('sheet').close();
  if (m) write(() => store.del('movs', m.id), 'Movimiento borrado', () => write(() => store.put('movs', m.id, body(m)), 'Movimiento recuperado'));
};
$('close').onclick = () => $('sheet').close();
$('sheet').onclick = e => { if (e.target === $('sheet')) $('sheet').close(); };
$('sheet').addEventListener('close', () => { F = null; });
$('fCur').onclick = () => { F.cur = F.cur === 'ARS' ? 'USD' : 'ARS'; renderForm(); };
$('paySeg').onclick = e => {
  if (!e.target.dataset.pay) return;
  F.pay = e.target.dataset.pay; $('err').hidden = true;
  // con una sola tarjeta no hay nada que elegir; sin ninguna, se agrega acá mismo
  if (F.pay === 'card' && !F.card && S.cards.length === 1) F.card = S.cards[0].id;
  renderPay();
  if (F.pay === 'card' && !S.cards.length && !F.card) newCard();
};
$('cardPick').onclick = e => {
  const id = e.target.dataset.card;
  if (id === '+') return newCard();
  if (id) { F.card = id; $('err').hidden = true; renderPay(); }
};
$('fFees').oninput = e => { e.target.value = e.target.value.replace(/\D/g, ''); feesHint(); };
$('fDate').onchange = () => { F.date = $('fDate').value; };
const typeAmount = e => {
  const el = e.target;
  let v = el.value, at = el.selectionStart;
  // muchos teclados solo tienen punto: al escribirlo vale como coma decimal
  if (e.data === '.' && v[at - 1] === '.') v = v.slice(0, at - 1) + (v.includes(',') ? '' : ',') + v.slice(at);
  const tail = v.slice(at).replace(/\./g, '').length, t = tidyAmount(v);
  let i = t.length;
  for (let k = tail; k > 0 && i > 0; i--) if (t[i - 1] !== '.') k--;
  el.value = t; el.setSelectionRange(i, i);
  $('err').hidden = true;
};
$('fAmount').oninput = e => { typeAmount(e); feesHint(); };
$('typeSeg').onclick = e => {
  const t = e.target.dataset.type;
  if (t && t !== F.type) { F.type = t; F.cat = null; renderForm(); }
};
$('cats').onclick = e => {
  const b = e.target.closest('button');
  if (!b) return;
  if (b.id === 'openCat') { $('newCat').hidden = false; $('fNewCat').focus(); return; }
  F.cat = b.dataset.pick; $('err').hidden = true; renderForm();
};
function addCat() {
  const name = $('fNewCat').value.trim();
  if (!name || !store) return;
  const same = allCats().find(c => c.type === F.type && fold(c.name) === fold(name));
  const id = same ? same.id : newId();
  if (!same || same.hidden) {
    const doc = { type: F.type, name };
    S.cats = S.cats.filter(c => c.id !== id).concat({ ...doc, id });
    write(() => store.put('cats', id, doc));
  }
  F.cat = id; $('fNewCat').value = ''; $('newCat').hidden = true; $('err').hidden = true;
  renderForm();
}
$('addCat').onclick = addCat;
$('fNewCat').onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); addCat(); } };
$('hideCat').onclick = () => {
  const c = S.cats.find(o => o.id === F.cat);
  F.cat = null;
  // se oculta en vez de borrarse: los movimientos viejos conservan el nombre
  S.cats = S.cats.map(o => o.id === c.id ? { ...o, hidden: true } : o);
  write(() => store.put('cats', c.id, { type: c.type, name: c.name, hidden: true }));
  renderForm();
};

/* ---------- navegación ---------- */
const VIEWS = ['resumen', 'movimientos', 'creditos', 'cambio', 'tarjetas', 'inversiones', 'metas', 'alquiler', 'calculadora', 'interes', 'mercado'];
$('tTools').onclick = () => { location.hash = 'calculadora'; };
$('subs').onclick = e => { if (e.target.dataset.go) location.hash = e.target.dataset.go; };
const go = () => { const h = location.hash.slice(1); S.view = VIEWS.includes(h) ? h : 'resumen'; if (S.view !== 'movimientos') S.cat = null; render(); $('main').scrollTop = 0; };
addEventListener('hashchange', go);
$('prev').onclick = () => { S.ym = shiftMonth(S.ym, -1); render(); };
$('next').onclick = () => { S.ym = shiftMonth(S.ym, 1); render(); };
$('curSeg').onclick = e => { if (e.target.dataset.cur) { S.cur = e.target.dataset.cur; render(); } };
$('add').onclick = () => openForm(blank());
$('vResumen').onclick = e => {
  const add = e.target.closest('[data-new]'), to = e.target.closest('[data-to]');
  if (add) return openForm({ ...blank(), type: add.dataset.new });
  if (to) { location.hash = to.dataset.to; return; }
  if (e.target.closest('[data-tip]')) { mango.next(); return renderCats(); }
  if (e.target.closest('[data-ask]')) return mango.open();
  const b = e.target.closest('[data-cat]');
  if (b) { S.cat = b.dataset.cat; S.q = $('q').value = ''; location.hash = 'movimientos'; }
};
$('list').onclick = e => { const b = e.target.closest('[data-id]'); if (b) editMov(b.dataset.id); };
function editMov(id) {
  const m = S.movs.find(o => o.id === id);
  if (m) openForm({ id: m.id, type: m.type, cur: m.cur, cat: m.cat, amount: plain(m.cents), note: m.note, date: m.date, credit: m.credit, card: m.card || '', fees: m.fees });
}
$('chip').onclick = () => { S.cat = null; renderList(); };
$('q').oninput = () => { S.q = $('q').value; renderList(); };
$('csv').onclick = async () => {
  const cell = s => '"' + String(s).replace(/^[=+\-@]/, "'$&").replace(/"/g, '""') + '"';
  const rows = [...S.movs].sort((a, b) => a.date.localeCompare(b.date) || a.at - b.at)
    .map(m => [m.date, m.type, cell(catOf(m.cat).name), m.cur, plain(m.cents).replace(/\./g, ''), cell(m.note), cell(S.cards.find(c => c.id === m.card)?.name || ''), m.fees].join(';'));
  try { await downloads.save({ filename: APP.toLowerCase() + '-' + today() + '.csv', data: '\ufeffFecha;Tipo;Categoría;Moneda;Monto;Nota;Tarjeta;Cuotas\r\n' + rows.join('\r\n') }); }
  catch (e) { if (e.code !== 'declined') toast(e.code === 'host_unavailable' ? 'Esta app no puede guardar archivos. Abrí el enlace en Chrome o en una computadora.' : 'No se pudo exportar. Probá de nuevo.'); }
};
const ro = new ResizeObserver(() => { if (S.loaded && S.view === 'resumen') renderHero(today().slice(0, 7)); });
ro.observe($('main'));

const ctx = { $, S, write, typeAmount, openForm, editMov, bars, render, store: () => store };
ctx.owlSays = t => '<aside class="mango">' + owl() + '<div class="say"><p>' + esc(t) + '</p><div class="acts"></div></div></aside>';
const goals = makeGoals(ctx), credits = makeCredits(ctx), cards = makeCards(ctx), invest = makeInvest(ctx), fx = makeRates(ctx), rent = makeRent(ctx), tools = makeTools(ctx), mkt = makeMarket(ctx), mango = makeMango(ctx);
$('mT').textContent = MASCOT;

// Precios de todo el mercado: un código que no figura no existe.
const market = () => S.market && { ...Object.fromEntries(S.inv.filter(v => v.sym).map(v => [v.sym, { missing: true }])), ...S.market };

/* ---------- arranque ---------- */
async function start(was) {
  if (was?.ym) { S.ym = was.ym; S.cur = was.cur; }
  else if (demo.on) S.ym = demo.month();
  go();
  const s = openStore({
    data({ movs, cats, creds, cfg, cards: cs, inv, goals: gs, saves }) {
      S.movs = movs.map(m => ({ note: '', at: 0, ...m, fees: Number.isInteger(m.fees) && m.fees > 0 ? Math.min(m.fees, 60) : 1 })).filter(okMov);
      S.cats = cats.filter(c => c.name);
      S.creds = creds.filter(credits.ok);
      S.cards = cs.filter(cards.ok);
      S.inv = inv.filter(invest.ok);
      S.goals = gs.filter(goals.ok);
      S.saves = saves.filter(goals.okSave);
      S.cfg = cfg.find(c => c.id === 'cambio') || {};
      S.fav = (cfg.find(c => c.id === 'mercado')?.fav || []).filter(s => typeof s === 'string');
      S.rent = cfg.find(c => c.id === 'alquiler') || null;
      S.prices = market() || cfg.find(c => c.id === 'precios')?.list || {};
      const first = !S.loaded;
      S.loaded = true; render();
      if (first && was?.form) openForm(was.form);
      else if (first && was?.credit) credits.open(was.credit);
      else if (first && was?.inv) invest.open(was.inv);
      else if (first && was?.goal) goals.open(was.goal);
      if (first && was?.card) cards.open(was.card, F && (id => { if (F) { F.pay = 'card'; F.card = id; renderPay(); } }));
      else if (F && !$('sheet').contains(document.activeElement)) renderForm();
    },
    rates(r) { S.rates = r; if (['cambio', 'mercado'].includes(S.view)) render(); },
    indices(x) { S.idx = x; if (['creditos', 'alquiler', 'resumen'].includes(S.view)) render(); },
    indexes(x) { S.indexes = x || {}; if (S.view === 'mercado') render(); },
    prices(l) { S.market = l; S.prices = market(); if (S.loaded) render(); },
    problem(t) { $('notice').textContent = t || ''; $('notice').hidden = !t; }
  });
  store = await s;
  if (store && BACKEND.url && !window.claude?.use) { mango.outside(); if (!demo.on) welcome(); }
  if (window.claude?.use) {
    claude.use('sample').then(f => { mango.use(f); render(); });
    claude.use('downloads').then(f => { downloads = f; render(); });
  }
  render();
}
const hot = window.claude?.hot;
hot?.snapshot?.(() => ({ ym: S.ym, cur: S.cur, form: F && { ...F, amount: $('fAmount').value, note: $('fNote').value, fees: +$('fFees').value || 1 }, credit: credits.draft(), card: cards.draft(), inv: invest.draft(), goal: goals.draft() }));
if (hot?.ready) hot.ready(start); else start(hot?.data);
}
