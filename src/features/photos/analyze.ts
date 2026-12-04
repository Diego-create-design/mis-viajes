import exifr from 'exifr';
import type { CityRef, Place, Trip } from '../../db/schema';
import { loadCities, nearestCity, haversineKm } from '../../geo/cities';
import { countryAt, loadCountries } from '../../geo/countries';
import { countryName, newId } from '../../lib/util';

export interface PhotoInfo {
  file: File;
  date?: string; // YYYY-MM-DD (hora local de la cámara)
  time?: number; // ms, para ordenar
  lat?: number;
  lon?: number;
}

export interface ProposedPlace {
  key: string;
  city: string;
  countryCode: string;
  lat: number;
  lon: number;
  date: string;
  geonameId?: number;
  photos: number;
}

export interface ProposedTrip {
  id: string;
  title: string;
  startDate: string;
  endDate: string;
  places: ProposedPlace[];
  photos: PhotoInfo[];
  overlapsWith?: string; // título de un viaje ya guardado con fechas solapadas
}

export interface AnalysisResult {
  total: number;
  withGps: number;
  noGps: number;
  noDate: number;
  atHome: number;
  trips: ProposedTrip[];
}

const pad = (n: number) => String(n).padStart(2, '0');
const dayOf = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const dayDiff = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000);

/** Lee fecha y GPS del EXIF. Si la foto no trae EXIF (o el navegador lo quitó), devuelve lo que haya. */
async function readPhoto(file: File): Promise<PhotoInfo> {
  try {
    const x = await exifr.parse(file, {
      tiff: true,
      exif: true,
      gps: true,
      ifd1: false,
      interop: false,
      xmp: false,
      icc: false,
      iptc: false,
      jfif: false,
      ihdr: false,
    });
    const when: unknown = x?.DateTimeOriginal ?? x?.CreateDate;
    const d = when instanceof Date && !Number.isNaN(when.getTime()) ? when : undefined;
    const lat = typeof x?.latitude === 'number' ? x.latitude : undefined;
    const lon = typeof x?.longitude === 'number' ? x.longitude : undefined;
    const validGps = lat != null && lon != null && !(lat === 0 && lon === 0);
    return { file, date: d ? dayOf(d) : undefined, time: d?.getTime(), lat: validGps ? lat : undefined, lon: validGps ? lon : undefined };
  } catch {
    return { file };
  }
}

export async function readPhotos(files: File[], onProgress: (done: number) => void): Promise<PhotoInfo[]> {
  const out: PhotoInfo[] = new Array(files.length);
  let next = 0;
  let done = 0;
  const worker = async () => {
    while (next < files.length) {
      const i = next++;
      out[i] = await readPhoto(files[i]);
      onProgress(++done);
    }
  };
  await Promise.all(Array.from({ length: Math.min(4, files.length) }, worker));
  return out;
}

/** Ciudad del dataset offline (≤ 40 km) o, si no hay, el país con las coordenadas de la foto. */
async function placeFor(lat: number, lon: number): Promise<Omit<ProposedPlace, 'date' | 'photos'> | null> {
  const cities = await loadCities();
  const c = nearestCity(cities, lat, lon, 40);
  if (c) return { key: `g${c.id}`, city: c.name, countryCode: c.cc, lat: c.lat, lon: c.lon, geonameId: c.id };
  const iso = await countryAt(lon, lat);
  if (!iso) return null; // en el mar
  // Fuera del dataset (p. ej. un pueblo fuera de Europa): una entrada por país y zona de ~50 km.
  const cell = `${Math.round(lat * 2) / 2},${Math.round(lon * 2) / 2}`;
  return { key: `${iso}:${cell}`, city: `Zona en ${countryName(iso)}`, countryCode: iso, lat, lon };
}

/**
 * Agrupa las fotos en viajes:
 * - se ignoran las fotos a menos de 30 km de la ciudad base (estás en casa);
 * - un viaje son días seguidos con fotos fuera de casa (se permite 1 día sin fotos entre medias);
 * - dentro de cada viaje, una parada por ciudad, con la fecha del primer día allí.
 */
export async function groupIntoTrips(photos: PhotoInfo[], base: CityRef, existing: Trip[], existingPlaces: Place[]): Promise<AnalysisResult> {
  await loadCountries();
  const withGps = photos.filter((p) => p.lat != null);
  const usable = withGps.filter((p) => p.date).sort((a, b) => (a.time ?? 0) - (b.time ?? 0));
  const away = usable.filter((p) => haversineKm(base, { lat: p.lat!, lon: p.lon! }) > 30);

  const trips: ProposedTrip[] = [];
  let cur: { photos: PhotoInfo[]; last: string } | null = null;
  for (const p of away) {
    if (cur && dayDiff(cur.last, p.date!) <= 2) {
      cur.photos.push(p);
      cur.last = p.date!;
    } else {
      cur = { photos: [p], last: p.date! };
      trips.push({ id: newId(), title: '', startDate: p.date!, endDate: p.date!, places: [], photos: cur.photos });
    }
  }

  const known = new Set(existingPlaces.map((p) => `${p.geonameId ?? p.city.toLowerCase()}|${p.date ?? ''}`));
  const kept: ProposedTrip[] = [];
  for (const t of trips) {
    const byKey = new Map<string, ProposedPlace>();
    for (const p of t.photos) {
      const pl = await placeFor(p.lat!, p.lon!);
      if (!pl) continue;
      const e = byKey.get(pl.key);
      if (e) e.photos++;
      else byKey.set(pl.key, { ...pl, date: p.date!, photos: 1 });
    }
    t.places = [...byKey.values()];
    if (!t.places.length) continue;
    t.startDate = t.photos[0].date!;
    t.endDate = t.photos[t.photos.length - 1].date!;
    t.title = autoTitle(t.places);
    const overlap = existing.find((x) => x.startDate <= t.endDate && x.endDate >= t.startDate);
    if (overlap) t.overlapsWith = overlap.title;
    // Si todas sus paradas ya están registradas con la misma fecha, no lo proponemos otra vez.
    if (t.places.every((p) => known.has(`${p.geonameId ?? p.city.toLowerCase()}|${p.date}`))) continue;
    kept.push(t);
  }

  return {
    total: photos.length,
    withGps: withGps.length,
    noGps: photos.length - withGps.length,
    noDate: withGps.length - usable.length,
    atHome: usable.length - away.length,
    trips: kept.reverse(), // más recientes primero
  };
}

/** Elige una foto representativa (del centro del viaje) que el navegador pueda dibujar. */
export function coverCandidates(t: ProposedTrip): File[] {
  const mid = Math.floor(t.photos.length / 2);
  const ordered = [...t.photos.slice(mid), ...t.photos.slice(0, mid)].map((p) => p.file);
  const jpg = ordered.filter((f) => /jpe?g|png|webp/i.test(f.type || f.name));
  return [...jpg, ...ordered.filter((f) => !jpg.includes(f))].slice(0, 4);
}

/** Título automático: hasta 3 ciudades (o los países si son zonas sin ciudad conocida). */
export function autoTitle(places: Pick<ProposedPlace, 'city' | 'countryCode' | 'geonameId'>[]): string {
  const named = places.filter((p) => p.geonameId).map((p) => p.city);
  return (named.length ? named : [...new Set(places.map((p) => countryName(p.countryCode)))]).slice(0, 3).join(', ');
}
