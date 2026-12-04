import type { CityRef, Place, Transport, Trip, WishItem } from '../db/schema';
import type { CountryIndexEntry } from '../geo/countries';
import { WORLD_195 } from '../geo/countries';
import { haversineKm } from '../geo/cities';
import capitalIds from '../geo/capitals.json';
import { computeStats, continentOf, daysOf, EARTH_KM } from './stats';

const CAPITALS = new Set<number>(capitalIds as number[]);
const INHABITED = new Set(['Europe', 'Asia', 'Africa', 'North America', 'South America', 'Oceania']);

/** Estado acumulado al ir recorriendo la historia en orden de fecha. */
interface State {
  countries: Set<string>; // de los 195 (igual que el contador de arriba)
  cities: Set<string>;
  continents: Set<string>;
  capitals: Set<number>;
  capitalVisits: { date: string; id: number }[];
  capitalsInMonth: number;
  trips: number;
  km: number;
  maxTripDays: number;
  maxCitiesInTrip: number;
  maxCountriesInTrip: number;
  maxFromHome: number;
  transport: Record<Transport, number>;
  tripsPerYear: Map<string, number>;
  maxTripsInYear: number;
  wishFulfilled: number;
}

export type Group = 'Países' | 'Ciudades' | 'Continentes' | 'Capitales' | 'Kilómetros' | 'Viajes' | 'Rutas' | 'Transporte' | 'Especiales';

interface Def {
  id: string;
  group: Group;
  icon: string;
  title: string;
  desc: string;
  goal: number;
  value: (s: State) => number;
}

const n = (x: number) => x.toLocaleString('es-ES', { useGrouping: 'always' as unknown as boolean });

const DEFS: Def[] = [
  ...[1, 5, 10, 25, 50, 100, 195].map<Def>((g) => ({
    id: `paises-${g}`,
    group: 'Países',
    icon: g === 1 ? '🛂' : g >= 100 ? '🌍' : '🗺️',
    title: g === 1 ? 'Primer país' : g === 195 ? 'El mundo entero' : `${g} países`,
    desc: g === 1 ? 'Registra tu primer país' : `Visita ${g} países de los 195`,
    goal: g,
    value: (s) => s.countries.size,
  })),
  ...[10, 25, 50, 100, 250].map<Def>((g) => ({
    id: `ciudades-${g}`,
    group: 'Ciudades',
    icon: g >= 100 ? '🏙️' : '🏘️',
    title: `${g} ciudades`,
    desc: `Visita ${g} ciudades distintas`,
    goal: g,
    value: (s) => s.cities.size,
  })),
  ...[2, 3, 5, 6].map<Def>((g) => ({
    id: `continentes-${g}`,
    group: 'Continentes',
    icon: g === 6 ? '🌐' : '🧭',
    title: g === 6 ? 'Todos los continentes' : `${g} continentes`,
    desc: g === 6 ? 'Pisa los 6 continentes habitados' : `Visita países de ${g} continentes`,
    goal: g,
    value: (s) => s.continents.size,
  })),
  ...[1, 5, 10, 25].map<Def>((g) => ({
    id: `capitales-${g}`,
    group: 'Capitales',
    icon: '🏛️',
    title: g === 1 ? 'Primera capital' : `${g} capitales`,
    desc: g === 1 ? 'Visita una capital de país' : `Visita ${g} capitales distintas`,
    goal: g,
    value: (s) => s.capitals.size,
  })),
  { id: 'capitales-mes-3', group: 'Capitales', icon: '⚡', title: '3 capitales en un mes', desc: 'Visita 3 capitales distintas en 31 días', goal: 3, value: (s) => s.capitalsInMonth },
  { id: 'capitales-mes-5', group: 'Capitales', icon: '🚀', title: '5 capitales en un mes', desc: 'Visita 5 capitales distintas en 31 días', goal: 5, value: (s) => s.capitalsInMonth },
  ...[
    [1000, '🚗', '1.000 km'],
    [10000, '✈️', '10.000 km'],
    [EARTH_KM, '🌎', 'La vuelta al mundo'],
    [100000, '💯', '100.000 km'],
    [384400, '🌕', 'Hasta la Luna'],
  ].map<Def>(([g, icon, title]) => ({
    id: `km-${g}`,
    group: 'Kilómetros',
    icon: icon as string,
    title: title as string,
    desc: `Recorre ${n(g as number)} km en total${g === EARTH_KM ? ' (lo que mide el ecuador)' : g === 384400 ? ' (la distancia a la Luna)' : ''}`,
    goal: g as number,
    value: (s) => s.km,
  })),
  ...[1, 5, 10, 25, 50].map<Def>((g) => ({
    id: `viajes-${g}`,
    group: 'Viajes',
    icon: g === 1 ? '🧳' : '🎒',
    title: g === 1 ? 'Primer viaje' : `${g} viajes`,
    desc: g === 1 ? 'Registra tu primer viaje' : `Registra ${g} viajes`,
    goal: g,
    value: (s) => s.trips,
  })),
  { id: 'dias-7', group: 'Viajes', icon: '📅', title: 'Una semana fuera', desc: 'Un viaje de 7 días o más', goal: 7, value: (s) => s.maxTripDays },
  { id: 'dias-14', group: 'Viajes', icon: '🗓️', title: 'Quincena viajera', desc: 'Un viaje de 14 días o más', goal: 14, value: (s) => s.maxTripDays },
  { id: 'dias-30', group: 'Viajes', icon: '🏕️', title: 'Un mes fuera', desc: 'Un viaje de 30 días o más', goal: 30, value: (s) => s.maxTripDays },
  { id: 'anio-5', group: 'Viajes', icon: '🔥', title: 'Año viajero', desc: '5 viajes en un mismo año', goal: 5, value: (s) => s.maxTripsInYear },
  { id: 'ruta-5', group: 'Rutas', icon: '🛤️', title: 'Ruta de 5 ciudades', desc: 'Un viaje con 5 ciudades o más', goal: 5, value: (s) => s.maxCitiesInTrip },
  { id: 'multi-3', group: 'Rutas', icon: '🎌', title: 'Tres países, un viaje', desc: 'Un viaje por 3 países o más', goal: 3, value: (s) => s.maxCountriesInTrip },
  { id: 'lejos-2000', group: 'Rutas', icon: '📍', title: 'Lejos de casa', desc: 'Una ciudad a más de 2.000 km de tu ciudad base', goal: 2000, value: (s) => s.maxFromHome },
  { id: 'lejos-8000', group: 'Rutas', icon: '🛸', title: 'Al otro lado del mundo', desc: 'Una ciudad a más de 8.000 km de tu ciudad base', goal: 8000, value: (s) => s.maxFromHome },
  { id: 'tren-5', group: 'Transporte', icon: '🚆', title: 'Amante del tren', desc: '5 viajes en tren', goal: 5, value: (s) => s.transport.tren },
  { id: 'avion-5', group: 'Transporte', icon: '✈️', title: 'Viajero frecuente', desc: '5 viajes en avión', goal: 5, value: (s) => s.transport.avion },
  { id: 'blablacar-1', group: 'Transporte', icon: '🤝', title: 'Coche compartido', desc: 'Un viaje en BlaBlaCar', goal: 1, value: (s) => s.transport.blablacar },
  { id: 'bus-5', group: 'Transporte', icon: '🚌', title: 'Rey del autobús', desc: '5 viajes en bus', goal: 5, value: (s) => s.transport.bus },
  {
    id: 'todoterreno',
    group: 'Transporte',
    icon: '🏆',
    title: 'Todoterreno',
    desc: 'Usa los 5 transportes: tren, bus, coche, avión y BlaBlaCar',
    goal: 5,
    value: (s) => Object.values(s.transport).filter((x) => x > 0).length,
  },
  { id: 'deseo-1', group: 'Especiales', icon: '⭐', title: 'Deseo cumplido', desc: 'Visita un país de tu lista de deseos', goal: 1, value: (s) => s.wishFulfilled },
  { id: 'deseo-5', group: 'Especiales', icon: '🌟', title: 'Sueños hechos realidad', desc: 'Visita 5 países de tu lista de deseos', goal: 5, value: (s) => s.wishFulfilled },
];

export interface Achievement {
  id: string;
  group: Group;
  icon: string;
  title: string;
  desc: string;
  goal: number;
  value: number;
  unlocked: boolean;
  unlockedAt?: string; // YYYY-MM-DD (undefined si se desbloqueó con datos sin fecha)
}

type Event =
  | { kind: 'visit'; date?: string; place: Place }
  | { kind: 'trip'; date: string; trip: Trip; stops: Place[] }
  | { kind: 'km'; date: string; km: number };

export function computeAchievements(
  trips: Trip[],
  places: Place[],
  wishlist: WishItem[],
  base: CityRef,
  index: Map<string, CountryIndexEntry>,
): Achievement[] {
  const tripStart = new Map(trips.map((t) => [t.id, t.startDate]));
  const stops = new Map<string, Place[]>();
  for (const p of places) if (p.tripId) stops.set(p.tripId, [...(stops.get(p.tripId) ?? []), p]);
  const wishCountries = new Set(wishlist.map((w) => w.countryCode));

  const events: Event[] = [
    ...places.map((p) => ({ kind: 'visit' as const, date: p.date ?? (p.tripId ? tripStart.get(p.tripId) : undefined), place: p })),
    ...trips.map((t) => ({ kind: 'trip' as const, date: t.startDate, trip: t, stops: stops.get(t.id) ?? [] })),
    ...computeStats(trips, places, base, index).journeys.map((j) => ({ kind: 'km' as const, date: j.startDate, km: j.km })),
  ];
  // Orden cronológico; lo que no tiene fecha va al final
  events.sort((a, b) => (a.date ?? '9999').localeCompare(b.date ?? '9999'));

  const s: State = {
    countries: new Set(),
    cities: new Set(),
    continents: new Set(),
    capitals: new Set(),
    capitalVisits: [],
    capitalsInMonth: 0,
    trips: 0,
    km: 0,
    maxTripDays: 0,
    maxCitiesInTrip: 0,
    maxCountriesInTrip: 0,
    maxFromHome: 0,
    transport: { tren: 0, bus: 0, coche: 0, avion: 0, blablacar: 0 },
    tripsPerYear: new Map(),
    maxTripsInYear: 0,
    wishFulfilled: 0,
  };
  const unlockedAt = new Map<string, string | undefined>();
  const wishSeen = new Set<string>();

  for (const e of events) {
    if (e.kind === 'visit') {
      const p = e.place;
      if (WORLD_195.has(p.countryCode)) s.countries.add(p.countryCode);
      s.cities.add(p.geonameId ? `g${p.geonameId}` : `${p.countryCode}:${p.city.toLowerCase()}`);
      const c = continentOf(p.countryCode, index);
      if (c && INHABITED.has(c)) s.continents.add(c);
      if (!p.approx) s.maxFromHome = Math.max(s.maxFromHome, haversineKm(base, p));
      if (wishCountries.has(p.countryCode) && !wishSeen.has(p.countryCode)) {
        wishSeen.add(p.countryCode);
        s.wishFulfilled++;
      }
      if (p.geonameId && CAPITALS.has(p.geonameId) && e.date) {
        s.capitals.add(p.geonameId);
        s.capitalVisits.push({ date: e.date, id: p.geonameId });
        const from = new Date(Date.parse(e.date) - 30 * 86400000).toISOString().slice(0, 10);
        const recent = new Set(s.capitalVisits.filter((v) => v.date >= from && v.date <= e.date!).map((v) => v.id));
        s.capitalsInMonth = Math.max(s.capitalsInMonth, recent.size);
      } else if (p.geonameId && CAPITALS.has(p.geonameId)) {
        s.capitals.add(p.geonameId);
      }
    } else if (e.kind === 'trip') {
      const t = e.trip;
      s.trips++;
      s.maxTripDays = Math.max(s.maxTripDays, daysOf(t.startDate, t.endDate));
      s.maxCitiesInTrip = Math.max(s.maxCitiesInTrip, new Set(e.stops.map((p) => p.city.toLowerCase())).size);
      s.maxCountriesInTrip = Math.max(s.maxCountriesInTrip, new Set(e.stops.map((p) => p.countryCode)).size);
      for (const tr of t.transport) s.transport[tr]++;
      const y = t.startDate.slice(0, 4);
      const ny = (s.tripsPerYear.get(y) ?? 0) + 1;
      s.tripsPerYear.set(y, ny);
      s.maxTripsInYear = Math.max(s.maxTripsInYear, ny);
    } else {
      s.km += e.km;
    }
    for (const d of DEFS) if (!unlockedAt.has(d.id) && d.value(s) >= d.goal) unlockedAt.set(d.id, e.date);
  }

  return DEFS.map((d) => ({
    id: d.id,
    group: d.group,
    icon: d.icon,
    title: d.title,
    desc: d.desc,
    goal: d.goal,
    value: d.value(s),
    unlocked: unlockedAt.has(d.id),
    unlockedAt: unlockedAt.get(d.id),
  }));
}
