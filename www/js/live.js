// Precios al entrar a Mercado. data912 y DolarApi son gratis y se consultan desde el teléfono de cada uno; data912 refresca cada unos 20 segundos.
// data912 no dice de qué hora es cada precio. Por eso: con la rueda abierta, la antigüedad se cuenta desde la última vez que
// vimos cambiar los precios; con la rueda cerrada (o si todavía no hubo operaciones) se dice de qué cierre son.
// Horarios en hora local: BYMA desde el 2/11/2026 (comunicado 19031), Nueva York el de siempre.
const MARKETS = {
  ar: { zone: 'America/Argentina/Buenos_Aires', from: 630, to: 1080 },
  bonos: { zone: 'America/Argentina/Buenos_Aires', from: 630, to: 1020 },
  us: { zone: 'America/New_York', from: 570, to: 960 }
};
// Rueda de ese momento: { day, open }. `day` es el último día hábil que ya abrió. closed: feriados ['AAAA-MM-DD'].
function session(m, closed = [], now = new Date()) {
  const { zone, from, to } = MARKETS[m], p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(now).map(x => [x.type, x.value]));
  const min = +p.hour * 60 + +p.minute, off = iso => [0, 6].includes(new Date(iso + 'T12:00:00Z').getUTCDay()) || closed.includes(iso);
  let day = p.year + '-' + p.month + '-' + p.day;
  const open = !off(day) && min >= from && min < to;
  if (min < from) day = addDays(day, -1);
  while (off(day)) day = addDays(day, -1);
  return { day, open };
}
const agoText = ms => { const m = Math.floor(ms / 6e4); return m < 1 ? 'recién' : m < 60 ? 'hace ' + m + ' min' : m < 1440 ? 'hace ' + Math.floor(m / 60) + ' h' : 'hace ' + Math.floor(m / 1440) + (m < 2880 ? ' día' : ' días'); };

// old: { SYM: { p, at, … } }, raw: lo que manda data912. Devuelve los precios nuevos y si son de la rueda `day`.
// Si casi todos coinciden con un cierre anterior, todavía no se operó: conservan su fecha.
function mergeLive(old, raw, day) {
  const by = {};
  for (const x of raw) if (old[x.symbol] && typeof x.c === 'number' && x.c > 0) by[x.symbol] = { ...old[x.symbol], p: x.c, d: typeof x.pct_change === 'number' && Math.abs(x.pct_change) < 60 ? x.pct_change : undefined };
  const all = Object.keys(by), same = all.filter(s => by[s].p === old[s].p && by[s].d === old[s].d), dates = all.map(s => old[s].at).sort();
  const fresh = same.length < all.length * .97 || dates[dates.length - 1] >= day;
  for (const s of all) by[s].at = fresh && by[s].p !== undefined ? day : old[s].at;
  return { list: by, fresh, n: all.length };
}

function makeLive({ S, redraw }) {
  // por fuente: cuándo se consultó bien, cuándo cambiaron los precios por última vez, y si falló la última consulta
  const src = {}, FEEDS = { arg_stocks: 'ar', arg_cedears: 'ar', arg_bonds: 'bonos', usa_stocks: 'us' };
  let last = 0, busy = false, timer = null;
  const closed = m => S.indexes?.closed?.[m === 'us' ? 'us' : 'ar'] || [];
  const get = async u => { const r = await fetch(u, { cache: 'no-store', signal: AbortSignal.timeout(12000) }); if (!r.ok) throw Error(r.status); return r.json(); };

  async function feed(name) {
    const m = FEEDS[name], o = src[name] ||= {};
    try {
      const raw = await get('https://data912.com/live/' + name), { day } = session(m, closed(m));
      if (!Array.isArray(raw) || raw.length < 20) throw Error('vacío');
      const old = m === 'us' ? Object.fromEntries(['sp500', 'dow'].flatMap(k => (S.indexes?.[k]?.list || []).map(x => [x.s, { p: x.p, d: x.d, at: S.indexes[k].at }]))) : S.market || {};
      const r = mergeLive(old, raw, day), mark = JSON.stringify(Object.entries(r.list).map(([s, x]) => [s, x.p, x.d]));
      if (!r.n) throw Error('sin coincidencias');
      if (mark !== o.mark) { o.mark = mark; o.changed = Date.now(); }
      o.ok = Date.now(); o.bad = false;
      if (m === 'us') for (const k of ['sp500', 'dow']) {
        const x = S.indexes?.[k];
        if (x) S.indexes[k] = { ...x, at: r.fresh ? day : x.at, list: x.list.map(i => r.list[i.s] ? { ...i, p: r.list[i.s].p, d: r.list[i.s].d ?? i.d } : i) };
      } else { S.market = { ...S.market, ...r.list }; S.prices = { ...S.prices, ...r.list }; }
    } catch { o.bad = true; }
  }
  async function dollar() {
    try {
      const [o, m] = await Promise.all([get('https://dolarapi.com/v1/dolares/oficial'), get('https://dolarapi.com/v1/ambito/dolares/bolsa')]);
      const day = iso => isoDay(new Date(iso)), ok = d => d.compra > 0 && d.venta > 0 && !isNaN(Date.parse(d.fechaActualizacion));
      if (!S.rates || !ok(o) || !ok(m)) return;
      const q = (d, was) => ({ compra: d.compra, venta: d.venta, at: d.fechaActualizacion, prev: day(was.at) < day(d.fechaActualizacion) ? was.venta : was.prev });
      S.rates = { ...S.rates, oficial: q(o, S.rates.oficial), mep: q(m, S.rates.mep) };
    } catch {}
  }
  const watching = () => S.view === 'mercado' && !document.hidden;
  const anyOpen = () => ['ar', 'us'].some(m => session(m, closed(m)).open);
  // Al entrar o volver a la app, y cada minuto mientras se mira con alguna rueda abierta. Nunca más seguido que cada 30 segundos.
  async function refresh() {
    clearTimeout(timer);
    if (!watching()) return;
    if (!busy && S.market && S.indexes && Date.now() - last > 3e4 && (!last || anyOpen() || Object.values(src).some(o => o.bad) || Date.now() - last > 6e5)) {
      busy = true; last = Date.now(); redraw();
      await Promise.all([...Object.keys(FEEDS).map(feed), dollar()]);
      busy = false;
    }
    if (watching()) redraw();
    timer = setTimeout(refresh, 6e4);
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
  addEventListener('online', refresh);

  // Qué tan viejo es lo que se ve. at: fecha de los precios en pantalla.
  function status(name, at) {
    const m = FEEDS[name], o = src[name] || {}, s = session(m, closed(m)), day = +at.slice(8, 10) + ' de ' + monthOf(at), today = at === s.day;
    if (busy && !o.ok) return 'Buscando precios nuevos…';
    const tail = o.bad ? ' No pude actualizar ahora.' : '';
    if (s.open && today) return 'Mercado abierto. ' + (o.changed ? 'Actualizado ' + agoText(Date.now() - o.changed) + '.' : 'Precios del ' + day + '.') + tail;
    if (s.open) return 'Mercado abierto, sin precios de hoy todavía. Son del cierre del ' + day + '.' + tail;
    return 'Mercado cerrado. Precios del ' + (today ? 'cierre del ' : '') + day + '.' + tail;
  }
  return { refresh, status };
}
if (typeof module !== 'undefined') module.exports = { session, mergeLive, agoText };
