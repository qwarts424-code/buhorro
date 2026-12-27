// Respuestas de Mango a preguntas comunes, calculadas en el dispositivo con los datos de la persona. Sin inteligencia artificial.
// answer(pregunta, datos) -> texto, o null si no la entiende. Ante la duda es mejor null que contestar otra cosa.
const CAT_WORDS = {
  super: 'super|supermercado|almacen|verduleria|carniceria|mercaderia', comida: 'comer afuera|comidas? afuera|restaurante?s?|delivery|cenas?|almuerzos?',
  transporte: 'transporte|nafta|colectivo|sube|taxi|uber|viajes?', casa: 'casa|hogar', servicios: 'servicios|luz|gas|internet', salud: 'salud|farmacia|medicos?|remedios',
  ropa: 'ropa|zapatillas', salidas: 'salidas|cine|boliche', estudio: 'estudios?|cursos?|facultad|colegio'
};
const pick1 = (q, re) => re.test(q);
const listed = l => l.length < 2 ? l.join('') : l.slice(0, -1).join(', ') + ' y ' + l[l.length - 1];

function answer(text, { movs, cats = [], creds = [], cards = [], inv = [], goals = [], saves = [], prices = {}, rates, idx = {}, rent, day }) {
  const q = fold(text).replace(/[^a-z0-9ñ$ ]/g, ' ').replace(/\s+/g, ' ').trim(), has = re => pick1(q, re);
  const ym = day.slice(0, 7), all = CATS.concat(cats), tot = l => l.reduce((a, m) => a + m.cents, 0);
  const past = movs.filter(m => m.date <= day), curs = ['ARS', 'USD'];
  const sums = l => curs.map(c => [tot(l.filter(m => m.cur === c)), c]).filter(x => x[0]).map(x => money(...x));
  const long = iso => +iso.slice(8) + ' de ' + monthOf(iso);

  // ¿de qué período habla?
  const span = (() => {
    if (has(/\bhoy\b/) && !has(/dolar|euro|mep|uva/)) return { p: day, w: 'hoy' };
    if (has(/\bayer\b/)) return { p: addDays(day, -1), w: 'ayer' };
    if (has(/\bsemana\b/)) { const from = addDays(day, -6); return { from, w: 'en los últimos 7 días' }; }
    if (has(/mes pasado|mes anterior/)) { const p = shiftMonth(ym, -1); return { p, w: 'en ' + monthOf(p) }; }
    const k = MONTHS.findIndex(m => new RegExp('\\b' + m + '\\b').test(q));
    if (k >= 0) { let p = ym.slice(0, 5) + pad(k + 1); if (p > ym) p = +ym.slice(0, 4) - 1 + p.slice(4); return { p, w: 'en ' + monthOf(p) + (p.slice(0, 4) === ym.slice(0, 4) ? '' : ' de ' + p.slice(0, 4)) }; }
    if (has(/\beste ano\b|\ben el ano\b/)) return { p: ym.slice(0, 4), w: 'en lo que va del año' };
    return { p: ym, w: 'este mes', now: true };
  })();
  const within = l => l.filter(m => span.from ? m.date >= span.from : m.date.startsWith(span.p));
  const out = within(past.filter(m => m.type === 'gasto')), got = within(past.filter(m => m.type === 'ingreso'));
  const byCat = cur => { const o = {}; for (const m of out) if (m.cur === cur) o[m.cat] = (o[m.cat] || 0) + m.cents; return Object.entries(o).sort((a, b) => b[1] - a[1]); };
  const nameOf = id => (all.find(c => c.id === id) || NONE).name;
  const main = tot(out.filter(m => m.cur === 'ARS')) || !tot(out.filter(m => m.cur === 'USD')) ? 'ARS' : 'USD';
  const rest = cur => tot(past.filter(m => m.type === 'ingreso' && m.cur === cur && m.date.startsWith(ym))) - tot(past.filter(m => m.type === 'gasto' && m.cur === cur && m.date.startsWith(ym))) - setAside(saves, goals, cur, ym, day) - invested(inv, cur, ym, day);
  // la nombra por alguna palabra propia de su nombre
  const named = l => l.filter(c => fold(c.name).split(/[^a-z0-9ñ]+/).some(w => w.length > 3 && !['tarjeta', 'banco', 'credito', 'prestamo', 'casa', 'prueba', 'para'].includes(w) && has(new RegExp('\\b' + w + '\\b'))));
  const states = creds.map(c => ({ c, s: creditState(c, movs, idx.uva, day) })).filter(o => o.s.left);

  if (has(/^(hola|buenas|buen dia|que tal)\b/) && q.length < 25) return '¡Hola! Preguntame, por ejemplo, cuánto te queda, en qué gastaste más o cuándo vence la tarjeta.';
  if (has(/^(muchas )?gracias\b/)) return 'De nada. Acá estoy cuando me necesites.';
  if (has(/que (podes|puedes|sabes) (hacer|contestar|responder)|en que me ayudas|como funcionas/)) return 'Te contesto con lo que cargaste: cuánto te queda, en qué gastaste, vencimientos de tarjetas y créditos, cómo vas con tus metas, tus inversiones, el dólar y tu próximo alquiler.';
  // un porqué, un consejo de inversión o una proyección necesita más que una cuenta
  if (has(/\bpor ?que\b|en que (invierto|me conviene invertir)|conviene (invertir|comprar dolares)|va a (subir|bajar)|explica|que es\b|que significa/)) return null;

  if (has(/alquiler/) && !has(/gast/)) {
    if (!rent?.cents || !rent.start || (rent.by === 'fijo' && !rent.pct)) return 'Todavía no cargaste tu alquiler. Ponelo en Herramientas, Alquiler, y te digo cuánto va a aumentar.';
    const r = rentRise(rent, rentDates(rent, day).k, idx);
    if (r.ratio === null) return 'Tu próximo aumento es el ' + long(r.on) + ', pero todavía no salió el índice para calcularlo.';
    return (r.partial ? 'Con lo publicado hasta ahora, desde el ' : 'Desde el ') + long(r.on) + ' pagarías ' + money(Math.round(rent.cents * r.ratio / 100) * 100, 'ARS') + ' de alquiler, ' + money(Math.round(rent.cents * (r.ratio - 1) / 100) * 100, 'ARS') + ' más.' + (r.partial ? ' Todavía falta un dato, así que va a cambiar.' : '');
  }
  if (has(/\b(dolar|dolares|mep|euros?|uva)\b/) && has(/cuanto (esta|sale|vale|cotiza)|a cuanto|cotizacion|precio|valor|^(el )?(dolar|euro|uva|mep)\b/) && !has(/gast|tengo|ahorr/)) {
    if (has(/\buva\b/)) { const u = uvaAt(idx.uva, day); return u ? 'La UVA está a ' + money(Math.round(u.v * 100), 'ARS') + ' el ' + long(u.day) + '.' : 'Todavía no pude traer el valor de la UVA. Probá en un rato.'; }
    if (!rates) return 'Todavía no pude traer las cotizaciones. Probá en un rato.';
    const p = v => money(Math.round(v * 100), 'ARS'), at = r => ' (' + +r.at.slice(8, 10) + '/' + +r.at.slice(5, 7) + ')';
    if (has(/euro/)) return rates.usd?.EUR ? 'El euro está cerca de ' + p(rates.oficial.venta / rates.usd.EUR) + ' al dólar oficial. Es un cálculo aproximado.' : null;
    return 'El dólar oficial está a ' + p(rates.oficial.compra) + ' para vender y ' + p(rates.oficial.venta) + ' para comprar' + at(rates.oficial) + '. El MEP, a ' + p(rates.mep.venta) + at(rates.mep) + '.';
  }
  if (has(/conviene|puedo|sumar|otra cuota|sacar/) && has(/cuotas?|credito|prestamo/)) {
    const month = tot(states.filter(o => o.c.cur === 'ARS').map(o => ({ cents: o.s.cuota || 0 })));
    const plastic = tot(cards.flatMap(c => statement(c, movs, shiftMonth(ym, 1))).filter(i => i.cur === 'ARS' && i.m.fees > 1)), sum = month + plastic;
    const inc = tot(past.filter(m => m.type === 'ingreso' && m.cur === 'ARS' && m.date.startsWith(ym))) || tot(past.filter(m => m.type === 'ingreso' && m.cur === 'ARS' && m.date.startsWith(shiftMonth(ym, -1))));
    if (!sum) return 'No tenés cuotas pendientes cargadas. Antes de sumar una, compará el total en cuotas con el precio de contado.';
    if (!inc) return 'Ya pagás unos ' + money(sum, 'ARS') + ' por mes en cuotas. Cargá lo que te entra y te digo si es mucho.';
    const pct = Math.round(sum / inc * 100);
    return 'Ya pagás unos ' + money(sum, 'ARS') + ' por mes en cuotas, el ' + pct + '% de lo que te entra. ' + (pct >= 30 ? 'Es bastante: yo esperaría a terminar alguna antes de sumar otra.' : pct >= 15 ? 'Hay lugar, pero no mucho. Fijate que la nueva no te lleve cerca del 30%.' : 'Es una parte chica. Igual, compará el total en cuotas con el precio de contado.');
  }
  const only = named(cards), loan = named(creds);
  if (only.length || has(/tarjetas?|visa|master|mastercard|amex|resumen de la/) || (has(/vence|vencimientos?|tengo que pagar|debo pagar/) && !has(/credito|prestamo/))) {
    if (has(/gast/)) { const l = out.filter(m => only.length ? only.some(c => c.id === m.card) : m.card); return l.length ? 'Compraste por ' + listed(sums(l)) + ' con ' + (only.length ? only[0].name : 'tarjeta') + ' ' + span.w + ', contando enteras las compras en cuotas.' : 'No cargaste compras con tarjeta ' + span.w + '.'; }
    const l = (only.length ? only : cards).flatMap(c => [shiftMonth(ym, -1), ym, shiftMonth(ym, 1)].map(s => ({ c, s, due: dueDate(c, s), items: statement(c, movs, s) })).filter(o => o.items.length && !c.paid?.[o.s] && o.due >= addDays(day, -20)).slice(0, 1).map(o => ({ due: o.due, t: listed(sums(o.items)) + ' de ' + c.name + (o.due < day ? ', que venció el ' : day > dayIn(o.s, c.close) ? ', que vence el ' : ' hasta ahora, que vence el ') + long(o.due) })));
    const both = only.length || has(/tarjeta/) ? l : l.concat(states.map(o => ({ due: o.s.due, t: (o.s.dueCents || o.s.cuota ? money(o.s.dueCents || o.s.cuota, o.c.cur) : 'la cuota') + ' de ' + o.c.name + (o.s.due < day ? ', que venció el ' : ', que vence el ') + long(o.s.due) })));
    if (!both.length) return cards.length ? 'No tenés resúmenes pendientes de pago.' : 'No tenés tarjetas ni créditos con vencimientos cargados.';
    return 'Tenés para pagar:\n' + both.sort((a, b) => a.due < b.due ? -1 : 1).map(o => '• ' + o.t).join('\n');
  }
  if ((loan.length || has(/credito|prestamo|cuotas?\b|\bdebo\b|deudas?/)) && !has(/gast/)) {
    if (!states.length) return 'No tenés créditos pendientes cargados.';
    const mine = states.filter(o => loan.includes(o.c));
    return (mine.length ? mine : states).slice(0, 5).map(({ c, s }) => c.name + ': te ' + (s.left === 1 ? 'queda 1 cuota' : 'quedan ' + s.left + ' cuotas') + (s.leftCents ? ', ' + money(s.leftCents, c.cur) + ' en total' + (c.uva ? ' al valor UVA de hoy' : '') : '') + '. La próxima vence el ' + long(s.due) + ' y terminás en ' + monthOf(s.end) + ' de ' + s.end.slice(0, 4) + '.').join('\n');
  }
  if (has(/invert|inversion|plazo fijo|acciones|cedear/)) {
    const l = inv.filter(v => !v.closed);
    if (!l.length) return 'No tenés inversiones cargadas.';
    const w = curs.map(c => [tot(l.filter(v => v.cur === c).map(v => ({ cents: worth(v, day, prices) }))), tot(l.filter(v => v.cur === c).map(v => ({ cents: v.put }))), c]).filter(x => x[0] || x[1]);
    return 'Tus inversiones valen ' + listed(w.map(x => money(x[0], x[2]))) + '. ' + w.map(x => { const d = x[0] - x[1]; return d ? 'Es ' + money(Math.abs(d), x[2]) + (d > 0 ? ' más' : ' menos') + ' de lo que pusiste en ' + (x[2] === 'ARS' ? 'pesos' : 'dólares') + '.' : ''; }).filter(Boolean).join(' ');
  }
  if (has(/gastar menos|ahorrar mas|recortar|reducir|achicar|donde (puedo )?ahorr|como (puedo )?ahorr|consejo/)) {
    const l = byCat(main).filter(([id]) => !['casa', 'servicios', 'salud', 'creditos', 'estudio'].includes(id)).slice(0, 2);
    if (!l.length) return 'Cargá tus gastos de unos días y te digo dónde se puede recortar.';
    const cut = Math.round(l.reduce((a, x) => a + x[1], 0) * .15 / 1e5) * 1e5;
    return 'Miraría primero ' + listed(l.map(([id, c]) => nameOf(id).toLowerCase() + ' (' + money(c, main) + ')')) + ', que es lo más fácil de ajustar.' + (cut ? ' Con un 15% menos ahí, te quedan unos ' + money(cut, main) + ' por mes.' : '') + (goals.length ? ' Podés apartarlos para “' + goals[0].name + '”.' : '');
  }
  if (has(/metas?\b|ahorr|objetivo/)) {
    if (!goals.length) return 'Todavía no tenés metas. Creá una en Ahorros, Metas, y te digo cuánto apartar.';
    return goals.slice(0, 4).map(g => { const s = goalState(g, saves, day); return '“' + g.name + '”: llevás ' + money(s.saved, g.cur) + ' de ' + money(g.cents, g.cur) + (s.rest ? '. ' + plan(s, g.cur) : '. ¡Llegaste!'); }).join('\n');
  }
  if (has(/me queda|quedan?\b.*(mes|plata)|disponible|me sobra|puedo gastar/)) {
    const l = curs.filter(c => c === 'ARS' || movs.some(m => m.cur === c && m.date.startsWith(ym))).map(c => [rest(c), c]);
    if (!movs.some(m => m.type === 'ingreso' && m.date.startsWith(ym))) return 'Este mes todavía no cargaste ingresos, así que no puedo decirte cuánto te queda.';
    const [r, c] = l[0], left = daysIn(ym) - +day.slice(8) + 1;
    return (r >= 0 ? 'Te quedan ' : 'Te faltan cubrir ') + listed(l.map(([v, k]) => money(Math.abs(v), k))) + ' este mes, ya descontados gastos, ahorro e inversiones.' + (r > 0 ? left > 1 ? ' Son unos ' + money(Math.floor(r / left / 1e4) * 1e4, c) + ' por día hasta fin de mes.' : '' : '');
  }
  const own = cats.filter(c => c.type === 'gasto' && c.name.length > 2).find(c => q.includes(fold(c.name))), known = Object.keys(CAT_WORDS).find(id => has(new RegExp('\\b(' + CAT_WORDS[id] + ')\\b')));
  const cat = own?.id || known;
  if (cat && has(/gast|cuanto|llevo|fue/)) {
    const l = out.filter(m => m.cat === cat), n = nameOf(cat).toLowerCase();
    if (!l.length) return 'No cargaste gastos en ' + n + ' ' + span.w + '.';
    let t = 'Gastaste ' + listed(sums(l)) + ' en ' + n + ' ' + span.w + ', en ' + l.length + (l.length === 1 ? ' gasto.' : ' gastos.');
    if (span.now) { const pm = shiftMonth(ym, -1), b = tot(past.filter(m => m.type === 'gasto' && m.cur === main && m.cat === cat && m.date.startsWith(pm) && +m.date.slice(8) <= +day.slice(8))), d = tot(l.filter(m => m.cur === main)) - b; if (b && d) t += ' Son ' + money(Math.abs(d), main) + (d > 0 ? ' más' : ' menos') + ' que a esta altura de ' + monthOf(pm) + '.'; }
    return t;
  }
  if (has(/gasto mas (grande|caro|alto)|compra mas (grande|cara)/)) {
    const m = out.filter(m => m.cur === main).sort((a, b) => b.cents - a.cents)[0];
    return m ? 'Tu gasto más grande ' + span.w + ' fue ' + money(m.cents, m.cur) + ' el ' + long(m.date) + ': ' + (m.note || nameOf(m.cat)) + '.' : 'No cargaste gastos ' + span.w + '.';
  }
  if (has(/en que (gaste|gasto|se (me )?(va|fue))|(donde|adonde) (se )?(va|fue|gast)|gaste mas|mas gast|categorias?/)) {
    const l = byCat(main), sum = tot(out.filter(m => m.cur === main));
    return l.length ? 'Lo que más se llevó ' + span.w + ': ' + listed(l.slice(0, 3).map(([id, c]) => nameOf(id).toLowerCase() + ', ' + money(c, main) + ' (' + Math.round(c / sum * 100) + '%)').map(s => s.replace(', $', ' $').replace(', US', ' US'))) + '.' : 'No cargaste gastos ' + span.w + '.';
  }
  // si nombra algo que no es una categoría, contestar el total sería contestar otra cosa
  if (has(/cuanto (gaste|gasto|llevo|he gastado|se fue)|gastos? (de|del|en|total)|total gastado|gaste (hoy|ayer|este|esta|el)/) && !/gast\w* en (?!total|el mes|este|esta|la semana|los|hoy|el ano|lo que)/.test(MONTHS.reduce((t, m) => t.replace('en ' + m, ''), q)))
    return out.length ? 'Gastaste ' + listed(sums(out)) + ' ' + span.w + ', en ' + out.length + (out.length === 1 ? ' gasto.' : ' gastos.') : 'No cargaste gastos ' + span.w + '.';
  if (has(/cuanto (me )?(entro|gane|cobre|ingres)|ingresos/)) return got.length ? 'Te entró ' + listed(sums(got)) + ' ' + span.w + '.' : 'No cargaste ingresos ' + span.w + '.';
  if (has(/como (vengo|voy|estoy|ando|venimos)|resumen|como (viene|va) (el|mi) mes/)) {
    if (!out.length && !got.length) return 'No tenés movimientos cargados ' + span.w + '.';
    const l = byCat(main), r = rest(main);
    return cap(span.w) + ' te entró ' + (listed(sums(got)) || money(0, main)) + ' y gastaste ' + (listed(sums(out)) || money(0, main)) + '.' + (l[0] ? ' Lo más fuerte fue ' + nameOf(l[0][0]).toLowerCase() + ', con ' + money(l[0][1], main) + '.' : '') + (span.now && got.length ? r >= 0 ? ' Te quedan ' + money(r, main) + '.' : ' Te faltan cubrir ' + money(-r, main) + '.' : '');
  }
  return null;
}
// Preguntas que Mango seguro sabe contestar, con las palabras que las acercan a lo que escribió la persona.
const QUESTIONS = [
  ['¿Cuánto me queda este mes?', /qued|sobra|alcanz|disponible|puedo|comprar|plata|dinero|vacacion|viaj|gustos?/],
  ['¿En qué gasté más?', /gast|compr|por ?que|tanto|caro|categor|plata/],
  ['¿Qué tengo que pagar?', /pag|venc|deb|deuda|factur|cuenta/],
  ['¿En qué puedo gastar menos?', /ahorr|menos|recort|bajar|ajust|consejo|ayud|mejor|gast/],
  ['¿Cómo vengo este mes?', /como|mes|resumen|bien|mal|situacion|finanzas/],
  ['¿Cuánto gasté el mes pasado?', /mes|pasad|anterior|antes|compar|gast/],
  ['¿Cuánto gasté esta semana?', /semana|dias?\b|hoy|ayer/],
  ['¿Cuál fue mi gasto más grande?', /grande|caro|mayor|gast/],
  ['¿Cuánto me entró este mes?', /entr|cobr|gan|sueldo|ingres|aguinaldo/],
  ['¿Cuánto gasté con tarjeta?', /tarjeta|visa|master|credito|cuota/],
  ['¿Cuánto debo de mis créditos?', /credit|prestam|cuota|deb|deuda|uva|hipotec/],
  ['¿Me conviene sumar otra cuota?', /cuota|conviene|puedo|comprar|prestam|credit|moto|auto|celular|tele/],
  ['¿Cómo voy con mis metas?', /meta|ahorr|junt|objetivo|vacacion|viaj|aguinaldo/],
  ['¿Cuánto valen mis inversiones?', /inver|accion|cedear|bono|fondo|plazo|rend|aguinaldo/],
  ['¿A cuánto está el dólar?', /dolar|mep|euro|cambio|cotiz|moneda/],
  ['¿Cuánto vale la UVA?', /uva|indice|inflacion/],
  ['¿Cuánto me va a aumentar el alquiler?', /alquil|contrato|inquilin|icl|ipc|aument|inflacion/]
];
// Las más parecidas primero; si nada se parece, las más comunes. `seen` son las que ya preguntó.
function suggest(text, seen = [], n = 3) {
  const plainQ = t => fold(t).replace(/[^a-z0-9ñ ]/g, ''), q = plainQ(text), old = seen.map(plainQ);
  return QUESTIONS.map(([t, re], i) => ({ t, i, hits: new Set(q.match(new RegExp(re.source, 'g'))).size }))
    .filter(o => !old.includes(plainQ(o.t))).sort((a, b) => b.hits - a.hits || a.i - b.i).slice(0, n).map(o => o.t);
}
if (typeof module !== 'undefined') module.exports = { answer, suggest };
