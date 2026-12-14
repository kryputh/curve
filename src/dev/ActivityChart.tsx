import { useState } from 'react';
import type { Overview } from './DevelopmentApp';
import type { Source } from './ProjectSetup';

const date = (value: string) =>
  new Date(value).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
const count = (n: number | null) => (n == null ? 'Unavailable' : n.toLocaleString('en-US'));

export function TrafficChart({ series, mode }: { series: Overview['series']; mode: Source }) {
  const [cursor, move] = useState<number | null>(null);
  if (!series.length) return <p>No daily totals for the selected period.</p>;
  const index = Math.min(cursor ?? series.length - 1, series.length - 1);
  const point = series[index];
  const peak = Math.max(1, ...series.map((d) => d[mode] ?? 0));
  const interval = Math.max(1, Math.ceil((series.length - 1) / 5));
  const title = mode === 'web' ? 'Page views' : 'API requests';
  return (
    <div className="activity-plot">
      <div className="flow-line">
        <span>{title}</span>
        <strong>
          {date(point.date)} · {count(point[mode])}
        </strong>
      </div>
      <div
        className="plot-area"
        role="slider"
        aria-label={title + ' by day'}
        tabIndex={0}
        aria-valuemin={1}
        aria-valuemax={series.length}
        aria-valuenow={index + 1}
        aria-valuetext={date(point.date) + ' ' + count(point[mode])}
        onKeyDown={(e) => {
          const next = (
            {
              ArrowLeft: index - 1,
              ArrowDown: index - 1,
              ArrowRight: index + 1,
              ArrowUp: index + 1,
              Home: 0,
              End: series.length - 1,
            } as Record<string, number>
          )[e.key];
          if (next !== undefined) {
            e.preventDefault();
            move(Math.max(0, Math.min(series.length - 1, next)));
          }
        }}
        onPointerMove={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          move(
            Math.max(
              0,
              Math.min(series.length - 1, Math.floor(((e.clientX - rect.left) / rect.width) * series.length)),
            ),
          );
        }}
        onPointerLeave={() => move(null)}
      >
        {series.map((p, i) => (
          <div key={p.date} className={i === index ? 'on' : ''}>
            <i style={{ height: ((p[mode] ?? 0) / peak) * 100 + '%', minHeight: p[mode] > 0 ? 3 : 0 }} />
            {((i % interval === 0 && series.length - i > interval / 2) || i === series.length - 1) && (
              <span>{date(p.date)}</span>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
