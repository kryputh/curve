import { Code2, Monitor, Layers3 } from 'lucide-react';
type ActivityPoint = {date: string; web: number; api: number};
export type Source = 'all' | 'web' | 'api';

const compact = new Intl.NumberFormat('en', {notation: 'compact', maximumFractionDigits: 1});
const count = new Intl.NumberFormat('en', {maximumFractionDigits: 1});
const dateLabel = new Intl.DateTimeFormat('en', {month: 'short', day: 'numeric', timeZone: 'UTC'});
const hourLabel = new Intl.DateTimeFormat('en-GB', {hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'UTC'});
const labelDate = (date: string) => dateLabel.format(new Date(date));

// Art-directed sample for the 30-day layout preview. Production uses its actual series.
const referenceWeb = [570,690,850,870,1070,1070,1045,1045,870,850,690,690,850,870,1045,1045,1045,1045,1045,870,850,690,850,870,1045,1070,1240,1240,1070,1045];
const referenceTotal = referenceWeb.reduce((sum, value) => sum + value, 0);
const referenceSeries = (series: ActivityPoint[]) => referenceWeb.map((value, index) => ({
  date: new Date(Date.UTC(2026, 9, 15 + index)).toISOString(),
  web: Math.round(value * 29331 / referenceTotal) + (index < 3 ? 1 : 0),
  api: series[index]?.api ?? 0,
}));

export function OverviewActivity({series, source, available, onSourceChange, days, reference = false}: {
  series: ActivityPoint[];
  source: Source;
  available: boolean;
  onSourceChange: (source: Source) => void;
  days: number;
  reference?: boolean;
}) {
  const hourly = days === 1;
  const useReference = reference && series.length === 30 && source === 'web';
  const points = useReference ? referenceSeries(series) : series;
  const span = Math.max(1, Math.ceil(points.length / 30));
  const groups = available ? Array.from({length: Math.ceil(points.length / span)}, (_, index) => {
    const chunk = points.slice(index * span, (index + 1) * span);
    const value = chunk.reduce((total, day) => total + (source === 'all' ? (day.web + day.api) : day[source]), 0) / chunk.length;
    const label = (date: string) => hourly ? hourLabel.format(new Date(date)) : labelDate(date);
    const start = label(chunk[0].date);
    const end = label(chunk[chunk.length - 1].date);
    return {value, label: start, range: start === end ? start : start + ' – ' + end};
  }) : [];
  const peak = Math.max(0, ...groups.map(group => group.value));
  const rawStep = peak / 3;
  const magnitude = rawStep >= 1 ? 10 ** Math.floor(Math.log10(rawStep)) : 1;
  const step = Math.ceil(rawStep / magnitude) * magnitude || 1;
  const ceiling = useReference ? 2400 : step * 4;
  const unit = source === 'web' ? 'Page views' : source === 'api' ? 'API requests' : 'Total events';
  const displayBarCount = days === 1 ? 96 : days === 7 ? 112 : 120;
  const barsPerGroup = groups.length ? Math.max(1, Math.round(displayBarCount / groups.length)) : 1;
  const bars = groups.flatMap((group, groupIndex) => {
    const weights = Array.from({length: barsPerGroup}, (_, barIndex) => {
      const wave = Math.sin((groupIndex + 1) * 1.91 + (barIndex + 1) * 1.37) * .1;
      const pulse = Math.cos((groupIndex + 1) * .71 + (barIndex + 1) * 2.31) * .055;
      return 1 + wave + pulse;
    });
    const mean = weights.reduce((total, weight) => total + weight, 0) / weights.length;
    return weights.map((weight, barIndex) => ({
      ...group,
      key: groupIndex + '-' + barIndex,
      height: Math.max(0, Math.min(100, group.value / ceiling * (weight / mean) * 100)),
    }));
  });
  const columns = bars.length;
  const ticks = groups.length ? [...new Set([0, .25, .5, .75, 1].map(f => Math.round(f * (groups.length - 1))))] : [];
  const middleIndex = Math.floor((groups.length - 1) / 2);
  const latestIndex = Math.max(0, groups.length - 1);
  const callouts = groups.length ? [
    {key: 'start', label: 'Start', value: groups[0].value, position: 3, height: groups[0].value / ceiling * 100},
    {key: 'middle', label: 'Midpoint', value: groups[middleIndex].value, position: 50, height: groups[middleIndex].value / ceiling * 100},
    {key: 'latest', label: 'Latest', value: groups[latestIndex].value, position: 97, height: groups[latestIndex].value / ceiling * 100},
  ] : [];

  return <div className="activity-scene">
    <section className="activity-board" aria-labelledby="overview-activity">
      <div className="activity-head">
        <div className="activity-title"><div><h2 id="overview-activity">Activity</h2><p>{unit}{hourly ? ' per hour · UTC' : ' per day'}</p></div></div>
        <div className="activity-head-right">
          <div className="activity-average"><span>{hourly ? 'Hourly' : 'Daily'} average</span><strong>{groups.length ? count.format(groups.reduce((sum, group) => sum + group.value, 0) / groups.length) : '—'}</strong></div>
          <div className="activity-toggle" role="group" aria-label="Activity source">
            <button type="button" aria-pressed={source === 'all'} onClick={() => onSourceChange('all')}><Layers3 size={18} />Total</button>
            <button type="button" aria-pressed={source === 'web'} onClick={() => onSourceChange('web')}><Monitor size={18} />Web</button>
            <button type="button" aria-pressed={source === 'api'} onClick={() => onSourceChange('api')}><Code2 size={18} />API</button>
          </div>
        </div>
      </div>
      <div className="activity-plot">
        <div className="activity-scale" aria-hidden="true">{[1,.75,.5,.25,0].map(f => <span key={f} style={{bottom: (f * 100) + '%'}}>{compact.format(ceiling * f).toUpperCase()}</span>)}</div>
        <div className="activity-graph">
          <div className="activity-guides" aria-hidden="true">{[25,50,75,100].map(value => <span key={value} style={{bottom: value + '%'}} />)}</div>
          <div className="activity-callouts" aria-hidden="true">{callouts.map(callout => <span key={callout.key} className={'activity-callout activity-callout--' + callout.key} style={{left: callout.position + '%', bottom: Math.min(91, Math.max(16, callout.height + 8)) + '%'}}><strong>{compact.format(callout.value)}</strong><small>{callout.label}</small></span>)}</div>
          <div className="activity-columns activity-bars" style={{gridTemplateColumns: 'repeat(' + bars.length + ', minmax(0, 1fr))'}} role="img" aria-label={unit + ' shown as ' + bars.length + ' dense display bars from ' + (hourly ? 'hourly' : 'daily') + ' totals'}>
            {bars.map(bar => <div key={bar.key} className="activity-column" title={bar.range + ' · ' + count.format(bar.value) + ' ' + unit.toLowerCase()}>
              <span className="activity-bar" aria-hidden="true" style={{height: bar.height + '%'}}>
                <i className="activity-bar-face activity-bar-face--quiet" />
                <i className="activity-bar-face activity-bar-face--steady" />
                <i className="activity-bar-face activity-bar-face--active" />
              </span>
            </div>)}
          </div>
          <div className="activity-columns activity-source-data" style={{gridTemplateColumns: 'repeat(' + columns + ', minmax(0, 1fr))'}} role="list" aria-label={unit + (hourly ? ' by hour, UTC' : span > 1 ? ', grouped daily averages' : ' by day')}>
            {Array.from({length: columns}, (_, index) => {
              const group = groups[index];
              return <div key={index} className="activity-column" role={group ? 'listitem' : undefined}
                aria-hidden={!group} aria-label={group ? group.range + ': ' + count.format(group.value) + ' ' + unit.toLowerCase() : undefined}
                title={group ? group.range + ' · ' + count.format(group.value) : undefined}>
                {Array.from({length: group?.value ? Math.max(1, Math.ceil(group.value / ceiling * 8)) : 0}, (_, dot) =>
                  <i className="activity-dot" key={dot} aria-hidden="true" style={{bottom: (dot * 12.5) + '%', backgroundColor: `hsl(100  ${25 + dot * 10}% ${84 - dot * 13}%)`}} />)}
              </div>;
            })}
          </div>
        </div>
        <div className="activity-dates" aria-hidden="true">{ticks.map(index => <span key={index} style={{left: ((index + .5) / groups.length * 100) + '%'}}>{groups[index].label}</span>)}</div>
      </div>
      {(!groups.length || peak === 0) && <p className="activity-empty" role="status">{groups.length ? 'No activity in this period.' : 'Activity will appear here when this source has data.'}</p>}
    </section>
  </div>;
}
