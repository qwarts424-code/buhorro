// Ejemplo: la app entera con datos inventados, para verla funcionando. No toca la cuenta ni el servidor:
// vive en la memoria de esta pestaña y lo que se cargue acá se pierde al salir.
// Se entra desde "Tu cuenta" o con el enlace #ejemplo (no pide cuenta); se sale con la barra de arriba.
const demo = (() => {
  const KEY = 'buhorro.ejemplo';
  if (location.hash === '#ejemplo') { sessionStorage.setItem(KEY, '1'); history.replaceState(null, '', location.pathname); }
  addEventListener('hashchange', () => { if (location.hash === '#ejemplo') enter(); });
  const on = !!BACKEND.url && !(window.claude && claude.use) && !!sessionStorage.getItem(KEY);
  const go = () => { history.replaceState(null, '', location.pathname); location.reload(); };
  const enter = () => { sessionStorage.setItem(KEY, '1'); go(); };
  const leave = () => { sessionStorage.removeItem(KEY); go(); };

  // Los datos se arman respecto de hoy, así el ejemplo nunca queda viejo.
  function data() {
    const day = today(), ym = day.slice(0, 7), L = Object.fromEntries(LISTS.map(n => [n, {}]));
    const at = (back, d) => dayIn(shiftMonth(ym, -back), d);
    let n = 0;
    const mov = (date, type, cat, pesos, note, more) => { if (date <= day) { n++; L.movs['ej' + n] = { type, cur: 'ARS', cat, cents: pesos * 100, note, date, at: n, ...more }; } };
    for (let b = 4; b >= 0; b--) {
      const k = 1 - b * .02, r = x => Math.round(x * k / 100) * 100, g = (d, cat, x, note, more) => mov(at(b, d), 'gasto', cat, r(x), note, more);
      mov(at(b, 1), 'ingreso', 'sueldo', r(2400000), 'Sueldo');
      if (b % 2) mov(at(b, 18), 'ingreso', 'extra', r(180000), 'Trabajo de fin de semana');
      mov(at(b, 12), 'ingreso', 'extra', 150, 'Trabajo para afuera', { cur: 'USD' });
      mov(at(b, 15), 'gasto', 'estudio', 20, 'Curso de inglés', { cur: 'USD' });
      g(3, 'casa', 620000, 'Alquiler');
      g(4, 'transporte', 42000, 'SUBE y nafta');
      g(5, 'super', 96000, 'Compra semanal');
      g(8, 'comida', 38000, 'Cena con amigos', { card: 'ej-visa' });
      g(10, 'servicios', 98000, 'Luz, gas e internet');
      g(12, 'super', 84000 + b * 3000, 'Compra semanal', { card: 'ej-visa' });
      if (b !== 1) g(14, 'salud', 31000, 'Farmacia');
      g(17, 'transporte', 39000, 'Nafta');
      g(19, 'super', 91000, 'Compra semanal');
      g(20, 'salidas', b === 2 ? 74000 : 36000, b === 2 ? 'Recital' : 'Cine', { card: 'ej-master' });
      g(22, 'comida', 29000 + b * 4000, 'Almuerzo', { card: 'ej-visa' });
      g(26, 'super', 88000, 'Compra semanal');
      if (b < 4) mov(at(b, 10), 'gasto', 'creditos', 95000, 'Heladera', { credit: 'ej-heladera' });
      if (b < 4) mov(at(b, 6), 'gasto', 'creditos', r(104000), 'Préstamo UVA', { credit: 'ej-uva' });
      if (at(b, 2) <= day) L.saves['ej' + b] = { goal: 'ej-viaje', cents: 16000000, date: at(b, 2), at: n };
      if (at(b, 13) <= day) L.saves['eju' + b] = { goal: 'ej-fondo', cents: 6000, date: at(b, 13), at: n };
    }
    mov(at(2, 15), 'gasto', 'ropa', 240000, 'Zapatillas', { card: 'ej-visa', fees: 6 });
    mov(at(1, 9), 'gasto', 'estudio', 150000, 'Curso de diseño', { card: 'ej-master', fees: 3 });
    for (const [id, name, close, due] of [['ej-visa', 'Visa', 24, 5], ['ej-master', 'Master', 18, 28]]) {
      const c = { name, close, due, paid: {} };
      for (let b = 5; b >= 0; b--) if (dueDate(c, shiftMonth(ym, -b)) < day) c.paid[shiftMonth(ym, -b)] = true;
      L.cards[id] = c;
    }
    L.creds['ej-heladera'] = { name: 'Heladera', cur: 'ARS', cuota: 9500000, n: 12, before: 2, next: at(3, 10), lent: 90000000 };
    L.creds['ej-uva'] = { name: 'Préstamo UVA', cur: 'ARS', uva: true, cuota: 4600, n: 36, before: 9, next: at(3, 6), lent: 130000 };
    L.goals['ej-viaje'] = { name: 'Vacaciones', cur: 'ARS', cents: 180000000, every: 'anio', from: at(4, 1) };
    L.goals['ej-fondo'] = { name: 'Fondo de emergencia', cur: 'USD', cents: 60000, every: 'anio', from: at(4, 1) };
    // sin flujos: ya se tenían antes de usar la app, no se descuentan de lo que queda
    const inv = (id, v) => { L.inv['ej-' + id] = { cur: 'ARS', value: v.put, at: day, flows: [], ...v }; };
    inv('fijo', { name: 'Plazo fijo del banco', kind: 'fijo', put: 80000000, rate: 28, from: addDays(day, -20), to: addDays(day, 10) });
    inv('ggal', { name: 'Galicia', kind: 'acciones', put: 62400000, sym: 'GGAL', qty: 120 });
    inv('al30', { name: 'Bono AL30', kind: 'bonos', put: 43200000, sym: 'AL30', qty: 500 });
    inv('fondo', { name: 'Billetera', kind: 'fondo', put: 25000000, value: 25910000, at: addDays(day, -4), flows: [{ init: true, date: at(1, 7), own: 25000000, cur: 'ARS', cents: 25000000 }] });
    inv('usd', { name: 'Dólares guardados', kind: 'dolar', cur: 'USD', put: 80000, value: 80000 });
    L.cfg.alquiler = { cents: 62000000, start: at(4, 1), every: 3, by: 'ipc', pct: 0, lag: 2 };
    L.cfg.mercado = { fav: ['GGAL', 'YPFD', 'AAPL'] };
    return L;
  }

  function open(to) {
    const s = data(), bar = document.getElementById('exBar');
    bar.hidden = false;
    document.getElementById('exOut').onclick = leave;
    const emit = () => to.data(Object.fromEntries(LISTS.map(n => [n, Object.entries(s[n]).map(([id, d]) => ({ ...d, id }))])));
    emit(); siteData(to);
    return { put: async (n, id, doc) => { s[n][id] = doc; emit(); }, del: async (n, id) => { delete s[n][id]; emit(); } };
  }
  // los primeros días del mes hay poco para mostrar: arranca en el anterior, que está completo
  return { on, enter, open, month: () => shiftMonth(today().slice(0, 7), +today().slice(8) < 10 ? -1 : 0) };
})();
