import { db, ensureSettings, type Place, type Settings, type Trip, type WishItem } from './schema';

export const BACKUP_APP = 'mis-viajes';
export const SCHEMA_VERSION = 1;

export interface BackupFile {
  app: typeof BACKUP_APP;
  schemaVersion: number;
  exportedAt: string;
  settings: Settings;
  trips: Trip[];
  places: Place[];
  wishlist: WishItem[];
}

export async function exportAll(): Promise<{ blob: Blob; filename: string }> {
  const now = new Date();
  const data: BackupFile = {
    app: BACKUP_APP,
    schemaVersion: SCHEMA_VERSION,
    exportedAt: now.toISOString(),
    settings: { ...(await ensureSettings()), lastBackupAt: now.toISOString() },
    trips: await db.trips.toArray(),
    places: await db.places.toArray(),
    wishlist: await db.wishlist.toArray(),
  };
  const blob = new Blob([JSON.stringify(data, null, 1)], { type: 'application/json' });
  const stamp = now.toISOString().slice(0, 10);
  return { blob, filename: `mis-viajes-${stamp}.json` };
}

/** Descarga el archivo JSON y apunta la fecha del backup. */
export async function downloadBackup() {
  const { blob, filename } = await exportAll();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
  await db.settings.update('singleton', { lastBackupAt: new Date().toISOString(), backupSnoozeUntil: undefined });
}

export function parseBackup(text: string): BackupFile {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error('El archivo no es un JSON válido.');
  }
  const d = data as Partial<BackupFile>;
  if (d?.app !== BACKUP_APP || !Array.isArray(d.trips) || !Array.isArray(d.places) || !Array.isArray(d.wishlist)) {
    throw new Error('Este archivo no es una copia de seguridad de Mis viajes.');
  }
  if ((d.schemaVersion ?? 0) > SCHEMA_VERSION) {
    throw new Error('La copia es de una versión más nueva de la app. Actualiza la app e inténtalo de nuevo.');
  }
  return d as BackupFile;
}

/** mode "replace": borra todo y carga la copia. mode "merge": añade/actualiza por id. */
export async function importBackup(data: BackupFile, mode: 'replace' | 'merge') {
  await db.transaction('rw', db.settings, db.trips, db.places, db.wishlist, async () => {
    if (mode === 'replace') {
      await Promise.all([db.trips.clear(), db.places.clear(), db.wishlist.clear()]);
      if (data.settings) {
        await db.settings.put({ ...data.settings, id: 'singleton', lastBackupAt: new Date().toISOString() });
      }
    }
    await db.trips.bulkPut(data.trips);
    await db.places.bulkPut(data.places);
    await db.wishlist.bulkPut(data.wishlist);
  });
}
