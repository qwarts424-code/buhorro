// Tarjetas de crédito. Una compra es un gasto con `card: <id>` y `fees` (cuotas).
// Tarjeta: { name, close (día de cierre), due (día de vencimiento), paid: { 'AAAA-MM': true } }
// Un resumen se nombra por el mes en que cierra.
const dayIn = (ym, d) => ym + '-' + pad(Math.min(d, daysIn(ym)));
const firstStatement = (c, date) => date <= dayIn(date.slice(0, 7), c.close) ? date.slice(0, 7) : shiftMonth(date.slice(0, 7), 1);
const dueDate = (c, ym) => dayIn(c.due > c.close ? ym : shiftMonth(ym, 1), c.due);
const monthsBetween = (a, b) => (+b.slice(0, 4) - +a.slice(0, 4)) * 12 + +b.slice(5, 7) - +a.slice(5, 7);

// Lo que entra en el resumen `ym` de una tarjeta: cada compra con la parte que toca ese mes.
function statement(c, movs, ym) {
  const items = [];
  for (const m of movs) {
    if (m.card !== c.id || m.type !== 'gasto') continue;
    const k = monthsBetween(firstStatement(c, m.date), ym);
    if (k < 0 || k >= m.fees) continue;
    const each = Math.floor(m.cents / m.fees);
    // los centavos que no se pueden dividir van en la primera cuota
    items.push({ m, cat: m.cat, cur: m.cur, k: k + 1, cents: k ? each : m.cents - each * (m.fees - 1) });
  }
  return items;
}

function makeCards({ $, S, write, bars, editMov, store, render: redraw }) {
  let D = null, only = null, after = null;
  const ok = c => c.name && c.close >= 1 && c.close <= 31 && c.due >= 1 && c.due <= 31;
  const tot = (l, cur) => l.filter(i => i.cur === cur).reduce((a, i) => a + i.cents, 0);
  const both = l => ['ARS', 'USD'].filter(k => tot(l, k)).map(k => money(tot(l, k), k)).join(' y ') || money(0, 'ARS');
  const short = iso => +iso.slice(8) + ' de ' + monthOf(iso);

  function render() {
    const day = today(), ym = S.ym;
    if (!S.cards.some(c => c.id === only)) only = null;
    const l = S.cards.map(c => ({ c, items: statement(c, S.movs, ym) }));
    const all = l.flatMap(o => o.items), t = money(tot(all, 'ARS'), 'ARS');
    $('sum').innerHTML = '<p class="lead">Con tarjeta, resumen de ' + monthOf(ym) + '</p><p class="big' + (t.length > 12 ? ' l' : '') + '">' + t + '</p>' +
      (tot(all, 'USD') ? '<p class="vs">y ' + money(tot(all, 'USD'), 'USD') + '</p>' : '');
    if (!l.length) {
      $('vCards').innerHTML = '<div class="empty"><h2>Agregá tu primera tarjeta</h2><p>Solo el nombre y los días de cierre y vencimiento, nunca el número. Después elegís “Tarjeta” al cargar un gasto y acá ves cuánto te va a llegar cada mes.</p><button class="primary" data-newcard>Agregar una tarjeta</button></div>';
      return;
    }
    const seen = l.filter(o => !only || o.c.id === only), sel = seen.flatMap(o => o.items);
    let html = l.map(({ c, items }) => {
      const end = dayIn(ym, c.close), due = dueDate(c, ym), paid = c.paid?.[ym], open = day <= end;
      const state = paid ? '<p class="done">Resumen pagado</p>' : open ? '<p>Cierra el ' + short(end) + ' y vence el ' + short(due) + '</p>' :
        due < day && items.length ? '<p class="late">Venció el ' + short(due) + '</p>' : '<p>Cerró el ' + short(end) + '. Vence el ' + short(due) + '</p>';
      return '<article class="cred"><div class="l"><h2>' + esc(c.name) + '</h2><button class="soft" data-editcard="' + esc(c.id) + '" aria-label="Editar ' + esc(c.name) + '">Editar</button></div>' +
        '<p class="sumup">' + both(items) + '</p>' + state +
        (items.length && !open ? '<button class="' + (paid ? 'soft' : 'primary') + ' add" data-paid="' + esc(c.id) + '">' + (paid ? 'Marcar como no pagado' : 'Marcar como pagado') + '</button>' : '') +
        (items.length ? '<details><summary>Ver ' + (items.length === 1 ? 'la compra' : 'las ' + items.length + ' compras') + '</summary>' +
          items.sort((a, b) => b.m.date.localeCompare(a.m.date)).map(i => '<button class="mov" data-mov="' + esc(i.m.id) + '"><span class="n">' + esc(i.m.note || catName(i.cat)) + '<small>' + short(i.m.date) + (i.m.fees > 1 ? ', cuota ' + i.k + ' de ' + i.m.fees : '') + '</small></span><span class="v">' + money(i.cents, i.cur) + '</span></button>').join('') + '</details>' : '') + '</article>';
    }).join('') + '<button class="soft add" data-newcard>Agregar otra tarjeta</button>';
    if (all.length) {
      html += '<h2 class="gap">En qué se fue</h2>' + (l.length > 1 ? '<div class="chips"><button aria-pressed="' + !only + '" data-only="">Todas</button>' + l.map(o => '<button aria-pressed="' + (only === o.c.id) + '" data-only="' + esc(o.c.id) + '">' + esc(o.c.name) + '</button>').join('') + '</div>' : '');
      for (const cur of ['ARS', 'USD']) html += bars(sel.filter(i => i.cur === cur), cur, 'compra', 'div');
      if (!sel.length) html += '<p class="hint gap">Esta tarjeta no tiene compras en el resumen de ' + monthOf(ym) + '.</p>';
    }
    // no perder qué detalles estaban abiertos al redibujar
    const was = [...$('vCards').querySelectorAll('details')].map(d => d.open);
    $('vCards').innerHTML = html;
    $('vCards').querySelectorAll('details').forEach((d, i) => { d.open = !!was[i]; });
  }
  const catName = id => (CATS.concat(S.cats).find(c => c.id === id) || NONE).name;

  function open(d, then) {
    D = d; after = then || null;
    $('kT').textContent = d.id ? 'Editar tarjeta' : 'Nueva tarjeta';
    for (const k of ['Name', 'Close', 'Due']) $('k' + k).value = d[k] ?? '';
    $('kDel').hidden = !d.id; $('kErr').hidden = true;
    if (!$('kSheet').open) $('kSheet').showModal();
    if (!d.id) $('kName').focus();
  }
  const draft = () => D && { id: D.id, Name: $('kName').value, Close: $('kClose').value, Due: $('kDue').value };
  $('vCards').onclick = e => {
    const b = e.target.closest('button');
    if (!b) return;
    const d = b.dataset, c = S.cards.find(o => o.id === (d.editcard || d.paid));
    if ('newcard' in d) return open({ id: null });
    if ('only' in d) { only = d.only || null; return render(); }
    if (d.mov) return editMov(d.mov);
    if (!c) return;
    if (d.editcard) return open({ id: c.id, Name: c.name, Close: c.close, Due: c.due });
    const { id, ...doc } = c, paid = { ...c.paid };
    if (paid[S.ym]) delete paid[S.ym]; else paid[S.ym] = true;
    write(() => store().put('cards', id, { ...doc, paid }), paid[S.ym] ? 'Resumen pagado' : 'Resumen pendiente');
  };
  $('kForm').onsubmit = e => {
    e.preventDefault();
    const bad = (t, id) => { $('kErr').textContent = t; $('kErr').hidden = false; $(id).focus(); };
    const name = $('kName').value.trim(), close = +$('kClose').value, due = +$('kDue').value;
    if (!name) return bad('Poné un nombre.', 'kName');
    if (/\d{8,}/.test(name.replace(/[\s-]/g, ''))) return bad('No hace falta el número de la tarjeta. Poné solo un nombre.', 'kName');
    if (!(close >= 1 && close <= 31)) return bad('El día de cierre va de 1 a 31.', 'kClose');
    if (!(due >= 1 && due <= 31)) return bad('El día de vencimiento va de 1 a 31.', 'kDue');
    if (!store()) return bad('Todavía no se abrieron tus datos. Probá de nuevo en un momento.', 'kName');
    const id = D.id || newId(), old = S.cards.find(c => c.id === id), then = after;
    const doc = { name, close, due, paid: old?.paid || {} };
    S.cards = S.cards.filter(c => c.id !== id).concat({ ...doc, id });
    $('kSheet').close();
    write(() => store().put('cards', id, doc), 'Tarjeta guardada');
    if (then) then(id); else redraw();
  };
  $('kDel').onclick = () => {
    const c = S.cards.find(o => o.id === D.id);
    $('kSheet').close();
    if (!c) return;
    const { id, ...d } = c;
    write(() => store().del('cards', id), 'Tarjeta borrada. Sus compras siguen en el historial', () => write(() => store().put('cards', id, d), 'Tarjeta recuperada'));
  };
  $('kX').onclick = () => $('kSheet').close();
  $('kSheet').onclick = e => { if (e.target === $('kSheet')) $('kSheet').close(); };
  $('kSheet').addEventListener('close', () => { D = null; after = null; });
  $('kClose').oninput = $('kDue').oninput = e => { e.target.value = e.target.value.replace(/\D/g, ''); };
  return { render, open, draft, ok };
}
if (typeof module !== 'undefined') module.exports = { statement, dueDate, firstStatement };
