import { AnalyticsWidgetBoard, type WidgetStream } from './analytics/AnalyticsWidgetBoard';
import { webWidgetSample } from '../lib/analytics-widget-model';
import { createContext, useContext, useMemo, useState, type ReactNode } from "react";
import {
  Monitor,
  Smartphone,
  Tablet,
} from "lucide-react";
import { PagePerformanceTable } from "./PagePerformanceTable";
import CellColumnTrend, { type TrendMetric } from "./ui/cell-column-trend";
import { AnalyticsInspector, type AnalyticsDetail } from "./AnalyticsInspector";
import "../pages/analytics-panels.css";
import "../styles/web-analytics-panels.css";

const num = (n: number) => new Intl.NumberFormat("en-US").format(n);
const percent = (n: number) => `${n.toFixed(1)}%`;
const END = Date.UTC(2026, 10, 21);
const DAY = 86400000;
const date = (time: number) =>
  new Date(time).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
const pageRows = [
  {
    path: "/",
    title: "Home",
    views: 8421,
    visitors: 5912,
    seconds: 151,
    bounce: 40.2,
  },
  {
    path: "/docs",
    title: "Documentation",
    views: 4982,
    visitors: 3621,
    seconds: 194,
    bounce: 37.9,
  },
  {
    path: "/tools/transaction-explorer",
    title: "Transaction explorer",
    views: 3129,
    visitors: 2304,
    seconds: 128,
    bounce: 44.7,
  },
  {
    path: "/integrations",
    title: "Integrations",
    views: 2671,
    visitors: 1982,
    seconds: 167,
    bounce: 41.1,
  },
  {
    path: "/analytics",
    title: "Analytics",
    views: 2405,
    visitors: 1741,
    seconds: 143,
    bounce: 38.8,
  },
  {
    path: "/pricing",
    title: "Pricing",
    views: 2018,
    visitors: 1498,
    seconds: 94,
    bounce: 45.6,
  },
  {
    path: "/blog",
    title: "Blog",
    views: 1792,
    visitors: 1402,
    seconds: 182,
    bounce: 42.4,
  },
  {
    path: "/about",
    title: "About",
    views: 1663,
    visitors: 1248,
    seconds: 108,
    bounce: 48.1,
  },
  {
    path: "/developers",
    title: "Developers",
    views: 1321,
    visitors: 1022,
    seconds: 213,
    bounce: 35.2,
  },
  {
    path: "/contact",
    title: "Contact",
    views: 930,
    visitors: 708,
    seconds: 77,
    bounce: 51.3,
  },
];
const duration = (s: number) => `${Math.floor(s / 60)}m ${s % 60}s`;
const InspectAnalytics = createContext<(detail: AnalyticsDetail) => void>(() => {});
function samplePoints(days: number, endTime = END, revision = 0) {
  const weights = Array.from(
    { length: days },
    (_, i) =>
      700 +
      (i / days) * 400 +
      Math.sin(i * 0.8) * 160 +
      Math.cos(i * 0.32) * 110,
  );
  const target = Math.round((29332 * days) / 30) + revision * 13;
  const total = weights.reduce((a, b) => a + b, 0);
  const points = weights.map((weight, i) => ({
    time: endTime - (days - 1 - i) * DAY,
    count: Math.round((weight / total) * target),
  }));
  points[points.length - 1].count +=
    target - points.reduce((a, b) => a + b.count, 0);
  return points;
}
function Panel({
  title,
  subtitle,
  action,
  children,
  className = "",
}: {
  title: string;
  subtitle?: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={`wa-panel ${className}`}>
      <header>
        <div>
          <h2>{title}</h2>
          {subtitle && <p>{subtitle}</p>}
        </div>
        {action}
      </header>
      {children}
    </section>
  );
}
function Metrics({ values }: { values: [string, string, string][] }) {
  return (
    <div className="wa-metrics">
      {values.map(([label, value, note]) => (
        <div key={label}>
          <span>{label}</span>
          <strong>{value}</strong>
          <small>{note}</small>
        </div>
      ))}
    </div>
  );
}
function RankedBars({
  rows,
  total,
  label = "Visits",
  dimension = "Source",
}: {
  rows: { name: string; value: number; detail?: string }[];
  total?: number;
  label?: string;
  dimension?: string;
}) {
  const sum = total ?? rows.reduce((a, b) => a + b.value, 0);
  const max = Math.max(1, ...rows.map((row) => row.value));
  const inspect = useContext(InspectAnalytics);
  return (
    <div className="wa-ranked-bars">
      <div className="wa-list-heading">
        <span>{dimension}</span>
        <span>{label} / share</span>
      </div>
      {rows.map((row, i) => (
        <button type="button" className="wa-ranked-row wa-ranked-button" key={row.name} aria-label={`Inspect ${row.name}`}
          onClick={() => inspect({ title: row.name, context: `${dimension} breakdown`, description: row.detail,
            values: [{ label, value: num(row.value) }, { label: 'Share of this breakdown', value: percent(sum ? row.value / sum * 100 : 0) }, { label: 'Rank', value: i + 1 }, { label: 'Breakdown total', value: num(sum) }] })}>
          <span className="wa-rank">{i + 1}</span>
          <div>
            <div className="wa-row-label">
              <span>{row.name}</span>
              <span>
                <strong>{num(row.value)}</strong>
                <small>{percent((row.value / sum) * 100)}</small>
              </span>
            </div>
            <div className="wa-bar-track">
              <span style={{ width: `${(row.value / max) * 100}%` }} />
            </div>
            {row.detail && <small>{row.detail}</small>}
          </div>
        </button>
      ))}
    </div>
  );
}

function TrafficPanel({ days, endTime, revision=0, widgetStream }: { days: number; endTime?: number; revision?:number; widgetStream?:WidgetStream }) {
  const bucketsPerDay = days === 1 ? 24 : days <= 7 ? 8 : days === 30 ? 2 : 1;
  const base = useMemo(() => samplePoints(days, endTime, revision).flatMap(point => {
    const weights = Array.from({ length: bucketsPerDay }, (_, i) => 1 + Math.sin(i * .9) * .25);
    const weight = weights.reduce((sum, value) => sum + value, 0);
    let allocated = 0;
    return weights.map((value, i) => {
      const count = i === bucketsPerDay - 1 ? point.count - allocated : Math.round(point.count * value / weight);
      allocated += count;
      return { time: point.time + i * DAY / bucketsPerDay, count };
    });
  }), [days, bucketsPerDay, endTime, revision]);

  const metrics = useMemo<TrendMetric[]>(() => {
    const visitorTotal = Math.round((21119 * days) / 30) + revision * 7;
    const viewTotal = base.reduce((sum, point) => sum + point.count, 0);
    const visitors = base.map(point => Math.round(point.count * visitorTotal / viewTotal));
    visitors[visitors.length - 1] +=
      visitorTotal - visitors.reduce((sum, value) => sum + value, 0);
    const rawSession = base.map((_, i) =>
      Math.round(166 + Math.sin(i * 0.58) * 24 + Math.cos(i * 0.23) * 11),
    );
    const rawBounce = base.map((_, i) =>
      Number(
        (42.3 + Math.sin(i * 0.46) * 5 + Math.cos(i * 0.19) * 2).toFixed(1),
      ),
    );
    const views = base.reduce((sum, point) => sum + point.count, 0);
    const weightedMean = (values: number[]) =>
      values.reduce((sum, value, i) => sum + value * base[i].count, 0) / views;
    const sessionOffset = weightedMean(rawSession) - 166;
    const bounceOffset = weightedMean(rawBounce) - 42.3;
    const session = rawSession.map(value => Math.round(value - sessionOffset));
    const bounce = rawBounce.map(value => Number((value - bounceOffset).toFixed(1)));
    return [
      {
        key: "visitors",
        label: "Visitors",
        values: visitors,
        summary: num(visitorTotal),
        delta: 14.2,
        format: (n) => num(Math.round(n)),
      },
      {
        key: "views",
        label: "Page views",
        values: base.map((point) => point.count),
        summary: num(views),
        delta: 18.7,
        format: (n) => num(Math.round(n)),
      },
      {
        key: "session",
        label: "Avg. session",
        values: session,
        summary: duration(Math.round(weightedMean(session))),
        delta: 12.5,
        format: (n) => duration(Math.round(n)),
      },
      {
        key: "bounce",
        label: "Bounce rate",
        values: bounce,
        summary: percent(weightedMean(bounce)),
        delta: -6.8,
        higherIsBetter: false,
        format: percent,
      },
    ];
  }, [base, days, revision]);
  const labels = base.map(point => bucketsPerDay > 1
    ? `${date(point.time)}, ${new Date(point.time).toISOString().slice(11, 16)} UTC`
    : date(point.time));
  const ticks = Array.from({ length: Math.min(7, days) }, (_, i) =>
    date(
      base[Math.round((i / Math.max(1, Math.min(7, days) - 1)) * (base.length - 1))].time,
    ),
  );
  return (
    <div className="wa-traffic">
      <CellColumnTrend
        metrics={metrics}
        labels={labels}
        ticks={ticks}
        title="Traffic overview"
        caption={`${bucketsPerDay === 24 ? "Hourly" : bucketsPerDay === 8 ? "3-hour" : bucketsPerDay === 2 ? "12-hour" : "Daily"} buckets / last ${days} days / UTC`}
        rows={days === 7 ? 16 : days === 90 ? 25 : 17}
        accent="#171a18"
        className="wa-traffic-trend"
      />
      <div className="wa-split wa-even">
        {widgetStream ? <AnalyticsWidgetBoard mode="web" widgets={['sources']} group="sources" toolbar={false} {...widgetStream} onRunningChange={widgetStream.setRunning} days={days}/> :         <Panel
          title="Traffic sources"
          subtitle="Where your page views come from"
        >
          <RankedBars
            label="Views"
            rows={webWidgetSample(revision, days).sources.map(row => ({name: row.name, value: row.count}))}
          />
        </Panel>}
        <Panel
          title="Top referrers"
          subtitle="External websites sending visitors"
        >
          <RankedBars
            dimension="Website"
            label="Visits"
            rows={[
              { name: "google.com", value: 5814 },
              { name: "stellar.org", value: 2196 },
              { name: "github.com", value: 1084 },
              { name: "x.com", value: 798 },
            ].map((row) => ({
              ...row,
              value: Math.round((row.value * days) / 30),
            }))}
          />
        </Panel>
      </div>
    </div>
  );
}

function PagesPanel({ days }: { days: number }) {
  const scale = (value: number) => Math.round(value * days / 30);
  const data = useMemo(() => pageRows.map(row => ({ ...row, views: Math.round(row.views * days / 30), visitors: Math.round(row.visitors * days / 30) })), [days]);
  return <>
    <Panel title="Page performance" className="page-performance-panel">
      <PagePerformanceTable data={data} />
    </Panel>
    <Metrics values={[
      ['Tracked pages', '10', 'Pages with recorded activity'],
      ['Total views', num(scale(29332)), `Across the last ${days} days`],
      ['Top page', 'Home', '28.7% of all page views'],
      ['Avg. time on page', '2m 35s', 'Across tracked pages'],
    ]} />
  </>;
}

function AudiencePanel({ days }: { days: number }) {
  const total = Math.round((21119 * days) / 30);
  const returning = Math.round(total * 0.286);
  return (
    <>

      <div className="wa-split wa-even">
        <Panel title="New and returning" subtitle="How often people come back">
          <div className="wa-audience-total">
            <strong>{num(total)}</strong>
            <span>unique visitors</span>
          </div>
          <div
            className="wa-audience-stack"
            role="img"
            aria-label="New visitors 71.4%, returning visitors 28.6%"
          >
            <span style={{ width: "71.4%" }} />
            <span style={{ width: "28.6%" }} />
          </div>
          <div className="wa-stack-labels">
            <div>
              <i />
              <span>New visitors</span>
              <strong>71.4%</strong>
            </div>
            <div>
              <i />
              <span>Returning visitors</span>
              <strong>28.6%</strong>
            </div>
          </div>
          <p className="wa-panel-note">
            Returning means the same privacy-preserving visitor identifier was
            observed on an earlier day.
          </p>
        </Panel>
        <Panel
          title="Visit frequency"
          subtitle="Sessions per visitor in this period"
        >
          <RankedBars
            dimension="Sessions"
            label="Visitors"
            rows={[
              { name: "1 session", value: Math.round(total * 0.714) },
              { name: "2 sessions", value: Math.round(total * 0.185) },
              { name: "3-5 sessions", value: Math.round(total * 0.078) },
              {
                name: "6+ sessions",
                value:
                  total -
                  Math.round(total * 0.714) -
                  Math.round(total * 0.185) -
                  Math.round(total * 0.078),
              },
            ]}
          />
        </Panel>
      </div>
      <Metrics
        values={[
          ["Visitors", num(total), `In the last ${days} days`],
          ["New visitors", num(total - returning), "71.4% of your audience"],
          ["Returning visitors", num(returning), "28.6% of your audience"],
          ["Sessions / visitor", "1.39", "Average repeat engagement"],
        ]}
      />

      <Panel
        title="Languages"
        subtitle="Browser language, without personal profiles"
      >
        <RankedBars
          dimension="Language"
          label="Visitors"
          rows={[
            ["English", 0.68],
            ["Portuguese", 0.12],
            ["French", 0.09],
            ["Spanish", 0.07],
            ["Other", 0.04],
          ].map(([name, share]) => ({
            name: String(name),
            value: Math.round(Number(share) * total),
          }))}
        />
      </Panel>
    </>
  );
}

const activityDays = Array.from({ length: 365 }, (_, i) => {
  const time = END - (364 - i) * DAY;
  const weekday = new Date(time).getUTCDay();
  const count =
    i % 19 === 0 || i % 31 === 0
      ? 0
      : Math.round(
          (530 + (Math.sin(i * 0.19) + 1) * 310 + (i / 365) * 230) *
            (weekday === 0 || weekday === 6 ? 0.55 : 1),
        );
  return { time, count };
});
function ActivityCalendar() {
  const [selected, setSelected] = useState<number | null>(null);
  const offset = new Date(activityDays[0].time).getUTCDay();
  const slots = Array.from(
    { length: Math.ceil((365 + offset) / 7) * 7 },
    (_, i) => activityDays[i - offset],
  );
  const total = activityDays.reduce((sum, day) => sum + day.count, 0);
  const peak = activityDays.reduce((a, b) => (a.count > b.count ? a : b));
  const active = activityDays.filter((day) => day.count > 0).length;
  const focused = selected === null ? null : activityDays[selected];
  const months = slots.flatMap((day, i) =>
    day && (new Date(day.time).getUTCDate() === 1 || i === offset)
      ? [
          {
            label: new Date(day.time).toLocaleDateString("en-US", {
              month: "short",
              timeZone: "UTC",
            }),
            column: Math.floor(i / 7) + 1,
          },
        ]
      : [],
  );
  return (
    <Panel
      title="Activity calendar"
      subtitle="A year of page views, one square per day"
      action={<span className="wa-period">Nov 2025 - Nov 2026</span>}
    >
      <div className="wa-calendar-summary">
        <strong>{num(total)}</strong>
        <span>page views in the last year</span>
      </div>
      <div className="wa-calendar">
        <div
          className="wa-calendar-months"
          style={{
            gridTemplateColumns: `repeat(${slots.length / 7}, minmax(0,1fr))`,
          }}
        >
          {months.map((month, i) => (
            <span key={i} style={{ gridColumn: month.column }}>
              {month.label}
            </span>
          ))}
        </div>
        <div className="wa-calendar-body">
          <div className="wa-weekdays">
            <span>Sun</span>
            <span>Mon</span>
            <span>Tue</span>
            <span>Wed</span>
            <span>Thu</span>
            <span>Fri</span>
            <span>Sat</span>
          </div>
          <div
            className="wa-calendar-grid"
            style={{
              gridTemplateColumns: `repeat(${slots.length / 7}, minmax(0,1fr))`,
            }}
            aria-label="Daily page views"
          >
            {slots.map((day, i) =>
              day ? (
                <button
                  key={day.time}
                  type="button"
                  tabIndex={
                    selected === null
                      ? i === offset
                        ? 0
                        : -1
                      : i - offset === selected
                        ? 0
                        : -1
                  }
                  aria-label={`${date(day.time)}, ${num(day.count)} page views`}
                  title={`${date(day.time)} / ${num(day.count)} page views`}
                  data-level={
                    day.count === 0
                      ? 0
                      : day.count < 600
                        ? 1
                        : day.count < 900
                          ? 2
                          : day.count < 1200
                            ? 3
                            : 4
                  }
                  onFocus={() => setSelected(i - offset)}
                  onPointerEnter={() => setSelected(i - offset)}
                  onClick={() => setSelected(i - offset)}
                  onKeyDown={(e) => {
                    const step = (
                      {
                        ArrowLeft: -7,
                        ArrowRight: 7,
                        ArrowUp: -1,
                        ArrowDown: 1,
                      } as Record<string, number>
                    )[e.key];
                    if (step === undefined) return;
                    e.preventDefault();
                    const next = Math.max(0, Math.min(364, i - offset + step));
                    (
                      e.currentTarget.parentElement?.children[
                        next + offset
                      ] as HTMLElement
                    )?.focus();
                  }}
                />
              ) : (
                <span key={`blank-${i}`} />
              ),
            )}
          </div>
        </div>
        <div className="wa-calendar-bottom">
          <span role="status">
            {focused
              ? `${date(focused.time)} / ${num(focused.count)} page views`
              : "Hover a day or use arrow keys to explore"}
          </span>
          <div className="wa-heat-legend">
            Less
            {[0, 1, 2, 3, 4].map((level) => (
              <i key={level} data-level={level} />
            ))}
            More
          </div>
        </div>
      </div>
      <div className="wa-calendar-stats">
        <div>
          <span>Total page views</span>
          <strong>{num(total)}</strong>
          <small>365 days</small>
        </div>
        <div>
          <span>Busiest day</span>
          <strong>{num(peak.count)}</strong>
          <small>{date(peak.time)}</small>
        </div>
        <div>
          <span>Active days</span>
          <strong>{active}</strong>
          <small>Days with at least one view</small>
        </div>
        <div>
          <span>Daily average</span>
          <strong>{num(Math.round(total / 365))}</strong>
          <small>Page views per day</small>
        </div>
      </div>
    </Panel>
  );
}
function BehaviourPanel() {
  return (
    <>
      <ActivityCalendar />
      <div className="wa-split wa-even">
        <Panel
          title="Scroll depth"
          subtitle="Share of page visits reaching each point"
        >
          <div className="wa-depth-bars">
            {[
              ["25%", 92],
              ["50%", 71],
              ["75%", 46],
              ["100%", 24],
            ].map(([label, value]) => (
              <div key={label}>
                <span>{label} of page</span>
                <div>
                  <span style={{ width: `${value}%` }} />
                </div>
                <strong>{value}%</strong>
              </div>
            ))}
          </div>
        </Panel>
        <Panel
          title="Tracked events"
          subtitle="Interactions collected by your website"
        >
          <RankedBars
            dimension="Event"
            label="Events"
            rows={[
              { name: "Documentation opened", value: 4982 },
              { name: "Explorer search", value: 2418 },
              { name: "Integration started", value: 726 },
              { name: "Report downloaded", value: 284 },
            ]}
          />
        </Panel>
      </div>
    </>
  );
}
function TechnologyPanel({ days, revision=0, widgetStream }: { days: number; revision?:number; widgetStream?:WidgetStream }) {
  const total = Math.round((21119 * days) / 30) + revision * 7;
  const inspect = useContext(InspectAnalytics);
  return (
    <>

      <div className="wa-split wa-even">
        <Panel title="Devices" subtitle="Where your audience browses">
          <div className="wa-device-chart">
            {[
              [Monitor, "Desktop", 0.69],
              [Smartphone, "Mobile", 0.26],
              [Tablet, "Tablet", 0.05],
            ].map(([Icon, name, share], i) => {
              const DeviceIcon = Icon as typeof Monitor;
              return (
                <button type="button" key={String(name)} aria-label={`Inspect ${String(name)} visitors`} onClick={() => inspect({ title: String(name), context: 'Device breakdown', values: [{ label: 'Visitors', value: num(Math.round(total * Number(share))) }, { label: 'Audience share', value: percent(Number(share) * 100) }, { label: 'Period', value: `${days} days` }] })}>
                  <DeviceIcon size={19} strokeWidth={1.5} />
                  <span>{String(name)}</span>
                  <div>
                    <span
                      style={{
                        width: `${Number(share) * 100}%`,
                        background: ["#111111", "#454545", "#777777"][i],
                      }}
                    />
                  </div>
                  <strong>{num(Math.round(total * Number(share)))}</strong>
                  <small>{Number(share) * 100}%</small>
                </button>
              );
            })}
          </div>
        </Panel>
        {widgetStream ? <AnalyticsWidgetBoard mode="web" widgets={['mix']} group="browsers" toolbar={false} {...widgetStream} onRunningChange={widgetStream.setRunning} days={days}/> :         <Panel title="Browsers" subtitle="Browser families by visitors">
          <RankedBars
            dimension="Browser"
            label="Visitors"
            rows={[
              ["Chrome", 0.62],
              ["Safari", 0.22],
              ["Firefox", 0.09],
              ["Edge", 0.07],
            ].map(([name, share]) => ({
              name: String(name),
              value: Math.round(Number(share) * total),
            }))}
          />
        </Panel>}
      </div>
      <Metrics
        values={[
          ["Device types", "3", "Desktop, mobile and tablet"],
          ["Most used browser", "Chrome", "62% of visitors"],
          ["Most used OS", "Windows", "43% of visitors"],
          ["Top viewport", "1920 x 1080", "24% of desktop sessions"],
        ]}
      />

      <div className="wa-split wa-even">
        <Panel
          title="Operating systems"
          subtitle="Platforms your site needs to support"
        >
          <RankedBars
            dimension="Operating system"
            label="Visitors"
            rows={[
              ["Windows", 0.43],
              ["macOS", 0.26],
              ["Android", 0.16],
              ["iOS", 0.1],
              ["Linux", 0.05],
            ].map(([name, share]) => ({
              name: String(name),
              value: Math.round(Number(share) * total),
            }))}
          />
        </Panel>
        <Panel
          title="Screen widths"
          subtitle="Viewport distribution across sessions"
        >
          <RankedBars
            dimension="Width"
            label="Sessions"
            rows={[
              { name: "1440 px and above", value: 10246 },
              { name: "1024-1439 px", value: 4326 },
              { name: "768-1023 px", value: 1056 },
              { name: "Below 768 px", value: 5491 },
            ].map((row) => ({
              ...row,
              value: Math.round((row.value * days) / 30),
            }))}
          />
        </Panel>
      </div>
    </>
  );
}
export function WebAnalyticsPanels({
  tab,
  days,
  endTime,
  revision = 0,
  widgetStream,
}: {
  tab: string;
  days: number;
  endTime?: number;
  revision?: number;
  widgetStream?: WidgetStream;
}) {
  const [detail, setDetail] = useState<AnalyticsDetail | null>(null);
  return (
    <InspectAnalytics.Provider value={setDetail}>
    <div className="wa-content">
      {tab === "Traffic" ? (
        <TrafficPanel days={days} endTime={endTime} revision={revision} widgetStream={widgetStream} />
      ) : tab === "Pages" ? (
        <PagesPanel days={days} />
      ) : tab === "Audience" ? (
        <AudiencePanel days={days} />
      ) : tab === "Behaviour" ? (
        <BehaviourPanel />
      ) : tab === "Technology" ? (
        <TechnologyPanel days={days} revision={revision} widgetStream={widgetStream} />
      ) : null}
      <p className="wa-sample-note">Sample data - design workspace</p>
      <AnalyticsInspector detail={detail} onClose={() => setDetail(null)} />
    </div>
    </InspectAnalytics.Provider>
  );
}

export function webAnalyticsExport(tab: string, days: number, endTime = END, revision = 0): (string | number)[][] {
  if (tab === 'Traffic') return [['Date (UTC)', 'Page views'], ...samplePoints(days, endTime, revision).map(point => [new Date(point.time).toISOString().slice(0, 10), point.count])];
  if (tab === 'Pages') return [['Page', 'Path', 'Views', 'Visitors', 'Avg. time (seconds)', 'Bounce rate (%)'], ...pageRows.map(row => [row.title, row.path, Math.round(row.views * days / 30), Math.round(row.visitors * days / 30), row.seconds, row.bounce])];
  if (tab === 'Behaviour') return [['Date (UTC)', 'Page views'], ...activityDays.map(day => [new Date(day.time).toISOString().slice(0, 10), day.count])];
  const total = Math.round(21119 * days / 30);
  const rows = tab === 'Audience' ? [['New visitors', .714], ['Returning visitors', .286]] : [['Desktop', .69], ['Mobile', .26], ['Tablet', .05]];
  return [['Segment', 'Visitors', 'Share (%)'], ...rows.map(([name, share]) => [String(name), Math.round(total * Number(share)), Number(share) * 100])];
}
