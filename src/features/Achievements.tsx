import { useEffect, useMemo, useState } from 'react';
import { useData } from '../state/data';
import { useUI } from '../state/ui';
import { useCountries } from '../geo/hooks';
import { computeAchievements, type Achievement, type Group } from '../lib/achievements';
import { fmtDate, fmtNum } from '../lib/util';

export function useAchievements(): Achievement[] | null {
  const { trips, places, wishlist, settings, ready } = useData();
  const countries = useCountries();
  return useMemo(
    () => (ready && countries ? computeAchievements(trips, places, wishlist, settings.baseCity, countries.index) : null),
    [ready, countries, trips, places, wishlist, settings.baseCity],
  );
}

const fmtValue = (a: Achievement) => (a.goal >= 1000 ? `${fmtNum(Math.round(a.value))} / ${fmtNum(a.goal)} km` : `${Math.floor(a.value)} / ${a.goal}`);

export function AchievementsView() {
  const list = useAchievements();
  if (!list) return null;
  const done = list.filter((a) => a.unlocked);
  const recent = done.filter((a) => a.unlockedAt).sort((a, b) => b.unlockedAt!.localeCompare(a.unlockedAt!)).slice(0, 3);
  const groups = [...new Set(list.map((a) => a.group))] as Group[];

  return (
    <div className="achievements">
      <div className="hero-stat">
        <span className="hero-label">Logros conseguidos</span>
        <strong>
          {done.length} <small>de {list.length}</small>
        </strong>
        <span className="bar-track" aria-hidden>
          <span className="bar-fill" style={{ width: `${(done.length / list.length) * 100}%` }} />
        </span>
      </div>

      {recent.length > 0 && (
        <>
          <h3 className="sub">Últimos conseguidos</h3>
          <ul className="badges">
            {recent.map((a) => (
              <Badge key={a.id} a={a} />
            ))}
          </ul>
        </>
      )}

      {groups.map((g) => {
        const items = list.filter((a) => a.group === g);
        return (
          <section key={g}>
            <h3 className="sub">
              {g} <span className="muted">· {items.filter((a) => a.unlocked).length}/{items.length}</span>
            </h3>
            <ul className="badges">
              {items.map((a) => (
                <Badge key={a.id} a={a} />
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

function Badge({ a }: { a: Achievement }) {
  const pct = Math.min(1, a.value / a.goal);
  return (
    <li className={`badge ${a.unlocked ? 'on' : 'off'}`} title={a.desc}>
      <span className="badge-icon" aria-hidden>
        {a.icon}
      </span>
      <span className="badge-body">
        <strong>{a.title}</strong>
        <small>{a.desc}</small>
        {a.unlocked ? (
          <small className="badge-date">✓ {a.unlockedAt ? `Conseguido el ${fmtDate(a.unlockedAt)}` : 'Conseguido'}</small>
        ) : (
          <span className="badge-progress">
            <span className="bar-track" aria-hidden>
              <span className="bar-fill" style={{ width: `${pct * 100}%` }} />
            </span>
            <small>{fmtValue(a)}</small>
          </span>
        )}
      </span>
    </li>
  );
}

const SEEN_KEY = 'logros-vistos';

/** Muestra un aviso cuando se desbloquea un logro nuevo (no la primera vez que se abre la app). */
export function AchievementToast() {
  const list = useAchievements();
  const { setTab } = useUI();
  const [fresh, setFresh] = useState<Achievement[]>([]);

  useEffect(() => {
    if (!list) return;
    const unlocked = list.filter((a) => a.unlocked).map((a) => a.id);
    const raw = localStorage.getItem(SEEN_KEY);
    if (raw === null) {
      localStorage.setItem(SEEN_KEY, JSON.stringify(unlocked));
      return;
    }
    const seen = new Set<string>(JSON.parse(raw) as string[]);
    const nuevos = list.filter((a) => a.unlocked && !seen.has(a.id));
    if (!nuevos.length) return;
    localStorage.setItem(SEEN_KEY, JSON.stringify([...seen, ...nuevos.map((a) => a.id)]));
    setFresh(nuevos);
  }, [list]);

  useEffect(() => {
    if (!fresh.length) return;
    const t = setTimeout(() => setFresh([]), 6000);
    return () => clearTimeout(t);
  }, [fresh]);

  if (!fresh.length) return null;
  // El más reciente por fecha (si hay empate, el de la meta más alta, que va después en la lista)
  const first = fresh.reduce((best, a) => ((a.unlockedAt ?? '') >= (best.unlockedAt ?? '') ? a : best));
  return (
    <div className="toast achievement-toast" role="status">
      <span className="badge-icon" aria-hidden>
        {first.icon}
      </span>
      <span>
        <small>¡Nuevo logro!</small>
        <strong>{first.title}</strong>
        {fresh.length > 1 && <small> y {fresh.length - 1} más</small>}
      </span>
      <button
        type="button"
        className="btn small"
        onClick={() => {
          localStorage.setItem('resumen-vista', 'logros');
          setTab('resumen');
          setFresh([]);
        }}
      >
        Ver
      </button>
    </div>
  );
}
