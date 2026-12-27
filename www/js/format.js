// Fechas locales y montos. La plata se guarda siempre en centavos enteros.
const pad = n => String(n).padStart(2, '0');
const isoDay = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const today = () => isoDay(new Date());
const daysIn = ym => new Date(+ym.slice(0, 4), +ym.slice(5, 7), 0).getDate();
const shiftMonth = (ym, n) => isoDay(new Date(+ym.slice(0, 4), +ym.slice(5, 7) - 1 + n, 1)).slice(0, 7);

const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const DAYS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const monthOf = ym => MONTHS[+ym.slice(5, 7) - 1];
const cap = s => s[0].toUpperCase() + s.slice(1);

function dayLabel(iso) {
  const t = new Date(), y = new Date(t.getFullYear(), t.getMonth(), t.getDate() - 1);
  if (iso === isoDay(t)) return 'Hoy';
  if (iso === isoDay(y)) return 'Ayer';
  const d = new Date(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8));
  const year = d.getFullYear() === t.getFullYear() ? '' : ' de ' + d.getFullYear();
  return cap(DAYS[d.getDay()]) + ' ' + d.getDate() + ' de ' + MONTHS[d.getMonth()] + year;
}

const group = s => s.replace(/\B(?=(\d{3})+$)/g, '.');

// 1234550 -> "12.345,50" (sin decimales cuando son cero)
function plain(cents) {
  const a = Math.abs(cents), c = a % 100;
  return group(String((a - c) / 100)) + (c ? ',' + pad(c) : '');
}
const SIGN = { ARS: '$', USD: 'US$' };
const money = (cents, cur) => (cents < 0 ? '−' : '') + SIGN[cur] + '\u00a0' + plain(cents);

// Ordena lo que se escribe en el monto: puntos de miles y coma decimal.
function tidyAmount(s) {
  s = s.trim();
  // "1234.56" o "1,234.56" pegados desde otra app
  if (/^\d+\.\d{1,2}$/.test(s) || /^\d{1,3}(,\d{3})+\.\d{1,2}$/.test(s)) s = s.replace(/,/g, '').replace('.', ',');
  s = s.replace(/[^\d,]/g, '');
  const i = s.indexOf(',');
  let whole = i < 0 ? s : s.slice(0, i);
  whole = whole.replace(/^0+(?=\d)/, '').slice(0, 12);
  if (i < 0) return group(whole);
  return group(whole || '0') + ',' + s.slice(i + 1).replace(/,/g, '').slice(0, 2);
}
function toCents(s) {
  const [w, d = ''] = s.replace(/\./g, '').split(',');
  return (+w || 0) * 100 + +(d + '00').slice(0, 2);
}

const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const fold = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

if (typeof module !== 'undefined') module.exports = { tidyAmount, toCents, plain, money, shiftMonth, daysIn };
