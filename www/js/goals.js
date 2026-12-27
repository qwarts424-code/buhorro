// Metas de ahorro. Meta: { name, cur, cents, every: semana|mes|anio|fecha, from, to (solo fecha) }
// Lo apartado va en `saves`: { goal, cents (negativo si se sacó), date, at }. No es un gasto, pero se descuenta de lo que queda en el mes.
// Cada período arranca el día que empezó la meta, no el 1 del mes, para no castigar a quien empieza a fin de mes.
const EVERY = { semana: 'por semana', mes: 'por mes', anio: 'por año', fecha: 'hasta una fecha' };
const addDays = (iso, n) => new Date(utc(iso) + n * 864e5).toISOString().slice(0, 10);

function period(g, day) {
  if (g.every === 'fecha') return { start: g.from, end: g.to };
  const at = k => g.every === 'semana' ? addDays(g.from, 7 * k) : addMonths(g.from, k * (g.every === 'anio' ? 12 : 1));
  let k = 0;
  if (day > g.from) {
    k = Math.floor(daysTo(g.from, day) / { semana: 7, mes: 31, anio: 366 }[g.every]);
    while (at(k + 1) <= day) k++;
  }
  return { start: at(k), end: addDays(at(k + 1), -1), prev: k ? { start: at(k - 1), end: addDays(at(k), -1) } : null };
}
function goalState(g, saves, day) {
  const p = period(g, day), mine = saves.filter(s => s.goal === g.id);
  const within = q => mine.filter(s => s.date >= q.start && s.date <= q.end).reduce((a, s) => a + s.cents, 0);
  const saved = within(p), rest = Math.max(0, g.cents - saved);
  const total = daysTo(p.start, p.end) + 1, gone = Math.min(total, Math.max(0, daysTo(p.start, day) + 1)), left = Math.max(0, daysTo(day, p.end) + 1);
  // cuánto apartar de acá al final, en pasos fáciles de cumplir y redondeado para arriba
  const unit = g.cur === 'USD' ? 100 : 10000, up = n => Math.min(rest, Math.ceil(n / unit) * unit);
  const step = !rest || !left ? null : left > 60 ? { c: up(rest / (left / 30.4)), w: 'por mes' } : left > 10 ? { c: up(rest / (left / 7)), w: 'por semana' } : { c: rest, w: '' };
  const due = g.cents * gone / total;
  const mood = !rest ? 'done' : day < p.start ? 'soon' : !left ? 'over' : gone / total > .15 && saved < due * .9 ? 'behind' : 'ok';
  return { ...p, saved, rest, left, step, mood, before: p.prev && within(p.prev), all: mine.reduce((a, s) => a + s.cents, 0), mine };
}
// Lo apartado en un mes (neto de lo que se sacó). Al borrar una meta, su plata vuelve a estar disponible.
const setAside = (saves, goals, cur, ym, day = '9999') => saves.filter(s => s.date.startsWith(ym) && s.date <= day && goals.some(g => g.id === s.goal && g.cur === cur)).reduce((a, s) => a + s.cents, 0);
const daysLeft = n => n === 1 ? 'Hoy es el último día' : 'Quedan ' + n + ' días';
const plan = (s, cur) => !s.step ? '' : s.step.w ? 'Si apartás ' + money(s.step.c, cur) + ' ' + s.step.w + ', llegás.' : 'Te faltan ' + money(s.rest, cur) + '.';

// Lo que dice el búho sobre las metas, lo más urgente primero.
function goalTips({ goals, saves, movs, day }) {
  const order = { behind: 0, ok: 1, done: 2, over: 3 };
  const income = movs.filter(m => m.type === 'ingreso' && m.date <= day && daysTo(m.date, day) <= 3).map(m => m.date).sort().pop();
  return goals.map(g => ({ g, s: goalState(g, saves, day) })).filter(o => o.s.mood in order)
    .sort((a, b) => order[a.s.mood] - order[b.s.mood] || a.s.left - b.s.left).map(({ g, s }) => {
      const have = 'llevás ' + money(s.saved, g.cur) + ' de ' + money(g.cents, g.cur), name = '“' + g.name + '”';
      if (s.mood === 'done') return '¡Llegaste a tu meta ' + name + '! Apartaste ' + money(s.saved, g.cur) + '.';
      if (s.mood === 'over') return 'Terminó el plazo de ' + name + ': juntaste ' + money(s.saved, g.cur) + ' de ' + money(g.cents, g.cur) + '. ¿Le ponemos una fecha nueva?';
      if (income && !s.mine.some(m => m.cents > 0 && m.date >= income)) return 'Entró plata hace poco. Es un buen momento para apartar algo para ' + name + ': ' + have + '. ' + plan(s, g.cur);
      if (s.saved <= 0 && s.mood === 'behind') return 'Todavía no apartaste nada para ' + name + '. ' + daysLeft(s.left) + '. ' + plan(s, g.cur);
      return (s.mood === 'behind' ? 'Venís un poco atrás con ' : 'Vas bien con ') + name + ': ' + have + '. ' + daysLeft(s.left) + '. ' + plan(s, g.cur);
    });
}

function makeGoals({ $, S, write, typeAmount, store, owlSays }) {
  let D = null, M = null;
  const iso = /^\d{4}-\d\d-\d\d$/;
  const ok = g => g.name && SIGN[g.cur] && EVERY[g.every] && Number.isSafeInteger(g.cents) && g.cents > 0 && iso.test(g.from) && (g.every !== 'fecha' || iso.test(g.to));
  const okSave = s => Number.isSafeInteger(s.cents) && s.cents !== 0 && iso.test(s.date);

  function render() {
    const day = today(), l = S.goals.map(g => ({ g, s: goalState(g, S.saves, day) }));
    const t = cur => l.filter(o => o.g.cur === cur).reduce((a, o) => a + o.s.all, 0);
    const main = l.some(o => o.g.cur === 'ARS') || !l.length ? 'ARS' : 'USD', big = money(t(main), main);
    $('sum').innerHTML = '<p class="lead">Llevás ahorrado</p><p class="big' + (big.length > 12 ? ' l' : '') + '">' + big + '</p>' +
      (main === 'ARS' && l.some(o => o.g.cur === 'USD') ? '<p class="vs">y ' + money(t('USD'), 'USD') + '</p>' : '');
    if (!l.length) {
      $('vMetas').innerHTML = owlSays('Poné una meta de ahorro y te voy diciendo cómo venís. Puede ser por semana, por mes, por año o hasta una fecha.') + '<button class="primary add" data-newgoal>Poner una meta</button>';
      return;
    }
    const tip = goalTips({ goals: S.goals, saves: S.saves, movs: S.movs, day })[0];
    const was = new Set([...$('vMetas').querySelectorAll('details[open]')].map(d => d.dataset.g));
    $('vMetas').innerHTML = (tip ? owlSays(tip) : '') + l.map(({ g, s }) => {
      const pc = Math.max(0, Math.min(100, Math.floor(s.saved / g.cents * 100)));
      const state = s.mood === 'done' ? '<p class="done">Meta cumplida' + (g.every === 'fecha' ? '' : '. La próxima empieza el ' + when(addDays(s.end, 1))) + '</p>' :
        s.mood === 'soon' ? '<p>Empieza el ' + when(s.start) + '</p>' : s.mood === 'over' ? '<p>Terminó el ' + when(s.end) + '</p>' :
        '<p>' + daysLeft(s.left) + ', hasta el ' + when(s.end) + '</p>' + (s.step.w ? '<p>Para llegar: <b>' + money(s.step.c, g.cur) + ' ' + s.step.w + '</b></p>' : '');
      return '<article class="cred"><div class="l"><h2>' + esc(g.name) + '</h2><button class="soft" data-editgoal="' + esc(g.id) + '" aria-label="Editar ' + esc(g.name) + '">Editar</button></div>' +
        '<p>' + money(g.cents, g.cur) + ' ' + EVERY[g.every] + '</p><div class="prog"><i style="width:' + pc + '%"></i></div>' +
        '<div class="two"><p>Apartaste<b>' + money(s.saved, g.cur) + '</b></p><p>Te falta<b>' + money(s.rest, g.cur) + '</b></p></div>' + state +
        (s.before != null ? '<p>En el período anterior juntaste ' + money(s.before, g.cur) + '</p>' : '') +
        '<button class="primary add" data-save="' + esc(g.id) + '">Anotar ahorro</button>' +
        (s.mine.length ? '<details data-g="' + esc(g.id) + '"' + (was.has(g.id) ? ' open' : '') + '><summary>Ver lo que apartaste</summary>' + [...s.mine].sort((a, b) => b.date.localeCompare(a.date) || b.at - a.at).slice(0, 60).map(m =>
          '<div class="fxr"><div class="mov"><span class="n">' + dayLabel(m.date) + '</span><span class="v">' + money(m.cents, g.cur) + '</span></div><button class="ic" data-dels="' + esc(m.id) + '" aria-label="Borrar"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>').join('') + '</details>' : '') + '</article>';
    }).join('') + '<button class="soft add" data-newgoal>Agregar otra meta</button><p class="hint" style="margin-top:14px">Lo que apartás se descuenta de lo que te queda en el Resumen, pero no cuenta como gasto.</p>';
  }
  const when = iso => +iso.slice(8) + ' de ' + monthOf(iso) + (iso.slice(0, 4) === today().slice(0, 4) ? '' : ' de ' + iso.slice(0, 4));

  const KEYS = ['Name', 'Cents', 'Every', 'From', 'To'];
  const fields = () => { $('gToL').hidden = $('gEvery').value !== 'fecha'; };
  function open(d) {
    D = d;
    $('gT').textContent = d.id ? 'Editar meta' : 'Nueva meta';
    for (const k of KEYS) $('g' + k).value = d[k] ?? '';
    if (!$('gEvery').value) $('gEvery').value = 'mes';
    $('gCur').textContent = SIGN[d.cur];
    $('gCur').disabled = S.saves.some(s => d.id && s.goal === d.id);
    $('gDel').hidden = !d.id; $('gErr').hidden = true;
    fields();
    if (!$('gSheet').open) $('gSheet').showModal();
    if (!d.id) $('gName').focus();
  }
  const draft = () => D && Object.assign({ id: D.id, cur: D.cur }, ...KEYS.map(k => ({ [k]: $('g' + k).value })));

  $('vMetas').onclick = e => {
    const b = e.target.closest('button');
    if (!b) return;
    const d = b.dataset;
    if ('newgoal' in d) return open({ id: null, cur: 'ARS', From: today() });
    if (d.dels) {
      const m = S.saves.find(o => o.id === d.dels);
      if (!m) return;
      const { id, ...doc } = m;
      return write(() => store().del('saves', id), 'Ahorro borrado', () => write(() => store().put('saves', id, doc), 'Ahorro recuperado'));
    }
    const g = S.goals.find(o => o.id === (d.editgoal || d.save));
    if (!g) return;
    if (d.editgoal) return open({ id: g.id, cur: g.cur, Name: g.name, Cents: plain(g.cents), Every: g.every, From: g.from, To: g.to });
    const s = goalState(g, S.saves, today());
    M = g; $('hT').textContent = g.name; $('hCur').textContent = SIGN[g.cur];
    $('hIn').value = s.step ? plain(s.step.c) : ''; $('hDate').value = today(); $('hDate').dataset.set = ''; $('hErr').hidden = true;
    $('hSheet').showModal(); $('hIn').focus(); $('hIn').select();
  };
  $('gForm').onsubmit = e => {
    e.preventDefault();
    const bad = (t, id) => { $('gErr').textContent = t; $('gErr').hidden = false; $(id).focus(); };
    const g = { name: $('gName').value.trim(), cur: D.cur, cents: toCents($('gCents').value), every: $('gEvery').value, from: $('gFrom').value };
    if (!g.name) return bad('Poné un nombre.', 'gName');
    if (!g.cents) return bad('Poné cuánto querés ahorrar.', 'gCents');
    if (!g.from) return bad('Poné cuándo empieza.', 'gFrom');
    if (g.every === 'fecha') { g.to = $('gTo').value; if (!g.to || g.to <= g.from) return bad('La fecha final tiene que ser después del comienzo.', 'gTo'); }
    if (!store()) return bad('Todavía no se abrieron tus datos. Probá de nuevo en un momento.', 'gName');
    const id = D.id || newId();
    $('gSheet').close();
    write(() => store().put('goals', id, g), 'Meta guardada');
  };
  $('gDel').onclick = () => {
    const g = S.goals.find(o => o.id === D.id);
    $('gSheet').close();
    if (!g) return;
    const { id, ...d } = g;
    write(() => store().del('goals', id), 'Meta borrada', () => write(() => store().put('goals', id, d), 'Meta recuperada'));
  };
  $('hForm').onsubmit = e => {
    e.preventDefault();
    const n = toCents($('hIn').value), out = e.submitter?.dataset.out != null, g = M;
    const bad = t => { $('hErr').textContent = t; $('hErr').hidden = false; };
    if (!n) return bad('Poné el monto.');
    if (out && n > goalState(g, S.saves, today()).all) return bad('No podés sacar más de lo que apartaste.');
    const id = newId(), date = $('hDate').dataset.set ? $('hDate').value || today() : today();
    $('hSheet').close();
    write(() => store().put('saves', id, { goal: g.id, cents: out ? -n : n, date, at: Date.now() }), out ? 'Retiro anotado' : 'Ahorro anotado');
  };
  $('hDate').onchange = () => { $('hDate').dataset.set = '1'; };
  for (const [s, x] of [['gSheet', 'gX'], ['hSheet', 'hX']]) {
    $(x).onclick = () => $(s).close();
    $(s).onclick = e => { if (e.target === $(s)) $(s).close(); };
  }
  $('gSheet').addEventListener('close', () => { D = null; });
  $('gCur').onclick = () => { D.cur = D.cur === 'ARS' ? 'USD' : 'ARS'; $('gCur').textContent = SIGN[D.cur]; };
  $('gEvery').innerHTML = Object.entries(EVERY).map(([k, n]) => '<option value="' + k + '">' + cap(n) + '</option>').join('');
  $('gEvery').onchange = fields;
  $('gCents').oninput = $('hIn').oninput = typeAmount;
  return { render, open, draft, ok, okSave };
}
if (typeof module !== 'undefined') module.exports = { period, goalState, goalTips, setAside };
