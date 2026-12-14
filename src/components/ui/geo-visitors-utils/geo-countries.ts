// Natural Earth public-domain 1:110m country boundaries.
// https://github.com/nvkelso/natural-earth-vector/blob/master/geojson/ne_110m_admin_0_countries.geojson
import countries from './countries.json';

function inside(lon: number, lat: number, ring: number[][]) {
  let hit = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i];
    const b = ring[j];
    if ((a[1] > lat) !== (b[1] > lat) && lon < (b[0] - a[0]) * (lat - a[1]) / (b[1] - a[1]) + a[0]) hit = !hit;
  }
  return hit;
}
export function countryAt(lat: number, lon: number): { name: string } | null {
  for (const country of countries) {
    const [west, south, east, north] = country.bounds;
    if (lon < west || lon > east || lat < south || lat > north) continue;
    if (inside(lon, lat, country.rings[0]) && !country.rings.slice(1).some(ring => inside(lon, lat, ring))) return country;
  }
  return null;
}
