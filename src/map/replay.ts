import type { CityRef, Place, Trip } from '../db/schema';
import { haversineKm } from '../geo/cities';

export type LonLat = [number, number];

export interface Leg {
  journey: number; // índice del viaje (en orden cronológico)
  title: string;
  date: string; // fecha del viaje
  to: { name: string; countryCode?: string }; // countryCode undefined = vuelta a casa
  coords: LonLat[]; // arco de círculo máximo
  km: number;
}

export interface ReplayPlan {
  legs: Leg[];
  journeys: number;
  journeyBounds: [number, number, number, number][]; // encuadre de cada viaje (con la base)
  bounds: [number, number, number, number];
  totalKm: number;
}

/** Puntos del arco de círculo máximo entre a y b (como las rutas de avión). */
export function greatCircle(a: LonLat, b: LonLat, km: number): LonLat[] {
  const n = Math.min(128, Math.max(8, Math.round(km / 40)));
  const rad = Math.PI / 180;
  const toV = ([lon, lat]: LonLat) => [Math.cos(lat * rad) * Math.cos(lon * rad), Math.cos(lat * rad) * Math.sin(lon * rad), Math.sin(lat * rad)];
  const va = toV(a);
  const vb = toV(b);
  const dot = Math.min(1, Math.max(-1, va[0] * vb[0] + va[1] * vb[1] + va[2] * vb[2]));
  const omega = Math.acos(dot);
  if (omega < 1e-6) return [a, b];
  const out: LonLat[] = [];
  let prevLon = a[0];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const s1 = Math.sin((1 - t) * omega) / Math.sin(omega);
    const s2 = Math.sin(t * omega) / Math.sin(omega);
    const x = s1 * va[0] + s2 * vb[0];
    const y = s1 * va[1] + s2 * vb[1];
    const z = s1 * va[2] + s2 * vb[2];
    let lon = Math.atan2(y, x) / rad;
    const lat = Math.atan2(z, Math.sqrt(x * x + y * y)) / rad;
    // Longitud continua para no cruzar el mapa entero en el antimeridiano
    while (lon - prevLon > 180) lon -= 360;
    while (lon - prevLon < -180) lon += 360;
    prevLon = lon;
    out.push([lon, lat]);
  }
  return out;
}

/** Ruta completa: por cada viaje (en orden de fecha) base → ciudades → base. */
export function buildReplay(trips: Trip[], places: Place[], base: CityRef): ReplayPlan {
  const stops = new Map<string, Place[]>();
  for (const p of places) if (p.tripId) stops.set(p.tripId, [...(stops.get(p.tripId) ?? []), p]);
  const journeys = [
    ...trips.map((t) => ({ title: t.title, date: t.startDate, stops: (stops.get(t.id) ?? []).sort((a, b) => (a.date ?? '').localeCompare(b.date ?? '')) })),
    ...places.filter((p) => !p.tripId && p.date).map((p) => ({ title: p.city, date: p.date!, stops: [p] })),
  ]
    .filter((j) => j.stops.length)
    .sort((a, b) => a.date.localeCompare(b.date));

  const home: LonLat = [base.lon, base.lat];
  const legs: Leg[] = [];
  const journeyBounds: [number, number, number, number][] = [];
  let x0 = home[0], y0 = home[1], x1 = home[0], y1 = home[1];
  journeys.forEach((j, idx) => {
    let prev = home;
    const jb: [number, number, number, number] = [home[0], home[1], home[0], home[1]];
    journeyBounds[idx] = jb;
    const hops = [...j.stops.map((s) => ({ ll: [s.lon, s.lat] as LonLat, name: s.city, countryCode: s.countryCode })), { ll: home, name: base.name, countryCode: undefined }];
    for (const h of hops) {
      const km = haversineKm({ lon: prev[0], lat: prev[1] }, { lon: h.ll[0], lat: h.ll[1] });
      if (km < 1 && h.countryCode) {
        // misma ciudad que la anterior: no hay tramo, pero cuenta como visita
        legs.push({ journey: idx, title: j.title, date: j.date, to: { name: h.name, countryCode: h.countryCode }, coords: [prev, prev], km: 0 });
        continue;
      }
      if (km < 1) continue;
      const coords = greatCircle(prev, h.ll, km);
      for (const [x, y] of coords) {
        x0 = Math.min(x0, x);
        y0 = Math.min(y0, y);
        x1 = Math.max(x1, x);
        y1 = Math.max(y1, y);
        jb[0] = Math.min(jb[0], x);
        jb[1] = Math.min(jb[1], y);
        jb[2] = Math.max(jb[2], x);
        jb[3] = Math.max(jb[3], y);
      }
      legs.push({ journey: idx, title: j.title, date: j.date, to: { name: h.name, countryCode: h.countryCode }, coords, km });
      prev = h.ll;
    }
  });
  return { legs, journeys: journeys.length, journeyBounds, bounds: [x0, y0, x1, y1], totalKm: legs.reduce((s, l) => s + l.km, 0) };
}

/** Duración de un tramo: crece con la distancia, pero sin que un vuelo largo se haga eterno. */
export function legDuration(km: number) {
  return km === 0 ? 250 : Math.min(2600, 350 + 230 * Math.sqrt(km / 100));
}
