import { useMemo, useState } from 'react';
import { useData } from '../state/data';
import { useUI } from '../state/ui';
import { useCountries } from '../geo/hooks';
import { computeStats, EARTH_KM } from '../lib/stats';
import { countryName, flag, fmtDate, fmtEur, fmtNum, fmtRange, plural } from '../lib/util';
import { Empty } from '../components/ui';
import { AchievementsView } from './Achievements';

export function StatsView() {
  const { trips, places, settings } = useData();
  const { openModal } = useUI();
  const countries = useCountries();
  const [showAll, setShowAll] = useState(false);
  const [view, setView] = useState<'cifras' | 'logros'>(() => (localStorage.getItem('resumen-vista') === 'logros' ? 'logros' : 'cifras'));
  const changeView = (v: 'cifras' | 'logros') => {
    setView(v);
    localStorage.setItem('resumen-vista', v);
  };
  const switcher = (
    <>
      {places.length > 0 && (
        <button type="button" className="btn share-btn" onClick={() => openModal({ kind: 'share' })}>
          📤 Compartir imagen
        </button>
      )}
      <div className="segmented" role="tablist" aria-label="Vista">
        <button
          type="button"
          role="tab"
          aria-selected={view === 'cifras'}
          className={view === 'cifras' ? 'on' : ''}
          onClick={() => changeView('cifras')}
        >
          Cifras
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={view === 'logros'}
          className={view === 'logros' ? 'on' : ''}
          onClick={() => changeView('logros')}
        >
          🏆 Logros
        </button>
      </div>
    </>
  );

  const s = useMemo(
    () => (countries ? computeStats(trips, places, settings.baseCity, countries.index) : null),
    [trips, places, settings.baseCity, countries],
  );

  if (!s) return null;
  if (view === 'logros')
    return (
      <section className="panel-section stats-view">
        <header className="panel-head">
          <h2>Resumen</h2>
        </header>
        {switcher}
        <AchievementsView />
      </section>
    );
  if (!places.length)
    return (
      <section className="panel-section">
        <header className="panel-head">
          <h2>Resumen</h2>
        </header>
        {switcher}
        <Empty icon="📊" title="Aún no hay datos">
          <p>Cuando añadas viajes, aquí verás tus kilómetros, gastos y continentes.</p>
        </Empty>
      </section>
    );

  const laps = s.totalKm / EARTH_KM;
  const journeys = showAll ? s.journeys : s.journeys.slice(-8);
  let acc = s.journeys.slice(0, s.journeys.length - journeys.length).reduce((t, j) => t + j.km, 0);

  return (
    <section className="panel-section stats-view">
      <header className="panel-head">
        <h2>Resumen</h2>
      </header>
      {switcher}

      <div className="hero-stat">
        <span className="hero-label">Kilómetros recorridos</span>
        <strong>{fmtNum(Math.round(s.totalKm))} km</strong>
        <span className="muted">
          ≈ {fmtNum(laps, laps < 10 ? 2 : 1)} {laps >= 0.995 && laps < 1.005 ? 'vuelta' : 'vueltas'} al mundo · en línea recta desde{' '}
          {settings.baseCity.name}
        </span>
      </div>

      <div className="tiles">
        <Tile label="Viajes" value={String(s.journeys.filter((j) => j.isTrip).length)} />
        <Tile label="Días viajando" value={fmtNum(s.totalDays)} />
        <Tile
          label="Gasto total"
          value={s.tripsWithCost ? fmtEur(s.totalCost) : '—'}
          sub={s.costPerDay ? `${fmtEur(s.costPerDay)}/día` : s.tripsWithCost ? undefined : 'sin gastos apuntados'}
        />
        {s.longestByDays && (
          <Tile
            label="Viaje más largo"
            value={plural(s.longestByDays.days, 'día')}
            sub={s.longestByDays.title}
            onClick={() => openModal({ kind: 'trip', id: s.longestByDays!.id })}
          />
        )}
        {s.longestByKm && s.longestByKm.km > 0 && (
          <Tile
            label="Viaje más lejos"
            value={`${fmtNum(Math.round(s.longestByKm.km))} km`}
            sub={s.longestByKm.title}
            onClick={() => openModal({ kind: 'trip', id: s.longestByKm!.id })}
          />
        )}
      </div>

      <h3 className="sub">Países por continente</h3>
      <ul className="bars">
        {s.continents.map((c) => (
          <li key={c.id} title={c.isos.map(countryName).join(', ') || 'Ninguno todavía'}>
            <span className="bar-label">{c.name}</span>
            <span className="bar-track" aria-hidden>
              <span className="bar-fill" style={{ width: `${(c.visited / c.total) * 100}%` }} />
            </span>
            <span className="bar-value">
              <strong>{c.visited}</strong> de {c.total}
            </span>
          </li>
        ))}
      </ul>

      <h3 className="sub">Kilómetros, en orden cronológico</h3>
      <p className="hint">Cada viaje cuenta la ida desde {settings.baseCity.name}, el paso por sus ciudades y la vuelta, en línea recta.</p>
      {s.journeys.length > journeys.length && (
        <button type="button" className="link" onClick={() => setShowAll(true)}>
          Ver los {s.journeys.length} anteriores
        </button>
      )}
      <table className="km-table">
        <thead>
          <tr>
            <th>Fecha</th>
            <th>Viaje</th>
            <th className="num">km</th>
            <th className="num">Acumulado</th>
          </tr>
        </thead>
        <tbody>
          {journeys.map((j) => {
            acc += j.km;
            return (
              <tr key={j.id} onClick={() => openModal(j.isTrip ? { kind: 'trip', id: j.id } : { kind: 'place', id: j.id })}>
                <td>{fmtDate(j.startDate)}</td>
                <td className="trip-cell">{j.title}</td>
                <td className="num">{fmtNum(Math.round(j.km))}</td>
                <td className="num muted">{fmtNum(Math.round(acc))}</td>
              </tr>
            );
          })}
        </tbody>
      </table>

      <h3 className="sub">Por año</h3>
      <table className="km-table">
        <thead>
          <tr>
            <th>Año</th>
            <th className="num">Viajes</th>
            <th className="num">Días</th>
            <th className="num">km</th>
            <th>Países nuevos</th>
          </tr>
        </thead>
        <tbody>
          {s.byYear.map((y) => (
            <tr key={y.year} className="static">
              <td>
                <strong>{y.year}</strong>
              </td>
              <td className="num">{y.trips}</td>
              <td className="num">{y.days}</td>
              <td className="num">{fmtNum(Math.round(y.km))}</td>
              <td title={y.newCountries.map(countryName).join(', ')}>{y.newCountries.map(flag).join(' ') || '—'}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {s.journeys.some((j) => !j.isTrip) && (
        <p className="hint">Las ciudades sin viaje cuentan como ida y vuelta desde tu ciudad base ese mismo día.</p>
      )}
      {s.journeys.length > 0 && (
        <p className="hint">
          Primer registro: {s.journeys[0].title}, {fmtRange(s.journeys[0].startDate, s.journeys[0].endDate)}.
        </p>
      )}
    </section>
  );
}

function Tile({ label, value, sub, onClick }: { label: string; value: string; sub?: string; onClick?: () => void }) {
  const body = (
    <>
      <span className="tile-label">{label}</span>
      <strong className="tile-value">{value}</strong>
      {sub && <span className="tile-sub">{sub}</span>}
    </>
  );
  return onClick ? (
    <button type="button" className="tile" onClick={onClick}>
      {body}
    </button>
  ) : (
    <div className="tile">{body}</div>
  );
}
