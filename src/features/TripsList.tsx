import { useMemo, useState } from 'react';
import { useData } from '../state/data';
import { useUI } from '../state/ui';
import { TRANSPORTS } from '../db/schema';
import { countryName, flag, fmtDate, fmtEur, fmtRange } from '../lib/util';
import { Empty, Stars } from '../components/ui';
import { Timeline } from './Timeline';

export function TripsList() {
  const { trips, places } = useData();
  const { openModal } = useUI();
  // La vista elegida se recuerda entre visitas.
  const [view, setView] = useState<'lista' | 'timeline'>(() => (localStorage.getItem('viajes-vista') === 'timeline' ? 'timeline' : 'lista'));
  const changeView = (v: 'lista' | 'timeline') => {
    setView(v);
    localStorage.setItem('viajes-vista', v);
  };

  const byTrip = useMemo(() => {
    const m = new Map<string, string[]>();
    for (const p of places) {
      if (!p.tripId) continue;
      const arr = m.get(p.tripId) ?? [];
      if (!arr.includes(p.countryCode)) arr.push(p.countryCode);
      m.set(p.tripId, arr);
    }
    return m;
  }, [places]);
  const loose = places.filter((p) => !p.tripId).sort((a, b) => (b.date ?? '').localeCompare(a.date ?? ''));

  return (
    <section className="panel-section">
      <header className="panel-head">
        <h2>Viajes {trips.length > 0 && <span className="count">{trips.length}</span>}</h2>
        <button type="button" className="btn primary" onClick={() => openModal({ kind: 'trip' })}>
          + Nuevo viaje
        </button>
      </header>

      <button type="button" className="btn dashed import-btn" onClick={() => openModal({ kind: 'photos' })}>
        🖼️ Importar viajes desde fotos
      </button>

      <div className="segmented" role="tablist" aria-label="Vista">
        <button type="button" role="tab" aria-selected={view === 'lista'} className={view === 'lista' ? 'on' : ''} onClick={() => changeView('lista')}>
          Lista
        </button>
        <button type="button" role="tab" aria-selected={view === 'timeline'} className={view === 'timeline' ? 'on' : ''} onClick={() => changeView('timeline')}>
          Línea de tiempo
        </button>
      </div>

      {view === 'timeline' ? (
        <Timeline />
      ) : (
        <>
      {trips.length === 0 && loose.length === 0 && (
        <Empty icon="🧳" title="Todavía no hay viajes">
          <p>Añade tu primer viaje con sus ciudades, o toca un país en el mapa.</p>
        </Empty>
      )}

      <ul className="cards">
        {trips.map((t) => {
          const isos = byTrip.get(t.id) ?? [];
          return (
            <li key={t.id}>
              <button type="button" className="trip-card" onClick={() => openModal({ kind: 'trip', id: t.id })}>
                {t.coverThumb ? (
                  <img className="trip-cover" src={t.coverThumb} alt="" loading="lazy" />
                ) : (
                  <span className="trip-cover ph" aria-hidden>
                    {isos.slice(0, 3).map(flag).join(' ') || '🧳'}
                  </span>
                )}
                <span className="trip-info">
                  <strong>{t.title}</strong>
                  <small>{fmtRange(t.startDate, t.endDate)}</small>
                  <small className="trip-meta">
                    {isos.map((i) => `${flag(i)} ${countryName(i)}`).join(' · ')}
                  </small>
                  <small className="trip-meta">
                    {t.transport.map((x) => TRANSPORTS.find((tt) => tt.id === x)?.icon).join(' ')}
                    {t.totalCostEUR != null && ` · ${fmtEur(t.totalCostEUR)}`}
                    {t.companions && ` · con ${t.companions}`}
                  </small>
                </span>
              </button>
            </li>
          );
        })}
      </ul>

      {loose.length > 0 && (
        <>
          <h3 className="sub">Ciudades sin viaje</h3>
          <ul className="list">
            {loose.map((p) => (
              <li key={p.id}>
                <button type="button" className="list-item" onClick={() => openModal({ kind: 'place', id: p.id })}>
                  <span aria-hidden>{flag(p.countryCode)}</span>
                  <span className="li-main">
                    <strong>{p.city}</strong>
                    <small>
                      {countryName(p.countryCode)}
                      {p.date && ` · ${fmtDate(p.date)}`}
                    </small>
                  </span>
                  <Stars value={p.rating} size="sm" />
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
        </>
      )}
    </section>
  );
}
