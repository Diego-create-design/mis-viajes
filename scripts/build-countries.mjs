// Convierte Natural Earth admin 0 (1:50m) en un TopoJSON ligero para la app.
// Entrada:  data-src/ne_50m_admin_0_countries.geojson
// Salida:   public/data/countries.topo.json
import { readFileSync, writeFileSync, statSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import mapshaper from 'mapshaper';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const src = join(root, 'data-src', 'ne_50m_admin_0_countries.geojson');
const tmp = join(root, 'data-src', 'countries.clean.geojson');
const out = join(root, 'public', 'data', 'countries.topo.json');

// Natural Earth usa -99 en algunos ISO. Se usa ISO_A2_EH y, si sigue sin código,
// se asigna a mano (coherente con los códigos de país que usa GeoNames).
const MANUAL = { SOL: 'SO', CYN: 'CY' };

const geo = JSON.parse(readFileSync(src, 'utf8'));
for (const f of geo.features) {
  const p = f.properties;
  let iso = p.ISO_A2_EH !== '-99' ? p.ISO_A2_EH : p.ISO_A2;
  if (iso === '-99') iso = MANUAL[p.ADM0_A3] ?? p.ADM0_A3; // p. ej. Siachen → "KAS" (no cuenta)
  f.properties = {
    iso,
    name: p.NAME_ES || p.NAME,
    en: p.NAME,
    cont: p.CONTINENT,
    lx: Math.round(p.LABEL_X * 1000) / 1000,
    ly: Math.round(p.LABEL_Y * 1000) / 1000,
  };
}
writeFileSync(tmp, JSON.stringify(geo));

mkdirSync(dirname(out), { recursive: true });
await mapshaper.runCommands(
  `-i "${tmp}" name=countries -simplify 35% keep-shapes -o "${out}" format=topojson quantization=100000`,
);
console.log(`countries.topo.json: ${(statSync(out).size / 1024).toFixed(0)} KB, ${geo.features.length} polígonos`);
