import { useMemo } from 'react';
import { useData } from '../state/data';
import { useUI } from '../state/ui';
import { db } from '../db/schema';
import { WORLD_195 } from '../geo/countries';
import { countryName, flag, fmtDate, fmtRange } from '../lib/util';
import { Stars } from '../components/ui';
import { newId } from '../lib/util';

export function CountryPanel({ iso }: { iso: string }) {
  const { places, trips, wishlist } = useData();
  const { selectCountry, openModal } = useUI();
  const name = countryName(iso);
  const valid = /^[A-Z]{2}$/.test(iso);

  const here = useMemo(() => places.filter((p) => p.countryCode === iso).sort((a, b) => (b.date ?? '').localeCompare(a.date ?? '')), [places, iso]);
  const cityGroups = useMemo(() => {
    const m = new Map<string, typeof here>();
    for (const p of here) {
      const k = p.city.toLowerCase();
      m.set(k, [...(m.get(k) ?? []), p]);
    }
    return [...m.values()];
  }, [here]);
  const tripIds = new Set(here.map((p) => p.tripId).filter(Boolean));
  const tripsHere = trips.filter((t) => tripIds.has(t.id));
  const wish = wishlist.find((w) => w.kind === 'country' && w.countryCode === iso);
  const visited = here.length > 0;

  const toggleWish = async () => {
    if (wish) await db.wishlist.delete(wish.id);
    else await db.wishlist.add({ id: newId(), kind: 'country', name, countryCode: iso });
  };

  return (
    <section className="panel-section country-panel">
      <header className="panel-head">
        <div className="country-title">
          <span className="flag" aria-hidden>
            {flag(iso)}
          </span>
          <div>
            <h2>{name}</h2>
            <span className={`pill ${visited ? 'pill-visited' : wish ? 'pill-wish' : ''}`}>
              {visited ? 'Visitado' : wish ? 'En tu lista de deseos' : 'Sin visitar'}
              {visited && !WORLD_195.has(iso) && ' · territorio'}
            </span>
          </div>
        </div>
        <button type="button" className="icon-btn" aria-label="Cerrar" onClick={() => selectCountry(null)}>
          ✕
        </button>
      </header>

      {valid && (
        <div className="actions">
          <button type="button" className="btn primary" onClick={() => openModal({ kind: 'place', countryCode: iso })}>
            + Ciudad visitada
          </button>
          <button type="button" className="btn" onClick={() => openModal({ kind: 'trip' })}>
            + Viaje
          </button>
          {!visited && (
            <button type="button" className="btn ghost" onClick={() => void toggleWish()}>
              {wish ? '★ Quitar de deseos' : '☆ A deseos'}
            </button>
          )}
        </div>
      )}

      {cityGroups.length > 0 && (
        <>
          <h3 className="sub">Ciudades ({cityGroups.length})</h3>
          <ul className="list">
            {cityGroups.map((g) => {
              const p = g[0];
              return (
                <li key={p.id}>
                  <button type="button" className="list-item" onClick={() => openModal({ kind: 'place', id: p.id })}>
                    <span className="li-main">
                      <strong>{p.city}</strong>
                      <small>
                        {g.length > 1 ? `${g.length} visitas · ` : ''}
                        {fmtDate(p.date)}
                        {p.approx ? ' · ubicación aproximada' : ''}
                      </small>
                    </span>
                    <Stars value={p.rating} size="sm" />
                  </button>
                </li>
              );
            })}
          </ul>
        </>
      )}

      {tripsHere.length > 0 && (
        <>
          <h3 className="sub">Viajes ({tripsHere.length})</h3>
          <ul className="list">
            {tripsHere.map((t) => (
              <li key={t.id}>
                <button type="button" className="list-item" onClick={() => openModal({ kind: 'trip', id: t.id })}>
                  {t.coverThumb ? <img className="thumb-sm" src={t.coverThumb} alt="" /> : <span className="thumb-sm ph">🧳</span>}
                  <span className="li-main">
                    <strong>{t.title}</strong>
                    <small>{fmtRange(t.startDate, t.endDate)}</small>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}

      {!visited && valid && <p className="hint">Aún no has registrado ninguna ciudad aquí.</p>}
    </section>
  );
}
