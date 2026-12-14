import { OverviewMetricDrawer } from '../components/OverviewMetricDrawer';
import { lazy, Suspense, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { ArrowRight, Activity, Info } from 'lucide-react';
import { ArrowsLeftRight, Browsers, UsersThree } from '@phosphor-icons/react';
import '../components/overview-ribbed-banner.css';
import '../components/analytics-banner-size.css';
import '../components/overview-finish.css';
import { GrowthDial, type GrowthTheme } from '../components/GrowthDial';
import { HeroBanner } from '../components/HeroBanner';
import { CornerFrame } from '../components/ui/corner-frame';
import {
  HeatCalendar,
  HeatCalendarGrid,
  HeatCalendarLegend,
  HeatCalendarTooltip,
  type HeatCalendarSelection,
} from '@/components/ui/heat-calendar';
import { AnalyticsInspector } from '../components/AnalyticsInspector';
import { MetricMiniChart } from '../components/MetricMiniChart';
import { GlassDatePicker, rangeLabel, type DateRange } from '../components/ui/glass-date-picker';
import { makeOverviewPreview, previewForRange, rollingPreviewRange } from '../components/overview-preview-period';
import type { MainNavView } from '../components/Sidebar';

const OverviewRibbedArt = lazy(() => import('../components/OverviewRibbedArt'));
const OverviewSystems = lazy(() => import('../components/OverviewSystems'));
const compactNumber = new Intl.NumberFormat('en-US', { notation:'compact',maximumFractionDigits:0 });

/** Deterministic 15-week activity field matching Curve's sample telemetry cadence. */
function sampleActivityLevel(week: number, day: number) {
  const s = Math.sin(week * 12.9898 + day * 78.233) * 43758.5453;
  const r = s - Math.floor(s);
  return day >= 5 ? Math.max(0, r - 0.45) * 1.35 : r;
}

const HEATMAP_WEEKS = 15;
const activityValues = Array.from({ length: HEATMAP_WEEKS }, (_, w) =>
  Array.from({ length: 7 }, (_, d) => sampleActivityLevel(w, d)),
);

const visitorBars = [42, 34, 28, 36, 46, 32, 38, 26, 44, 52, 68, 40, 35, 48, 30, 38, 44, 56, 36, 32, 46, 54, 64];
const pageViewPills = [1040,1128,1265,1190,1382,1440,1234,1578,1496,1640,1428,1340,1675,1730,1580,1810,1692,1844,1780,1910,1860,2040];
const apiTrend = [64, 52, 38, 44, 29, 74, 42, 36, 54, 46, 31, 49, 41, 35, 46, 58, 40, 72, 34, 44, 30, 56, 48, 66];

const metricCards = [
  {
    name: 'Visitors',
    subtitle: 'Last 30 days',
    value: '21,119',
    unit: '',
    change: '+14.2%',
    caption: 'Unique web visitors',
    icon: UsersThree,
    view: 'Web Analytics' as const,
    accent: '#187c4c',
    badgeBg: '#187c4c',
    wash: '#8ccba326',
    visual: 'histogram' as const,
  },
  {
    name: 'Page views',
    subtitle: 'Web properties',
    value: '29,332',
    unit: 'views',
    change: '+18.7%',
    caption: 'Across tracked pages',
    icon: Browsers,
    view: 'Web Analytics' as const,
    accent: '#2563eb',
    badgeBg: '#2563eb',
    wash: '#8caff326',
    visual: 'pills' as const,
  },
  {
    name: 'API requests',
    subtitle: 'Last 30 days',
    value: '274,971',
    unit: 'reqs',
    change: '+22.9%',
    caption: '99.2% success rate',
    icon: ArrowsLeftRight,
    view: 'API Analytics' as const,
    accent: '#d97706',
    badgeBg: '#ea580c',
    wash: '#e7b65a26',
    visual: 'curve' as const,
  },
];

interface OverviewPageProps {
  onNavigate: (view: MainNavView) => void;
  onAction?: (action: string) => void;
}

export function OverviewPage({ onNavigate, onAction }: OverviewPageProps) {
  const exportTheme=import.meta.env.DEV?new URLSearchParams(window.location.search).get('bannerTheme'):null;
  const bannerTheme:GrowthTheme=exportTheme==='frost'||exportTheme==='solar'?exportTheme:'ember';
  const exportGrowth=import.meta.env.DEV?new URLSearchParams(window.location.search).get('bannerGrowth'):null;
  const parsedGrowth=exportGrowth!==null?Number(exportGrowth):NaN;
  const bannerGrowth=Number.isFinite(parsedGrowth)?Math.max(-99.9,Math.min(99.9,parsedGrowth)):18.7;
  const [detailCard,setDetailCard]=useState<number|null>(null);
  const [detailOpen,setDetailOpen]=useState(false);
  const openDetail=(index:number)=>{setDetailCard(index);setDetailOpen(true);};
  const page = useRef<HTMLDivElement>(null);
  const [period, setPeriod] = useState({ range:rollingPreviewRange(30), label:'1 month' });
  const samples = useMemo(() => {
    const anchor = new Date();
    return [visitorBars,pageViewPills,apiTrend].map((profile,index) => makeOverviewPreview(profile,Number(metricCards[index].value.replaceAll(',','')),parseFloat(metricCards[index].change),anchor,index === 2));
  }, []);
  const readings = useMemo(() => samples.map(series => previewForRange(series,period.range)), [samples,period.range]);
  const apiSparkline = useMemo(() => {
    const observations = samples[2].filter(point => point.at >= period.range.from.getTime() && point.at <= period.range.to.getTime());
    const bucketSize = Math.max(1, Math.ceil(observations.length / 240));
    return Array.from({ length: Math.ceil(observations.length / bucketSize) }, (_, i) => {
      const bucket = observations.slice(i * bucketSize, (i + 1) * bucketSize);
      const label = new Date(bucket[0].at).toLocaleString('en-US', { month:'short',day:'numeric',hour:'2-digit',minute:'2-digit',hour12:false,timeZone:'UTC' });
      return { label:`${label} · UTC`,value:bucket.reduce((sum, point) => sum + point.value, 0) };
    });
  }, [samples,period.range]);
  const choosePeriod = (range:DateRange, preset?:string) => {
    if (!preset) { const end = new Date(range.to); end.setHours(23,59,59,999); range = { from:range.from,to:end }; }
    setPeriod({ range, label:preset ?? rangeLabel(range) });
  };
  const [selectedActivity, setSelectedActivity] = useState<HeatCalendarSelection | null>(null);
  const activeDays = activityValues.flat().filter(value => Math.round(value * 14) > 0).length;
  const activeShare = Math.round(activeDays / (HEATMAP_WEEKS * 7) * 100);

  useEffect(() => {
    const banner = page.current?.querySelector<HTMLElement>('.overview-ribbed-banner');
    const subtitle = banner?.querySelector<HTMLElement>('.hero-subtitle');
    if (!banner || !subtitle) return;
    let mounted = true;
    const measure = () => {
      if (!mounted) return;
      const text = document.createRange();
      text.selectNodeContents(subtitle);
      const end = text.getBoundingClientRect().right - banner.getBoundingClientRect().left;
      banner.style.setProperty('--banner-blend-end', `${Math.min(banner.clientWidth, end + 32)}px`);
    };
    const observer = new ResizeObserver(measure);
    observer.observe(subtitle);
    document.fonts.ready.then(measure);
    measure();
    return () => {
      mounted = false;
      observer.disconnect();
    };
  }, []);

  return (
    <div ref={page} className="page-container overview-view overview-finished">
      <HeroBanner
        variant="web"
        onAction={onAction}
        className="overview-ribbed-banner"
        showWebStat={false}
        heading={{
          label: 'Workspace overview',
          title: 'Your workspace, at a glance.',
          subtitle: 'Follow your audience, API performance and the quality of your data.',
        }}
        artwork={
          <>
            <Suspense fallback={<div className="overview-ribbed-art" aria-hidden="true" />}>
              <OverviewRibbedArt theme={bannerTheme}/>
            </Suspense>
            <GrowthDial theme={bannerTheme} value={bannerGrowth} />
          </>
        }
      />

      <div className="overview-summary-heading">
        <span>
          Performance <span title="Illustrative preview data; not live collection"><Info size={12} aria-label="Illustrative preview data"/></span>
        </span>
        <GlassDatePicker value={period.range} onChange={choosePeriod} label={period.label} quickSelect showIcon={false} className="overview-period-picker" presets={[{days:1,label:'24 hours'},{days:7,label:'7 days'},{days:30,label:'1 month'}]}/>
      </div>

      <section className="overview-metric-grid" aria-label="Workspace performance">
        {metricCards.map((card, cardIndex) => {
          const Icon = card.icon;
          const reading = readings[cardIndex];
          const change = reading.change === null || !reading.hasData ? '—' : `${reading.change >= 0 ? '+' : ''}${Math.round(reading.change)}%`;
          return (
            <CornerFrame
              asChild
              key={card.name}
              className="overview-metric-card"
              size="12px"
              thickness="1.25px"
              color="#344139"
              style={
                {
                  '--metric-accent': card.accent,
                  '--metric-badge-bg': card.badgeBg,
                  '--metric-wash': card.wash,
                } as CSSProperties
              }
            >
              <article tabIndex={0} role="button" aria-label={`View ${card.name} details`} onKeyDown={event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();openDetail(cardIndex);}}} onClick={() => openDetail(cardIndex)}>
                <header className="overview-card-top">
                  <div className="overview-card-identity">
                    <span className="overview-card-badge">
                      <Icon size={15} weight="fill" />
                    </span>
                    <div className="overview-card-titles">
                      <strong>{card.name}</strong>
                      {!card.subtitle.startsWith('Last') && <span>{card.subtitle}</span>}
                    </div>
                  </div>
                  <div className="overview-card-header-actions">
                  <span className={`overview-card-change-value${reading.change !== null && reading.change < 0 ? ' is-negative' : ''}`} title={reading.change === null ? 'Not enough comparison data' : `${change} versus the previous equal period`}>{change}</span>
                  <button
                    type="button"
                    className="overview-card-arrow"
                    aria-label={`Open ${card.view}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      openDetail(cardIndex);
                    }}
                  >
                    <ArrowRight size={13} />
                  </button>
                  </div>
                </header>

                <div className="overview-card-reading">
                  <div className="overview-card-value-line">
                    <strong title={reading.hasData ? reading.total.toLocaleString('en-US') : 'No observations in this range'}>{reading.hasData ? compactNumber.format(reading.total) : '—'}</strong>
                    <span>{card.unit}</span>
                  </div>
                  <p className="overview-card-caption">{card.caption}</p>
                </div>

                <div className="overview-card-visual">
                  <MetricMiniChart key={`${period.range.from.getTime()}-${period.range.to.getTime()}`} variant={card.visual} points={cardIndex === 2 ? apiSparkline : reading.points} label={`${cardIndex === 2 ? 'Request volume' : reading.cadence} ${card.name.toLowerCase()}`} unit={cardIndex === 0 ? 'visitors' : cardIndex === 1 ? 'views' : 'requests'} color={card.badgeBg}/>
                </div>
                <aside className={`overview-card-change${!reading.hasData || reading.change === null ? ' is-unavailable' : reading.change < 0 ? ' is-negative' : ''}`} aria-label={`${change} versus previous period, sample data`} title={reading.change === null ? 'Not enough comparison data for this range' : `${change} compared with the previous equal period (sample)`}>{reading.hasData && reading.change !== null && <svg className="overview-growth-arrow" width="23" height="29" viewBox="0 0 24 30" fill="none" stroke="currentColor" strokeWidth="1.55" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={reading.change >= 0 ? 'M12 27V5M5 12l7-7 7 7' : 'M12 3v22M5 18l7 7 7-7'}/></svg>}</aside>
              </article>
            </CornerFrame>
          );
        })}

        {/* 4th card: HeatCalendar fitted cleanly into the available space */}
        <CornerFrame
          asChild
          className="overview-metric-card overview-heatmap-card"
          size="12px"
          thickness="1.25px"
          color="#344139"
          style={
            {
              '--metric-accent': '#16a34a',
              '--metric-badge-bg': '#16a34a',
              '--metric-wash': '#8ccba326',
            } as CSSProperties
          }
        >
          <article onClick={()=>openDetail(3)}>
            <header className="overview-card-top">
              <div className="overview-card-identity">
                <span className="overview-card-badge">
                  <Activity size={14} strokeWidth={2.3} />
                </span>
                <div className="overview-card-titles">
                  <strong>Activity pulse</strong>
                  <span>Last {HEATMAP_WEEKS} weeks</span>
                </div>
              </div>
              <div className="overview-heatmap-actions"><span className="overview-activity-share" title={`${activeDays} of ${HEATMAP_WEEKS * 7} sample days with activity`} aria-label={`${activeShare}% of sample days have activity`}>{activeShare}%</span><button type="button" className="overview-card-arrow" aria-label="Open Evidence Room" onClick={() => openDetail(3)}><ArrowRight size={13}/></button></div>
            </header>

            <div className="overview-heatmap-fit">
              <HeatCalendar
                compact
                unit="events"
                weeks={HEATMAP_WEEKS}
                maxCount={14}
                values={activityValues}
                onSelect={setSelectedActivity}
                className="w-full"
              >
                <HeatCalendarGrid>
                  <HeatCalendarTooltip />
                </HeatCalendarGrid>
                <HeatCalendarLegend />
              </HeatCalendar>
            </div>
          </article>
        </CornerFrame>
      </section>
      <Suspense fallback={<div className="overview-systems-loading" role="status">Loading activity…</div>}><OverviewSystems range={period.range} readings={readings} samples={samples} onNavigate={onNavigate} onRangeChange={choosePeriod}/></Suspense>
      <AnalyticsInspector detail={selectedActivity ? { title:selectedActivity.dateLabel, context:'Activity pulse · Sample data', description:'Selected activity in the 15-week preview. This is a sample observation, not a live traffic claim.', values:[{label:'Events',value:selectedActivity.count.toLocaleString()},{label:'Week',value:String(selectedActivity.week + 1)},{label:'Active days in preview',value:`${activeDays} of ${HEATMAP_WEEKS * 7}`}] } : null} onClose={() => setSelectedActivity(null)}/>
      {detailCard!==null&&<OverviewMetricDrawer key={detailCard} open={detailOpen} onOpenChange={setDetailOpen}
       name={detailCard===3?'Activity pulse':metricCards[detailCard].name}
       source={detailCard===3?'Workspace activity':detailCard===2?'API telemetry':'Website analytics'}
       icon={detailCard===3?<Activity size={24}/>:detailCard===0?<UsersThree size={24}/>:detailCard===1?<Browsers size={24}/>:<ArrowsLeftRight size={24}/>}
       observations={detailCard===3?activityValues.flat().map((value,index)=>({at:period.range.to.getTime()-(104-index)*86400000,value:Math.round(value*14)})):samples[detailCard]}
       range={period.range} pulse={detailCard===3} destination={detailCard===3?'Evidence Room':metricCards[detailCard].view}
       onExplore={()=>{setDetailOpen(false);onNavigate(detailCard===3?'Evidence Room':metricCards[detailCard].view);}}/>}

    </div>
  );
}
