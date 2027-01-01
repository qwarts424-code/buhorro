// Guardado con cuenta propia. Cada cambio queda primero en el teléfono y después se sube, así la app anda sin señal.
//   buhorro.<persona>              copia de lo que tiene el servidor
//   buhorro.<persona>.q.<lista>.<id>  cambio sin subir (documento, o null si se borró)
const loadScript = src => new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => no(Error('script')); document.head.append(s); });

// Cotizaciones, índices y precios los publica el sitio una vez por día.
function siteData(on) {
  const file = f => fetch('data/' + f).then(r => r.ok ? r.json() : null).catch(() => null);
  file('cotizaciones.json').then(d => { if (d?.latest) on.rates(d.latest); if (d?.indices) on.indices(d.indices); });
  file('indices.json').then(d => { on.indexes(d); });
  file('precios.json').then(d => { if (d?.list && Object.keys(d.list).length) on.prices(d.list); });
}

async function remoteStore(on) {
  await loadScript('vendor/supabase.js');
  const sb = supabase.createClient(BACKEND.url, BACKEND.key, { auth: { storageKey: 'buhorro.sesion', detectSessionInUrl: false } });
  const user = await signIn(sb);
  const KEY = 'buhorro.' + user.id, Q = KEY + '.q.';
  let base = {};
  try { base = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { /* sin copia previa */ }
  let seen = !!localStorage.getItem(KEY);
  const queue = () => Object.keys(localStorage).filter(k => k.startsWith(Q)).map(k => {
    const [n, ...id] = k.slice(Q.length).split('.');
    return { k, n, id: id.join('.'), raw: localStorage.getItem(k) };
  });
  const apply = (all, { n, id, raw }) => { const d = JSON.parse(raw); if (d) (all[n] ||= {})[id] = d; else if (all[n]) delete all[n][id]; };
  function emit() {
    if (!seen) return;
    const all = Object.fromEntries(LISTS.map(n => [n, { ...base[n] }]));
    for (const o of queue()) apply(all, o);
    on.data(Object.fromEntries(LISTS.map(n => [n, Object.entries(all[n]).map(([id, d]) => ({ ...d, id }))])));
  }
  const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(base)); } catch (e) { /* sin lugar para la copia: los datos siguen en el servidor */ } };

  async function push() {
    for (const o of queue()) {
      const t = sb.from('docs'), d = JSON.parse(o.raw);
      const { error } = d ? await t.upsert({ user_id: user.id, list: o.n, id: o.id, doc: d, updated_at: new Date().toISOString() })
        : await t.delete().match({ user_id: user.id, list: o.n, id: o.id });
      if (error) throw error;
      apply(base, o); keep();
      // si cambió de nuevo mientras subía, queda para la próxima vuelta
      if (localStorage.getItem(o.k) === o.raw) localStorage.removeItem(o.k);
    }
  }
  async function pull() {
    const got = {};
    for (let from = 0; ; from += 1000) {
      const { data, error } = await sb.from('docs').select('list,id,doc').order('list').order('id').range(from, from + 999);
      if (error) throw error;
      for (const r of data) (got[r.list] ||= {})[r.id] = r.doc;
      if (data.length < 1000) break;
    }
    base = got; seen = true; keep(); emit();
  }
  // de a una vuelta por vez: subir y bajar a la par podría mostrar datos viejos
  let run = Promise.resolve(), again = null;
  const sync = full => run = run.then(async () => {
    clearTimeout(again);
    try {
      await push();
      if (full) await pull();
      on.problem(null);
    } catch (e) {
      const { data } = await sb.auth.getSession().catch(() => ({ data: { session: true } }));
      const n = queue().length;
      if (data && !data.session) on.problem('Tu sesión se cerró. Cerrá la app y volvé a entrar: lo que cargaste sigue en este teléfono.');
      else if (n) on.problem((n === 1 ? 'Hay 1 cambio guardado' : 'Hay ' + n + ' cambios guardados') + ' solo en este teléfono. Se suben cuando vuelva la conexión.');
      else on.problem(seen ? 'Sin conexión. Ves lo último que se guardó en este teléfono.' : 'No pude traer tus datos. Revisá la conexión. Sigo intentando.');
      again = setTimeout(() => sync(true), 20000);
    }
  });
  emit(); sync(true);
  addEventListener('online', () => sync(true));
  document.addEventListener('visibilitychange', () => { if (!document.hidden) sync(true); });

  siteData(on);

  const put = (n, id, doc) => {
    localStorage.setItem(Q + n + '.' + id, JSON.stringify(doc));
    emit(); sync();
  };
  accountSheet(sb, user, () => queue().length, () => {
    for (const k of Object.keys(localStorage)) if (k === KEY || k.startsWith(Q)) localStorage.removeItem(k);
  }, () => sync());
  return { put: async (n, id, doc) => put(n, id, doc), del: async (n, id) => put(n, id, null) };
}

/* ---------- entrar y crear cuenta ---------- */
const el = id => document.getElementById(id);
async function signIn(sb) {
  // el código viene en el enlace de invitación y se recuerda hasta crear la cuenta
  const m = location.hash.match(/^#invitacion=([\w-]{8,64})$/);
  if (m) { localStorage.setItem('buhorro.invitacion', m[1]); history.replaceState(null, '', location.pathname); }
  const { data } = await sb.auth.getSession();
  if (data.session) return data.session.user;
  return new Promise(done => {
    const code = localStorage.getItem('buhorro.invitacion');
    let fresh = !!code;
    const draw = () => {
      el('lT').textContent = fresh ? 'Creá tu cuenta' : 'Entrá a ' + APP;
      el('lGo').textContent = fresh ? 'Crear cuenta' : 'Entrar';
      el('lSwap').textContent = fresh ? 'Ya tengo cuenta' : 'Crear una cuenta';
      el('lSwap').hidden = !code;
      el('lNote').textContent = fresh ? 'Anotá la contraseña: por ahora no se recupera por mail.' :
        code ? '' : '¿No tenés cuenta? Pedile un enlace de invitación a quien te contó de ' + APP + '.';
      el('lOk').hidden = !fresh;
      el('lPass').autocomplete = fresh ? 'new-password' : 'current-password';
      el('lErr').hidden = true;
    };
    el('lSwap').onclick = () => { fresh = !fresh; draw(); };
    el('lPriv').onclick = privacy;
    el('lEye').onclick = () => { const p = el('lPass'), s = p.type === 'password'; p.type = s ? 'text' : 'password'; el('lEye').textContent = s ? 'Ocultar' : 'Mostrar'; };
    el('lForm').onsubmit = async e => {
      e.preventDefault();
      const bad = t => { el('lErr').textContent = t; el('lErr').hidden = false; };
      const email = el('lMail').value.trim(), password = el('lPass').value;
      if (!/^\S+@\S+\.\S+$/.test(email)) return bad('Escribí tu mail completo, por ejemplo nombre@gmail.com.');
      if (password.length < (fresh ? 8 : 1)) return bad(fresh ? 'La contraseña tiene que tener 8 caracteres o más.' : 'Poné tu contraseña.');
      el('lGo').disabled = true;
      let r;
      try { r = fresh ? await sb.auth.signUp({ email, password, options: { data: { invite: code } } }) : await sb.auth.signInWithPassword({ email, password }); }
      catch (x) { r = { error: x }; }
      el('lGo').disabled = false;
      if (r.data?.session) { localStorage.removeItem('buhorro.invitacion'); el('gate').hidden = true; el('lPass').value = ''; return done(r.data.session.user); }
      const c = r.error?.code, s = r.error?.status;
      bad(!r.error ? 'La cuenta quedó esperando una confirmación por mail. Avisale a quien te invitó.' :
        c === 'invalid_credentials' || (!fresh && s === 400) ? 'El mail o la contraseña no coinciden.' :
        c === 'user_already_exists' ? 'Ya hay una cuenta con ese mail. Tocá “Ya tengo cuenta”.' :
        c === 'weak_password' ? 'Elegí una contraseña más difícil.' :
        s === 429 ? 'Hubo muchos intentos. Esperá unos minutos.' :
        fresh && (s === 500 || c === 'P0001' || /invitacion/.test(r.error?.message)) ? 'Este enlace de invitación ya no sirve. Pedí uno nuevo.' : 'No pude conectarme. Revisá la conexión y probá de nuevo.');
    };
    draw();
    if (sessionStorage.getItem('buhorro.borrada')) { sessionStorage.removeItem('buhorro.borrada'); el('lNote').textContent = 'Listo: se borraron tu cuenta y tus datos.'; }
    el('gate').hidden = false;
  });
}

function accountSheet(sb, user, pending, wipe, flush) {
  el('me').hidden = false;
  el('aMail').textContent = user.email;
  el('me').onclick = () => { el('aPass').value = ''; el('aMsg').hidden = true; installHelp(); el('aSheet').showModal(); };
  el('aClose').onclick = () => el('aSheet').close();
  el('aSheet').onclick = e => { if (e.target === el('aSheet')) el('aSheet').close(); };
  const say = t => { el('aMsg').textContent = t; el('aMsg').hidden = false; };
  el('aForm').onsubmit = async e => {
    e.preventDefault();
    if (el('aPass').value.length < 8) return say('La contraseña tiene que tener 8 caracteres o más.');
    const { error } = await sb.auth.updateUser({ password: el('aPass').value }).catch(x => ({ error: x }));
    if (!error) el('aPass').value = '';
    say(error ? error.code === 'same_password' ? 'Esa ya es tu contraseña.' : 'No pude cambiarla. Probá de nuevo.' : 'Contraseña cambiada.');
  };
  el('aOut').onclick = async () => {
    if (pending()) { flush(); return say('Hay cambios sin subir. Conectate a internet, esperá unos segundos y probá de nuevo.'); }
    await sb.auth.signOut({ scope: 'local' }).catch(() => {});
    wipe(); location.hash = ''; location.reload();
  };
  el('aPriv').onclick = privacy;
  el('aDemo').onclick = demo.enter;
  deleteSheet(sb, user, wipe);
}

// Borrar la cuenta: el servidor exige haber puesto la contraseña recién (ver supabase/schema.sql).
function deleteSheet(sb, user, wipe) {
  const sheet = el('dSheet');
  let busy = false;
  const close = () => { if (!busy) sheet.close(); };
  const bad = t => { el('dErr').textContent = t; el('dErr').hidden = false; };
  el('dMail').textContent = user.email;
  el('aDel').onclick = () => { el('aSheet').close(); el('dPass').value = ''; el('dErr').hidden = true; sheet.showModal(); };
  el('dClose').onclick = el('dNo').onclick = close;
  sheet.onclick = e => { if (e.target === sheet) close(); };
  sheet.oncancel = e => { if (busy) e.preventDefault(); };
  const wait = on => { busy = on; el('dGo').disabled = el('dNo').disabled = on; el('dGo').textContent = on ? 'Borrando…' : 'Borrar para siempre'; };
  el('dForm').onsubmit = async e => {
    e.preventDefault();
    if (busy) return;
    if (!el('dPass').value) return bad('Poné tu contraseña para confirmar.');
    el('dErr').hidden = true; wait(true);
    const { error: no } = await sb.auth.signInWithPassword({ email: user.email, password: el('dPass').value }).catch(x => ({ error: x }));
    if (no) {
      wait(false);
      return bad(no.code === 'invalid_credentials' || no.status === 400 ? 'Esa no es tu contraseña. No se borró nada.' :
        no.status === 429 ? 'Hubo muchos intentos. Esperá unos minutos. No se borró nada.' : 'No pude conectarme. No se borró nada.');
    }
    const { error } = await Promise.resolve(sb.rpc('delete_my_account')).catch(x => ({ error: x }));
    if (error) {
      wait(false);
      return bad(error.code ? 'No pude borrarla. Probá de nuevo en un rato.' : 'Se cortó la conexión y no sé si llegó a borrarse. Cerrá la app y volvé a abrirla para ver.');
    }
    await sb.auth.signOut({ scope: 'local' }).catch(() => {});
    wipe();
    sessionStorage.setItem('buhorro.borrada', '1');
    location.hash = ''; location.reload();
  };
}

function privacy() {
  const s = el('pSheet');
  el('pClose').onclick = el('pOk').onclick = () => s.close();
  s.onclick = e => { if (e.target === s) s.close(); };
  s.showModal(); s.scrollTop = 0;
}

/* ---------- instalar ---------- */
let installer = null;
addEventListener('beforeinstallprompt', e => { e.preventDefault(); installer = e; });
const installed = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
function installHelp() {
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  for (const [b, t] of [['aInst', 'aInstT'], ['wInst', 'wInstT']]) {
    el(b).hidden = installed() || !installer;
    el(t).hidden = installed() || !!installer;
    el(t).textContent = ios ? 'Para instalarla, tocá Compartir y elegí “Agregar a inicio”.' : 'Para instalarla, abrí el menú del navegador y elegí “Agregar a la pantalla principal” o “Instalar app”.';
    el(b).onclick = async () => { const i = installer; installer = null; if (i) { i.prompt(); await i.userChoice; } installHelp(); };
  }
}
// La primera vez: instalarla y, si TO_CLAUDE está prendido, para qué sirve Claude.
function welcome() {
  if (localStorage.getItem('buhorro.hola')) return;
  el('wOwl').innerHTML = owl(); el('wAi').hidden = !TO_CLAUDE;
  installHelp();
  el('wSheet').onclose = () => localStorage.setItem('buhorro.hola', '1');
  el('wGo').onclick = () => el('wSheet').close();
  el('wSheet').showModal();
}
// Si sale una versión nueva, la app se recarga sola, pero nunca mientras se está cargando algo.
function autoUpdate() {
  const sw = navigator.serviceWorker;
  let had = !!sw.controller, stale = false;
  const swap = () => {
    if (!stale || document.querySelector('dialog[open]') || /^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement?.tagName)) return;
    stale = false; location.reload();
  };
  sw.addEventListener('controllerchange', () => { stale = had; had = true; swap(); });
  document.addEventListener('close', () => setTimeout(swap, 300), true);
  addEventListener('hashchange', swap);
  sw.register('sw.js').then(reg => document.addEventListener('visibilitychange', () => { swap(); if (!document.hidden) reg.update().catch(() => {}); })).catch(() => {});
}
if ('serviceWorker' in navigator && BACKEND.url && !(window.claude && claude.use)) autoUpdate();
