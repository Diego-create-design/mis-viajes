import { useEffect, useMemo, useState } from 'react';
import { ModalShell, Empty } from '../../components/ui';
import { useData } from '../../state/data';
import { useUI } from '../../state/ui';
import { useCountries } from '../../geo/hooks';
import { computeStats } from '../../lib/stats';
import { countryName } from '../../lib/util';
import { canvasToBlob, renderShare, type ShareData, type ShareFrame, type ShareTheme } from './renderShare';

export default function ShareModal() {
  const { closeModal } = useUI();
  const { trips, places, settings, stats } = useData();
  const countries = useCountries();
  const [frame, setFrame] = useState<ShareFrame>(() => (localStorage.getItem('compartir-encuadre') === 'mundo' ? 'mundo' : 'mios'));
  const [theme, setTheme] = useState<ShareTheme>(() => (localStorage.getItem('compartir-tema') === 'oscuro' ? 'oscuro' : 'claro'));
  const [img, setImg] = useState<{ url: string; blob: Blob } | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  const data = useMemo<ShareData | null>(() => {
    if (!countries || !places.length) return null;
    const s = computeStats(trips, places, settings.baseCity, countries.index);
    const seen = new Set<string>();
    const points: [number, number][] = [];
    for (const p of places) {
      const k = `${p.lon.toFixed(2)},${p.lat.toFixed(2)}`;
      if (seen.has(k)) continue;
      seen.add(k);
      points.push([p.lon, p.lat]);
    }
    return {
      title: settings.userName ? `Los viajes de ${settings.userName}` : 'Mis viajes',
      countries: stats.countries,
      cities: stats.cities,
      worldPct: stats.worldPct,
      km: s.totalKm,
      trips: s.journeys.filter((j) => j.isTrip).length,
      continents: s.continents.filter((c) => c.visited > 0).length,
      days: s.totalDays,
      countryNames: [...stats.visitedIsos].map(countryName).sort((a, b) => a.localeCompare(b, 'es')),
      visited: stats.visitedIsos,
      points,
      features: countries.fc.features,
      date: new Intl.DateTimeFormat('es', { month: 'long', year: 'numeric' }).format(new Date()),
    };
  }, [countries, trips, places, settings, stats]);

  useEffect(() => {
    if (!data) return;
    let url = '';
    let cancelled = false;
    void (async () => {
      const blob = await canvasToBlob(await renderShare(data, frame, theme));
      if (cancelled) return;
      url = URL.createObjectURL(blob);
      setImg({ url, blob });
    })();
    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [data, frame, theme]);

  const file = img ? new File([img.blob], 'mis-viajes.png', { type: 'image/png' }) : null;
  const canShare = !!file && typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] });

  const share = async () => {
    if (!file) return;
    try {
      await navigator.share({ files: [file] });
    } catch (e) {
      if ((e as DOMException).name !== 'AbortError') setMsg('No se pudo compartir. Prueba a descargar la imagen.');
    }
  };
  const download = () => {
    if (!img) return;
    const a = document.createElement('a');
    a.href = img.url;
    a.download = 'mis-viajes.png';
    a.click();
  };

  const seg = <T extends string>(value: T, set: (v: T) => void, key: string, opts: [T, string][], label: string) => (
    <div className="segmented" role="tablist" aria-label={label}>
      {opts.map(([v, text]) => (
        <button
          key={v}
          type="button"
          role="tab"
          aria-selected={value === v}
          className={value === v ? 'on' : ''}
          onClick={() => {
            set(v);
            localStorage.setItem(key, v);
          }}
        >
          {text}
        </button>
      ))}
    </div>
  );

  return (
    <ModalShell
      title="Compartir imagen"
      onClose={closeModal}
      footer={
        data && (
          <>
            {canShare && (
              <button type="button" className="btn primary share-action" disabled={!img} onClick={() => void share()}>
                Compartir
              </button>
            )}
            <button type="button" className={canShare ? 'btn share-action' : 'btn primary share-action'} disabled={!img} onClick={download}>
              Descargar
            </button>
          </>
        )
      }
    >
      {!data ? (
        <Empty icon="🖼️" title="Aún no hay nada que compartir">
          <p>Añade algún viaje o ciudad y aquí podrás crear una imagen para tus historias.</p>
        </Empty>
      ) : (
        <div className="share">
          <div className="share-options">
            {seg(frame, setFrame, 'compartir-encuadre', [['mios', 'Mis países'], ['mundo', 'Mundo']], 'Encuadre del mapa')}
            {seg(theme, setTheme, 'compartir-tema', [['claro', 'Claro'], ['oscuro', 'Oscuro']], 'Tema')}
          </div>
          <div className="share-preview">{img ? <img src={img.url} alt="Vista previa de la imagen para compartir" /> : <span className="muted">Creando imagen…</span>}</div>
          <p className="hint">Imagen vertical de 1080 × 1920, a la medida de las historias de Instagram o WhatsApp.</p>
          {msg && <p className="error">{msg}</p>}
        </div>
      )}
    </ModalShell>
  );
}
