import type { CountryFeature } from '../../geo/countries';
import { fmtNum } from '../../lib/util';

export type ShareTheme = 'claro' | 'oscuro';
export type ShareFrame = 'mios' | 'mundo';

export interface ShareData {
  title: string;
  countries: number;
  cities: number;
  worldPct: number;
  km: number;
  trips: number;
  continents: number;
  days: number;
  countryNames: string[]; // ordenados
  visited: Set<string>;
  points: [number, number][]; // [lon, lat] de las ciudades
  features: CountryFeature[];
  date: string; // texto del pie
}

const W = 1080;
const H = 1920;
const M = 60; // margen lateral
const FONT = "system-ui, -apple-system, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif";

const PALETTES = {
  claro: {
    bg: '#f4f1ea',
    ink: '#1d2a2e',
    ink2: '#55625f',
    accent: '#0f766e',
    ocean: '#cfe2e3',
    land: '#dcd8cf',
    border: '#ffffff',
    visited: '#0f766e',
    tile: '#ffffff',
    pinFill: '#ffffff',
    pinStroke: '#0b4f4a',
  },
  oscuro: {
    bg: '#0e2422',
    ink: '#f4f1ea',
    ink2: '#a9bdb9',
    accent: '#5fd0c2',
    ocean: '#163634',
    land: '#2f4d4a',
    border: '#163634',
    visited: '#3fb8a8',
    tile: 'rgba(255,255,255,0.07)',
    pinFill: '#ffffff',
    pinStroke: '#0e2422',
  },
};

// Mercator (como el mapa de la app)
const RAD = Math.PI / 180;
const mx = (lon: number) => lon * RAD;
const my = (lat: number) => Math.log(Math.tan(Math.PI / 4 + (Math.max(-85, Math.min(85, lat)) * RAD) / 2));

/**
 * Encuadre en lon/lat: el mundo habitado, o lo que has visitado (con margen).
 * Incluye el contorno entero de los países visitados, pero solo las partes cercanas
 * a tus ciudades (así la Guayana Francesa no arrastra el encuadre si solo fuiste a París).
 */
function frameBounds(frame: ShareFrame, d: ShareData): [number, number, number, number] {
  const points = d.points;
  if (frame === 'mundo' || !points.length) return [-170, -56, 190, 78];
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  const add = (x: number, y: number) => {
    x0 = Math.min(x0, x);
    y0 = Math.min(y0, y);
    x1 = Math.max(x1, x);
    y1 = Math.max(y1, y);
  };
  for (const [x, y] of points) add(x, y);
  for (const f of d.features) {
    if (!d.visited.has(f.properties.iso)) continue;
    const g = f.geometry;
    for (const poly of g.type === 'Polygon' ? [g.coordinates] : g.coordinates) {
      let a = Infinity, b = Infinity, c = -Infinity, e = -Infinity;
      for (const [x, y] of poly[0]) {
        a = Math.min(a, x);
        b = Math.min(b, y);
        c = Math.max(c, x);
        e = Math.max(e, y);
      }
      // Solo trozos de país pequeños (< 25°) y a menos de ~10° de alguna ciudad visitada
      if (c - a > 25 || e - b > 25) continue;
      const near = points.some(([x, y]) => x > a - 10 && x < c + 10 && y > b - 10 && y < e + 10);
      if (near) {
        add(a, b);
        add(c, e);
      }
    }
  }
  // Margen del 8 % y un mínimo de 16° para que una sola ciudad no salga a zoom de calle
  const padX = Math.max((x1 - x0) * 0.08, (16 - (x1 - x0)) / 2, 1);
  const padY = Math.max((y1 - y0) * 0.08, (10 - (y1 - y0)) / 2, 1);
  return [x0 - padX, Math.max(-80, y0 - padY), x1 + padX, Math.min(82, y1 + padY)];
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

function drawMap(
  ctx: CanvasRenderingContext2D,
  d: ShareData,
  frame: ShareFrame,
  pal: (typeof PALETTES)['claro'],
  box: { x: number; y: number; w: number; h: number },
) {
  const [lon0, lat0, lon1, lat1] = frameBounds(frame, d);
  let X0 = mx(lon0), X1 = mx(lon1), Y0 = my(lat0), Y1 = my(lat1);
  // Ajusta el encuadre a la proporción de la caja (sin deformar)
  const want = box.w / box.h;
  if ((X1 - X0) / (Y1 - Y0) > want) {
    const c = (Y0 + Y1) / 2, half = (X1 - X0) / want / 2;
    Y0 = c - half;
    Y1 = c + half;
  } else {
    const c = (X0 + X1) / 2, half = ((Y1 - Y0) * want) / 2;
    X0 = c - half;
    X1 = c + half;
  }
  const k = box.w / (X1 - X0);
  // Tamaño de los puntos según la zona que abarca el mapa (en grados de longitud)
  const spanDeg = (X1 - X0) / RAD;
  const r = spanDeg > 120 ? 5 : spanDeg > 50 ? 7 : 10;
  // Si el encuadre pasa del antimeridiano, dibuja también una copia desplazada 360°
  const shifts = [0];
  if (X1 > Math.PI) shifts.push(2 * Math.PI);
  if (X0 < -Math.PI) shifts.push(-2 * Math.PI);
  const px = (lon: number, s: number) => box.x + (mx(lon) + s - X0) * k;
  const py = (lat: number) => box.y + (Y1 - my(lat)) * k;

  ctx.save();
  roundRect(ctx, box.x, box.y, box.w, box.h, 36);
  ctx.fillStyle = pal.ocean;
  ctx.fill();
  ctx.clip();

  ctx.lineJoin = 'round';
  ctx.strokeStyle = pal.border;
  ctx.lineWidth = spanDeg > 120 ? 1 : 1.6;
  for (const visitedPass of [false, true]) {
    for (const f of d.features) {
      const isVisited = d.visited.has(f.properties.iso);
      if (isVisited !== visitedPass) continue;
      const g = f.geometry;
      const polys = g.type === 'Polygon' ? [g.coordinates] : g.coordinates;
      for (const s of shifts) {
        ctx.beginPath();
        for (const poly of polys)
          for (const ring of poly) {
            ring.forEach(([lon, lat], i) => (i ? ctx.lineTo(px(lon, s), py(lat)) : ctx.moveTo(px(lon, s), py(lat))));
            ctx.closePath();
          }
        ctx.fillStyle = isVisited ? pal.visited : pal.land;
        ctx.fill('evenodd');
        ctx.stroke();
      }
    }
  }

  // Ciudades
  ctx.lineWidth = r < 7 ? 2.5 : 4;
  for (const [lon, lat] of d.points)
    for (const s of shifts) {
      ctx.beginPath();
      ctx.arc(px(lon, s), py(lat), r, 0, Math.PI * 2);
      ctx.fillStyle = pal.pinFill;
      ctx.fill();
      ctx.strokeStyle = pal.pinStroke;
      ctx.stroke();
    }
  ctx.restore();
}

/** Parte un texto en líneas de ancho máximo; si no cabe, termina con "y N más". */
function wrapNames(ctx: CanvasRenderingContext2D, names: string[], maxW: number, maxLines: number): string[] {
  const lines: string[] = [];
  let cur = '';
  for (let i = 0; i < names.length; i++) {
    const next = cur ? `${cur} · ${names[i]}` : names[i];
    if (ctx.measureText(next).width <= maxW) {
      cur = next;
      continue;
    }
    lines.push(cur);
    cur = names[i];
    if (lines.length === maxLines) {
      // Recorta la última línea para que quepa el "y N más"
      const rest = () => `y ${names.length - i} más`;
      let last = lines.pop()!;
      const parts = last.split(' · ');
      while (parts.length > 1 && ctx.measureText(`${parts.join(' · ')} · ${rest()}`).width > maxW) {
        parts.pop();
        i--;
      }
      last = `${parts.join(' · ')} · ${rest()}`;
      lines.push(last);
      return lines;
    }
  }
  if (cur) lines.push(cur);
  return lines;
}

export async function renderShare(d: ShareData, frame: ShareFrame, theme: ShareTheme): Promise<HTMLCanvasElement> {
  const pal = PALETTES[theme];
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = pal.bg;
  ctx.fillRect(0, 0, W, H);
  ctx.textBaseline = 'alphabetic';

  // Cabecera
  ctx.fillStyle = pal.ink2;
  ctx.font = `600 34px ${FONT}`;
  ctx.letterSpacing = '6px';
  ctx.fillText(d.title.toUpperCase(), M, 150);
  ctx.letterSpacing = '0px';

  ctx.font = `800 170px ${FONT}`;
  ctx.fillStyle = pal.accent;
  const num = String(d.countries);
  ctx.fillText(num, M - 6, 320);
  const nw = ctx.measureText(num).width;
  ctx.font = `700 76px ${FONT}`;
  ctx.fillStyle = pal.ink;
  ctx.fillText(d.countries === 1 ? 'país' : 'países', M + nw + 18, 320);

  ctx.font = `500 40px ${FONT}`;
  ctx.fillStyle = pal.ink2;
  ctx.fillText(`${fmtNum(d.cities)} ${d.cities === 1 ? 'ciudad' : 'ciudades'} · ${fmtNum(d.worldPct, 1)} % del mundo`, M, 385);

  // Países (se miden antes para saber cuánto sitio queda para el mapa)
  ctx.font = `500 32px ${FONT}`;
  const lines = wrapNames(ctx, d.countryNames, W - 2 * M, 3);
  const gap = 24;
  const th = 150;
  const below = 40 + 2 * th + gap + 62 + (lines.length - 1) * 46 + 150; // cifras + países + pie

  // Mapa
  const map = { x: M, y: 440, w: W - 2 * M, h: H - 440 - below };
  drawMap(ctx, d, frame, pal, map);

  // Cifras (2 × 2)
  const tiles: [string, string][] = [
    [`${fmtNum(Math.round(d.km))}`, 'km recorridos'],
    [String(d.trips), d.trips === 1 ? 'viaje' : 'viajes'],
    [String(d.continents), d.continents === 1 ? 'continente' : 'continentes'],
    [fmtNum(d.days), d.days === 1 ? 'día viajando' : 'días viajando'],
  ];
  const tw = (W - 2 * M - gap) / 2;
  const ty = map.y + map.h + 40;
  tiles.forEach(([v, label], i) => {
    const x = M + (i % 2) * (tw + gap);
    const y = ty + Math.floor(i / 2) * (th + gap);
    roundRect(ctx, x, y, tw, th, 28);
    ctx.fillStyle = pal.tile;
    ctx.fill();
    ctx.font = `800 64px ${FONT}`;
    ctx.fillStyle = pal.ink;
    ctx.fillText(v, x + 32, y + 80);
    ctx.font = `500 30px ${FONT}`;
    ctx.fillStyle = pal.ink2;
    ctx.fillText(label, x + 32, y + 124);
  });

  // Países
  ctx.font = `500 32px ${FONT}`;
  ctx.fillStyle = pal.ink;
  const ny = ty + 2 * th + gap + 62;
  lines.forEach((l, i) => ctx.fillText(l, M, ny + i * 46));

  // Pie
  ctx.font = `600 28px ${FONT}`;
  ctx.fillStyle = pal.accent;
  ctx.fillText('Mis viajes', M, H - 64);
  ctx.font = `500 28px ${FONT}`;
  ctx.fillStyle = pal.ink2;
  ctx.textAlign = 'right';
  ctx.fillText(d.date, W - M, H - 64);
  ctx.textAlign = 'left';

  return c;
}

export function canvasToBlob(c: HTMLCanvasElement): Promise<Blob> {
  return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('No se pudo crear la imagen'))), 'image/png'));
}
