import {useWorkspace,useProjectResource,periodQuery,type Metrics} from '../connected/workspace';
import '../components/overview-systems.css';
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

const HEATMAP_WEEKS=15;
const metricCards = [
  {
    name: 'Visitors',
    subtitle: 'Last 30 days',
    unit: '',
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
    unit: 'views',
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
    unit: 'reqs',
    caption: 'Authenticated requests',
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
  const [detailCard,setDetailCard]=useState<number|null>(null);
  const [detailOpen,setDetailOpen]=useState(false);
  const openDetail=(index:number)=>{setDetailCard(index);setDetailOpen(true)};
  const page = useRef<HTMLDivElement>(null);
  const [period, setPeriod] = useState({ range:rollingPreviewRange(30), label:'1 month' });

  const {project}=useWorkspace();
  const query=periodQuery(period.range,period.label);
  const {data,error,refresh}=useProjectResource<Metrics>('overview?'+query,30000);
  const {data:growth}=useProjectResource<{metrics:Record<string,{relativeChangePercent:number|null}>}>(
    query.startsWith('days=')?'growth?'+query:null);
  const bannerGrowth=growth?.metrics.pageviews?.relativeChangePercent;
  const days=data?.series??[];
  const readings=['visitors','pageviews','apiRequests'].map((key,index)=>{
    const total=data?.metrics[key];
    const points=index===0?[]:days.flatMap(day=>{
      const value=index===1?day.web:day.api;
      return value==null?[]:[{label:day.date,value}];
    });
    return {hasData:total!=null,total:total??0,change:growth?.metrics[key]?.relativeChangePercent??null,points,cadence:'Daily' as const};
  });
  const counts=days.map(d=>d.web==null&&d.api==null?null:(d.api??0)+(d.web??0)).slice(-105);
  const measured=counts.filter((n):n is number=>n!=null);
  const maxCount=Math.max(1,...measured);
  const cells=[...Array(105-counts.length).fill(null),...counts];
  const activityValues=Array.from({length:15},(_,i)=>cells.slice(i*7,i*7+7).map(n=>(n??0)/maxCount));
  const activeDays=measured.filter(n=>n>0).length;
  const activeShare=measured.length?Math.round(activeDays/measured.length*100)+'%':'0%';
  const samples=[...readings.map((reading,i)=>i===0?(reading.hasData?[{at:period.range.to.getTime(),value:reading.total}]:[]):reading.points.map(p=>({at:Math.max(period.range.from.getTime(),Date.parse(p.label)),value:p.value}))),
    days.flatMap((d,i)=>counts[i]==null?[]:[{at:Math.max(period.range.from.getTime(),Date.parse(d.date)),value:counts[i]??0}])];
  const choosePeriod = (range:DateRange, preset?:string) => {
    if (!preset) { const end = new Date(range.to); end.setHours(23,59,59,999); range = { from:range.from,to:end }; }
    setPeriod({ range, label:preset ?? rangeLabel(range) });
  };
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
            <GrowthDial theme={bannerTheme} value={bannerGrowth??0} />
          </>
        }
      />

      <div className="overview-summary-heading">
        <span>
          Performance {project?.name}
        </span>
        <GlassDatePicker value={period.range} onChange={choosePeriod} label={period.label} quickSelect showIcon={false} className="overview-period-picker" presets={[{days:1,label:'24 hours'},{days:7,label:'7 days'},{days:30,label:'1 month'}]}/>
      </div>

      <section className="overview-metric-grid" aria-label="Workspace performance">
        {metricCards.map((card, cardIndex) => {
          const Icon = card.icon;
          const reading = readings[cardIndex];
          const change = reading.change === null || !reading.hasData ? '0%' : `${reading.change >= 0 ? '+' : ''}${Math.round(reading.change)}%`;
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
                  <span className={`overview-card-change-value${reading.change !== null && reading.change < 0 ? ' is-negative' : ''}`} title={reading.change === null ? 'Not enough comparison data' : `${change} versus the previous equal period of completed UTC days`}>{change}</span>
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
                    <strong title={reading.hasData ? reading.total.toLocaleString('en-US') : 'No observations in this range'}>{reading.hasData ? compactNumber.format(reading.total) : '0'}</strong>
                    <span>{card.unit}</span>
                  </div>
                  <p className="overview-card-caption">{card.caption}</p>
                </div>

                <div className="overview-card-visual">
                  <MetricMiniChart key={`${period.range.from.getTime()}-${period.range.to.getTime()}`} variant={card.visual} points={reading.points} label={`${cardIndex === 2 ? 'Request volume' : reading.cadence} ${card.name.toLowerCase()}`} unit={cardIndex === 0 ? 'visitors' : cardIndex === 1 ? 'views' : 'requests'} color={card.badgeBg}/>
                </div>
                <aside className={`overview-card-change${!reading.hasData || reading.change === null ? ' is-unavailable' : reading.change < 0 ? ' is-negative' : ''}`} aria-label={`${change} versus previous period, completed UTC days`} title={reading.change === null ? 'Not enough comparison data for this range' : `${change} compared with the previous equal period of completed UTC days (completed UTC days)`}>{reading.hasData && reading.change !== null && <svg className="overview-growth-arrow" width="23" height="29" viewBox="0 0 24 30" fill="none" stroke="currentColor" strokeWidth="1.55" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={reading.change >= 0 ? 'M12 27V5M5 12l7-7 7 7' : 'M12 3v22M5 18l7 7 7-7'}/></svg>}</aside>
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
                  <span>{measured.length} measured days</span>
                </div>
              </div>
              <div className="overview-heatmap-actions"><span className="overview-activity-share" title={`${activeDays} of ${measured.length} measured days with activity`} aria-label={`${activeShare} of measured days have activity`}>{activeShare}</span><button type="button" className="overview-card-arrow" aria-label="Open Evidence Room" onClick={() => openDetail(3)}><ArrowRight size={13}/></button></div>
            </header>

            <div className="overview-heatmap-fit">
              <HeatCalendar
                compact
                unit="events"
                weeks={HEATMAP_WEEKS}
                maxCount={maxCount}
                values={activityValues}

                className="w-full"
              >
                <HeatCalendarGrid>

                </HeatCalendarGrid>
                <HeatCalendarLegend />
              </HeatCalendar>
            </div>
          </article>
        </CornerFrame>
      </section>

      {error&&<p role="alert">{error} <button onClick={refresh}>Retry</button></p>}
      {!project&&<div className="overview-summary-heading"><button className="wu-button primary" onClick={()=>onAction?.('add-project')}>Create project</button></div>}
      <Suspense fallback={null}><OverviewSystems snapshot={data} range={period.range} readings={readings} samples={samples} onNavigate={onNavigate} onRangeChange={choosePeriod}/></Suspense>
      {detailCard!==null&&<OverviewMetricDrawer key={detailCard} open={detailOpen} onOpenChange={setDetailOpen}
       name={detailCard===3?'Activity pulse':metricCards[detailCard].name}
       source={detailCard===3?'Workspace activity':detailCard===2?'API telemetry':'Website analytics'}
       icon={detailCard===3?<Activity size={24}/>:detailCard===0?<UsersThree size={24}/>:detailCard===1?<Browsers size={24}/>:<ArrowsLeftRight size={24}/>}
       observations={samples[detailCard]}
       range={period.range} pulse={detailCard===3} destination={detailCard===3?'Evidence Room':metricCards[detailCard].view}
       onExplore={()=>{setDetailOpen(false);onNavigate(detailCard===3?'Evidence Room':metricCards[detailCard].view);}}/>}

    </div>
  );
}
