import { fold } from '../lib/util';

export interface City {
  id: number;
  name: string;
  cc: string;
  lat: number;
  lon: number;
  pop: number;
  cap: boolean;
  key: string; // nombre normalizado
  alt: string[];
}

type Row = [number, string, string, number, number, number, 0 | 1, string];

let loading: Promise<City[]> | null = null;

/** Carga perezosa: el JSON solo se descarga la primera vez que se busca una ciudad. */
export function loadCities(): Promise<City[]> {
  loading ??= fetch(`${import.meta.env.BASE_URL}data/cities.json`)
    .then((r) => {
      if (!r.ok) throw new Error('No se pudo cargar la lista de ciudades');
      return r.json() as Promise<{ rows: Row[] }>;
    })
    .then(({ rows }) =>
      rows.map(([id, name, cc, lat, lon, pop, cap, alt]) => ({
        id,
        name,
        cc,
        lat,
        lon,
        pop,
        cap: cap === 1,
        key: fold(name),
        alt: alt ? alt.split('|') : [],
      })),
    )
    .catch((e) => {
      loading = null;
      throw e;
    });
  return loading;
}

/** Autocompletar: prioriza coincidencia al principio, capitales y población. */
export function searchCities(cities: City[], query: string, preferCountry?: string, limit = 8): City[] {
  const q = fold(query);
  if (q.length < 2) return [];
  const scored: { c: City; s: number }[] = [];
  for (const c of cities) {
    let s = 0;
    if (c.key === q) s = 100;
    else if (c.key.startsWith(q)) s = 80;
    else if (c.alt.some((a) => a === q)) s = 75;
    else if (c.alt.some((a) => a.startsWith(q))) s = 60;
    else if (c.key.includes(' ' + q) || c.key.includes('-' + q)) s = 50;
    else if (q.length >= 4 && c.key.includes(q)) s = 30;
    if (!s) continue;
    if (preferCountry && c.cc === preferCountry) s += 30;
    if (c.cap) s += 8;
    s += Math.min(12, Math.log10(Math.max(c.pop, 1)) * 1.5);
    scored.push({ c, s });
  }
  scored.sort((a, b) => b.s - a.s);
  return scored.slice(0, limit).map((x) => x.c);
}

/**
 * Geocodificación inversa offline. No basta con la más cercana: una foto en el centro de Roma
 * puede estar más cerca del "centro" del Vaticano. Se puntúa distancia − 3·log10(población),
 * así una ciudad grande gana a una pequeña vecina, pero un pueblo a 1 km gana a una capital a 15 km.
 */
export function nearestCity(cities: City[], lat: number, lon: number, maxKm = 60): City | null {
  let best: City | null = null;
  let bestScore = Infinity;
  const cosLat = Math.cos((lat * Math.PI) / 180);
  for (const c of cities) {
    const dx = (c.lon - lon) * cosLat;
    const dy = c.lat - lat;
    const km = Math.sqrt(dx * dx + dy * dy) * 111.32;
    if (km > maxKm) continue;
    const score = km - 3 * Math.log10(Math.max(c.pop, 10));
    if (score < bestScore) {
      bestScore = score;
      best = c;
    }
  }
  return best;
}

export function haversineKm(a: { lat: number; lon: number }, b: { lat: number; lon: number }) {
  const R = 6371;
  const toRad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * toRad;
  const dLon = (b.lon - a.lon) * toRad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * toRad) * Math.cos(b.lat * toRad) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
