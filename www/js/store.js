// Dónde se guardan los datos. La pantalla solo conoce esta interfaz:
//   openStore({ data(listas), rates(cotizaciones), indices({ uva, icl, ipc }), prices(precios de mercado), problem(texto | null) }) -> { put(lista, id, doc), del(lista, id) }
// Listas: movs, cats, creds, cfg, cards, inv, goals, saves.
// Dentro de claude.ai usa el espacio privado de cada persona. Afuera, la cuenta propia
// (remote.js) si config.js tiene un servidor; si no, guarda en el dispositivo.
async function openStore(on) {
  return window.claude && claude.use ? cloudStore(on) : demo.on ? demo.open(on) : BACKEND.url ? remoteStore(on) : localStore(on);
}
const LISTS = ['movs', 'cats', 'creds', 'cfg', 'cards', 'inv', 'goals', 'saves'];
const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

async function cloudStore(on) {
  let late = setTimeout(() => on.problem('Todavía no pude traer tus datos. Sigo intentando.'), 10000);
  const [db, user] = await Promise.all([claude.use('db'), claude.use('user')]);
  const id = db && user ? await user.id() : null;
  if (!id) {
    clearTimeout(late);
    on.problem('No puedo abrir tus datos acá. Entrá con tu cuenta de Claude y volvé a abrir la app.');
    return null;
  }
  const lists = {}, sure = {};
  const at = n => db.collection('data/users/' + id + '/lists/' + n);
  // las cotizaciones son un documento común, no un dato de la persona
  db.doc('rates/latest').onSnapshot(s => { if (s.exists) on.rates(s.data()); }, () => {});
  db.doc('rates/indices').onSnapshot(s => { if (s.exists) on.indices(s.data()); }, () => {});
  for (const n of LISTS) {
    at(n).onSnapshot(s => {
      lists[n] = s.docs.map(d => ({ ...d.data(), id: d.id }));
      if (!s.metadata.fromCache) sure[n] = true;
      if (LISTS.every(k => sure[k])) { clearTimeout(late); on.problem(null); }
      // una lista vacía sin confirmar no quiere decir que no haya datos
      if ((sure.movs || lists.movs?.length) && LISTS.every(k => lists[k])) on.data(lists);
    }, () => {
      clearTimeout(late);
      on.problem('Se cortó la conexión con tus datos. Cerrá y volvé a abrir la app.');
    });
  }
  return { put: (n, id, doc) => at(n).doc(id).set(doc), del: (n, id) => at(n).doc(id).delete() };
}

function localStore(on) {
  const KEY = 'app.v1';
  let s = {};
  try { s = JSON.parse(localStorage.getItem(KEY)) || s; } catch (e) { /* sin datos previos */ }
  for (const n of LISTS) s[n] ||= {};
  const list = o => Object.entries(o).map(([id, d]) => ({ ...d, id }));
  const emit = () => on.data(Object.fromEntries(LISTS.map(n => [n, list(s[n])])));
  const save = async () => { localStorage.setItem(KEY, JSON.stringify(s)); emit(); };
  emit();
  liveRates().then(on.rates, () => {});
  liveIndices().then(on.indices);
  return {
    put(n, id, doc) { s[n][id] = doc; return save(); },
    del(n, id) { delete s[n][id]; return save(); }
  };
}
