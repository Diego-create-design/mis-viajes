import { feature } from 'topojson-client';
import type { Topology, GeometryCollection } from 'topojson-specification';
import type { Feature, FeatureCollection, MultiPolygon, Polygon, Position } from 'geojson';
import { registerCountryName } from '../lib/util';

export interface CountryProps {
  iso: string;
  name: string; // español (Natural Earth NAME_ES)
  en: string;
  cont: string;
  lx: number;
  ly: number;
}

export type CountryFeature = Feature<Polygon | MultiPolygon, CountryProps>;

export interface CountryIndexEntry {
  iso: string;
  name: string;
  cont: string;
  label: [number, number];
  bbox: [number, number, number, number];
  features: CountryFeature[];
}

/** 193 miembros de la ONU + Vaticano + Palestina = 195 (denominador del % del mundo). */
export const WORLD_195 = new Set(
  (
    'AF AL DZ AD AO AG AR AM AU AT AZ BS BH BD BB BY BE BZ BJ BT BO BA BW BR BN BG BF BI CV KH CM CA CF TD CL CN CO KM CG CD ' +
    'CR CI HR CU CY CZ DK DJ DM DO EC EG SV GQ ER EE SZ ET FJ FI FR GA GM GE DE GH GR GD GT GN GW GY HT HN HU IS IN ID IR IQ ' +
    'IE IL IT JM JP JO KZ KE KI KP KR KW KG LA LV LB LS LR LY LI LT LU MG MW MY MV ML MT MH MR MU MX FM MD MC MN ME MA MZ MM ' +
    'NA NR NP NL NZ NI NE NG MK NO OM PK PW PA PG PY PE PH PL PT QA RO RU RW KN LC VC WS SM ST SA SN RS SC SL SG SK SI SB SO ' +
    'ZA SS ES LK SD SR SE CH SY TJ TZ TH TL TG TO TT TN TR TM TV UG UA AE GB US UY UZ VU VE VN YE ZM ZW VA PS'
  ).split(' '),
);

let loaded: Promise<{ fc: FeatureCollection<Polygon | MultiPolygon, CountryProps>; index: Map<string, CountryIndexEntry> }> | null =
  null;

export function loadCountries() {
  loaded ??= (async () => {
    const res = await fetch(`${import.meta.env.BASE_URL}data/countries.topo.json`);
    if (!res.ok) throw new Error('No se pudo cargar el mapa de países');
    const topo = (await res.json()) as Topology<{ countries: GeometryCollection<CountryProps> }>;
    const fc = feature(topo, topo.objects.countries) as unknown as FeatureCollection<Polygon | MultiPolygon, CountryProps>;
    const index = new Map<string, CountryIndexEntry>();
    fc.features.forEach((f, i) => {
      f.id = i;
      const p = f.properties;
      const bb = bboxOf(f.geometry);
      const e = index.get(p.iso);
      if (e) {
        e.features.push(f);
        e.bbox = [Math.min(e.bbox[0], bb[0]), Math.min(e.bbox[1], bb[1]), Math.max(e.bbox[2], bb[2]), Math.max(e.bbox[3], bb[3])];
      } else {
        index.set(p.iso, { iso: p.iso, name: p.name, cont: p.cont, label: [p.lx, p.ly], bbox: bb, features: [f] });
        registerCountryName(p.iso, p.name);
      }
    });
    return { fc, index };
  })();
  return loaded;
}

function bboxOf(g: Polygon | MultiPolygon): [number, number, number, number] {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  const polys = g.type === 'Polygon' ? [g.coordinates] : g.coordinates;
  for (const poly of polys)
    for (const [x, y] of poly[0]) {
      if (x < x0) x0 = x;
      if (y < y0) y0 = y;
      if (x > x1) x1 = x;
      if (y > y1) y1 = y;
    }
  return [x0, y0, x1, y1];
}

function inRing(x: number, y: number, ring: Position[]) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

function inGeometry(x: number, y: number, g: Polygon | MultiPolygon) {
  const polys = g.type === 'Polygon' ? [g.coordinates] : g.coordinates;
  return polys.some((poly) => inRing(x, y, poly[0]) && !poly.slice(1).some((h) => inRing(x, y, h)));
}

/** País (ISO) que contiene un punto, o null si cae en el mar. Sin internet. */
export async function countryAt(lon: number, lat: number): Promise<string | null> {
  const { index } = await loadCountries();
  for (const e of index.values()) {
    const [x0, y0, x1, y1] = e.bbox;
    if (lon < x0 || lon > x1 || lat < y0 || lat > y1) continue;
    if (e.features.some((f) => inGeometry(lon, lat, f.geometry))) return e.iso;
  }
  return null;
}
