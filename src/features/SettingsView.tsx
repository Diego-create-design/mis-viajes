import { useEffect, useRef, useState } from 'react';
import { updateSettings } from '../db/schema';
import { downloadBackup, importBackup, parseBackup, type BackupFile } from '../db/backup';
import { useData } from '../state/data';
import { useUI } from '../state/ui';
import { CityPicker } from '../components/CityPicker';
import { fmtNum, plural } from '../lib/util';
import { setPref, useThemePref, type ThemePref } from '../state/theme';

const counts = (d: { trips: unknown[]; places: unknown[]; wishlist: unknown[] }) =>
  `${plural(d.trips.length, 'viaje')}, ${plural(d.places.length, 'ciudad', 'ciudades')}, ${plural(d.wishlist.length, 'deseo')}`;

export function SettingsView() {
  const { settings, trips, places, wishlist } = useData();
  const { openModal } = useUI();
  const [name, setName] = useState(settings.userName ?? '');
  const [pending, setPending] = useState<BackupFile | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [storage, setStorage] = useState<{ used: number; persisted: boolean } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => setName(settings.userName ?? ''), [settings.userName]);
  useEffect(() => {
    void (async () => {
      try {
        const est = await navigator.storage?.estimate?.();
        const persisted = (await navigator.storage?.persisted?.()) ?? false;
        if (est) setStorage({ used: est.usage ?? 0, persisted });
      } catch {
        /* no soportado */
      }
    })();
  }, [trips, places]);

  const onFile = async (f?: File) => {
    setMsg(null);
    if (!f) return;
    try {
      setPending(parseBackup(await f.text()));
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message });
    } finally {
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const doImport = async (mode: 'replace' | 'merge') => {
    if (!pending) return;
    if (mode === 'replace' && !confirm('Se borrarán todos tus datos actuales y se cargará la copia. ¿Seguro?')) return;
    try {
      await importBackup(pending, mode);
      setMsg({ ok: true, text: `Importado: ${counts(pending)}.` });
    } catch (e) {
      setMsg({ ok: false, text: `Error al importar: ${(e as Error).message}` });
    }
    setPending(null);
  };

  const last = settings.lastBackupAt ? new Date(settings.lastBackupAt).toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' }) : 'nunca';

  return (
    <section className="panel-section">
      <header className="panel-head">
        <h2>Ajustes</h2>
      </header>

      <div className="card">
        <h3>Tú</h3>
        <label className="field">
          <span className="field-label">Tu nombre</span>
          <input value={name} placeholder="Opcional" onChange={(e) => setName(e.target.value)} onBlur={() => void updateSettings({ userName: name.trim() || undefined })} />
        </label>
        <CityPicker
          label="Ciudad base"
          value={settings.baseCity}
          onChange={(c) => c && void updateSettings({ baseCity: { name: c.name, countryCode: c.countryCode, lat: c.lat, lon: c.lon } })}
        />
        <p className="hint">Desde aquí se calcularán los kilómetros recorridos.</p>
      </div>

      <Appearance />

      <div className="card">
        <h3>Copia de seguridad</h3>
        <p className="hint">
          Tus datos solo están en este dispositivo. Si borras los datos del navegador o cambias de móvil, se pierden. Exporta una copia de vez en cuando
          y guárdala en tu nube o mándatela por correo.
        </p>
        <p>
          Última copia: <strong>{last}</strong> · {counts({ trips, places, wishlist })}
        </p>
        <div className="actions">
          <button type="button" className="btn primary" onClick={() => void downloadBackup()}>
            ⬇️ Exportar JSON
          </button>
          <button type="button" className="btn" onClick={() => fileRef.current?.click()}>
            ⬆️ Importar JSON
          </button>
          <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={(e) => void onFile(e.target.files?.[0])} />
        </div>
        {pending && (
          <div className="import-box">
            <p>
              Copia del {new Date(pending.exportedAt).toLocaleDateString('es-ES')}: {counts(pending)}.
            </p>
            <div className="actions">
              <button type="button" className="btn primary" onClick={() => void doImport('merge')}>
                Fusionar con lo actual
              </button>
              <button type="button" className="btn danger" onClick={() => void doImport('replace')}>
                Sustituir todo
              </button>
              <button type="button" className="btn ghost" onClick={() => setPending(null)}>
                Cancelar
              </button>
            </div>
          </div>
        )}
        {msg && <p className={msg.ok ? 'ok' : 'error'}>{msg.text}</p>}
      </div>

      {storage && (
        <div className="card">
          <h3>Almacenamiento</h3>
          <p>
            Ocupado: <strong>{fmtNum(storage.used / 1024 / 1024, 1)} MB</strong> ·{' '}
            {storage.persisted ? 'protegido contra borrado automático ✅' : 'sin protección contra borrado automático'}
          </p>
          {!storage.persisted && <p className="hint">Instalar la app en la pantalla de inicio ayuda a que el navegador no borre los datos.</p>}
        </div>
      )}

      <button type="button" className="btn ghost wide" onClick={() => openModal({ kind: 'about' })}>
        ℹ️ Acerca de y créditos
      </button>
    </section>
  );
}

function Appearance() {
  const pref = useThemePref();
  const opts: [ThemePref, string][] = [
    ['auto', 'Automático'],
    ['claro', '☀️ Claro'],
    ['oscuro', '🌙 Oscuro'],
  ];
  return (
    <div className="card">
      <h3>Apariencia</h3>
      <div className="segmented" role="radiogroup" aria-label="Tema">
        {opts.map(([v, label]) => (
          <button key={v} type="button" role="radio" aria-checked={pref === v} className={pref === v ? 'on' : ''} onClick={() => setPref(v)}>
            {label}
          </button>
        ))}
      </div>
      <p className="hint">Automático sigue el modo claro u oscuro de tu móvil u ordenador. Se guarda en este dispositivo.</p>
    </div>
  );
}
