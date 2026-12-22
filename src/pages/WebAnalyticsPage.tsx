import {useEffect, useState} from 'react';
import {periodQuery,useProjectResource,type Metrics} from '../connected/workspace';
import { BoardTabs } from '../components/BoardUIControls';

import {
  ArrowDownToLine,
  ChartNoAxesColumnIncreasing,
  Cpu,
  FileText,
  Globe,
  MousePointer,
  Users,
} from "lucide-react";
import "../styles/geo-visitors.css";
import { GlassDatePicker, lastDays, rangeDays, rangeLabel } from "../components/ui/glass-date-picker";
import { WebAnalyticsPanels } from "../components/WebAnalyticsPanels";
import { WebAnalyticsBanner } from "../components/WebAnalyticsBanner";
import { downloadAnalytics } from "../components/AnalyticsInspector";
import { useAnalyticsPreference } from "../components/useAnalyticsPreference";
import { AnalyticsWidgetBoard } from '../components/analytics/AnalyticsWidgetBoard';
import { useSampleAnalyticsStream } from '../components/analytics/useSampleAnalyticsStream';

interface WebAnalyticsPageProps {
  onAction?: (action: string) => void;
}


const tabs = [
  { name: "Traffic", icon: ChartNoAxesColumnIncreasing },
  { name: "Pages", icon: FileText },
  { name: "Audience", icon: Users },
  { name: "Behaviour", icon: MousePointer },
  { name: "Technology", icon: Cpu },
  { name: "Geography", icon: Globe },
];

export function WebAnalyticsPage({ onAction }: WebAnalyticsPageProps) {
  // Allow navigation and date controls to paint before constructing the dense chart grid.
  const [painted,setPainted]=useState(false);
  useEffect(()=>{
    let frame=requestAnimationFrame(()=>{frame=requestAnimationFrame(()=>setPainted(true))});
    return ()=>cancelAnimationFrame(frame);
  },[]);
  const [activeTab, setActiveTab] = useAnalyticsPreference("web-tab", "Traffic");
  const stream = useSampleAnalyticsStream(false);
  const fallback = lastDays(30, new Date());
  const [storedRange, setStoredRange] = useAnalyticsPreference("web-range-connected", { from: fallback.from.toISOString(), to: fallback.to.toISOString(), label: "Last 30 days" });
  const dateRange = { from: new Date(storedRange.from), to: new Date(storedRange.to) };
  const dateLabel = storedRange.label;
  const days = rangeDays(dateRange);
  const query=periodQuery(dateRange,dateLabel);
  const {data,error}=useProjectResource<Metrics>('overview?'+query,30000);
  const rows=[['UTC date','Page views','Requests'],...(data?.series??[]).map(d=>[d.date,d.web??'',d.api??''])];
  const endTime = Date.UTC(dateRange.to.getFullYear(), dateRange.to.getMonth(), dateRange.to.getDate());

  return (
    <div className="page-container analytics-page web-analytics-view">
      <WebAnalyticsBanner onAction={onAction} />
      <div className="subnav-bar">
        <BoardTabs label="Web analytics views">
          {tabs.map(({ name, icon: Icon }) => (
            <button
              key={name}
              type="button"
              className={"subnav-pill" + (activeTab === name ? " active" : "")}
              aria-pressed={activeTab === name}
              onClick={() => setActiveTab(name)}
            >
              <Icon size={14} className="subnav-pill-icon" />
              <span>{name}</span>
            </button>
          ))}
        </BoardTabs>
        <div className="subnav-actions">
          {activeTab === "Traffic" && data && <button type="button" className="analytics-export-trigger" aria-label={`Export ${activeTab.toLowerCase()} CSV`} onClick={() => downloadAnalytics(`curve-web-${activeTab.toLowerCase()}.csv`, rows)}><ArrowDownToLine size={13}/>Export</button>}
          {activeTab !== "Geography" && (
            <GlassDatePicker value={dateRange} label={dateLabel} onChange={(range, preset) => setStoredRange({ from: range.from.toISOString(), to: range.to.toISOString(), label: preset ?? rangeLabel(range) })}/>
          )}
        </div>
      </div>
      {activeTab === 'Traffic' && <AnalyticsWidgetBoard snapshot={data} mode="web" widgets={['activity','quality']} group="traffic" {...stream} onRunningChange={stream.setRunning} days={days} onNavigate={tab => { setActiveTab(tab); if(tab==='Traffic')document.querySelector('.cct-root')?.scrollIntoView({behavior:'smooth',block:'center'}); }}/>}

      {error&&<p role="alert">{error}</p>}
      {(painted||data)&&<WebAnalyticsPanels key={activeTab+query} tab={activeTab} days={days} endTime={endTime} query={query} data={data} widgetStream={stream}/>}
    </div>
  );
}
