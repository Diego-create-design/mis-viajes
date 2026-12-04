// Filtra GeoNames cities15000 → Europa completa + capitales del mundo.
// Entrada:  data-src/cities15000.txt
// Salida:   public/data/cities.json  { fields, rows }
import { readFileSync, writeFileSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const src = join(root, 'data-src', 'cities15000.txt');
const out = join(root, 'public', 'data', 'cities.json');

// Zonas horarias europeas (incluye Canarias, Madeira, Azores, Islandia, Feroe).
const EU_TZ = /^(Europe\/|Atlantic\/(Canary|Madeira|Azores|Reykjavik|Faroe))/;
const EU_EXTRA = new Set(['CY']); // Chipre usa Asia/Nicosia

const fold = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
const LATIN = /^[\p{Script=Latin}\s'’.\-]+$/u;

const rows = [];
for (const line of readFileSync(src, 'utf8').split('\n')) {
  if (!line) continue;
  const c = line.split('\t');
  const [id, name, ascii, alt, lat, lon, , fcode, cc] = c;
  const pop = Number(c[14]) || 0;
  const tz = c[17] ?? '';
  const capital = fcode === 'PPLC';
  const europe = EU_TZ.test(tz) || EU_EXTRA.has(cc);
  if (!capital && !europe) continue;
  // PPLX = barrio o distrito de una ciudad (p. ej. "Paris 04", "Esquilino"): no son ciudades.
  if (fcode === 'PPLX') continue;

  // Nombres alternativos (p. ej. "Londres", "Viena") solo para capitales y ciudades grandes,
  // para poder buscar en español sin inflar el archivo.
  let alts = '';
  if (capital || pop >= 500000) {
    const seen = new Set([fold(name), fold(ascii)]);
    const list = [];
    for (const a of (alt || '').split(',')) {
      if (!a || a.length > 24 || !LATIN.test(a)) continue;
      const f = fold(a);
      if (seen.has(f)) continue;
      seen.add(f);
      list.push(f);
    }
    alts = list.join('|');
  }
  rows.push([
    Number(id),
    name,
    cc,
    Math.round(Number(lat) * 10000) / 10000,
    Math.round(Number(lon) * 10000) / 10000,
    pop,
    capital ? 1 : 0,
    alts,
  ]);
}
rows.sort((a, b) => b[5] - a[5]);

const json = JSON.stringify({ fields: ['id', 'name', 'cc', 'lat', 'lon', 'pop', 'cap', 'alt'], rows });
writeFileSync(out, json);
console.log(
  `cities.json: ${rows.length} ciudades, ${(statSync(out).size / 1024).toFixed(0)} KB (${(gzipSync(json).length / 1024).toFixed(0)} KB gzip)`,
);

// Lista de capitales (solo ids) para los logros, sin tener que cargar todo el dataset.
const capOut = join(root, 'src', 'geo', 'capitals.json');
writeFileSync(capOut, JSON.stringify(rows.filter((r) => r[6] === 1).map((r) => r[0])));
console.log(`capitals.json: ${rows.filter((r) => r[6] === 1).length} capitales`);
