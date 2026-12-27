// Lee la primera hoja de un .xlsx como filas de textos. Alcanza para las carteras que publica State Street.
import { inflateRawSync } from 'node:zlib';
export function files(buf) {
  let e = buf.length - 22;
  while (e >= 0 && buf.readUInt32LE(e) !== 0x06054b50) e--;
  if (e < 0) throw Error('no es un xlsx');
  const out = {};
  for (let i = 0, p = buf.readUInt32LE(e + 16); i < buf.readUInt16LE(e + 10); i++) {
    const method = buf.readUInt16LE(p + 10), size = buf.readUInt32LE(p + 20), n = buf.readUInt16LE(p + 28), at = buf.readUInt32LE(p + 42);
    const name = buf.toString('utf8', p + 46, p + 46 + n), start = at + 30 + buf.readUInt16LE(at + 26) + buf.readUInt16LE(at + 28);
    out[name] = () => { const d = buf.subarray(start, start + size); return (method ? inflateRawSync(d) : d).toString('utf8'); };
    p += 46 + n + buf.readUInt16LE(p + 30) + buf.readUInt16LE(p + 32);
  }
  return out;
}
const text = s => [...s.matchAll(/<t[^>]*>([^<]*)<\/t>/g)].map(m => m[1]).join('').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;|&#39;/g, "'").replace(/&amp;/g, '&');
export function rows(buf) {
  const f = files(buf), sheet = f['xl/worksheets/sheet1.xml'];
  if (!sheet) throw Error('sin hoja');
  const shared = f['xl/sharedStrings.xml'] ? [...f['xl/sharedStrings.xml']().matchAll(/<si>([\s\S]*?)<\/si>/g)].map(m => text(m[1])) : [];
  return [...sheet().matchAll(/<row[^>]*?>([\s\S]*?)<\/row>/g)].map(r => {
    const o = [];
    for (const [, attr, body = ''] of r[1].matchAll(/<c ([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const col = [.../r="([A-Z]+)/.exec(attr)[1]].reduce((a, c) => a * 26 + c.charCodeAt(0) - 64, 0) - 1, v = /<v>([^<]*)<\/v>/.exec(body)?.[1] ?? '';
      o[col] = /t="s"/.test(attr) ? shared[+v] : /t="inlineStr"/.test(attr) ? text(body) : v;
    }
    return Array.from(o, x => (x ?? '').trim());
  });
}
