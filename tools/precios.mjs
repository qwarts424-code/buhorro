// Trae cotizaciones, índices y precios, y los deja en www/data/. Lo corre .github/workflows/sitio.yml.
// Cada fuente falla por separado: si una no responde, queda el dato anterior.
import { readFile, writeFile } from 'node:fs/promises';
import { rows } from './xlsx.mjs';
const DIR = new URL('../www/data/', import.meta.url);
const load = async (f, d) => { try { return JSON.parse(await readFile(new URL(f, DIR), 'utf8')); } catch { return d; } };
const get = async u => {
  for (let i = 0; ; i++) {
    try {
      const r = await fetch(u, { signal: AbortSignal.timeout(20000) });
      if (!r.ok) throw Error('HTTP ' + r.status);
      return await r.json();
    } catch (e) { if (i === 2) throw Error(u + ': ' + (e.cause?.code || e.message)); await new Promise(r => setTimeout(r, 2000 * (i + 1))); }
  }
};
const good = x => typeof x === 'number' && isFinite(x) && x > 0;
const need = (ok, t) => { if (!ok) throw Error(t); };
const bad = [];
const part = async (name, fn) => { try { await fn(); } catch (e) { bad.push(name); console.error('✗ ' + name + ': ' + e.message); } };
const now = new Date(), today = new Date(now - 3 * 36e5).toISOString().slice(0, 10); // Argentina es UTC-3 todo el año

const fx = await load('cotizaciones.json', {});
fx.latest ||= {}; fx.indices ||= {}; fx.hold ||= {};
for (const k of ['uva', 'icl', 'ipc']) fx.indices[k] ||= {};

// Un salto de más de 15% se guarda recién cuando la corrida siguiente lo confirma.
function settle(key, old, next) {
  if (!good(old) || Math.abs(next / old - 1) <= .15 || (fx.hold[key] && Math.abs(next / fx.hold[key] - 1) <= .1)) { delete fx.hold[key]; return true; }
  fx.hold[key] = next;
  throw Error('salto de ' + old + ' a ' + next + ', espero confirmación');
}
for (const [key, url] of [['oficial', 'https://dolarapi.com/v1/dolares/oficial'], ['mep', 'https://dolarapi.com/v1/ambito/dolares/bolsa']])
  await part(key, async () => {
    const d = await get(url);
    need(good(d.compra) && good(d.venta) && d.compra <= d.venta && !isNaN(Date.parse(d.fechaActualizacion)), 'respuesta rara');
    settle(key, fx.latest[key]?.venta, d.venta);
    // prev: la última venta de un día anterior, para mostrar cuánto se movió
    const was = fx.latest[key], day = iso => new Date(Date.parse(iso) - 3 * 36e5).toISOString().slice(0, 10);
    const prev = !was ? undefined : day(was.at) < day(d.fechaActualizacion) ? was.venta : was.prev;
    fx.latest[key] = { compra: d.compra, venta: d.venta, at: d.fechaActualizacion, prev };
  });
await part('monedas', async () => {
  const d = await get('https://open.er-api.com/v6/latest/USD');
  need(d.result === 'success' && good(d.rates?.EUR) && good(d.rates?.BRL), 'respuesta rara');
  settle('EUR', fx.latest.usd?.EUR, d.rates.EUR);
  fx.latest.usd = Object.fromEntries(Object.entries(d.rates).filter(([c, v]) => c !== 'USD' && c !== 'ARS' && good(v)));
  fx.latest.usdAt = new Date(d.time_last_update_unix * 1000).toISOString();
});

const bcra = async (id, n) => {
  const d = await get('https://api.bcra.gob.ar/estadisticas/v4.0/Monetarias/' + id + '?limit=' + n), l = d.results?.[0]?.detalle;
  need(Array.isArray(l) && l.length && l.every(x => /^\d{4}-\d\d-\d\d$/.test(x.fecha) && typeof x.valor === 'number'), 'respuesta rara');
  return l;
};
const sorted = o => Object.fromEntries(Object.entries(o).sort(([a], [b]) => a < b ? -1 : 1));
// Series diarias que casi no se mueven de un día al otro: un salto es un error.
for (const [key, id, n, keepDays] of [['uva', 31, 60, 120], ['icl', 40, 800, 1200]])
  await part(key, async () => {
    const all = sorted({ ...fx.indices[key], ...Object.fromEntries((await bcra(id, n)).map(x => [x.fecha, x.valor])) }), v = Object.values(all);
    need(v.every((x, i) => good(x) && (!i || Math.abs(x / v[i - 1] - 1) < .05)), 'hay saltos');
    fx.indices[key] = Object.fromEntries(Object.entries(all).slice(-keepDays));
  });
await part('ipc', async () => {
  const d = await get('https://apis.datos.gob.ar/series/api/series?ids=148.3_INIVELNAL_DICI_M_26&last=48&format=json');
  need(Array.isArray(d.data) && d.data.length > 12 && d.data.every(x => good(x[1])), 'respuesta rara');
  const all = sorted({ ...fx.indices.ipc, ...Object.fromEntries(d.data.map(([m, x]) => [m.slice(0, 7), x])) });
  // esa serie sale con atraso: el mes que falta se arma con la variación mensual que publica el BCRA, hasta que llega el número exacto
  for (const x of (await bcra(27, 6)).reverse()) {
    const m = x.fecha.slice(0, 7), prev = new Date(Date.UTC(+m.slice(0, 4), +m.slice(5) - 2, 1)).toISOString().slice(0, 7);
    if (!all[m] && all[prev]) all[m] = +(all[prev] * (1 + x.valor / 100)).toFixed(4);
  }
  fx.indices.ipc = sorted(all);
});
await writeFile(new URL('cotizaciones.json', DIR), JSON.stringify(fx));

const old = await load('precios.json', { list: {}, src: {} }), list = {}, src = { ...old.src };
const wd = new Date(today + 'T12:00:00Z');
const off = new Set();
await part('feriados', async () => {
  for (const y of new Set([+today.slice(0, 4), +new Date(+now + 10 * 864e5).toISOString().slice(0, 4), +new Date(now - 10 * 864e5).toISOString().slice(0, 4)]))
    for (const f of await get('https://api.argentinadatos.com/v1/feriados/' + y)) off.add(f.fecha);
});
while ([0, 6].includes(wd.getUTCDay()) || off.has(wd.toISOString().slice(0, 10))) wd.setUTCDate(wd.getUTCDate() - 1);
const market = wd.toISOString().slice(0, 10);
async function prices(name, fn) {
  let l = null;
  await part(name, async () => { l = await fn(); need(Object.keys(l).length > 20, 'vinieron muy pocos'); });
  if (l) {
    // en un feriado llegan los precios de la rueda anterior: se conserva su fecha
    const was = Object.keys(l).filter(k => old.list[k] && src[k] === name), same = was.filter(k => old.list[k].p === l[k].p);
    if (name !== 'fondos' && was.length > 20 && same.length > was.length * .97) for (const k of same) if (old.list[k].at < l[k].at) l[k].at = old.list[k].at;
  } else l = Object.fromEntries(Object.entries(old.list).filter(([k]) => src[k] === name));
  for (const k in l) { list[k] = l[k]; src[k] = name; }
}
for (const [name, per] of [['arg_stocks', 1], ['arg_cedears', 1], ['arg_bonds', 100]])
  await prices(name, async () => {
    const raw = (await get('https://data912.com/live/' + name)).filter(x => typeof x.symbol === 'string' && good(x.c)), by = Object.fromEntries(raw.map(x => [x.symbol, x.c]));
    // AL30D y AL30C son AL30 en dólares; YPFD o AMD terminan en D pero son otros papeles, en pesos.
    // Si el nombre base cambia (TGSUD es TGSU2) no hay con qué comparar y decide el precio: ningún papel en pesos terminado en D o C vale tan poco.
    const low = per === 100 ? 200 : 10;
    const usd = s => /[DC]$/.test(s) && (by[s.slice(0, -1).replace(/\.$/, '')] > by[s] * 200 || by[s] < low);
    return Object.fromEntries(raw.map(x => [x.symbol, { p: x.c, per, cur: usd(x.symbol) ? 'USD' : 'ARS', at: market, ...(typeof x.pct_change === 'number' && Math.abs(x.pct_change) < 60 && { d: x.pct_change }) }]));
  });
await prices('fondos', async () => {
  const l = {};
  for (const k of ['mercadoDinero', 'rentaFija', 'rentaMixta', 'rentaVariable'])
    for (const f of await get('https://api.argentinadatos.com/v1/finanzas/fci/' + k + '/ultimo'))
      if (f.fondo && good(f.vcp) && /^\d{4}-\d\d-\d\d$/.test(f.fecha)) l[f.fondo] = { p: f.vcp, per: 1000, at: f.fecha };
  return l;
});
await writeFile(new URL('precios.json', DIR), JSON.stringify({ list, src }));

// S&P 500 y Dow Jones: el peso es el de la cartera diaria de los fondos SPY y DIA (State Street), que copian esos índices.
const us = await load('indices.json', {});
if (off.size) us.closed = { ...us.closed, ar: [...off].sort() };
await part('indices', async () => {
  const by = Object.fromEntries((await get('https://data912.com/live/usa_stocks')).filter(x => good(x.c) && typeof x.pct_change === 'number' && Math.abs(x.pct_change) < 60).map(x => [x.symbol, x]));
  // la rueda de Nueva York: día hábil de allá, y antes de que abra vale la anterior
  const closed = new Set('2026-12-25 2027-01-01 2027-01-18 2027-02-15 2027-03-26 2027-05-31 2027-06-18 2027-07-05 2027-09-06 2027-11-25 2027-12-24'.split(' '));
  us.closed = { ...us.closed, us: [...closed] };
  const ny = new Date(new Date(now - 45 * 6e4 - 9 * 36e5).toLocaleDateString('en-CA', { timeZone: 'America/New_York' }) + 'T12:00:00Z');
  while ([0, 6].includes(ny.getUTCDay()) || closed.has(ny.toISOString().slice(0, 10))) ny.setUTCDate(ny.getUTCDate() - 1);
  for (const [key, fund, min, max] of [['sp500', 'spy', 400, 60], ['dow', 'dia', 28, 30]])
    await part(key, async () => {
      const r = await fetch('https://www.ssga.com/library-content/products/fund-data/etfs/us/holdings-daily-us-en-' + fund + '.xlsx', { signal: AbortSignal.timeout(30000), headers: { 'user-agent': 'Mozilla/5.0' } });
      need(r.ok, 'HTTP ' + r.status);
      const t = rows(Buffer.from(await r.arrayBuffer())), h = t.findIndex(x => x.includes('Ticker') && x.includes('Weight'));
      need(h >= 0, 'cambió el formato');
      const [n, s, w] = ['Name', 'Ticker', 'Weight'].map(c => t[h].indexOf(c)), asOf = /(\d{1,2})-([A-Z][a-z]{2})-(\d{4})/.exec(t.slice(0, h).flat().join(' '));
      const all = t.slice(h + 1).filter(x => /^[A-Z][A-Z.]*$/.test(x[s] || '') && good(+x[w])).sort((a, b) => b[w] - a[w]);
      const sum = all.reduce((a, x) => a + +x[w], 0);
      need(all.length >= min && sum > 95 && sum < 101, 'cartera rara: ' + all.length + ' papeles, ' + sum);
      const list = all.slice(0, max).filter(x => by[x[s]]).map(x => ({ s: x[s], n: x[n], w: +(+x[w]).toFixed(3), p: by[x[s]].c, d: by[x[s]].pct_change }));
      need(list.length > Math.min(all.length, max) * .9, 'faltan precios');
      us[key] = { at: ny.toISOString().slice(0, 10), of: all.length, asOf: asOf?.[0], list };
      console.log(key + ': ' + list.length + ' de ' + all.length + ', cartera del ' + asOf?.[0] + ', ' + JSON.stringify(list.slice(0, 3)) + ' sin precio: ' + all.slice(0, max).filter(x => !by[x[s]]).map(x => x[s]));
    });
});
await writeFile(new URL('indices.json', DIR), JSON.stringify(us));

console.log('Dólar ' + fx.latest.oficial?.venta + ' · MEP ' + fx.latest.mep?.venta + ' · UVA hasta ' + Object.keys(fx.indices.uva).pop() + ' · IPC ' + Object.keys(fx.indices.ipc).pop() + ' · ' + Object.keys(list).length + ' precios');
if (bad.length) console.log('::warning::Sin actualizar: ' + bad.join(', '));
// Avisa por mail (corrida fallida) solo si lo principal quedó viejo de verdad.
if (now - Date.parse(fx.latest.usdAt || 0) > 4 * 864e5 || !fx.indices.uva[today]) process.exitCode = 1;
