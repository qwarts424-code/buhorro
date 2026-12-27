// Inversiones. { name, kind, cur, put (aporte neto, centavos), value (centavos), at (día del valor) }
// Con `sym` y `qty` el valor sale del precio del mercado, que llega en cfg/precios: { list: { SYM: { p, per, cur, at } | { missing } } }
// (`per`: por cuántas unidades se publica el precio: 1 acción, 100 nominales de un bono, 1000 cuotapartes).
// Un plazo fijo guarda además { rate (TNA en %), from, to } y su valor se calcula solo.
// `flows` es la plata que salió (+) o volvió (−) a lo disponible: [{ date, own, cur, cents, init? }].
// `own` está en la moneda de la inversión; `cur` y `cents`, en lo que se pagó o cobró (dólares comprados con pesos).
// Lo que ya se tenía antes de usar la app no lleva flujo. `closed`: plazo fijo cobrado, solo queda por sus flujos.
const invested = (inv, cur, ym, day = '9999') => inv.flatMap(v => Array.isArray(v.flows) ? v.flows : [])
  .filter(f => f.cur === cur && Number.isSafeInteger(f.cents) && f.date.startsWith(ym) && f.date <= day).reduce((a, f) => a + f.cents, 0);
const AUTO = {
  acciones: ['Código', 'Cantidad', 'Por ejemplo, GGAL o AAPL. Con el código y la cantidad, el valor se actualiza solo.'],
  bonos: ['Código', 'Nominales', 'Por ejemplo, AL30. Con el código y los nominales, el valor se actualiza solo.'],
  fondo: ['Nombre exacto', 'Cuotapartes', 'Por ejemplo, Mercado Fondo - Clase A. Con el nombre y las cuotapartes, el valor se actualiza solo.']
};
const toNum = s => +s.replace(/\./g, '').replace(',', '.') || 0;
const showNum = n => String(n).replace('.', ',');
const KINDS = { fijo: 'Plazo fijo', fondo: 'Fondo o billetera', dolar: 'Dólares guardados', acciones: 'Acciones o CEDEARs', bonos: 'Bonos', otra: 'Otra' };
const utc = iso => Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8));
const daysTo = (a, b) => Math.round((utc(b) - utc(a)) / 864e5);
const priceOf = (v, prices) => {
  const x = v.sym && v.qty > 0 && prices?.[v.sym];
  return x && x.p > 0 && x.per > 0 && (!x.cur || x.cur === v.cur) ? x : null;
};
function worth(v, day, prices) {
  const x = priceOf(v, prices);
  if (x) return Math.round(v.qty * x.p / x.per * 100);
  if (v.kind !== 'fijo') return v.value;
  const end = day > v.to ? v.to : day;
  return v.put + Math.round(v.put * v.rate / 100 / 365 * Math.max(0, daysTo(v.from, end)));
}

function makeInvest({ $, S, write, typeAmount, store }) {
  let D = null, M = null;
  const iso = /^\d{4}-\d\d-\d\d$/;
  const ok = v => v.name && KINDS[v.kind] && SIGN[v.cur] && Number.isSafeInteger(v.put) &&
    (v.kind === 'fijo' ? v.rate >= 0 && iso.test(v.from) && iso.test(v.to) : Number.isSafeInteger(v.value) && iso.test(v.at));
  const pct = n => (n < 0 ? '−' : '+') + Math.abs(n).toLocaleString('es-AR', { maximumFractionDigits: 1 }) + '%';
  const gain = (g, cur, put) => (g > 0 ? 'Ganaste ' : g < 0 ? 'Perdiste ' : 'Sin cambios') + (g ? money(Math.abs(g), cur) + (put > 0 ? ' (' + pct(g / put * 100) + ')' : '') : '');

  function render() {
    const day = today(), l = S.inv.filter(v => !v.closed).map(v => ({ v, now: worth(v, day, S.prices) }));
    const t = cur => l.filter(o => o.v.cur === cur).reduce((a, o) => ({ now: a.now + o.now, put: a.put + o.v.put, n: a.n + 1 }), { now: 0, put: 0, n: 0 });
    const ars = t('ARS'), usd = t('USD'), main = ars.n || !usd.n ? 'ARS' : 'USD', a = main === 'ARS' ? ars : usd;
    const big = money(a.now, main), q = S.cfg.quote === 'mep' ? 'mep' : 'oficial', r = S.rates?.[q];
    $('sum').innerHTML = '<p class="lead">Tenés invertido</p><p class="big' + (big.length > 12 ? ' l' : '') + '">' + big + '</p>' +
      (a.n ? '<p class="vs">' + gain(a.now - a.put, main, a.put) + '</p>' : '') +
      (ars.n && usd.n ? '<div class="two"><p>En dólares<b>' + money(usd.now, 'USD') + '</b></p>' + (r ? '<p>Todo, al ' + (q === 'mep' ? 'MEP' : 'oficial') + '<b>' + money(Math.round(ars.now + usd.now * r.compra), 'ARS') + '</b></p>' : '') + '</div>' : '');
    if (!l.length) {
      $('vInv').innerHTML = '<div class="empty"><h2>Cargá tu primera inversión</h2><p>Un plazo fijo, un fondo, dólares, bonos o acciones. Vas a ver cuánto pusiste, cuánto vale y cuánto ganaste.</p><button class="primary" data-newinv>Cargar una inversión</button></div>';
      return;
    }
    $('vInv').innerHTML = l.sort((x, y) => x.v.cur.localeCompare(y.v.cur) || y.now - x.now).map(({ v, now }) => {
      const x = priceOf(v, S.prices), raw = v.sym && S.prices[v.sym], g = now - v.put, old = v.kind !== 'fijo' && daysTo(v.at, day), end = v.kind === 'fijo' && worth(v, v.to);
      return '<article class="cred"><div class="l"><h2>' + esc(v.name) + '</h2><button class="soft" data-editinv="' + esc(v.id) + '" aria-label="Editar ' + esc(v.name) + '">Editar</button></div><p>' + KINDS[v.kind] + '</p>' +
        '<div class="two"><p>Pusiste<b>' + money(v.put, v.cur) + '</b></p><p>Vale<b>' + money(now, v.cur) + '</b></p></div>' +
        '<p class="' + (g > 0 ? 'done' : g < 0 ? 'late' : '') + '">' + gain(g, v.cur, v.put) + '</p>' +
        (v.kind === 'fijo' ? '<p>' + (v.to <= day ? 'Venció: ' : 'Vence: ') + dayLabel(v.to).toLowerCase() + (v.to > day ? '. Vas a cobrar ' + money(end, v.cur) : '') + '</p>' + (v.to <= day ? '<button class="primary add" data-cash="' + esc(v.id) + '">Ya lo cobré</button>' : '') :
          (x ? '<p>' + esc(showNum(v.qty)) + ' de ' + esc(v.sym) + ' a ' + SIGN[v.cur] + '\u00a0' + x.p.toLocaleString('es-AR', { maximumFractionDigits: 2 }) + (x.per > 1 ? ' cada ' + x.per : '') + ', precio del ' + +x.at.slice(8, 10) + '/' + +x.at.slice(5, 7) + '</p><div class="pay"><button class="soft" data-flow="' + esc(v.id) + '">Comprar o vender</button></div>' :
          (v.sym ? '<p' + (raw ? ' class="late">' : '>') + (raw?.missing ? 'No encontré el precio de ' + esc(v.sym) + '. Revisá el código.' : raw ? 'El precio de ' + esc(v.sym) + ' está en otra moneda. Cambiá la moneda de la inversión.' : 'Todavía no llegó el precio de ' + esc(v.sym) + '. Se busca de lunes a viernes a la tarde.') + '</p>' : '') +
          '<p>Valor cargado ' + (old > 0 ? 'hace ' + old + (old === 1 ? ' día' : ' días') : 'hoy') + '</p><div class="pay"><button class="soft" data-val="' + esc(v.id) + '">Actualizar valor</button><button class="soft" data-flow="' + esc(v.id) + '">Sumar o retirar</button></div>')) + '</article>';
    }).join('') + '<button class="soft add" data-newinv>Agregar otra inversión</button><p class="hint" style="margin-top:14px">Acciones, CEDEARs, bonos y fondos se actualizan una vez por día hábil si cargás el código y la cantidad. El resto lo actualizás vos. El plazo fijo se calcula con su tasa. Lo que invertís se descuenta de lo que te queda en el Resumen, pero no cuenta como gasto.</p>';
  }

  const kindFields = () => {
    const f = $('iKind').value === 'fijo';
    $('iFijo').hidden = !f; $('iValueL').hidden = f;
    const a = AUTO[$('iKind').value];
    $('iAuto').hidden = !a;
    for (const b of $('iSrc').children) b.setAttribute('aria-pressed', b.dataset.src === D.Src);
    $('iPesosL').hidden = !(D.cur === 'USD' && D.Src === 'now');
    if (a) { $('iSymL').firstChild.textContent = a[0]; $('iQtyL').firstChild.textContent = a[1]; $('iHint').textContent = a[2]; }
  };
  const KEYS = ['Name', 'Kind', 'Put', 'Value', 'Rate', 'From', 'To', 'Sym', 'Qty', 'Pesos'];
  function open(d, focus) {
    D = d;
    $('iT').textContent = d.id ? 'Editar inversión' : 'Nueva inversión';
    for (const k of KEYS) $('i' + k).value = d[k] ?? '';
    if (!$('iKind').value) $('iKind').value = 'fijo';
    $('iCur').textContent = SIGN[d.cur];
    // con movimientos cargados, cambiar la moneda mezclaría pesos y dólares
    $('iCur').disabled = !!S.inv.find(v => v.id === d.id)?.flows?.length;
    $('iDel').hidden = !d.id; $('iErr').hidden = true;
    kindFields();
    if (!$('iSheet').open) $('iSheet').showModal();
    if (focus || !d.id) { $(focus || 'iName').focus(); if (focus) $(focus).select(); }
  }
  const draft = () => D && Object.assign({ id: D.id, cur: D.cur, Src: D.Src }, ...KEYS.map(k => ({ [k]: $('i' + k).value })));
  const first = v => v?.flows?.find(f => f.init);
  const asForm = v => ({ id: v.id, cur: v.cur, Src: first(v) ? 'now' : 'had', Pesos: v.cur === 'USD' && first(v)?.cur === 'ARS' ? plain(first(v).cents) : '', Name: v.name, Kind: v.kind, Put: plain(v.put), Value: v.kind === 'fijo' ? '' : plain(v.value), Rate: v.rate == null ? '' : String(v.rate).replace('.', ','), From: v.from, To: v.to, Sym: v.sym || '', Qty: v.qty ? showNum(v.qty) : '' });

  $('vInv').onclick = e => {
    const b = e.target.closest('button');
    if (!b) return;
    const d = b.dataset;
    if ('newinv' in d) return open({ id: null, cur: 'ARS', From: today() });
    const v = S.inv.find(o => o.id === (d.editinv || d.val || d.flow || d.cash));
    if (!v) return;
    if (d.cash) {
      const { id, ...doc } = v, got = worth(v, today());
      const next = { ...doc, closed: true, flows: [...(v.flows || []), { date: today(), own: -got, cur: v.cur, cents: -got }] };
      return write(() => store().put('inv', id, next), 'Cobrado. Ya figura en lo que te queda', () => write(() => store().put('inv', id, doc), 'Plazo fijo recuperado'));
    }
    if (d.flow) { M = v; $('fT').textContent = v.name; $('fCurI').textContent = SIGN[v.cur]; $('fFlow').value = ''; $('fQty').value = ''; $('fQtyL').hidden = !v.sym; $('fQtyL').firstChild.textContent = (AUTO[v.kind]?.[1] || 'Cantidad') + ' que comprás o vendés'; $('fPesos').value = ''; $('fPesosL').hidden = v.cur !== 'USD'; $('fErr').hidden = true; $('fSheet').showModal(); return $('fFlow').focus(); }
    open(asForm(v), d.val && 'iValue');
  };
  $('iForm').onsubmit = e => {
    e.preventDefault();
    const bad = (t, id) => { $('iErr').textContent = t; $('iErr').hidden = false; $(id).focus(); };
    const kind = $('iKind').value, v = { name: $('iName').value.trim(), kind, cur: D.cur, put: toCents($('iPut').value) };
    if (!v.name) return bad('Poné un nombre.', 'iName');
    const old = S.inv.find(o => o.id === D.id);
    // el aporte neto puede ser cero o negativo si ya se retiró más de lo que se puso: no se pisa si no se tocó
    if (old && $('iPut').value === plain(old.put)) v.put = old.put;
    else if (!v.put) return bad('Poné cuánta plata pusiste.', 'iPut');
    if (kind === 'fijo') {
      const rate = $('iRate').value.replace(',', '.');
      Object.assign(v, { rate: +rate, from: $('iFrom').value, to: $('iTo').value });
      if (!rate || !(v.rate >= 0 && v.rate < 1000)) return bad('Poné la tasa anual (TNA), por ejemplo 30.', 'iRate');
      if (!v.from) return bad('Poné cuándo empezó.', 'iFrom');
      if (!v.to || v.to <= v.from) return bad('El vencimiento tiene que ser después del comienzo.', 'iTo');
    } else {
      const s = $('iValue').value;
      if (AUTO[kind]) {
        const sym = $('iSym').value.trim(), qty = toNum($('iQty').value);
        if (sym && !qty) return bad('Poné la cantidad que tenés.', 'iQty');
        if (!sym && qty) return bad('Poné el código para buscar el precio.', 'iSym');
        if (sym) { v.sym = kind === 'fondo' ? sym : sym.toUpperCase().replace(/\s/g, ''); v.qty = qty; }
      }
      v.value = s ? toCents(s) : v.put; v.at = today();
      if (old && old.kind !== 'fijo' && v.value === old.value && s === D.Value) v.at = old.at;
    }
    if (!D.Src) return bad('Elegí si la plata la ponés ahora o si ya la tenías invertida.', 'iSrc');
    v.flows = (old?.flows || []).filter(f => !f.init);
    if (D.Src === 'now') {
      // el aporte inicial es lo que no entró después con "Sumar o retirar"
      const own = v.put - v.flows.reduce((a, f) => a + f.own, 0), pesos = v.cur === 'USD' ? toCents($('iPesos').value) : 0;
      if (own) v.flows.unshift({ init: true, date: kind === 'fijo' ? v.from : first(old)?.date || today(), own, cur: pesos ? 'ARS' : v.cur, cents: pesos || own });
    }
    if (!store()) return bad('Todavía no se abrieron tus datos. Probá de nuevo en un momento.', 'iName');
    const id = D.id || newId();
    $('iSheet').close();
    write(() => store().put('inv', id, v), 'Inversión guardada');
  };
  $('iDel').onclick = () => {
    const v = S.inv.find(o => o.id === D.id);
    $('iSheet').close();
    if (!v) return;
    const { id, ...d } = v;
    write(() => store().del('inv', id), 'Inversión borrada', () => write(() => store().put('inv', id, d), 'Inversión recuperada'));
  };
  $('fForm').onsubmit = e => {
    e.preventDefault();
    const n = toCents($('fFlow').value), out = e.submitter?.dataset.out != null, { id, ...d } = M;
    const bad = t => { $('fErr').textContent = t; $('fErr').hidden = false; };
    if (!n) return bad('Poné el monto.');
    const q = d.sym ? toNum($('fQty').value) : 0, x = priceOf(d, S.prices);
    if (d.sym && !q) return bad('Poné la cantidad.');
    if (d.sym && out && q > d.qty) return bad('No podés vender más de lo que tenés: ' + showNum(d.qty) + '.');
    if (!x && out && n > d.value) return bad('No podés retirar más de lo que vale: ' + money(d.value, d.cur) + '.');
    const k = out ? -n : n, pesos = d.cur === 'USD' ? toCents($('fPesos').value) : 0;
    const flows = [...(d.flows || []), { date: today(), own: k, cur: pesos ? 'ARS' : d.cur, cents: pesos ? out ? -pesos : pesos : k }];
    // guarda el último valor de mercado, por si después falta el precio
    const now = worth(d, today(), S.prices);
    if (d.sym) d.qty = +(d.qty + (out ? -q : q)).toFixed(6);
    $('fSheet').close();
    write(() => store().put('inv', id, { ...d, flows, put: d.put + k, value: Math.max(0, now + k) }), out ? 'Retiro guardado' : 'Aporte guardado');
  };
  for (const [s, x] of [['iSheet', 'iX'], ['fSheet', 'fX']]) {
    $(x).onclick = () => $(s).close();
    $(s).onclick = e => { if (e.target === $(s)) $(s).close(); };
  }
  $('iSheet').addEventListener('close', () => { D = null; });
  $('iCur').onclick = () => { D.cur = D.cur === 'ARS' ? 'USD' : 'ARS'; $('iCur').textContent = SIGN[D.cur]; kindFields(); };
  $('iSrc').onclick = e => { if (e.target.dataset.src) { D.Src = e.target.dataset.src; $('iErr').hidden = true; kindFields(); } };
  $('iKind').innerHTML = Object.entries(KINDS).map(([k, n]) => '<option value="' + k + '">' + n + '</option>').join('');
  $('iKind').onchange = kindFields;
  $('iPesos').oninput = $('fPesos').oninput = $('iPut').oninput = $('iValue').oninput = $('fFlow').oninput = typeAmount;
  $('iQty').oninput = $('fQty').oninput = e => { e.target.value = e.target.value.replace('.', ',').replace(/[^\d,]/g, ''); };
  $('iRate').oninput = e => { e.target.value = e.target.value.replace('.', ',').replace(/[^\d,]/g, ''); };
  return { render, open, draft, ok };
}
if (typeof module !== 'undefined') module.exports = { worth, daysTo, invested };
