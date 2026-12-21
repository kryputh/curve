import type {Metrics} from '../../connected/workspace';
import { useMemo, useState, type ReactNode } from "react";
import { motion, useReducedMotion } from "motion/react";
import { ArrowRight, GripVertical } from "lucide-react";
import {
  AnalyticsInspector,
  type AnalyticsDetail,
} from "../AnalyticsInspector";
import { useAnalyticsPreference } from "../useAnalyticsPreference";
import {
  API_WIDGETS,
  WEB_WIDGETS,
  apiWidgetSummary,
  moveWidget,
  requestSampleIntervals,
  webWidgetSample,
  widgetOrder,
  type MetricEndpoint,
  type WidgetId,
} from "../../lib/analytics-widget-model";
import "./analytics-widget-board.css";
import { MetricMiniChart } from '../MetricMiniChart';

const labels: Record<WidgetId, string> = {
  activity: "Visit activity",
  quality: "Collection checks",
  sources: "Traffic sources",
  mix: "Browser mix",
  health: "Service health",
  volume: "Request volume",
  failures: "Request errors",
  traces: "Recent requests",
  latency: "Highest p95",
};
const fmt = (value: number) => value.toLocaleString("en-US");
const colors = ["#2d64ff", "#5083ff", "#8cabff", "#111"];
export type WidgetStream = {
  tick: number;
  updatedAt: number;
  running: boolean;
  setRunning: (value: boolean) => void;
};
type Props = {
  widgets?: readonly WidgetId[];
  group?: string;
  toolbar?: boolean;
  mode: "web" | "api";
  tick: number;
  updatedAt: number;
  running: boolean;
  onRunningChange: (value: boolean) => void;
  days?: number;
  snapshot?: Metrics;
  endpoints?: MetricEndpoint[];
  onNavigate?: (tab: string) => void;
  onEndpoint?: (id: string) => void;
  onFilter?: (health: string) => void;
};
export function AnalyticsWidgetBoard({
  mode,
  widgets,
  group = "main",
  tick,
  days = 30,
  snapshot:traffic,
  endpoints = [],
  onNavigate,
  onEndpoint,
  onFilter,
}: Props) {
  const keys = widgets ?? (mode === "web" ? WEB_WIDGETS : API_WIDGETS);
  const scope = `${mode}-${group}`;
  const [savedOrder, setSavedOrder] = useAnalyticsPreference<string[]>(
    `${scope}-widgets-order-v1`,
    [...keys],
  );
  const [hidden, setHidden] = useAnalyticsPreference<string[]>(
    `${scope}-widgets-hidden-v1`,
    [],
  );
  const order = widgetOrder(savedOrder, keys) as WidgetId[];
  const hiddenIds = Array.isArray(hidden) ? hidden : [];
  const [dragging, setDragging] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const [detail, setDetail] = useState<AnalyticsDetail | null>(null);
  const [heatCell, setHeatCell] = useState<{
    day: number;
    slot: number;
    value: number;
  } | null>(null);
  const reducedMotion = useReducedMotion();
  const web=useMemo(()=>{
    const share=(items:unknown)=>{
      const rows=(items as {name:string;events:number}[]??[]);
      const total=rows.reduce((sum,row)=>sum+row.events,0);
      return rows.map(row=>({name:row.name,count:row.events,share:total?100*row.events/total:0}));
    };
    const series=traffic?.series??[];
    const visible=series.slice(-160);
    const columns=Math.max(1,Math.ceil(visible.length/5));
    const at=(day:number,slot:number)=>visible[day*columns+slot];
    const heatmap=Array.from({length:5},(_,day)=>Array.from({length:32},(_,slot)=>slot<columns?at(day,slot)?.web??null:null));
    const date=(day:number,slot=0)=>slot<columns?at(day,slot)?.date??'':'';
    const checks=[{name:'Web source',value:traffic?.sourceStatus.web==='connected'?100:0},{name:'API source',value:traffic?.sourceStatus.api==='connected'?100:0},{name:'Days with traffic',value:series.length?Math.round(100*(traffic?.metrics.activeDays??0)/series.length):0}];
    return {date,heatmap,checks,views:traffic?.metrics.pageviews??0,visitors:traffic?.metrics.visitors??0,sources:share(traffic?.web?.referrers),browsers:share(traffic?.web?.browsers)};
  },[traffic]);
  const api = useMemo(() => apiWidgetSummary(endpoints), [endpoints]);
  const traces = endpoints
    .filter((row) => row.lifecycle === "Active")
    .slice()
    .sort((a, b) => b.requests - a.requests);
  const recent=traces.slice().sort((a,b)=>String(('lastSeenAt' in b && b.lastSeenAt)||'').localeCompare(String(('lastSeenAt' in a && a.lastSeenAt)||''))).slice(0,9);
  const reset = () => {
    setSavedOrder([...keys]);
    setHidden([]);
    setAnnouncement("Default widget layout restored");
  };
  const move = (id: string, target: string) => {
    setSavedOrder(moveWidget(order, id, target));
    setAnnouncement(`${labels[id as WidgetId]} moved`);
  };
  const inspect = (
    title: string,
    values: { label: string; value: string | number }[],
    description?: string,
  ) =>
    setDetail({
      title,
      context: "Project measurements",
      description:
        description ??
        "Based on the selected project and reporting period.",
      values,
    });
  const link = (text: string, action: () => void) => (
    <button type="button" className="aw-cta" onClick={action}>
      {text}
      <ArrowRight size={12} />
    </button>
  );
  const contents = (id: WidgetId): ReactNode => {
    if (id === "activity")
      return (
        <>
          <div className="aw-value">
            {fmt(traffic?.series.at(-1)?.web??0)}
            <small>Page views · last day</small>
          </div>
          <div
            className="aw-heatmap" onMouseLeave={()=>setHeatCell(null)} onBlur={()=>setHeatCell(null)}
            aria-label="Daily activity, up to 160 days"
          >
            {web.heatmap.map((row, d) => (
              <div className="aw-heat-row" key={d}>
                <span>{web.date(d).slice(5)}</span>
                <div>
                  {row.map((value, s) => (
                    <button
                      type="button"
                      key={s}
                      disabled={value === null}
                      aria-label={web.date(d,s)+" · "+(value??"unavailable")+" page views"}
                      style={{
                        background:
                          value === null
                            ? "#f1f3f5"
                            : `hsl(${215+Math.min(28,value/3)} 91% ${Math.max(29,76-value*.59)}%)`,
                      }}
                      onMouseEnter={() =>
                        value !== null &&
                        setHeatCell({ day: d, slot: s, value })
                      }
                      onFocus={() =>
                        value !== null &&
                        setHeatCell({ day: d, slot: s, value })
                      }
                      onClick={() =>
                        value !== null &&
                        inspect("Activity interval", [
                          {
                            label: "Day",
                            value: web.date(d,s),
                          },
                          { label: "Page views", value },
                        ])
                      }
                    />
                  ))}
                </div>
              </div>
            ))}
          </div>
          <div className="aw-heat-hours">
            {heatCell?<strong>{web.date(heatCell.day,heatCell.slot)} · {heatCell.value} views</strong>:<span>Daily page views · UTC</span>}
          </div>
          {link("Explore traffic", () => onNavigate?.("Traffic"))}
        </>
      );
    if (id === "quality")
      return (
        <>
          <div className="aw-value">
            {(
              web.checks.reduce((sum, row) => sum + row.value, 0) /
              web.checks.length
            ).toFixed(1)}
            <span>%</span>
          </div>
          <dl className="aw-checks">
            {web.checks.map((row) => (
              <div key={row.name}>
                <dt>
                  <i className="aw-dot" />
                  {row.name}
                </dt>
                <dd>{row.value}%</dd>
              </div>
            ))}
          </dl>
          {link("Review checks", () =>
            inspect(
              "Collection checks",
              web.checks.map((row) => ({
                label: row.name,
                value: `${row.value}%`,
              })),
              "The first two checks indicate whether each source has reported. Days with traffic shows activity across the period.",
            ),
          )}
        </>
      );
    if (id === "sources")
      return (
        <>
          <div className="aw-value">
            {fmt(web.views)}
            <small>page views</small>
          </div>
          <div className="aw-rankings">
            {web.sources.length ? web.sources.slice(0, 3).map((row, index) => (
              <button
                type="button"
                key={row.name}
                onClick={() =>
                  inspect(`${row.name} traffic`, [
                    { label: "Page views", value: fmt(row.count) },
                    { label: "Share", value: `${row.share.toFixed(1)}%` },
                  ])
                }
              >
                <span>{row.name}</span>
                <i>
                  <b
                    style={{
                      width: `${(row.count / web.sources[0].count) * 100}%`,
                      background: index === 0 ? "#2463ff" : "#111",
                    }}
                  />
                </i>
                <strong>{fmt(row.count)}</strong>
              </button>
            )) : (
              <p className="aw-empty-note">Traffic channels appear here once website tracking captures visits.</p>
            )}
          </div>
          {web.sources.length > 0 && link("Inspect all sources", () =>
            inspect(
              "Traffic sources",
              web.sources.map((row) => ({
                label: row.name,
                value: `${fmt(row.count)} views (${row.share.toFixed(1)}%)`,
              })),
            ),
          )}
        </>
      );
    if (id === "mix")
      return (
        <>
          <div className="aw-value">
            {fmt(web.visitors)}
            <small>visitors by browser</small>
          </div>
          <div className="aw-mix">
            {web.browsers.length ? web.browsers.map((row, index) => (
              <button
                type="button"
                key={row.name}
                onClick={() =>
                  inspect(`${row.name} usage`, [
                    { label: "Visitors", value: fmt(row.count) },
                    { label: "Share", value: `${row.share.toFixed(1)}%` },
                  ])
                }
              >
                <i style={{ background: colors[index] }} />
                <span>{row.name}</span>
                <strong>{Math.round(row.share)}%</strong>
              </button>
            )) : (
              <p className="aw-empty-note aw-empty-span">Browser share will appear here once website tracking captures visitor sessions.</p>
            )}
          </div>
          {web.browsers.length > 0 && (
            <div className="aw-stacked" aria-label="Browser share">
              {web.browsers.map((row, index) => (
                <span
                  key={row.name}
                  style={{ width: `${row.share}%`, background: colors[index] }}
                />
              ))}
            </div>
          )}
          {web.browsers.length > 0 && link("Inspect browsers", () =>
            inspect(
              "Browser mix",
              web.browsers.map((row) => ({
                label: row.name,
                value: `${fmt(row.count)} visitors (${row.share.toFixed(1)}%)`,
              })),
            ),
          )}
        </>
      );
    if (id === "latency") {
      const ranked = endpoints.filter(row=>row.lifecycle==='Active' && row.requests>0 && Number.isFinite(row.p95))
        .sort((a,b)=>b.p95-a.p95);
      const peak = ranked[0];
      return <>
        <div className="aw-value">{peak ? fmt(peak.p95)+' ms' : '0 ms'}<small>Response time by endpoint</small></div>
        {peak ? <div className="aw-latency">{ranked.slice(0,3).map(row=>
          <button type="button" key={row.id} onClick={()=>onEndpoint?.(row.id)}>
            <span>{row.name}</span><i><b style={{width:(row.p95/Math.max(1,peak.p95))*100+'%'}}/></i>
            <strong>{Number.isFinite(row.p95)?row.p95+" ms":"—"}</strong>
          </button>)}</div> : <small>No active traffic</small>}
        {peak && link("Compare latencies",()=>inspect("Endpoint latency",ranked.map(row=>({
          label:row.name,value:row.p95+' ms'
        })),"95th percentile response time per active endpoint, highest first."))}
      </>;
    }
    if (id === "health") {
      const activeEndpoints = endpoints.filter(row=>row.lifecycle==='Active');
      return (
        <>
          <div className="aw-value">
            {api.success === null ? "0%" : api.success.toFixed(2) + "%"}
            <small>Successful requests</small>
          </div>
          <p className="aw-state">
            <i className={`aw-dot ${api.attention ? "warn" : ""}`} />
            {api.attention
              ? `${api.attention} endpoints need attention`
              : activeEndpoints.length
                ? "No flagged endpoints"
                : "Awaiting endpoint telemetry"}
          </p>
          {activeEndpoints.length ? (
            <MetricMiniChart points={activeEndpoints.map(row=>({label:row.name,value:100-row.errorRate}))} variant="pills" label="Service health" unit="% success" color="#2563eb"/>
          ) : (
            <p className="aw-empty-note">Success rates across active endpoints appear here once API requests arrive.</p>
          )}
          {activeEndpoints.length > 0 && link("Review slow endpoints", () => onFilter?.("slow"))}
        </>
      );
    }
    if (id === "volume") {
      const bars=endpoints.map(row=>({label:row.name,value:row.requests}));

      return (
        <>
          <div className="aw-value">{fmt(api.requests)}<small>Requests · today UTC</small></div>
          {api.requests
            ? <MetricMiniChart points={bars} variant="histogram" label="Request volume" unit="requests" color="#187c4c"/>
            : <p className="aw-empty-note">Hourly and per-endpoint request distribution will populate as services send telemetry.</p>}
          {endpoints.length > 0 && link("Inspect volume", () =>
            inspect(
              "Request volume",
              endpoints.map((row) => ({
                label: row.name,
                value: fmt(row.requests),
              })),
            ),
          )}
        </>
      );
    }
    if (id === "failures")
      return (
        <>
          <div className="aw-value">
            {fmt(api.failures)}
            <small>
              {api.requests
                ? `${((api.failures / api.requests) * 100).toFixed(2)}% estimated errors`
                : "No requests in selection"}
            </small>
          </div>
          {api.errors.length ? (
            <div className="aw-error-list">
              {api.errors.slice(0, 3).map((row) => (
                <button
                  type="button"
                  key={row.id}
                  onClick={() => onEndpoint?.(row.id)}
                >
                  <i className="aw-dot error" />
                  <span>{row.name}</span>
                  <strong>{fmt(row.count)}</strong>
                </button>
              ))}
            </div>
          ) : (
            <p className="aw-empty-note">4xx and 5xx error counts per endpoint appear here when failed requests are detected.</p>
          )}
          {api.errors.length > 0 && link("Review errors", () => onFilter?.("errors"))}
        </>
      );
    return (
      <>
        <div className="aw-value">
          {fmt(recent.length)}
          <small>Recent endpoints · p95</small>
        </div>
        {recent.length ? (
          <div className="aw-traces">
            {recent.map((row, index) => (
              <button
                type="button"
                key={`${row.id}-${index}`}
                onClick={() => onEndpoint?.(row.id)}
              >
                <i
                  className={`aw-dot ${row.health === "errors" ? "error" : row.health === "slow" ? "warn" : ""}`}
                />
                <span>
                  <b>{row.name}</b>
                  <small>{row.service}</small>
                </span>
                <i className="aw-trace-bar">
                  <b
                    style={{
                      width: `${Math.min(100, ((row.p95||0) / 500) * 100)}%`,
                      background: index === 0 ? "#2563ff" : "#111",
                    }}
                  />
                </i>
                <strong>{row.p95} ms</strong>
              </button>
            ))}
          </div>
        ) : (
          <div className="aw-card-empty">
            <strong>No recent traces</strong>
            <p>Incoming API endpoints and p95 response latencies will stream here as traffic arrives.</p>
          </div>
        )}
        {(recent.length > 0 || endpoints.length > 0) && link("Inspect endpoint snapshot", () => inspect('Endpoint snapshot',endpoints.map(row=>({label:row.name,value:`${fmt(row.requests)} requests / p95 ${row.p95} ms`})) ))}
      </>
    );
  };
  return (
    <section
      className={`aw-board aw-${mode} aw-group-${group}${keys.length === 1 ? " aw-single" : ""}`}
      aria-label={`${mode === "web" ? "Web" : "API"} analytics widgets`}
    >
      <div className="aw-grid">
        {order
          .filter((id) => !hiddenIds.includes(id))
          .map((id) => (
            <motion.article
              layout={!reducedMotion}
              transition={{ duration: 0.18 }}
              key={id}
              data-widget={id}
              className={`aw-card aw-card-${id}${dragging === id ? " is-dragging" : ""}`}
              onDragOver={(event) => {
                if (dragging) event.preventDefault();
              }}
              onDrop={(event) => {
                event.preventDefault();
                const source = event.dataTransfer.getData("text/plain");
                if (keys.some((key) => key === source)) move(source, id);
                setDragging(null);
              }}
            >
              <header>
                <h3>{labels[id]}</h3>
                {keys.length > 1 && (
                  <button
                    type="button"
                    draggable
                    aria-label={`Move ${labels[id]}; use left or right arrow keys`}
                    className="aw-grip"
                    onDragStart={(event) => {
                      event.dataTransfer.setData("text/plain", id);
                      event.dataTransfer.effectAllowed = "move";
                      setDragging(id);
                    }}
                    onDragEnd={() => setDragging(null)}
                    onKeyDown={(event) => {
                      if (!["ArrowLeft", "ArrowRight"].includes(event.key))
                        return;
                      event.preventDefault();
                      const index = order.indexOf(id);
                      const target =
                        order[index + (event.key === "ArrowLeft" ? -1 : 1)];
                      if (target) move(id, target);
                    }}
                  >
                    <GripVertical size={14} />
                  </button>
                )}
              </header>
              {contents(id)}
            </motion.article>
          ))}
      </div>
      {order.every((id) => hiddenIds.includes(id)) && (
        <div className="aw-empty">
          Your widgets are hidden.
          <button type="button" onClick={reset}>
            Restore widgets
          </button>
        </div>
      )}
      <span className="sr-only" role="status">
        {announcement}
      </span>
      <AnalyticsInspector detail={detail} onClose={() => setDetail(null)} />
    </section>
  );
}
