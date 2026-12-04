import { useMemo } from 'react';
import { useData } from '../state/data';
import { useUI } from '../state/ui';
import { countryName, flag, plural } from '../lib/util';
import { Empty } from '../components/ui';

/** Panel del mapa en portátil: países visitados, del más reciente al más antiguo. */
export function Summary() {
  const { places, stats } = useData();
  const { selectCountry, openModal } = useUI();

  const rows = useMemo(() => {
    const m = new Map<string, { iso: string; cities: Set<string>; last: string }>();
    for (const p of places) {
      const r = m.get(p.countryCode) ?? { iso: p.countryCode, cities: new Set<string>(), last: '' };
      r.cities.add(p.city.toLowerCase());
      if ((p.date ?? '') > r.last) r.last = p.date ?? '';
      m.set(p.countryCode, r);
    }
    return [...m.values()].sort((a, b) => b.last.localeCompare(a.last) || countryName(a.iso).localeCompare(countryName(b.iso), 'es'));
  }, [places]);

  return (
    <section className="panel-section">
      <header className="panel-head">
        <h2>Países visitados {rows.length > 0 && <span className="count">{rows.length}</span>}</h2>
        <button type="button" className="btn primary" onClick={() => openModal({ kind: 'trip' })}>
          + Viaje
        </button>
      </header>
      {rows.length === 0 && (
        <Empty icon="🌍" title="Empieza tu mapa">
          <p>Toca un país en el mapa o crea tu primer viaje para empezar a colorearlo.</p>
        </Empty>
      )}
      {stats.territories > 0 && <p className="hint">Incluye {plural(stats.territories, 'territorio')} que no cuenta{stats.territories === 1 ? '' : 'n'} para el % del mundo.</p>}
      <ul className="list">
        {rows.map((r) => (
          <li key={r.iso}>
            <button type="button" className="list-item" onClick={() => selectCountry(r.iso, true)}>
              <span aria-hidden className="flag-sm">
                {flag(r.iso)}
              </span>
              <span className="li-main">
                <strong>{countryName(r.iso)}</strong>
                <small>
                  {r.cities.size} {r.cities.size === 1 ? 'ciudad' : 'ciudades'}
                </small>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
