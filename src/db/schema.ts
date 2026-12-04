import Dexie, { type EntityTable } from 'dexie';

export type Transport = 'tren' | 'bus' | 'coche' | 'avion' | 'blablacar';

export const TRANSPORTS: { id: Transport; label: string; icon: string }[] = [
  { id: 'tren', label: 'Tren', icon: '🚆' },
  { id: 'bus', label: 'Bus', icon: '🚌' },
  { id: 'coche', label: 'Coche', icon: '🚗' },
  { id: 'avion', label: 'Avión', icon: '✈️' },
  { id: 'blablacar', label: 'BlaBlaCar', icon: '🤝' },
];

export interface CityRef {
  name: string;
  countryCode: string;
  lat: number;
  lon: number;
}

export interface Settings {
  id: 'singleton';
  baseCity: CityRef;
  userName?: string;
  lastBackupAt?: string; // ISO
  firstUseAt: string; // ISO, para el aviso de backup si nunca se ha hecho
  backupSnoozeUntil?: string; // ISO
}

export interface Trip {
  id: string;
  title: string;
  startDate: string; // YYYY-MM-DD
  endDate: string;
  companions?: string;
  transport: Transport[];
  totalCostEUR?: number;
  note?: string;
  coverThumb?: string; // data URL JPEG (~480 px)
  createdAt: string;
  updatedAt: string;
}

export interface Place {
  id: string;
  tripId?: string;
  city: string;
  countryCode: string; // ISO-A2
  lat: number;
  lon: number;
  date?: string;
  note?: string;
  rating?: 1 | 2 | 3 | 4 | 5;
  geonameId?: number;
  approx?: boolean; // coordenadas aproximadas (centro del país)
}

export interface WishItem {
  id: string;
  kind: 'country' | 'city';
  name: string;
  countryCode: string;
  lat?: number;
  lon?: number;
  note?: string;
}

export const db = new Dexie('mis-viajes') as Dexie & {
  settings: EntityTable<Settings, 'id'>;
  trips: EntityTable<Trip, 'id'>;
  places: EntityTable<Place, 'id'>;
  wishlist: EntityTable<WishItem, 'id'>;
};

db.version(1).stores({
  settings: 'id',
  trips: 'id, startDate',
  places: 'id, tripId, countryCode, date',
  wishlist: 'id, countryCode',
});

export const DEFAULT_BASE: CityRef = { name: 'Liubliana', countryCode: 'SI', lat: 46.0511, lon: 14.5051 };

export function defaultSettings(): Settings {
  return { id: 'singleton', baseCity: DEFAULT_BASE, firstUseAt: new Date().toISOString() };
}

export async function ensureSettings(): Promise<Settings> {
  const s = await db.settings.get('singleton');
  if (s) return s;
  const d = defaultSettings();
  await db.settings.put(d);
  return d;
}

export async function updateSettings(patch: Partial<Omit<Settings, 'id'>>) {
  const s = await ensureSettings();
  await db.settings.put({ ...s, ...patch });
}
