import type { DateRange } from './ui/glass-date-picker';
import type { MetricChartPoint } from './MetricMiniChart';

const hour = 3600000;
const day = hour * 24;
export type PreviewObservation = { at: number; value: number };

export function rollingPreviewRange(days: number, end = new Date()): DateRange {
  return { from: new Date(end.getTime() - days * day + 1), to: end };
}

/** Explicit sample observations, with exact period totals and a comparison period. */
export function makeOverviewPreview(profile: number[], total: number, change: number, anchor: Date, bursty = false): PreviewObservation[] {
  const end = new Date(anchor); end.setUTCMinutes(0, 0, 0);
  const hoursPerPeriod = 30 * 24;
  const distribute = (target: number, offset: number) => {
    const weights = Array.from({ length: hoursPerPeriod }, (_, index) => {
      const at = new Date(end.getTime() - (hoursPerPeriod - index - 1 + offset) * hour);
      return profile[Math.floor(index / 24) % profile.length] * (.4 + Math.sin((at.getUTCHours() + 20) / 24 * Math.PI) ** 2);
    });
    const sum = weights.reduce((a, b) => a + b, 0);
    const values = weights.map(weight => Math.floor(target * weight / sum));
    let remainder = target - values.reduce((a, b) => a + b, 0);
    for (let i = 0; remainder > 0; i++, remainder--) values[i % values.length]++;
    if (bursty) {
      // Uneven API bursts within each day, preserving its count and period totals.
      for (let start = 0; start < values.length; start += 24) {
        const count = values.slice(start, start + 24).reduce((a, b) => a + b, 0);
        const burstWeights = Array.from({ length: 24 }, (_, i) => {
          let seed = Math.imul(start + i + offset + 137, 0x45d9f3b);
          seed = Math.imul(seed ^ seed >>> 16, 0x45d9f3b);
          const fraction = ((seed ^ seed >>> 16) >>> 0) / 4294967296;
          return .06 + fraction ** 5 * 7;
        });
        const weightSum = burstWeights.reduce((a, b) => a + b, 0);
        const hourly = burstWeights.map(weight => Math.floor(count * weight / weightSum));
        const missing = count - hourly.reduce((a, b) => a + b, 0);
        for (let i = 0; i < missing; i++) hourly[i % 24]++;
        values.splice(start, 24, ...hourly);
      }
    }
    return values.map((value, index) => ({ at: end.getTime() - (hoursPerPeriod - index - 1 + offset) * hour, value }));
  };
  return [...distribute(Math.round(total / (1 + change / 100)), hoursPerPeriod), ...distribute(total, 0)];
}

export function previewForRange(observations: PreviewObservation[], range: DateRange) {
  const from = range.from.getTime(), to = range.to.getTime();
  const span = Math.max(hour, to - from + 1);
  const size = span <= day + 1 ? hour : day;
  const selected = observations.filter(point => point.at >= from && point.at <= to);
  const previous = observations.filter(point => point.at >= from - span && point.at < from);
  const total = selected.reduce((sum, point) => sum + point.value, 0);
  const prior = previous.reduce((sum, point) => sum + point.value, 0);
  const hasComparison = observations.length>0 && from - span >= observations[0].at - hour && prior > 0;
  const buckets = new Map<number, PreviewObservation[]>();
  selected.forEach(point => { const index = Math.floor((point.at - from) / size); buckets.set(index, [...(buckets.get(index) ?? []), point]); });
  const points: MetricChartPoint[] = [...buckets.values()].map(bucket => {
    const date = new Date(bucket[bucket.length - 1].at);
    const label = date.toLocaleString('en-US', { month: 'short', day: 'numeric', ...(size === hour ? { hour: '2-digit', minute: '2-digit', hour12: false } as const : {}), timeZone: 'UTC' });
    return { value: bucket.reduce((sum, point) => sum + point.value, 0), label: `${label} · UTC` };
  });
  return { total, hasData: selected.length > 0, change: hasComparison ? (total / prior - 1) * 100 : null, points, cadence: size === hour ? 'Hourly' : 'Daily' };
}
