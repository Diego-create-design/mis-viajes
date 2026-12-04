import { useMemo, useState } from 'react';
import { useData } from '../state/data';
import { useUI } from '../state/ui';
import { TRANSPORTS, type Place, type Trip } from '../db/schema';
import { daysOf } from '../lib/stats';
import { countryName, flag, fmtDate, fmtRange, plural } from '../lib/util';
import { Empty } from '../components/ui';

type Entry =
  | { kind: 'trip'; date: string; trip: Trip; stops: Place[] }
  | { kind: 'place'; date: string; place: Place };

/** Línea de tiempo: viajes y ciudades sueltas por fecha, agrupados por año, con la miniatura de portada. */
export function Timeline() {
  const { trips, places } = useData();
  const { openModal } = useUI();
  const [newestFirst, setNewestFirst] = useState(true);

  const years = useMemo(() => {
    const stops = new Map<string, Place[]>();
    for (const p of places) if (p.tripId) stops.set(p.tripId, [...(stops.get(p.tripId) ?? []), p]);
    const entries: Entry[] = [
      ...trips.map((t) => ({
        kind: 'trip' as const,
        date: t.startDate,
        trip: t,
        stops: (stops.get(t.id) ?? []).sort((a, b) => (a.date ?? '').localeCompare(b.date ?? '')),
      })),
      ...places.filter((p) => !p.tripId && p.date).map((p) => ({ kind: 'place' as const, date: p.date!, place: p })),
    ].sort((a, b) => (newestFirst ? b.date.localeCompare(a.date) : a.date.localeCompare(b.date)));
    const groups: { year: string; entries: Entry[] }[] = [];
    for (const e of entries) {
      const y = e.date.slice(0, 4);
      const g = groups.at(-1);
      if (g?.year === y) g.entries.push(e);
      else groups.push({ year: y, entries: [e] });
    }
    return groups;
  }, [trips, places, newestFirst]);

  if (!years.length)
    return (
      <Empty icon="🕰️" title="La línea de tiempo está vacía">
        <p>Añade viajes con fecha para verlos aquí en orden.</p>
      </Empty>
    );

  return (
    <div className="timeline">
      <button type="button" className="link tl-order" onClick={() => setNewestFirst((v) => !v)}>
        {newestFirst ? '↓ Más recientes primero' : '↑ Más antiguos primero'}
      </button>
      {years.map((g) => {
        const nTrips = g.entries.filter((e) => e.kind === 'trip').length;
        return (
          <section key={g.year} className="tl-year">
            <h3 className="tl-year-head">
              {g.year}
              <small>{nTrips ? plural(nTrips, 'viaje') : plural(g.entries.length, 'ciudad', 'ciudades')}</small>
            </h3>
            <ol className="tl-list">
              {g.entries.map((e) =>
                e.kind === 'trip' ? (
                  <li key={e.trip.id} className="tl-item">
                    <span className="tl-dot" aria-hidden />
                    <button type="button" className="tl-card" onClick={() => openModal({ kind: 'trip', id: e.trip.id })}>
                      {e.trip.coverThumb ? (
                        <img className="tl-thumb" src={e.trip.coverThumb} alt="" loading="lazy" />
                      ) : (
                        <span className="tl-thumb ph" aria-hidden>
                          {[...new Set(e.stops.map((s) => s.countryCode))].slice(0, 2).map(flag).join(' ') || '🧳'}
                        </span>
                      )}
                      <span className="tl-body">
                        <small className="tl-date">
                          {fmtRange(e.trip.startDate, e.trip.endDate)} · {plural(daysOf(e.trip.startDate, e.trip.endDate), 'día')}
                        </small>
                        <strong>{e.trip.title}</strong>
                        {e.stops.length > 0 && (
                          <small className="tl-stops">
                            {e.stops.map((s) => s.city).filter((c, i, a) => a.indexOf(c) === i).join(' → ')}
                          </small>
                        )}
                        {e.trip.transport.length > 0 && (
                          <small aria-label="Transporte">
                            {e.trip.transport.map((x) => TRANSPORTS.find((t) => t.id === x)?.icon).join(' ')}
                          </small>
                        )}
                      </span>
                    </button>
                  </li>
                ) : (
                  <li key={e.place.id} className="tl-item small">
                    <span className="tl-dot" aria-hidden />
                    <button type="button" className="tl-card slim" onClick={() => openModal({ kind: 'place', id: e.place.id })}>
                      <span aria-hidden>📍</span>
                      <span className="tl-body">
                        <small className="tl-date">{fmtDate(e.place.date)}</small>
                        <span>
                          <strong>{e.place.city}</strong>, {countryName(e.place.countryCode)}
                        </span>
                      </span>
                    </button>
                  </li>
                ),
              )}
            </ol>
          </section>
        );
      })}
    </div>
  );
}
