import { useEffect, useRef, useState } from 'react';
import type { GeoJSONSource, Map as MLMap } from 'maplibre-gl';
import type { Feature, LineString } from 'geojson';
import { legDuration, type LonLat, type ReplayPlan } from './replay';
import { fmtNum } from '../lib/util';

const monthFmt = new Intl.DateTimeFormat('es-ES', { month: 'short', year: 'numeric' });
const fmtMonth = (d: string) => {
  const [y, m] = d.split('-').map(Number);
  return monthFmt.format(new Date(y, (m || 1) - 1, 1));
};

interface Props {
  map: MLMap;
  plan: ReplayPlan;
  /** Países alcanzados hasta ahora (para irlos coloreando). */
  onVisited: (isos: string[]) => void;
  onExit: () => void;
}

const SPEEDS = [1, 2, 4];

/** Animación que dibuja, por orden de fecha, la ruta de todos los viajes. */
export function ReplayControl({ map, plan, onVisited, onExit }: Props) {
  const [playing, setPlaying] = useState(true);
  const [speed, setSpeed] = useState(1);
  const [legIdx, setLegIdx] = useState(0);
  const [finished, setFinished] = useState(false);
  const [km, setKm] = useState(0);
  const s = useRef({ leg: 0, elapsed: 0, done: [] as Feature<LineString>[], visited: new Set<string>(), km: 0 });
  const speedRef = useRef(speed);
  speedRef.current = speed;

  const lines = () => map.getSource('replay') as GeoJSONSource | undefined;
  const head = () => map.getSource('replay-head') as GeoJSONSource | undefined;

  const restart = () => {
    s.current = { leg: 0, elapsed: 0, done: [], visited: new Set(), km: 0 };
    frameBounds(plan.journeyBounds[0] ?? plan.bounds, 900);
    onVisited([]);
    setLegIdx(0);
    setKm(0);
    setFinished(false);
    setPlaying(true);
  };

  // La cámara sigue a cada viaje; al final se ve el recorrido completo.
  const frameBounds = (b: [number, number, number, number], duration: number) => {
    const mobile = window.innerWidth < 900;
    map.fitBounds(b, { padding: mobile ? { top: 110, bottom: 50, left: 40, right: 40 } : { top: 110, bottom: 70, left: 80, right: 80 }, maxZoom: 4.5, duration }); // por debajo del zoom de OSM: mapa sencillo y sin gastar datos
  };

  useEffect(() => {
    frameBounds(plan.journeyBounds[0] ?? plan.bounds, 900);
    onVisited([]);
    return () => {
      lines()?.setData({ type: 'FeatureCollection', features: [] });
      head()?.setData({ type: 'FeatureCollection', features: [] });
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Bucle de animación
  useEffect(() => {
    if (!playing || finished) return;
    let raf = 0;
    let last = performance.now();
    const st = s.current;
    const frame = (now: number) => {
      const dt = Math.min(64, now - last);
      last = now;
      const leg = plan.legs[st.leg];
      if (!leg) return;
      st.elapsed += dt * speedRef.current;
      const t = Math.min(1, st.elapsed / legDuration(leg.km));
      const eased = t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;
      const n = leg.coords.length - 1;
      const pos = eased * n;
      const i = Math.floor(pos);
      const f = pos - i;
      const a = leg.coords[i];
      const b = leg.coords[Math.min(n, i + 1)];
      const tip: LonLat = [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
      const current: Feature<LineString> = {
        type: 'Feature',
        properties: { current: true, home: !leg.to.countryCode },
        geometry: { type: 'LineString', coordinates: [...leg.coords.slice(0, i + 1), tip] },
      };
      lines()?.setData({ type: 'FeatureCollection', features: [...st.done, current] });
      head()?.setData({ type: 'FeatureCollection', features: [{ type: 'Feature', properties: {}, geometry: { type: 'Point', coordinates: tip } }] });

      if (t >= 1) {
        st.done.push({ ...current, properties: { current: false, home: !leg.to.countryCode }, geometry: { type: 'LineString', coordinates: leg.coords } });
        st.km += leg.km;
        setKm(st.km);
        if (leg.to.countryCode && !st.visited.has(leg.to.countryCode)) {
          st.visited.add(leg.to.countryCode);
          onVisited([...st.visited]);
        }
        st.leg++;
        st.elapsed = 0;
        if (st.leg >= plan.legs.length) {
          setFinished(true);
          frameBounds(plan.bounds, 1200);
          lines()?.setData({ type: 'FeatureCollection', features: st.done });
          head()?.setData({ type: 'FeatureCollection', features: [] });
          return;
        }
        setLegIdx(st.leg);
        const next = plan.legs[st.leg];
        if (next.journey !== leg.journey) frameBounds(plan.journeyBounds[next.journey], 900 / speedRef.current);
      }
      raf = requestAnimationFrame(frame);
    };
    // pequeña espera para que termine el encuadre inicial
    const startDelay = st.leg === 0 && st.elapsed === 0 ? 900 : 0;
    const timer = setTimeout(() => {
      last = performance.now();
      raf = requestAnimationFrame(frame);
    }, startDelay);
    return () => {
      clearTimeout(timer);
      cancelAnimationFrame(raf);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing, finished, plan]);

  const leg = plan.legs[Math.min(legIdx, plan.legs.length - 1)];

  return (
    <div className="replay-bar" role="region" aria-label="Replay de viajes">
      <div className="replay-info" aria-live="polite">
        {finished ? (
          <>
            <strong>Fin del recorrido</strong>
            <small>
              {plan.journeys} {plan.journeys === 1 ? 'viaje' : 'viajes'} · {fmtNum(Math.round(plan.totalKm))} km
            </small>
          </>
        ) : (
          <>
            <small>
              Viaje {leg.journey + 1} de {plan.journeys} · {fmtMonth(leg.date)}
            </small>
            <strong>{leg.title}</strong>
            <small>
              {leg.to.countryCode ? `→ ${leg.to.name}` : `↩ vuelta a ${leg.to.name}`} · {fmtNum(Math.round(km))} km
            </small>
          </>
        )}
      </div>
      <div className="replay-buttons">
        {finished ? (
          <button type="button" className="btn small" onClick={restart}>
            ↺ Repetir
          </button>
        ) : (
          <button type="button" className="btn small" onClick={() => setPlaying((p) => !p)} aria-label={playing ? 'Pausa' : 'Seguir'}>
            {playing ? '⏸' : '▶'}
          </button>
        )}
        <button
          type="button"
          className="btn small"
          onClick={() => setSpeed(SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length])}
          aria-label={`Velocidad ×${speed}`}
        >
          ×{speed}
        </button>
        <button type="button" className="btn small ghost" onClick={onExit} aria-label="Salir del replay">
          ✕
        </button>
      </div>
    </div>
  );
}
