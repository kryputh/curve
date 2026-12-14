import { BoardTabs } from '../components/BoardUIControls';
import { lazy, Suspense } from "react";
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
import { WebAnalyticsPanels, webAnalyticsExport } from "../components/WebAnalyticsPanels";
import { WebAnalyticsBanner } from "../components/WebAnalyticsBanner";
import { downloadAnalytics } from "../components/AnalyticsInspector";
import { useAnalyticsPreference } from "../components/useAnalyticsPreference";
import { AnalyticsWidgetBoard } from '../components/analytics/AnalyticsWidgetBoard';
import { useSampleAnalyticsStream } from '../components/analytics/useSampleAnalyticsStream';

interface WebAnalyticsPageProps {
  onAction?: (action: string) => void;
}

const GeoVisitors = lazy(() => import("../components/ui/geo-visitors"));

const tabs = [
  { name: "Traffic", icon: ChartNoAxesColumnIncreasing },
  { name: "Pages", icon: FileText },
  { name: "Audience", icon: Users },
  { name: "Behaviour", icon: MousePointer },
  { name: "Technology", icon: Cpu },
  { name: "Geography", icon: Globe },
];

export function WebAnalyticsPage({ onAction }: WebAnalyticsPageProps) {
  const [activeTab, setActiveTab] = useAnalyticsPreference("web-tab", "Traffic");
  const stream = useSampleAnalyticsStream(activeTab === 'Traffic' || activeTab === 'Technology');
  const fallback = lastDays(30, new Date(2026, 10, 21));
  const [storedRange, setStoredRange] = useAnalyticsPreference("web-range", { from: fallback.from.toISOString(), to: fallback.to.toISOString(), label: "Last 30 days" });
  const dateRange = { from: new Date(storedRange.from), to: new Date(storedRange.to) };
  const dateLabel = storedRange.label;
  const days = rangeDays(dateRange);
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
          {activeTab !== "Geography" && <button type="button" className="analytics-export-trigger" aria-label={`Export ${activeTab.toLowerCase()} CSV`} onClick={() => downloadAnalytics(`curve-web-${activeTab.toLowerCase()}.csv`, webAnalyticsExport(activeTab, days, endTime, stream.tick))}><ArrowDownToLine size={13}/>Export</button>}
          {activeTab !== "Geography" && activeTab !== "Behaviour" && (
            <GlassDatePicker value={dateRange} label={dateLabel} onChange={(range, preset) => setStoredRange({ from: range.from.toISOString(), to: range.to.toISOString(), label: preset ?? rangeLabel(range) })}/>
          )}
        </div>
      </div>
      {activeTab === 'Traffic' && <AnalyticsWidgetBoard mode="web" widgets={['activity','quality']} group="traffic" {...stream} onRunningChange={stream.setRunning} days={days} onNavigate={tab => { setActiveTab(tab); if(tab==='Traffic')document.querySelector('.cct-root')?.scrollIntoView({behavior:'smooth',block:'center'}); }}/>} 
      {activeTab !== "Geography" && (
        <WebAnalyticsPanels key={activeTab} tab={activeTab} days={days} endTime={endTime} revision={stream.tick} widgetStream={stream} />
      )}
      {activeTab === "Geography" && (
        <section className="geo-visitors-scope" aria-label="Visitor geography">
          <Suspense
            fallback={
              <div className="geo-visitors-loading" role="status">
                Loading visitor map...
              </div>
            }
          >
            <GeoVisitors
              title="Visitor geography"
              maxFeed={7}
              projection="equirectangular"
            />
          </Suspense>
          <p className="geo-visitors-sample-note">Sample visitor activity</p>
        </section>
      )}
    </div>
  );
}
