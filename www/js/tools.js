// Herramientas: calculadora e interés compuesto. No usan ni guardan datos de la persona.

/* ---------- calculadora ---------- */
// calc('200+10%') -> 220. Se lee a mano, sin eval. Signos: + - * / ^ √ % ( ) y coma decimal.
// El porcentaje después de sumar o restar se toma de lo anterior, como en la calculadora del teléfono.
class CalcError extends Error {}
function calc(text) {
  const s = text.replace(/,/g, '.');
  let i = 0;
  const fail = m => { throw new CalcError(m || 'Falta completar la cuenta'); };
  function sum() {
    let a = product().v;
    while (s[i] === '+' || s[i] === '-') {
      const sign = s[i++] === '+' ? 1 : -1, b = product();
      a += sign * (b.pct ? a * b.v : b.v);
    }
    return a;
  }
  function product() {
    let a = signed();
    for (;;) {
      if (s[i] === '*') { i++; a = { v: a.v * signed().v }; }
      else if (s[i] === '/') { i++; const b = signed().v; if (!b) fail('No se puede dividir por cero'); a = { v: a.v / b }; }
      else if (i < s.length && /[\d.(√]/.test(s[i])) a = { v: a.v * signed().v }; // 2(3) es 2 por 3
      else return a;
    }
  }
  function signed() {
    if (s[i] === '-') { i++; const a = signed(); return { v: -a.v, pct: a.pct }; }
    return power();
  }
  function power() {
    const a = postfix();
    if (s[i] !== '^') return a;
    i++;
    const v = a.v ** signed().v;
    if (Number.isNaN(v)) fail('Esa cuenta no tiene resultado');
    return { v };
  }
  function postfix() {
    const a = { v: atom() };
    while (s[i] === '%') { i++; a.v /= 100; a.pct = true; }
    return a;
  }
  function atom() {
    if (s[i] === '√') { i++; const v = atom(); if (v < 0) fail('No hay raíz de un número negativo'); return Math.sqrt(v); }
    if (s[i] === '(') { i++; const v = sum(); if (s[i] === ')') i++; else if (i < s.length) fail(); return v; } // el último paréntesis puede faltar
    const n = /^(\d+\.?\d*|\.\d+)/.exec(s.slice(i));
    if (!n) fail();
    i += n[0].length;
    return +n[0];
  }
  const v = sum();
  if (i < s.length) fail();
  if (!Number.isFinite(v)) fail('El resultado es demasiado grande');
  return Number.isSafeInteger(v) ? v : +v.toPrecision(15); // 0,1 + 0,2 da 0,3
}
const isBig = v => v !== 0 && (Math.abs(v) >= 1e15 || Math.abs(v) < 1e-9);
const calcNum = v => isBig(v) ? v.toExponential(6).replace(/\.?0+e/, 'e').replace('.', ',').replace(/e\+?(-?)(\d+)/, ' × 10^$1$2') : v.toLocaleString('es-AR', { maximumFractionDigits: 10 }).replace('-', '−');
const showCalc = s => s.replace(/\d+(,\d*)?/g, n => { const [w, d] = n.split(','); return group(w) + (d === undefined ? '' : ',' + d); })
  .replace(/[+\-*/]/g, o => ({ '+': ' + ', '-': ' − ', '*': ' × ', '/': ' ÷ ' })[o]).replace(/^ − |([(×÷^] ?) − /g, (m, a = '') => a + '−').trim();

// Lo que pasa con la cuenta escrita al tocar una tecla.
function press(s, key) {
  const last = s.slice(-1), op = /[+\-*/^]/;
  if (key === 'back') return s.slice(0, -1);
  if (s.length >= 60) return s;
  if (/\d/.test(key)) {
    if (/[)%]/.test(last)) return s + '*' + key;
    const n = /[\d,]*$/.exec(s)[0];
    if (n.replace(',', '').length >= 15) return s;
    return n === '0' ? s.slice(0, -1) + key : s + key;
  }
  if (key === ',') {
    const n = /[\d,]*$/.exec(s)[0];
    return n.includes(',') ? s : s + (n ? ',' : /[)%]/.test(last) ? '*0,' : '0,');
  }
  if (key === '(' || key === '√') return s + key;
  if (key === ')') return s.split('(').length > s.split(')').length && /[\d,)%]/.test(last) ? s + ')' : s;
  if (key === '-') return op.test(last) && last !== '*' && last !== '/' && last !== '^' ? s.slice(0, -1) + '-' : s + '-';
  // el resto necesita un número antes
  s = s.replace(/[+\-*/^]+$/, '');
  return !s || /[(√]$/.test(s) ? s : s + key;
}

/* ---------- interés compuesto ---------- */
// El rendimiento es anual efectivo y el aporte entra al final de cada mes. Devuelve centavos por año, desde el año 0.
function compound(start, monthly, rate, years) {
  const r = (1 + rate / 100) ** (1 / 12) - 1, out = [{ put: start, total: start }];
  let total = start;
  for (let m = 1; m <= years * 12; m++) {
    total = total * (1 + r) + monthly;
    if (m % 12 === 0) out.push({ put: start + monthly * m, total: Math.round(total) });
  }
  return out;
}
// Promedio anual compuesto del S&P 500 en dólares, con dividendos reinvertidos, 1928 a 2025.
// Fuente: Aswath Damodaran, NYU Stern (histretSP, actualizado el 5/1/2026): US$ 100 pasaron a US$ 1.157.598,95.
// Descontada la inflación de Estados Unidos, 6,78%. Actualizar una vez por año.
const SP500 = { rate: 10, real: 6.8, from: 1928, to: 2025, worst: { year: 1931, fall: 44 } };

function makeTools({ $, S, typeAmount }) {
  let s = '', done = null, bad = '', past = [];
  const KEYS = [['C', 'clear', 'Borrar todo'], ['(', '('], [')', ')'], ['⌫', 'back', 'Borrar lo último'], ['√', '√', 'Raíz cuadrada'], ['xʸ', '^', 'Elevado a'], ['%', '%', 'Por ciento'], ['÷', '/', 'Dividido'],
    ['7'], ['8'], ['9'], ['×', '*', 'Por'], ['4'], ['5'], ['6'], ['−', '-', 'Menos'], ['1'], ['2'], ['3'], ['+', '+', 'Más'], ['0'], [',', ',', 'Coma'], ['=', '=', 'Igual']];
  $('keys').innerHTML = KEYS.map(([t, k = t, name]) => '<button type="button" data-key="' + k + '"' + (name ? ' aria-label="' + name + '"' : '') + (/^\d|,/.test(k) ? '' : ' class="op"') + '>' + t + '</button>').join('');

  function drawCalc() {
    let big = '0', small = ' ';
    if (done !== null) { big = calcNum(done); small = showCalc(s) + ' ='; }
    else if (s) {
      big = showCalc(s) || '0';
      try { if (/\d.*[+\-*/^√%(]|√/.test(s)) small = '= ' + calcNum(calc(s.replace(/[+\-*/^(√]+$/, ''))); } catch {}
    }
    $('sum').innerHTML = '<p class="lead calc">' + esc(bad || small) + '</p><p class="big calc' + (big.length > 24 ? ' xs' : big.length > 11 ? ' l' : '') + '" aria-live="polite">' + esc(big) + '</p>';
    $('past').innerHTML = past.length ? '<h2>Últimas cuentas</h2>' + past.map((p, i) => '<button data-past="' + i + '"><span>' + esc(showCalc(p.s)) + '</span><b>' + esc(calcNum(p.v)) + '</b></button>').join('') : '';
  }
  // para seguir la cuenta desde un resultado
  const asText = v => isBig(v) ? '' : v.toFixed(10).replace(/\.?0+$/, '').replace('.', ',');
  function key(k) {
    bad = '';
    if (k === 'clear') { s = ''; done = null; }
    else if (k === '=') {
      if (s && done === null) try { const v = calc(s); past = [{ s, v }, ...past].slice(0, 6); done = v; } catch (e) { if (!(e instanceof CalcError)) throw e; bad = e.message; }
    } else {
      if (done !== null) {
        s = /[\d,(√]/.test(k) || k === 'back' ? '' : asText(done);
        if (k === '^' && s[0] === '-') s = '(' + s + ')';
        done = null;
      }
      s = press(s, k);
    }
    drawCalc();
  }
  $('keys').onclick = e => { const b = e.target.closest('[data-key]'); if (b) key(b.dataset.key); };
  $('past').onclick = e => { const b = e.target.closest('[data-past]'); if (b) { s = asText(past[b.dataset.past].v); done = null; bad = ''; drawCalc(); $('main').scrollTop = 0; } };
  // Al salir de la app se borra el historial. El teléfono no avisa si se cerró o si se pasó a otra:
  // la cuenta en pantalla se conserva un minuto, por si se fue a mirar un número.
  let left = 0;
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { left = Date.now(); past = []; }
    else if (left && Date.now() - left > 60000) { s = ''; done = null; bad = ''; }
    if (S.view === 'calculadora') drawCalc();
  });
  addEventListener('keydown', e => {
    if (S.view !== 'calculadora' || e.ctrlKey || e.metaKey || e.altKey || document.querySelector('dialog[open]')) return;
    const k = { Enter: '=', '=': '=', Backspace: 'back', Escape: 'clear', Delete: 'clear', '.': ',', x: '*', X: '*' }[e.key] || e.key;
    if (e.key === 'Enter' && e.target.closest?.('a,button') && !e.target.closest('#keys')) return;
    if (k === '=' || k === 'back' || k === 'clear' || /^[\d,+\-*/^%()]$/.test(k)) { e.preventDefault(); key(k); }
  });

  /* interés compuesto */
  let cur = 'USD', at = null, rows = [];
  const num = id => toCents($(id).value);
  const pct = n => n.toLocaleString('es-AR', { maximumFractionDigits: 2 }) + '%';
  function drawGrow() {
    const start = num('yStart'), monthly = num('yMonth'), rate = Math.min(1000, num('yRate') / 100), years = Math.min(60, +$('yYears').value || 0);
    for (const b of $('yCur').children) b.setAttribute('aria-pressed', b.dataset.cur === cur);
    for (const b of $('yRef').children) b.setAttribute('aria-pressed', cur === 'USD' && +b.dataset.rate === rate);
    $('yPesos').hidden = cur === 'USD';
    rows = (start || monthly) && years ? compound(start, monthly, rate, years) : [];
    const end = rows[rows.length - 1], ok = end && Number.isSafeInteger(end.total);
    const big = ok ? money(Math.round(end.total / 100) * 100, cur) : SIGN[cur] + '\u00a0–';
    $('sum').innerHTML = '<p class="lead">' + (ok ? 'En ' + years + (years === 1 ? ' año' : ' años') + ' tendrías cerca de' : 'Tu simulación') + '</p><p class="big' + (big.length > 11 ? ' l' : '') + '">' + big + '</p><p class="vs">' + (ok ? 'Con un ' + pct(rate) + ' anual' : end ? 'Ese resultado es demasiado grande' : 'Completá cuánto ponés y por cuántos años') + '</p>';
    $('yOut').hidden = !ok;
    if (!ok) return;
    at = null; chart();
    const r = c => money(Math.round(c / 100) * 100, cur);
    $('yTable').innerHTML = '<tr><th scope="col">Año</th><th scope="col">Pusiste</th><th scope="col">Tendrías</th></tr>' + rows.slice(1).map((o, i) => '<tr><td>' + (i + 1) + '</td><td>' + r(o.put) + '</td><td>' + r(o.total) + '</td></tr>').join('');
  }
  // las barras suben desde cero, y si cambiás un dato pasan de la altura vieja a la nueva
  function chart() {
    const top = rows[rows.length - 1].total || 1;
    motion.run('grow', rows.slice(1).flatMap(o => [o.put / top, o.total / top]), v => v.length === 2 * (rows.length - 1) && columns(rows.map((o, i) => i ? { put: v[2 * i - 2] * top, total: v[2 * i - 1] * top } : o)), { ms: 900, stagger: .6 });
    const k = at ?? rows.length - 1, o = rows[k], r = c => money(Math.round(c / 100) * 100, cur);
    $('yKey').innerHTML = '<p>Año ' + k + '</p><div><span><i class="put"></i>Pusiste</span><b>' + r(o.put) + '</b></div><div><span><i class="won"></i>Ganaste</span><b>' + r(o.total - o.put) + '</b></div>';
  }
  function columns(now) {
    const all = rows;
    const W = Math.max(280, $('yChart').clientWidth || 320), H = 170, n = rows.length - 1, top = all[n].total || 1;
    const step = W / n, w = Math.max(2, Math.min(24, step - 2)), y = c => c / top * (H - 4);
    // columna redondeada solo arriba
    const col = (x, y0, h, c, dim) => h < .5 ? '' : '<path class="' + c + '"' + (dim ? ' opacity=".45"' : '') + ' d="M' + x + ' ' + y0 + 'v' + -Math.max(0, h - 3) + 'q0-3 3-3h' + (w - 6) + 'q3 0 3 3v' + Math.max(0, h - 3) + 'z"/>';
    const flat = (x, y0, h, c, dim) => '<rect class="' + c + '"' + (dim ? ' opacity=".45"' : '') + ' x="' + x + '" y="' + (y0 - h) + '" width="' + w + '" height="' + h + '"/>';
    $('yChart').innerHTML = '<svg viewBox="0 0 ' + W + ' ' + (H + 22) + '" width="' + W + '" height="' + (H + 22) + '" role="img" aria-label="Lo que pusiste y lo que ganaste, año por año">' +
      now.slice(1).map((v, i) => {
        const x = i * step + (step - w) / 2, a = y(v.put), g = y(v.total) - a, dim = at !== null && at !== i + 1;
        return (g > 3 ? flat(x, H, a, 'put', dim) : (w > 7 ? col : flat)(x, H, a, 'put', dim)) + (g > 3 ? (w > 7 ? col : flat)(x, H - a - 2, g - 2, 'won', dim) : '');
      }).join('') + '<line x1="0" x2="' + W + '" y1="' + H + '" y2="' + H + '"/><text x="0" y="' + (H + 17) + '">Año 1</text>' + (n > 1 ? '<text x="' + W + '" y="' + (H + 17) + '" text-anchor="end">Año ' + n + '</text>' : '') + '</svg>';
  }
  const point = e => { if (!rows.length) return; const b = $('yChart').getBoundingClientRect(); at = Math.max(1, Math.min(rows.length - 1, Math.ceil((e.clientX - b.left) / b.width * (rows.length - 1)))); chart(); };
  $('yChart').onpointerdown = $('yChart').onpointermove = point;
  $('yChart').onpointerleave = e => { if (e.pointerType === 'mouse' && rows.length) { at = null; chart(); } };
  $('yRef').innerHTML = [[SP500.rate, 'S&amp;P 500'], [SP500.real, 'Menos inflación']].map(([r, t]) => '<button type="button" data-rate="' + r + '">' + pct(r) + '<small>' + t + '</small></button>').join('');
  $('yRate').value = String(SP500.rate); $('yYears').value = '10';
  $('yNote').innerHTML = 'Es orientativo. El S&amp;P 500, el índice de 500 grandes empresas de Estados Unidos, rindió en promedio un ' + pct(SP500.rate) + ' anual en dólares entre ' + SP500.from + ' y ' + SP500.to + ', reinvirtiendo dividendos. Descontada la inflación de ese país, fue un ' + pct(SP500.real) + '. No sube parejo: en ' + SP500.worst.year + ' cayó un ' + SP500.worst.fall + '%. Lo que rindió antes no asegura lo que viene, y acá no se descuentan comisiones ni impuestos. Fuente: A. Damodaran, NYU Stern.';
  for (const id of ['yStart', 'yMonth', 'yRate']) $(id).oninput = e => { typeAmount(e); drawGrow(); };
  $('yYears').oninput = e => { e.target.value = e.target.value.replace(/\D/g, '').slice(0, 2); if (+e.target.value > 60) e.target.value = '60'; drawGrow(); };
  $('yForm').onsubmit = e => { e.preventDefault(); document.activeElement.blur(); };
  $('yForm').onclick = e => {
    const b = e.target.closest('button');
    if (b?.dataset.cur) cur = b.dataset.cur;
    // la referencia está medida en dólares
    else if (b?.dataset.rate) { cur = 'USD'; $('yRate').value = b.dataset.rate.replace('.', ','); }
    else return;
    drawGrow();
  };
  return { render() { S.view === 'interes' ? drawGrow() : drawCalc(); } };
}
if (typeof module !== 'undefined') module.exports = { calc, press, compound, showCalc, calcNum };
