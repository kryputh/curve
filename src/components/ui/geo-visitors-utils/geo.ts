import { geoEqualEarth, geoEquirectangular, geoPath, type GeoProjection } from 'd3-geo';
import { countryAt } from './geo-countries';
import { clamp, rgba, type Rgb } from './math';
import type { Palette } from './color';

export const MAP_LAT_RANGE = [-60, 85] as const;
export const GEO_TOKENS = { land: '--muted-foreground', accent: '--lumesec', shine: '--lumesec-shine', card: '--card', soft: '--lumesec-soft', glint: '--lumesec-glint' };
export interface GeoInk { land: Rgb; accent: Rgb; shine: Rgb; card: Rgb; soft: Rgb; glint: Rgb; dark: boolean }
export const geoInk = (palette: Palette): GeoInk => ({
  land: palette.land, accent: palette.accent, shine: palette.shine, card: palette.card,
  soft: palette.soft, glint: palette.glint, dark: palette.card[0] < 100,
});
export const easeInCubic = (value: number) => value ** 3;
export const wrapLongitude = (lon: number) => ((lon + 180) % 360 + 360) % 360 - 180;
export const createScreenPoint = () => ({ x: 0, y: 0 });
export const projectionAspect = (kind: string, _range: readonly [number, number]) => kind === 'equalEarth' ? 2.05 : 360 / 145;

export interface MapProjection {
  width: number;
  height: number;
  raw: GeoProjection;
  kind: string;
  project(lat: number, lon: number, result: { x: number; y: number }): void;
}
export function createProjection(kind: string, options: { width: number; height: number; latRange: readonly [number, number] }): MapProjection {
  const raw = kind === 'equalEarth' ? geoEqualEarth() : geoEquirectangular();
  if (kind === 'equalEarth') {
    raw.fitExtent([[2, 2], [Math.max(3, options.width - 2), Math.max(3, options.height - 2)]], { type: 'Sphere' });
  } else {
    const [south, north] = options.latRange;
    const radians = Math.PI / 180;
    const scale = Math.min((options.width - 4) / (2 * Math.PI), (options.height - 4) / ((north - south) * radians));
    raw.scale(scale).translate([options.width / 2, 2 + north * radians * scale]);
  }
  return {
    width: options.width, height: options.height, raw, kind,
    project(lat, lon, point) {
      const p = raw([lon, lat]);
      point.x = p?.[0] ?? 0;
      point.y = p?.[1] ?? 0;
    },
  };
}
export function projectionOutlineSvgPath(projection: MapProjection) {
  if (projection.kind === 'equalEarth') return geoPath(projection.raw)({ type: 'Sphere' }) ?? '';
  const southWest = projection.raw([-180, MAP_LAT_RANGE[0]]);
  const northEast = projection.raw([180, MAP_LAT_RANGE[1]]);
  if (!southWest || !northEast) return '';
  return `M${southWest[0]},${northEast[1]}H${northEast[0]}V${southWest[1]}H${southWest[0]}Z`;
}
type Query = (x: number, y: number, radius: number, visit: (index: number, distanceSquared: number) => void) => void;
export interface DotLattice { count: number; x: Float32Array; y: Float32Array; jitter: Float32Array; grid: { query: Query } }
export function mapLattice(projection: MapProjection, { pitch }: { pitch: number }): DotLattice {
  const xs: number[] = [];
  const ys: number[] = [];
  const jitter: number[] = [];
  const cells = new Map<string, number[]>();
  const cellSize = 16;
  for (let y = pitch; y < projection.height; y += pitch) {
    for (let x = pitch; x < projection.width; x += pitch) {
      const coords = projection.raw.invert?.([x, y]);
      if (!coords || coords[1] < MAP_LAT_RANGE[0] || coords[1] > MAP_LAT_RANGE[1]) continue;
      const check = projection.raw(coords);
      if (!check || Math.hypot(check[0] - x, check[1] - y) > 1 || !countryAt(coords[1], coords[0])) continue;
      const index = xs.length;
      xs.push(x); ys.push(y);
      const seed = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
      jitter.push(seed - Math.floor(seed));
      const key = `${Math.floor(x / cellSize)},${Math.floor(y / cellSize)}`;
      const group = cells.get(key) ?? [];
      group.push(index);
      cells.set(key, group);
    }
  }
  return {
    count: xs.length, x: new Float32Array(xs), y: new Float32Array(ys), jitter: new Float32Array(jitter),
    grid: {
      query(x, y, radius, visit) {
        for (let cy = Math.floor((y - radius) / cellSize); cy <= Math.floor((y + radius) / cellSize); cy++) {
          for (let cx = Math.floor((x - radius) / cellSize); cx <= Math.floor((x + radius) / cellSize); cx++) {
            for (const i of cells.get(`${cx},${cy}`) ?? []) {
              const d = (xs[i] - x) ** 2 + (ys[i] - y) ** 2;
              if (d <= radius * radius) visit(i, d);
            }
          }
        }
      },
    },
  };
}
export function nearestIndex(xs: Float32Array, ys: Float32Array, count: number, x: number, y: number, radius: number) {
  let nearest = -1;
  let distance = radius * radius;
  for (let i = 0; i < count; i++) {
    const d = (xs[i] - x) ** 2 + (ys[i] - y) ** 2;
    if (d < distance) { distance = d; nearest = i; }
  }
  return nearest;
}
export function ringFront(distance: number, radius: number, width: number, jitter: number, unevenness: number) {
  return Math.exp(-(((distance - radius - (jitter - .5) * unevenness) / width) ** 2));
}

export interface DotBatch {
  setRamp(ramp: readonly Rgb[]): void;
  add(x: number, y: number, size: number, tone: number, alpha: number): void;
  flush(context: CanvasRenderingContext2D): void;
}
export function createDotBatch(_capacity: number, initialRamp: readonly Rgb[], _options: { tones: number; levels: number }): DotBatch {
  let ramp = initialRamp;
  const dots: { x: number; y: number; size: number; tone: number; alpha: number }[] = [];
  return {
    setRamp(next) { ramp = next; },
    add(x, y, size, tone, alpha) { dots.push({ x, y, size, tone, alpha }); },
    flush(context) {
      for (const dot of dots) {
        const tone = clamp(dot.tone, 0, 1) * (ramp.length - 1);
        const a = ramp[Math.floor(tone)];
        const b = ramp[Math.min(ramp.length - 1, Math.floor(tone) + 1)];
        const t = tone % 1;
        const color = a.map((value, i) => Math.round(value + (b[i] - value) * t)) as unknown as Rgb;
        context.fillStyle = rgba(color, dot.alpha);
        context.fillRect(dot.x - dot.size / 2, dot.y - dot.size / 2, dot.size, dot.size);
      }
      dots.length = 0;
    },
  };
}
