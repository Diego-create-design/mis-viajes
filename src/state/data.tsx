import { createContext, useContext, useEffect, useMemo, type ReactNode } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, ensureSettings, defaultSettings, type Place, type Settings, type Trip, type WishItem } from '../db/schema';
import { WORLD_195 } from '../geo/countries';

export interface Stats {
  countries: number; // de los 195
  territories: number; // otros (Groenlandia, Kosovo…)
  cities: number;
  worldPct: number;
  visitedIsos: Set<string>;
}

interface AppData {
  ready: boolean;
  trips: Trip[];
  places: Place[];
  wishlist: WishItem[];
  settings: Settings;
  stats: Stats;
}

const Ctx = createContext<AppData | null>(null);

export function DataProvider({ children }: { children: ReactNode }) {
  useEffect(() => {
    void ensureSettings();
  }, []);
  const trips = useLiveQuery(() => db.trips.orderBy('startDate').reverse().toArray(), []);
  const places = useLiveQuery(() => db.places.toArray(), []);
  const wishlist = useLiveQuery(() => db.wishlist.toArray(), []);
  const settings = useLiveQuery(() => db.settings.get('singleton'), []);

  const value = useMemo<AppData>(() => {
    const p = places ?? [];
    const visitedIsos = new Set(p.map((x) => x.countryCode));
    const countries = [...visitedIsos].filter((i) => WORLD_195.has(i)).length;
    const cities = new Set(p.map((x) => (x.geonameId ? `g${x.geonameId}` : `${x.countryCode}:${x.city.toLowerCase()}`))).size;
    return {
      ready: trips !== undefined && places !== undefined && wishlist !== undefined,
      trips: trips ?? [],
      places: p,
      wishlist: wishlist ?? [],
      settings: settings ?? defaultSettings(),
      stats: {
        countries,
        territories: visitedIsos.size - countries,
        cities,
        worldPct: (countries / WORLD_195.size) * 100,
        visitedIsos,
      },
    };
  }, [trips, places, wishlist, settings]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useData() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useData fuera de DataProvider');
  return v;
}

/** Pide al navegador que no borre los datos si se queda sin espacio. */
export async function requestPersistence() {
  try {
    if (navigator.storage?.persisted && !(await navigator.storage.persisted())) {
      await navigator.storage.persist?.();
    }
  } catch {
    /* no soportado */
  }
}
