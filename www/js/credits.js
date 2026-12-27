// Créditos en cuotas. Cada cuota pagada es un gasto con `credit: <id>`:
// borrar ese gasto del historial devuelve la cuota a pendiente.
// Crédito: { name, cur, cuota (centavos), n, before (pagadas antes de cargarlo), next (vencimiento de la cuota before+1), lent }
// En UVA: { uva: true, cur: 'ARS' } y cuota y lent son centésimos de UVA. En pesos se muestran al valor UVA del día.
const inUva = n => plain(n) + '\u00a0UVA';
// Tabla { 'AAAA-MM-DD': pesos } del BCRA, que publica por adelantado. Da el valor de ese día o el último anterior.
function uvaAt(table, day) {
  const k = Object.keys(table || {}).filter(d => d <= day && table[d] > 0).sort().pop();
  return k ? { v: table[k], day: k } : null;
}
function addMonths(iso, k) {
  const ym = shiftMonth(iso.slice(0, 7), k);
  return ym + '-' + pad(Math.min(+iso.slice(8), daysIn(ym)));
}
function creditState(c, movs, table, day = today()) {
  const pays = movs.filter(m => m.credit === c.id);
  const paid = Math.min(c.n, c.before + pays.length), left = c.n - paid;
  const due = left ? addMonths(c.next, paid - c.before) : null, end = left ? addMonths(c.next, c.n - 1 - c.before) : null;
  if (c.uva) {
    const now = uvaAt(table, day), pesos = n => now && Math.round(n * now.v / 100) * 100;
    // la cuota se paga al valor del día en que vence, si ya está publicado
    const then = due && table?.[due] ? { v: table[due], day: due } : null;
    return {
      paid, left, due, end, now, paidUva: paid * c.cuota, leftUva: left * c.cuota,
      paidCents: pesos(paid * c.cuota), leftCents: pesos(left * c.cuota), cuota: now && Math.round(c.cuota * now.v),
      dueCents: then && Math.round(c.cuota * then.v), interest: null, interestUva: c.lent ? c.n * c.cuota - c.lent : null
    };
  }
  const paidCents = c.before * c.cuota + pays.reduce((a, m) => a + m.cents, 0);
  return {
    paid, left, due, end, paidCents, leftCents: left * c.cuota, cuota: c.cuota, dueCents: c.cuota,
    interest: c.lent ? paidCents + left * c.cuota - c.lent : null
  };
}

function makeCredits({ $, S, write, typeAmount, openForm, store }) {
  let D = null; // crédito abierto en el formulario
  const ok = c => c.name && SIGN[c.cur] && Number.isSafeInteger(c.cuota) && c.cuota > 0 &&
    Number.isInteger(c.n) && c.n > 0 && Number.isInteger(c.before) && c.before >= 0 && /^\d{4}-\d\d-\d\d$/.test(c.next);

  function render() {
    const l = S.creds.map(c => ({ c, s: creditState(c, S.movs, S.idx.uva) }))
      .sort((a, b) => !a.s.left - !b.s.left || (a.s.due || '').localeCompare(b.s.due || ''));
    const owe = cur => l.filter(o => o.c.cur === cur).reduce((a, o) => a + (o.s.leftCents || 0), 0);
    const month = cur => l.filter(o => o.c.cur === cur && o.s.left).reduce((a, o) => a + (o.s.cuota || 0), 0);
    const curs = ['ARS', 'USD'].filter(k => owe(k));
    if (!curs.length) curs.push('ARS');
    const noVal = l.some(o => o.c.uva && !o.s.now), t = money(owe(curs[0]), curs[0]);
    $('sum').innerHTML = '<p class="lead">Te queda por pagar</p><p class="big' + (t.length > 12 ? ' l' : '') + '">' + t + '</p>' +
      (curs[1] ? '<p class="vs">y ' + money(owe('USD'), 'USD') + '</p>' : '') +
      (noVal ? '<p class="vs">Sin los créditos UVA: todavía no pude traer su valor</p>' : '') +
      '<div class="two"><p>En cuotas por mes<b>' + curs.map(k => money(month(k), k)).join('<br>') + '</b></p><p>Créditos activos<b>' + l.filter(o => o.s.left).length + '</b></p></div>';
    if (!l.length) {
      $('vCred').innerHTML = '<div class="empty"><h2>Cargá tu primer crédito</h2><p>Un préstamo, una compra en cuotas o la tarjeta. Vas a ver cuánto pagaste, cuánto falta y cuándo terminás.</p><button class="primary" data-newcred>Cargar un crédito</button></div>';
      return;
    }
    $('vCred').innerHTML = l.map(({ c, s }) => '<article class="cred"><div class="l"><h2>' + esc(c.name) + '</h2><button class="soft" data-edit="' + esc(c.id) + '" aria-label="Editar ' + esc(c.name) + '">Editar</button></div>' +
      '<div class="prog"><i style="width:' + s.paid / c.n * 100 + '%"></i></div><p>' + s.paid + ' de ' + c.n + ' cuotas pagadas</p>' +
      '<div class="two"><p>Pagaste' + sums(c, s.paidCents, s.paidUva) + '</p><p>Te queda' + sums(c, s.leftCents, s.leftUva) + '</p></div>' +
      (c.uva ? '<p>Cuota de ' + inUva(c.cuota) + (s.now ? '. Hoy son ' + money(s.cuota, 'ARS') + ', con la UVA a ' + money(Math.round(s.now.v * 100), 'ARS') + (s.now.day === today() ? '' : ' (' + shortDay(s.now.day) + ')') : '') + '</p>' : '') +
      (s.left ? '<p' + (s.due < today() ? ' class="late">Venció: ' : '>Próxima cuota: ') + dayLabel(s.due).toLowerCase() + (c.uva && s.dueCents && s.due > today() ? '. Ese día va a ser de ' + money(s.dueCents, 'ARS') : '') + '</p><p>Terminás en ' + monthOf(s.end) + ' de ' + s.end.slice(0, 4) + '</p>' : '<p class="done">Terminaste de pagarlo</p>') +
      (s.interest > 0 ? '<p>Vas a pagar ' + money(s.interest, c.cur) + ' más de lo que te prestaron</p>' : '') +
      (s.interestUva > 0 ? '<p>Vas a pagar ' + inUva(s.interestUva) + ' más de las que te prestaron</p>' : '') +
      (s.left ? '<button class="primary add" data-pay="' + esc(c.id) + '">Pagar cuota ' + (s.paid + 1) + (s.cuota ? ' de ' + money(s.cuota, c.cur) : '') + '</button>' : '') + '</article>').join('') +
      '<button class="soft add" data-newcred>Agregar otro crédito</button>';
  }

  const sums = (c, cents, uva) => !c.uva ? '<b>' + money(cents, c.cur) + '</b>' : cents === null ? '<b>' + inUva(uva) + '</b>' : '<b>' + money(cents, 'ARS') + '</b>' + inUva(uva);
  const shortDay = iso => +iso.slice(8) + ' de ' + monthOf(iso);
  const val = () => uvaAt(S.idx.uva, today())?.v;
  // cuota cargada, en centésimos de UVA, aunque se haya escrito en pesos
  const typedUva = () => { const x = toCents($('cCuota').value); return D.pesos ? val() ? Math.round(x / val()) : 0 : x; };

  function kind() {
    for (const b of $('cKind').children) {
      b.setAttribute('aria-pressed', b.dataset.kind === (D.uva ? 'UVA' : D.cur));
      // con pagos cargados, cambiar la moneda mezclaría pesos y dólares
      b.disabled = S.movs.some(m => D.id && m.credit === D.id);
    }
    $('cCur').textContent = D.uva && !D.pesos ? 'UVA' : SIGN[D.cur];
    $('cCur').disabled = !D.uva || !val();
    $('cLentT').textContent = D.uva ? 'UVA que te prestaron' : 'Te prestaron';
    hint();
  }
  function hint() {
    const x = typedUva();
    $('cHint').textContent = !D.uva ? 'Valor de cada cuota. Si cambia, lo ajustás al pagar.' :
      (!val() ? 'Valor de cada cuota en UVA.' : !x ? 'Valor de cada cuota en UVA. Si la sabés en pesos, tocá “UVA” para cambiar.' :
        D.pesos ? 'Son ' + inUva(x) + ' al valor de hoy.' : 'Hoy son ' + money(Math.round(x * val()), 'ARS') + '.') + ' En pesos sube con la inflación.';
  }

  function open(d) {
    D = d;
    $('cT').textContent = d.id ? 'Editar crédito' : 'Nuevo crédito';
    for (const k of ['Name', 'Cuota', 'N', 'Before', 'Next', 'Lent']) $('c' + k).value = d[k] ?? '';
    kind();
    $('cDel').hidden = !d.id; $('cErr').hidden = true;
    if (!$('cSheet').open) $('cSheet').showModal();
    if (!d.id) $('cName').focus();
  }
  const draft = () => D && { id: D.id, cur: D.cur, uva: D.uva, pesos: D.pesos, Name: $('cName').value, Cuota: $('cCuota').value, N: $('cN').value, Before: $('cBefore').value, Next: $('cNext').value, Lent: $('cLent').value };

  $('vCred').onclick = e => {
    const b = e.target.closest('button');
    if (!b) return;
    if ('newcred' in b.dataset) return open({ id: null, cur: 'ARS', Next: today() });
    const c = S.creds.find(o => o.id === (b.dataset.edit || b.dataset.pay));
    if (!c) return;
    if (b.dataset.edit) return open({ id: c.id, cur: c.cur, uva: !!c.uva, Name: c.name, Cuota: plain(c.cuota), N: c.n, Before: c.before || '', Next: c.next, Lent: c.lent ? plain(c.lent) : '' });
    const s = creditState(c, S.movs, S.idx.uva);
    openForm({ id: null, credit: c.id, type: 'gasto', cur: c.cur, cat: 'creditos', amount: s.cuota ? plain(s.cuota) : '', note: c.name + ', cuota ' + (s.paid + 1) + ' de ' + c.n, date: '' });
  };
  $('cForm').onsubmit = e => {
    e.preventDefault();
    const bad = (t, id) => { $('cErr').textContent = t; $('cErr').hidden = false; $(id).focus(); };
    const d = { name: $('cName').value.trim(), cur: D.cur, cuota: D.uva ? typedUva() : toCents($('cCuota').value), n: +$('cN').value, before: +$('cBefore').value, next: $('cNext').value, lent: toCents($('cLent').value) };
    if (D.uva) d.uva = true;
    if (!d.name) return bad('Poné un nombre.', 'cName');
    if (!d.cuota) return bad('Poné el valor de la cuota.', 'cCuota');
    if (!d.n) return bad('Poné cuántas cuotas son en total.', 'cN');
    const made = D.id ? S.movs.filter(m => m.credit === D.id).length : 0;
    if (d.before + made > d.n) return bad('Las cuotas pagadas no pueden ser más que el total.', 'cBefore');
    if (!d.next) return bad('Poné cuándo vence la próxima.', 'cNext');
    if (!store()) return bad('Todavía no se abrieron tus datos. Probá de nuevo en un momento.', 'cName');
    const id = D.id || newId();
    $('cSheet').close();
    write(() => store().put('creds', id, d), 'Crédito guardado');
  };
  $('cDel').onclick = () => {
    const c = S.creds.find(o => o.id === D.id);
    $('cSheet').close();
    if (!c) return;
    const { id, ...d } = c;
    write(() => store().del('creds', id), 'Crédito borrado. Los pagos siguen en el historial', () => write(() => store().put('creds', id, d), 'Crédito recuperado'));
  };
  $('cClose').onclick = () => $('cSheet').close();
  $('cSheet').onclick = e => { if (e.target === $('cSheet')) $('cSheet').close(); };
  $('cSheet').addEventListener('close', () => { D = null; });
  $('cKind').onclick = e => {
    const k = e.target.dataset.kind;
    if (!k) return;
    D.uva = k === 'UVA'; D.pesos = false; D.cur = k === 'USD' ? 'USD' : 'ARS';
    kind();
  };
  // en un crédito UVA, la cuota se puede escribir en UVA o en pesos de hoy
  $('cCur').onclick = () => {
    const x = typedUva();
    D.pesos = !D.pesos;
    $('cCuota').value = x ? plain(D.pesos ? Math.round(x * val()) : x) : '';
    kind();
  };
  $('cCuota').oninput = e => { typeAmount(e); hint(); };
  $('cLent').oninput = typeAmount;
  $('cN').oninput = $('cBefore').oninput = e => { e.target.value = e.target.value.replace(/\D/g, ''); };
  return { render, open, draft, ok };
}
if (typeof module !== 'undefined') module.exports = { creditState, addMonths, uvaAt };
