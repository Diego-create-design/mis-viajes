import type { CityRef, Place, Trip } from '../db/schema';
import type { CountryIndexEntry } from '../geo/countries';
import { WORLD_195 } from '../geo/countries';
import { haversineKm } from '../geo/cities';

export const EARTH_KM = 40075;

const CONTINENTS: Record<string, string> = {
  Europe: 'Europa',
  Asia: 'Asia',
  Africa: 'África',
  'North America': 'América del Norte',
  'South America': 'América del Sur',
  Oceania: 'Oceanía',
  Antarctica: 'Antártida',
};
// Natural Earth pone algunos países isleños en "Seven seas (open ocean)".
const CONTINENT_FIX: Record<string, string> = { SC: 'Africa', MU: 'Africa', MV: 'Asia' };

export interface ContinentStat {
  id: string;
  name: string;
  visited: number;
  total: number; // países de los 195 en ese continente
  isos: string[];
}

export interface TripKm {
  id: string;
  title: string;
  startDate: string;
  endDate: string;
  days: number;
  km: number;
  cost?: number;
  isTrip: boolean; // false = ciudad suelta (ida y vuelta desde la base)
}

export interface YearStat {
  year: string;
  trips: number;
  days: number;
  km: number;
  newCountries: string[];
}

export interface TravelStats {
  continents: ContinentStat[];
  journeys: TripKm[]; // en orden cronológico
  totalKm: number;
  totalDays: number;
  totalCost: number;
  tripsWithCost: number;
  costPerDay?: number;
  longestByDays?: TripKm;
  longestByKm?: TripKm;
  byYear: YearStat[];
}

export const daysOf = (a: string, b: string) => Math.max(1, Math.round((Date.parse(b) - Date.parse(a)) / 86400000) + 1);

export function continentOf(iso: string, index: Map<string, CountryIndexEntry>): string | undefined {
  return CONTINENT_FIX[iso] ?? index.get(iso)?.cont;
}

/** Ruta: base → paradas por fecha → base. */
function routeKm(base: CityRef, stops: { lat: number; lon: number }[]) {
  let km = 0;
  let prev: { lat: number; lon: number } = base;
  for (const s of stops) {
    km += haversineKm(prev, s);
    prev = s;
  }
  return stops.length ? km + haversineKm(prev, base) : 0;
}

export function computeStats(trips: Trip[], places: Place[], base: CityRef, index: Map<string, CountryIndexEntry>): TravelStats {
  // Continentes
  const visited = new Set(places.map((p) => p.countryCode));
  const conts = new Map<string, ContinentStat>();
  for (const iso of WORLD_195) {
    const c = continentOf(iso, index);
    if (!c || !CONTINENTS[c]) continue;
    const e = conts.get(c) ?? { id: c, name: CONTINENTS[c], visited: 0, total: 0, isos: [] };
    e.total++;
    if (visited.has(iso)) {
      e.visited++;
      e.isos.push(iso);
    }
    conts.set(c, e);
  }
  const continents = [...conts.values()].sort((a, b) => b.visited - a.visited || b.total - a.total);

  // Kilómetros por viaje (y por ciudad suelta), en orden cronológico
  const byTrip = new Map<string, Place[]>();
  const loose: Place[] = [];
  for (const p of places) {
    if (p.tripId) byTrip.set(p.tripId, [...(byTrip.get(p.tripId) ?? []), p]);
    else loose.push(p);
  }
  const sortStops = (ps: Place[]) => [...ps].sort((a, b) => (a.date ?? '').localeCompare(b.date ?? ''));
  const journeys: TripKm[] = [
    ...trips.map((t) => ({
      id: t.id,
      title: t.title,
      startDate: t.startDate,
      endDate: t.endDate,
      days: daysOf(t.startDate, t.endDate),
      km: routeKm(base, sortStops(byTrip.get(t.id) ?? [])),
      cost: t.totalCostEUR,
      isTrip: true,
    })),
    ...loose
      .filter((p) => p.date)
      .map((p) => ({ id: p.id, title: p.city, startDate: p.date!, endDate: p.date!, days: 1, km: routeKm(base, [p]), isTrip: false })),
  ].sort((a, b) => a.startDate.localeCompare(b.startDate));

  const realTrips = journeys.filter((j) => j.isTrip);
  const withCost = realTrips.filter((j) => j.cost != null);
  const totalCost = withCost.reduce((s, j) => s + (j.cost ?? 0), 0);
  const costDays = withCost.reduce((s, j) => s + j.days, 0);
  const pick = (f: (j: TripKm) => number) => realTrips.reduce<TripKm | undefined>((best, j) => (!best || f(j) > f(best) ? j : best), undefined);

  // Por año: viajes, días, km y países nuevos (primera visita)
  const years = new Map<string, YearStat>();
  const yearOf = (d: string) => d.slice(0, 4);
  const ensure = (y: string) => {
    let e = years.get(y);
    if (!e) years.set(y, (e = { year: y, trips: 0, days: 0, km: 0, newCountries: [] }));
    return e;
  };
  for (const j of journeys) {
    const y = ensure(yearOf(j.startDate));
    if (j.isTrip) {
      y.trips++;
      y.days += j.days;
    }
    y.km += j.km;
  }
  const tripStart = new Map(trips.map((t) => [t.id, t.startDate]));
  const firstVisit = new Map<string, string>();
  for (const p of places) {
    const d = p.date ?? (p.tripId ? tripStart.get(p.tripId) : undefined);
    if (!d) continue;
    const prev = firstVisit.get(p.countryCode);
    if (!prev || d < prev) firstVisit.set(p.countryCode, d);
  }
  for (const [iso, d] of firstVisit) ensure(yearOf(d)).newCountries.push(iso);

  return {
    continents,
    journeys,
    totalKm: journeys.reduce((s, j) => s + j.km, 0),
    totalDays: realTrips.reduce((s, j) => s + j.days, 0),
    totalCost,
    tripsWithCost: withCost.length,
    costPerDay: costDays ? totalCost / costDays : undefined,
    longestByDays: pick((j) => j.days),
    longestByKm: pick((j) => j.km),
    byYear: [...years.values()].sort((a, b) => b.year.localeCompare(a.year)),
  };
}
