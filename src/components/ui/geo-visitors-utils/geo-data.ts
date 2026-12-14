import { useState } from 'react';
import { useInterval } from './motion';

export const DEMO_CITIES = [
  { name: 'Lagos', country: 'Nigeria', lat: 6.52, lon: 3.38, weight: 2.3 },
  { name: 'Nairobi', country: 'Kenya', lat: -1.29, lon: 36.82, weight: 1.5 },
  { name: 'Accra', country: 'Ghana', lat: 5.6, lon: -.19, weight: 1.3 },
  { name: 'London', country: 'United Kingdom', lat: 51.5, lon: -.12, weight: 1.8 },
  { name: 'New York', country: 'United States', lat: 40.71, lon: -74.01, weight: 1.7 },
  { name: 'San Francisco', country: 'United States', lat: 37.77, lon: -122.42, weight: 1 },
  { name: 'São Paulo', country: 'Brazil', lat: -23.55, lon: -46.63, weight: 1.3 },
  { name: 'Singapore', country: 'Singapore', lat: 1.35, lon: 103.82, weight: 1.5 },
  { name: 'Mumbai', country: 'India', lat: 19.08, lon: 72.88, weight: 1.2 },
  { name: 'Tokyo', country: 'Japan', lat: 35.68, lon: 139.69, weight: 1 },
  { name: 'Cape Town', country: 'South Africa', lat: -33.93, lon: 18.42, weight: .8 },
  { name: 'Sydney', country: 'Australia', lat: -33.87, lon: 151.21, weight: .8 },
] as const;

export function createRandom(seed: string | number) {
  let state = typeof seed === 'number' ? seed : Array.from(seed).reduce((value, char) => Math.imul(value, 31) + char.charCodeAt(0), 0);
  return () => { state |= 0; state = state + 0x6D2B79F5 | 0; let t = Math.imul(state ^ state >>> 15, 1 | state); t ^= t + Math.imul(t ^ t >>> 7, 61 | t); return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
export function pickWeighted<T>(random: () => number, items: readonly T[], weight: (item: T) => number): T {
  let remaining = random() * items.reduce((sum, item) => sum + weight(item), 0);
  for (const item of items) { remaining -= weight(item); if (remaining <= 0) return item; }
  return items[items.length - 1];
}
export function scatterAround(random: () => number, place: { lat: number; lon: number }, radius: number, _land = true) {
  const angle = random() * Math.PI * 2;
  const distance = Math.sqrt(random()) * radius / 111;
  return { lat: place.lat + Math.sin(angle) * distance, lon: place.lon + Math.cos(angle) * distance / Math.max(.2, Math.cos(place.lat * Math.PI / 180)) };
}
export const formatNumber = (value: number) => new Intl.NumberFormat('en-US').format(value);
export function formatAgo(time: number, now: number) {
  const seconds = Math.max(0, Math.floor((now - time) / 1000));
  if (seconds < 5) return 'just now';
  if (seconds < 60) return `${seconds}s`;
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m`;
  return `${Math.floor(seconds / 3600)}h`;
}
export function formatLatLon(point: { lat: number; lon: number }, _mode = 'decimal', digits = 1) { return `${point.lat.toFixed(digits)}°, ${point.lon.toFixed(digits)}°`; }
export function useNow(delay: number, enabled: boolean) {
  const [now, setNow] = useState<number | null>(null);
  useInterval(() => setNow(Date.now()), delay, enabled);
  return now;
}
