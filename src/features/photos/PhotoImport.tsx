import { useEffect, useRef, useState } from 'react';
import { db, type Place, type Trip } from '../../db/schema';
import { useData, requestPersistence } from '../../state/data';
import { useUI } from '../../state/ui';
import { ModalShell } from '../../components/ui';
import { makeThumb } from '../../lib/image';
import { countryName, flag, fmtDate, fmtRange, newId, plural } from '../../lib/util';
import { autoTitle, coverCandidates, groupIntoTrips, readPhotos, type AnalysisResult, type ProposedTrip } from './analyze';

type Status = 'pending' | 'saved' | 'discarded';
interface Editable extends ProposedTrip {
  status: Status;
  cover?: string;
  excluded: Set<string>; // claves de paradas desmarcadas
}

const isIOS = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

export default function PhotoImport() {
  const { closeModal } = useUI();
  const { settings, trips: existingTrips, places: existingPlaces } = useData();
  const [phase, setPhase] = useState<'pick' | 'reading' | 'review'>('pick');
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [result, setResult] = useState<AnalysisResult | null>(null);
  const [items, setItems] = useState<Editable[]>([]);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const onFiles = async (list: FileList | null) => {
    const files = [...(list ?? [])];
    if (!files.length) return;
    setError(null);
    setPhase('reading');
    setProgress({ done: 0, total: files.length });
    try {
      const photos = await readPhotos(files, (done) => setProgress({ done, total: files.length }));
      const r = await groupIntoTrips(photos, settings.baseCity, existingTrips, existingPlaces);
      setResult(r);
      setItems(r.trips.map((t) => ({ ...t, status: 'pending', excluded: new Set() })));
      setPhase('review');
    } catch (e) {
      setError(`No se pudieron analizar las fotos: ${(e as Error).message}`);
      setPhase('pick');
    } finally {
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  // Portadas: una miniatura por viaje, generada en segundo plano.
  useEffect(() => {
    if (phase !== 'review') return;
    let alive = true;
    void (async () => {
      for (const t of items) {
        if (!alive) return;
        if (t.cover) continue;
        for (const f of coverCandidates(t)) {
          try {
            const thumb = await makeThumb(f);
            if (alive) setItems((xs) => xs.map((x) => (x.id === t.id ? { ...x, cover: thumb } : x)));
            break;
          } catch {
            /* formato que el navegador no sabe dibujar (p. ej. HEIC en Chrome): probar otra */
          }
        }
      }
    })();
    return () => {
      alive = false;
    };
    // Solo al entrar en revisión
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  const update = (id: string, patch: Partial<Editable>) => setItems((xs) => xs.map((x) => (x.id === id ? { ...x, ...patch } : x)));

  const save = async (t: Editable) => {
    const places = t.places.filter((p) => !t.excluded.has(p.key));
    if (!places.length) return;
    const now = new Date().toISOString();
    const trip: Trip = {
      id: newId(),
      title: t.title.trim() || places.map((p) => p.city).slice(0, 3).join(', '),
      startDate: t.startDate,
      endDate: t.endDate < t.startDate ? t.startDate : t.endDate,
      transport: [],
      coverThumb: t.cover,
      note: `Importado de ${plural(t.photos.length, 'foto')}`,
      createdAt: now,
      updatedAt: now,
    };
    const rows: Place[] = places.map((p) => ({
      id: newId(),
      tripId: trip.id,
      city: p.city.trim() || `Zona en ${countryName(p.countryCode)}`,
      countryCode: p.countryCode,
      lat: p.lat,
      lon: p.lon,
      date: p.date,
      geonameId: p.geonameId,
    }));
    await db.transaction('rw', db.trips, db.places, async () => {
      await db.trips.add(trip);
      await db.places.bulkAdd(rows);
    });
    void requestPersistence();
    update(t.id, { status: 'saved' });
  };

  const pending = items.filter((x) => x.status === 'pending');
  const saveAll = async () => {
    for (const t of pending) await save(t);
  };

  return (
    <ModalShell
      title="Importar desde fotos"
      onClose={closeModal}
      footer={
        phase === 'review' ? (
          <>
            <button type="button" className="btn ghost" onClick={() => setPhase('pick')}>
              Otras fotos
            </button>
            <span className="grow" />
            {pending.length > 1 && (
              <button type="button" className="btn" onClick={() => void saveAll()}>
                Guardar todos ({pending.length})
              </button>
            )}
            <button type="button" className="btn primary" onClick={closeModal}>
              Terminar
            </button>
          </>
        ) : undefined
      }
    >
      <input ref={fileRef} type="file" accept="image/*,.heic,.heif" multiple hidden onChange={(e) => void onFiles(e.target.files)} />

      {phase === 'pick' && (
        <div className="import-pick">
          <div className="empty-icon" aria-hidden>
            🖼️
          </div>
          <p>
            Elige fotos de tus viajes. La app lee <strong>dónde y cuándo</strong> se hizo cada una, las agrupa por ciudad y por días seguidos, y te propone
            viajes para que los revises.
          </p>
          <p className="hint">Las fotos no se suben a ningún sitio ni se guardan: solo se lee su información y, si guardas un viaje, una miniatura de portada.</p>
          <button type="button" className="btn primary big" onClick={() => fileRef.current?.click()}>
            Elegir fotos
          </button>
          <p className="hint">{isIOS() ? <>Consejo: si al elegirlas desde «Fotos» no sale la ubicación, prueba desde «Archivos» (más abajo te explicamos por qué).</> : <>Puedes elegir muchas a la vez.</>}</p>
          {error && <p className="error">{error}</p>}
        </div>
      )}

      {phase === 'reading' && (
        <div className="import-pick">
          <p>
            Leyendo fotos… {progress.done} de {progress.total}
          </p>
          <progress max={progress.total} value={progress.done} />
        </div>
      )}

      {phase === 'review' && result && (
        <>
          <p className="import-summary">
            {plural(result.total, 'foto')} · {result.withGps} con ubicación · <strong>{plural(items.length, 'viaje detectado', 'viajes detectados')}</strong>
          </p>

          {result.withGps === 0 ? (
            <NoGpsHelp />
          ) : (
            <ul className="hint import-notes">
              {result.noGps > 0 && <li>{plural(result.noGps, 'foto')} sin ubicación {result.noGps === 1 ? 'se ha' : 'se han'} ignorado.</li>}
              {result.noDate > 0 && <li>{plural(result.noDate, 'foto')} sin fecha {result.noDate === 1 ? 'se ha' : 'se han'} ignorado.</li>}
              {result.atHome > 0 && (
                <li>
                  {plural(result.atHome, 'foto')} en tu ciudad base ({settings.baseCity.name}) no {result.atHome === 1 ? 'cuenta' : 'cuentan'} como viaje.
                </li>
              )}
            </ul>
          )}

          {result.withGps > 0 && items.length === 0 && (
            <p className="hint">No hay viajes nuevos: las fotos son de tu ciudad base o de lugares que ya tenías registrados.</p>
          )}

          <ul className="cards">
            {items.map((t) => (
              <li key={t.id}>
                <TripProposal t={t} onChange={(p) => update(t.id, p)} onSave={() => void save(t)} />
              </li>
            ))}
          </ul>
        </>
      )}
    </ModalShell>
  );
}

function TripProposal({ t, onChange, onSave }: { t: Editable; onChange: (p: Partial<Editable>) => void; onSave: () => void }) {
  if (t.status !== 'pending') {
    return (
      <div className={`proposal done ${t.status}`}>
        {t.status === 'saved' ? '✅' : '🗑️'} <strong>{t.title}</strong> · {fmtRange(t.startDate, t.endDate)}
        <span className="grow" />
        {t.status === 'discarded' ? (
          <button type="button" className="link" onClick={() => onChange({ status: 'pending' })}>
            Deshacer
          </button>
        ) : (
          <span className="muted">Guardado</span>
        )}
      </div>
    );
  }
  const selected = t.places.length - t.excluded.size;
  return (
    <div className="proposal">
      <div className="proposal-head">
        {t.cover ? <img className="trip-cover" src={t.cover} alt="" /> : <span className="trip-cover ph">📷</span>}
        <div className="grow">
          <input className="title-input" value={t.title} aria-label="Título del viaje" onChange={(e) => onChange({ title: e.target.value })} />
          <div className="row tight">
            <input type="date" aria-label="Desde" value={t.startDate} onChange={(e) => onChange({ startDate: e.target.value })} />
            <input type="date" aria-label="Hasta" value={t.endDate} min={t.startDate} onChange={(e) => onChange({ endDate: e.target.value })} />
          </div>
          <small className="muted">{plural(t.photos.length, 'foto')}</small>
        </div>
      </div>
      {t.overlapsWith && <p className="warn">⚠️ Coincide en fechas con «{t.overlapsWith}», que ya tienes guardado. ¿Es el mismo viaje?</p>}
      <ul className="list compact">
        {t.places.map((p) => {
          const on = !t.excluded.has(p.key);
          return (
            <li key={p.key} className={on ? '' : 'off'}>
              <label className="list-item">
                <input
                  type="checkbox"
                  checked={on}
                  onChange={() => {
                    const ex = new Set(t.excluded);
                    if (on) ex.add(p.key);
                    else ex.delete(p.key);
                    // Si el título era el automático, se recalcula con las ciudades marcadas.
                    const wasAuto = t.title === autoTitle(t.places.filter((x) => !t.excluded.has(x.key)));
                    const kept = t.places.filter((x) => !ex.has(x.key));
                    onChange({ excluded: ex, ...(wasAuto && kept.length ? { title: autoTitle(kept) } : {}) });
                  }}
                />
                <span aria-hidden>{flag(p.countryCode)}</span>
                <span className="li-main">
                  {p.geonameId ? (
                    <strong>{p.city}</strong>
                  ) : (
                    <input
                      className="inline-input"
                      value={p.city}
                      aria-label="Nombre del lugar"
                      onChange={(e) => onChange({ places: t.places.map((x) => (x.key === p.key ? { ...x, city: e.target.value } : x)) })}
                    />
                  )}
                  <small>
                    {countryName(p.countryCode)} · {fmtDate(p.date)} · {plural(p.photos, 'foto')}
                  </small>
                </span>
              </label>
            </li>
          );
        })}
      </ul>
      <div className="actions">
        <button type="button" className="btn ghost danger" onClick={() => onChange({ status: 'discarded' })}>
          Descartar
        </button>
        <span className="grow" />
        <button type="button" className="btn primary" disabled={!selected} onClick={onSave}>
          Guardar viaje
        </button>
      </div>
    </div>
  );
}

function NoGpsHelp() {
  const device = isIOS() ? 'ios' : /Android/i.test(navigator.userAgent) ? 'android' : 'pc';
  return (
    <div className="card nogps">
      <h3>📍 Ninguna foto trae ubicación</h3>
      <p>
        Para detectar viajes, la app necesita las coordenadas GPS que la cámara guarda dentro de cada foto. En estas fotos no están. Suele pasar por uno de
        estos motivos:
      </p>
      <ul>
        {device === 'ios' && (
          <li>
            <strong>Safari las ha quitado por privacidad.</strong> En iPhone, al elegir fotos desde la fototeca, el navegador suele eliminar la ubicación.
          </li>
        )}
        {device === 'android' && (
          <li>
            <strong>El selector de fotos las ha quitado por privacidad.</strong> En Android, la galería del sistema a veces elimina la ubicación.
          </li>
        )}
        <li>
          <strong>La cámara no guardaba la ubicación</strong> cuando hiciste las fotos.
        </li>
        <li>
          <strong>Son fotos reenviadas o descargadas</strong> de WhatsApp, Instagram, Telegram… o capturas de pantalla: esas apps borran la ubicación.
        </li>
      </ul>
      <h3>Qué puedes hacer</h3>
      {device === 'ios' && (
        <ol>
          <li>
            En la app <strong>Fotos</strong>, selecciona las fotos → <strong>Compartir</strong> → toca <strong>Opciones</strong> arriba y activa{' '}
            <strong>Ubicación</strong> → <strong>Guardar en Archivos</strong>.
          </li>
          <li>
            Vuelve aquí, toca <strong>Elegir fotos</strong> → <strong>Explorar</strong> (o «Elegir archivo») y elígelas desde <strong>Archivos</strong>.
          </li>
        </ol>
      )}
      {device === 'android' && (
        <ol>
          <li>
            Al tocar <strong>Elegir fotos</strong>, en vez de la galería usa <strong>Archivos</strong> / «Explorar» y busca la carpeta{' '}
            <strong>DCIM/Camera</strong>.
          </li>
          <li>O pásalas al portátil (con cable o Google Fotos → Descargar) e impórtalas desde allí.</li>
        </ol>
      )}
      {device === 'pc' && (
        <ol>
          <li>
            Usa las fotos <strong>originales</strong> de la cámara o del móvil (pasadas por cable, o descargadas de Google Fotos / iCloud), no las que te
            enviaron por mensajería.
          </li>
          <li>Si vienen de un iPhone, al exportarlas desde Fotos asegúrate de incluir la ubicación.</li>
        </ol>
      )}
      <p className="hint">Y para próximos viajes: activa la ubicación en los ajustes de la cámara.</p>
    </div>
  );
}
