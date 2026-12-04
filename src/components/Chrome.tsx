import { useEffect, useState } from 'react';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { useData } from '../state/data';
import { useUI, type Tab } from '../state/ui';
import { downloadBackup } from '../db/backup';
import { updateSettings } from '../db/schema';
import { daysBetween, fmtNum } from '../lib/util';

export function StatsBar() {
  const { stats } = useData();
  return (
    <div className="stats" aria-label="Resumen">
      <div>
        <strong>{stats.countries}</strong>
        <span>{stats.countries === 1 ? 'país' : 'países'}</span>
      </div>
      <div>
        <strong>{stats.cities}</strong>
        <span>{stats.cities === 1 ? 'ciudad' : 'ciudades'}</span>
      </div>
      <div>
        <strong>{fmtNum(stats.worldPct, 1)}%</strong>
        <span>del mundo</span>
      </div>
    </div>
  );
}

const TABS: { id: Tab; label: string; icon: string }[] = [
  { id: 'mapa', label: 'Mapa', icon: '🗺️' },
  { id: 'viajes', label: 'Viajes', icon: '🧳' },
  { id: 'resumen', label: 'Resumen', icon: '📊' },
  { id: 'deseos', label: 'Deseos', icon: '⭐' },
  { id: 'ajustes', label: 'Ajustes', icon: '⚙️' },
];

export function NavTabs({ variant }: { variant: 'bottom' | 'top' }) {
  const { tab, setTab } = useUI();
  return (
    <nav className={`tabs tabs-${variant}`} aria-label="Secciones">
      {TABS.map((t) => (
        <button key={t.id} type="button" className={tab === t.id ? 'active' : ''} aria-current={tab === t.id ? 'page' : undefined} onClick={() => setTab(t.id)}>
          <span aria-hidden>{t.icon}</span>
          <span>{t.label}</span>
        </button>
      ))}
    </nav>
  );
}

/** Aviso discreto si hace más de 30 días del último backup. */
export function BackupBanner() {
  const { settings, trips, places, wishlist, ready } = useData();
  if (!ready || trips.length + places.length + wishlist.length === 0) return null;
  const now = new Date();
  if (settings.backupSnoozeUntil && new Date(settings.backupSnoozeUntil) > now) return null;
  const ref = settings.lastBackupAt ?? settings.firstUseAt;
  const days = daysBetween(new Date(ref), now);
  if (days <= 30) return null;
  const snooze = () => updateSettings({ backupSnoozeUntil: new Date(now.getTime() + 7 * 86400000).toISOString() });
  return (
    <div className="banner" role="status">
      <span>
        💾 {settings.lastBackupAt ? `Hace ${days} días de tu última copia.` : 'Aún no has hecho ninguna copia de seguridad.'}
      </span>
      <button type="button" className="btn small" onClick={() => void downloadBackup()}>
        Exportar
      </button>
      <button type="button" className="btn small ghost" onClick={() => void snooze()}>
        Luego
      </button>
    </div>
  );
}

export function UpdateToast() {
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    offlineReady: [offlineReady, setOfflineReady],
    updateServiceWorker,
  } = useRegisterSW();
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    if (!offlineReady) return;
    setVisible(true);
    const t = setTimeout(() => {
      setVisible(false);
      setOfflineReady(false);
    }, 4000);
    return () => clearTimeout(t);
  }, [offlineReady, setOfflineReady]);

  if (needRefresh)
    return (
      <div className="toast" role="status">
        <span>Hay una versión nueva de la app.</span>
        <button type="button" className="btn small" onClick={() => void updateServiceWorker(true)}>
          Actualizar
        </button>
        <button type="button" className="btn small ghost" onClick={() => setNeedRefresh(false)}>
          ✕
        </button>
      </div>
    );
  if (visible)
    return (
      <div className="toast" role="status">
        ✅ Lista para usar sin conexión
      </div>
    );
  return null;
}
