import { useEffect, useMemo, useRef, useState } from 'react';
import { Map as MLMap, NavigationControl, setWorkerUrl, type ExpressionSpecification, type GeoJSONSource, type StyleSpecification } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
// MapLibre 6 carga su worker como archivo aparte: Vite lo empaqueta y le pasamos la URL.
import mapWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import type { FeatureCollection, Point } from 'geojson';
import { useData } from '../state/data';
import { useOnline, useUI } from '../state/ui';
import { useCountries } from '../geo/hooks';
import { buildReplay } from './replay';
import { ReplayControl } from './ReplayControl';

setWorkerUrl(mapWorkerUrl);

export const COLORS = {
  ocean: '#cfe2e3',
  land: '#dcd8cf',
  border: '#ffffff',
  visited: '#0f766e',
  wish: '#f2a93b',
  selected: '#13343b',
  pin: '#0b4f4a',
  pinWish: '#b45309',
};

const OSM_MINZOOM = 5; // teselas OSM solo a nivel de ciudad

const EMPTY: FeatureCollection = { type: 'FeatureCollection', features: [] };

function fillExpression(visited: string[], wish: string[]): ExpressionSpecification {
  const v = visited.length ? visited : ['__ninguno__'];
  const w = wish.filter((x) => !visited.includes(x));
  return ['match', ['get', 'iso'], v, COLORS.visited, w.length ? w : ['__ninguno2__'], COLORS.wish, COLORS.land];
}

export function WorldMap() {
  const el = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MLMap | null>(null);
  const [ready, setReady] = useState(false);
  const countries = useCountries();
  const { trips, places, wishlist, stats, settings } = useData();
  const { selectedIso, selectCountry, flyRequest } = useUI();
  const online = useOnline();
  // Replay: null = mapa normal; visited = países alcanzados en la animación
  const [replay, setReplay] = useState<{ visited: string[] } | null>(null);
  const replayingRef = useRef(false);
  replayingRef.current = !!replay;
  const replayOn = replay !== null;
  // La ruta se calcula al empezar el replay (y no cambia mientras dura)
  const plan = useMemo(() => (replayOn ? buildReplay(trips, places, settings.baseCity) : null), [replayOn]); // eslint-disable-line react-hooks/exhaustive-deps
  const canReplay = useMemo(() => places.some((p) => p.tripId || p.date), [places]);

  // Crear el mapa una vez que hay polígonos
  useEffect(() => {
    if (!countries || !el.current || mapRef.current) return;
    const style: StyleSpecification = {
      version: 8,
      sources: {
        countries: { type: 'geojson', data: countries.fc, attribution: 'Natural Earth' },
        osm: {
          type: 'raster',
          tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],
          tileSize: 256,
          maxzoom: 19,
          attribution: '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">colaboradores de OpenStreetMap</a>',
        },
        pins: { type: 'geojson', data: EMPTY },
        replay: { type: 'geojson', data: EMPTY },
        'replay-head': { type: 'geojson', data: EMPTY },
      },
      layers: [
        { id: 'ocean', type: 'background', paint: { 'background-color': COLORS.ocean } },
        { id: 'osm', type: 'raster', source: 'osm', minzoom: OSM_MINZOOM, layout: { visibility: 'none' } },
        {
          id: 'country-fill',
          type: 'fill',
          source: 'countries',
          paint: { 'fill-color': COLORS.land, 'fill-opacity': 1 },
        },
        {
          id: 'country-line',
          type: 'line',
          source: 'countries',
          paint: { 'line-color': COLORS.border, 'line-width': ['interpolate', ['linear'], ['zoom'], 1, 0.4, 6, 1.2] },
        },
        {
          id: 'country-selected',
          type: 'line',
          source: 'countries',
          filter: ['==', ['get', 'iso'], ''],
          paint: { 'line-color': COLORS.selected, 'line-width': 2.2 },
        },
        {
          id: 'replay-line',
          type: 'line',
          source: 'replay',
          layout: { 'line-cap': 'round', 'line-join': 'round' },
          paint: {
            'line-color': ['case', ['get', 'current'], COLORS.pinWish, COLORS.selected],
            'line-width': ['case', ['get', 'current'], 3, 2],
            'line-opacity': ['case', ['get', 'home'], 0.35, 0.9],
          },
        },
        {
          id: 'pins',
          type: 'circle',
          source: 'pins',
          paint: {
            'circle-radius': ['interpolate', ['linear'], ['zoom'], 1, ['match', ['get', 'kind'], 'base', 4, 3], 6, ['match', ['get', 'kind'], 'base', 8, 6]],
            // visitada: blanco con borde oscuro · deseo: blanco con borde naranja · base: oscuro con borde blanco
            'circle-color': ['match', ['get', 'kind'], 'base', COLORS.selected, '#ffffff'],
            'circle-stroke-color': ['match', ['get', 'kind'], 'wish', COLORS.pinWish, 'base', '#ffffff', COLORS.pin],
            'circle-stroke-width': ['match', ['get', 'kind'], 'base', 2.5, 2],
          },
        },
        {
          id: 'replay-head',
          type: 'circle',
          source: 'replay-head',
          paint: { 'circle-radius': 6, 'circle-color': COLORS.pinWish, 'circle-stroke-color': '#ffffff', 'circle-stroke-width': 2 },
        },
      ],
    };

    const map = new MLMap({
      container: el.current,
      style,
      center: [settings.baseCity.lon, settings.baseCity.lat],
      zoom: window.innerWidth < 700 ? 2.6 : 3.2,
      minZoom: 0.8,
      maxZoom: 16,
      renderWorldCopies: false,
      dragRotate: false,
      pitchWithRotate: false,
      attributionControl: { compact: true },
    });
    map.touchZoomRotate.disableRotation();
    map.addControl(new NavigationControl({ showCompass: false }), 'top-right');
    mapRef.current = map;

    map.on('load', () => {
      setReady(true);
    });

    map.on('click', (e) => {
      if (replayingRef.current) return;
      const hit = map.queryRenderedFeatures(e.point, { layers: ['pins', 'country-fill'] });
      const iso = hit.find((f) => f.properties?.iso)?.properties?.iso as string | undefined;
      selectCountry(iso ?? null);
      // En móvil la hoja de detalles tapa la mitad de abajo: subimos el punto tocado.
      const h = map.getContainer().clientHeight;
      if (iso && window.innerWidth < 900 && e.point.y > h * 0.4) map.panBy([0, e.point.y - h * 0.22], { duration: 350 });
    });
    map.on('mouseenter', 'country-fill', () => (map.getCanvas().style.cursor = 'pointer'));
    map.on('mouseleave', 'country-fill', () => (map.getCanvas().style.cursor = ''));

    const ro = new ResizeObserver(() => map.resize());
    ro.observe(el.current);
    return () => {
      ro.disconnect();
      map.remove();
      mapRef.current = null;
      setReady(false);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [countries]);

  // Sincronizar colores, pines y selección con los datos
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    const sync = () => {
      // Durante el replay los países se colorean según los va alcanzando la animación
      const visited = replay ? replay.visited : [...stats.visitedIsos];
      const wish = replay ? [] : [...new Set(wishlist.map((w) => w.countryCode))];
      map.setPaintProperty('country-fill', 'fill-color', fillExpression(visited, wish));
      map.setFilter('country-selected', ['==', ['get', 'iso'], replay ? '' : (selectedIso ?? '')]);
      map.setLayoutProperty('pins', 'visibility', replay ? 'none' : 'visible');

      const feats: FeatureCollection<Point>['features'] = [];
      const seen = new Set<string>();
      for (const p of places) {
        const k = `${p.lat.toFixed(3)},${p.lon.toFixed(3)}`;
        if (seen.has(k) || p.approx) continue;
        seen.add(k);
        feats.push({ type: 'Feature', geometry: { type: 'Point', coordinates: [p.lon, p.lat] }, properties: { kind: 'visited', iso: p.countryCode, name: p.city } });
      }
      for (const w of wishlist) {
        if (w.kind !== 'city' || w.lat == null || w.lon == null) continue;
        feats.push({ type: 'Feature', geometry: { type: 'Point', coordinates: [w.lon, w.lat] }, properties: { kind: 'wish', iso: w.countryCode, name: w.name } });
      }
      const b = settings.baseCity;
      feats.push({ type: 'Feature', geometry: { type: 'Point', coordinates: [b.lon, b.lat] }, properties: { kind: 'base', iso: b.countryCode, name: b.name } });
      (map.getSource('pins') as GeoJSONSource | undefined)?.setData({ type: 'FeatureCollection', features: feats });
    };
    sync();
  }, [ready, stats.visitedIsos, wishlist, places, selectedIso, settings.baseCity, replay]);

  // Capa OSM: solo con internet, y el color de los países se aclara al acercarse.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    const apply = () => {
      map.setLayoutProperty('osm', 'visibility', online ? 'visible' : 'none');
      map.setPaintProperty(
        'country-fill',
        'fill-opacity',
        online ? ['interpolate', ['linear'], ['zoom'], OSM_MINZOOM - 0.5, 1, OSM_MINZOOM + 1, 0.35] : 1,
      );
    };
    apply();
  }, [online, ready]);

  // Centrar en un país elegido desde una lista
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !flyRequest || !countries) return;
    const e = countries.index.get(flyRequest.iso);
    if (!e) return;
    const mobile = window.innerWidth < 900;
    const padding = mobile ? { top: 40, left: 30, right: 30, bottom: window.innerHeight * 0.5 } : 60;
    if (e.bbox[2] - e.bbox[0] > 180) map.flyTo({ center: e.label, zoom: 2.2, padding });
    else map.fitBounds(e.bbox, { padding, maxZoom: 6, duration: 900 });
  }, [flyRequest, countries]);

  return (
    <>
      <div className="map" ref={el}>
        {!countries && <div className="map-loading">Cargando mapa…</div>}
      </div>
      {ready && canReplay && !replay && (
        <button
          type="button"
          className="btn small replay-btn"
          onClick={() => {
            selectCountry(null);
            setReplay({ visited: [] });
          }}
        >
          ▶ Replay
        </button>
      )}
      {replay && plan && mapRef.current && (
        <ReplayControl map={mapRef.current} plan={plan} onVisited={(v) => setReplay({ visited: v })} onExit={() => setReplay(null)} />
      )}
    </>
  );
}
