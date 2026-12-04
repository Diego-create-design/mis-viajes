// crypto.randomUUID solo existe en contextos seguros (https/localhost).
// Al probar por la wifi con http://192.168.x.x no está, así que hay alternativa.
export function newId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    try {
      return crypto.randomUUID();
    } catch {
      /* contexto no seguro */
    }
  }
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

export const fold = (s: string) =>
  s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

const regionNames = (() => {
  try {
    return new Intl.DisplayNames(['es'], { type: 'region' });
  } catch {
    return null;
  }
})();

const nameOverrides: Record<string, string> = {};
export function registerCountryName(iso: string, name: string) {
  nameOverrides[iso] = name;
}

/** Nombre del país en español. */
export function countryName(iso: string): string {
  if (/^[A-Z]{2}$/.test(iso) && regionNames) {
    const n = regionNames.of(iso);
    if (n && n !== iso) return n;
  }
  return nameOverrides[iso] ?? iso;
}

export function flag(iso: string): string {
  if (!/^[A-Z]{2}$/.test(iso)) return '🏳️';
  return String.fromCodePoint(...[...iso].map((c) => 0x1f1e6 + c.charCodeAt(0) - 65));
}

const dateFmt = new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'short', year: 'numeric' });
export function fmtDate(d?: string): string {
  if (!d) return '';
  const [y, m, day] = d.split('-').map(Number);
  return dateFmt.format(new Date(y, (m || 1) - 1, day || 1));
}

export function fmtRange(a?: string, b?: string): string {
  if (!a) return '';
  if (!b || a === b) return fmtDate(a);
  return `${fmtDate(a)} – ${fmtDate(b)}`;
}

// useGrouping 'always': "6.147" en vez de "6147" (por defecto es-ES no separa números de 4 cifras)
export const fmtNum = (n: number, digits = 0) =>
  n.toLocaleString('es-ES', { maximumFractionDigits: digits, minimumFractionDigits: digits, useGrouping: 'always' as unknown as boolean });

export const fmtEur = (n: number) =>
  n.toLocaleString('es-ES', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0, useGrouping: 'always' });

/** plural(3, 'viaje') → "3 viajes"; plural(1, 'ciudad', 'ciudades') → "1 ciudad" */
export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export function todayISO(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function daysBetween(a: Date, b: Date) {
  return Math.floor((b.getTime() - a.getTime()) / 86400000);
}
