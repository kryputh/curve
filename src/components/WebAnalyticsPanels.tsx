import GeoVisitors from "./ui/geo-visitors";
import {useProjectResource,type WebHistory,type Metrics as Snapshot} from '../connected/workspace';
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
const duration = (s: number) => `${Math.floor(s / 60)}m ${s % 60}s`;
const InspectAnalytics = createContext<(detail: AnalyticsDetail) => void>(() => {});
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
      {!rows.length ? (
        <div className="wa-list-empty">
          <strong>{dimension === "Source" ? "No referrer data yet" : `No ${dimension.toLowerCase()} data yet`}</strong>
          <p>
            {dimension === "Source"
              ? "See your top website traffic referrers and channel share here once tracking receives visits."
              : `Breakdown metrics for ${dimension.toLowerCase()} will appear here as traffic is recorded.`}
          </p>
        </div>
      ) : rows.map((row, i) => (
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


type Groups={name:string;visitors:number|null;label?:string;country?:string;events?:number}[];
const ranked=(rows:Groups=[])=>rows.map(r=>({name:r.name??r.label??r.country??'Unknown',value:r.visitors??r.events??0}));
type Page={path:string;views:number;visitors:number|null;avgDuration:number|null;bounceRate:number|null};
type Details={pages?:Page[];total?:number;frequency?:Groups;languages?:Groups;operatingSystems?:{rows:Groups};screenWidths?:{rows:Groups};scroll?:{thresholds:{depth:number;exposures:number|null}[]};events?:{action:string;count:number|null}[];active?:{visitors:number|null};countries?:{rows:Groups}};
function TrafficPanel({days,endTime,data,widgetStream,query}:{query:string;days:number;endTime:number;data?:Snapshot;widgetStream:WidgetStream}){
  const {data:history}=useProjectResource<WebHistory>('web-history?'+query);
  const bucketsPerDay=1;
  const base=data?.series.map(day=>({time:Date.parse(day.date),count:day.web??0}))??Array.from({length:days},(_,i)=>({time:endTime-(days-i-1)*DAY,count:0}));
  const metrics=useMemo<TrendMetric[]>(()=>{
    const visitorTotal=data?.metrics.visitors??0;
    const byDay=new Map(history?.series.map(d=>[d.date,d]));
    const rows=base.map(b=>byDay.get(new Date(b.time).toISOString().slice(0,10)));
    const visitors=rows.map(r=>r?.dailyVisitors??0);
    const session=rows.map(r=>r?.visits&&r.totalDuration!=null?r.totalDuration/r.visits:0);
    const bounce=rows.map(r=>r?.visits&&r.bounces!=null?100*r.bounces/r.visits:0);
    return [
      {
        key: "visitors",
        label: "Visitors",
        values: visitors,
        summary: num(visitorTotal),
        delta: 0,
        format: (n) => num(Math.round(n)),
      },
      {
        key: "views",
        label: "Page views",
        values: base.map((point) => point.count),
        summary: num(data?.metrics.pageviews??0),
        delta: 0,
        format: (n) => num(Math.round(n)),
      },
      {
        key: "session",
        label: "Avg. session",
        values: session,
        summary: duration(Math.round(data?.metrics.avgDuration??0)),
        delta: 0,
        format: (n) => duration(Math.round(n)),
      },
      {
        key: "bounce",
        label: "Bounce rate",
        values: bounce,
        summary: percent(data?.metrics.bounceRate??0),
        delta: 0,
        higherIsBetter: false,
        format: percent,
      },
    ];
  }, [base, data, history]);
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
        caption="Daily totals · UTC"
        rows={days === 7 ? 16 : days === 90 ? 25 : 17}
        accent="#171a18"
        className="wa-traffic-trend"
      />

      <div className="wa-split wa-even">
        <AnalyticsWidgetBoard snapshot={data} mode="web" widgets={['sources']} group="sources" toolbar={false} {...widgetStream} onRunningChange={widgetStream.setRunning} days={days}/>
        <Panel title="Referrers"><RankedBars label="Views" dimension="Source" rows={ranked(data?.web?.referrers as Groups)}/></Panel>
      </div>
    </div>
  );
}
export function WebAnalyticsPanels({tab,query,data,days,endTime,widgetStream}:{tab:string;query:string;data?:Snapshot;days:number;endTime:number;widgetStream:WidgetStream}){
 const [detail,setDetail]=useState<AnalyticsDetail|null>(null);
 const route=tab==='Traffic'?null:tab==='Geography'?'web-live':'web-'+tab.toLowerCase()+'?'+query;
 const {data:info,error}=useProjectResource<Details>(route,tab==='Geography'?10000:30000);
 const pages=(info?.pages??[]).map(row=>({path:row.path,title:row.path==='/'?'Home':row.path.replace(/^\//,''),views:row.views,visitors:row.visitors??NaN,seconds:row.avgDuration??NaN,bounce:row.bounceRate??NaN}));
 const panel=(title:string,rows:{name:string;value:number}[],label='Visitors')=><Panel title={title}><RankedBars dimension={title} label={label} rows={rows}/></Panel>;
 return <InspectAnalytics.Provider value={setDetail}><div className="wa-content">
 {error&&<p role="alert">{error}</p>}
 {tab==='Traffic'&&<TrafficPanel {...{data,days,endTime,widgetStream,query}}/>}
 {tab==='Pages'&&<><Panel title="Page performance" className="page-performance-panel"><PagePerformanceTable data={pages}/></Panel><Metrics values={[
 ['Tracked pages',num(info?.total??0),'Pages with recorded activity'],['Total views',num(data?.metrics.pageviews??0),'Selected period'],['Top page',pages[0]?.title??'—','By views'],['Avg. session',duration(Math.round(data?.metrics.avgDuration??0)),'Across tracked pages']]}/></>}
 {tab==='Audience'&&<><div className="wa-split wa-even">{panel('Visit frequency',ranked(info?.frequency))}{panel('Languages',ranked(info?.languages))}</div><p>Daily identifiers prevent identifying returning visitors across days.</p></>}
 {tab==='Technology'&&<><AnalyticsWidgetBoard snapshot={data} mode="web" widgets={['mix']} group="browsers" toolbar={false} {...widgetStream} onRunningChange={widgetStream.setRunning} days={days}/><div className="wa-split wa-even">{panel('Operating systems',ranked(info?.operatingSystems?.rows))}{panel('Screen widths',ranked(info?.screenWidths?.rows))}</div></>}
 {tab==='Behaviour'&&<div className="wa-split wa-even">{panel('Scroll depth',(info?.scroll?.thresholds??[]).map(r=>({name:r.depth+'%',value:r.exposures??0})),'Exposures')}{panel('Events',(info?.events??[]).map(r=>({name:r.action,value:r.count??0})),'Events')}</div>}
 {tab==='Geography'&&<section className="geo-visitors-scope" aria-label="Visitor geography"><GeoVisitors title="Visitor geography" events={[]} countryTotals={ranked(info?.countries?.rows).map(row=>({name:row.name,visits:row.value}))} maxFeed={7} projection="equirectangular"/><p>{num(info?.active?.visitors??0)} active visitors in the last five minutes</p></section>}
 </div><AnalyticsInspector detail={detail} onClose={()=>setDetail(null)}/></InspectAnalytics.Provider>
}
