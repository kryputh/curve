import { ReportHeader } from '../components/reports/ReportInbox';
import { useEffect, useState, useRef, Suspense, lazy, type ReactNode } from 'react';

import { ArrowLeft, ArrowRight, Check, Menu as MenuIcon, Plus, X, UserPlus, FilePlus, Map } from 'lucide-react';
import { Sidebar, type AppView } from '../components/Sidebar';
import { NotificationContext, WorkspaceNotifications } from '../components/WorkspaceNotifications';
import { WebAnalyticsBanner } from '../components/WebAnalyticsBanner';
import { HeroBanner, type BannerVariant } from '../components/HeroBanner';
import { TeamBannerArt } from '../components/ui/team-banner-art';
import { GrowthDial } from '../components/GrowthDial';
import { api, type Project, type Overview } from './DevelopmentApp';
import '../components/overview-ribbed-banner.css';
import '../components/overview-finish.css';
import '../components/analytics-banner-size.css';
import '../pages/team-access.css';
import 'simplebar-react/dist/simplebar.min.css';
import '../styles/boardui-app.css';

const Ribbed = lazy(() => import('../components/OverviewRibbedArt'));
export type View =
  | Exclude<AppView, 'Web Analytics' | 'API Analytics' | 'Evidence Room'>
  | 'Web analytics'
  | 'API analytics'
  | 'Evidence room';
const names: Partial<Record<View, AppView>> = {
  'Web analytics': 'Web Analytics',
  'API analytics': 'API Analytics',
  'Evidence room': 'Evidence Room',
};
function toView(name: AppView): View {
  return (Object.keys(names) as View[]).find((k) => names[k] === name) ?? (name as View);
}
const variants: Partial<Record<View, BannerVariant>> = {
  'Web analytics': 'web',
  'API analytics': 'api',
  'Evidence room': 'evidence',
  Projects: 'projects',
  Integrations: 'integrations',
  Reports: 'reports',
};
const pages: View[] = [
  'Overview',
  'Web analytics',
  'API analytics',
  'Evidence room',
  'Integrations',
  'Projects',
  'Reports',
  'Team & access',
  'Data confidence',
  'Settings',
  'Documentation',
  'Support',
];
export const hash = (v: View) => '#' + v.toLowerCase().replace(' & ', '-').replaceAll(' ', '-');
export const route = () => pages.find((v) => hash(v) === window.location.hash) || 'Overview';

type Notice = { id: string; title: string; description: string; createdAt: string; read: boolean; view: AppView };
const tourSteps: [View, string, string][] = [
  [
    'Overview',
    'Read your workspace',
    'Select a project from the sidebar. The cards open its traffic, endpoint and collection details.',
  ],
  [
    'Projects',
    'Create or switch projects',
    'Add a project, choose a network and review the domain. Keep the private key on your server.',
  ],
  [
    'Integrations',
    'Connect a source',
    'Install the website script or configure your API. Check for incoming data before relying on the numbers.',
  ],
  ['Web analytics', 'Explore web traffic', 'Choose a period to compare traffic, pages, referrers and devices.'],
  ['API analytics', 'Inspect requests', 'Review request volume, response codes and the slowest endpoints.'],
  [
    'Data confidence',
    'Check coverage',
    'See which observations were accepted or excluded and where coverage is incomplete.',
  ],
  [
    'Evidence room',
    'Inspect the record',
    'Review the observation ledger and download the evidence for your selected dates.',
  ],
  ['Reports', 'Build a report', 'Select the sources and dates. Preview the contents before saving a snapshot.'],
  ['Team & access', 'Manage access', 'Review member roles and outstanding invitations for the selected project.'],
];
type Props = {
  source: 'web' | 'api';
  configuring?:boolean;
  setup?: boolean;
  view: View;
  select: (v: View) => void;
  action: (key: string) => void;
  children: ReactNode;
  projects: Project[];
  project?: Project;
  change: (id: string) => void;
  comparisons: Overview[];
  account: string;
  role: string;
  logout?: () => void;
  tour: boolean;
  setTour: (value: boolean) => void;
  problem: (message: string) => void;
  query: string;
};
export function Workspace({
  configuring,
  setup,
  view,
  source,
  select,
  action,
  children,
  projects,
  project,
  change,
  comparisons,
  account,
  role,
  logout,
  tour,
  setTour,
  problem,
  query,
}: Props) {
  const [mobile, open] = useState(false);
  const [items, set] = useState<Notice[]>([]);
  const [growth, setGrowth] = useState<number | null>(null);
  const [step, move] = useState(0);
  const main = useRef<HTMLElement>(null);
  const projectId = project?.id;
  const navigate = (next: View) => {
    open(false);
    setTour(false);
    select(next);
  };
  useEffect(() => {
    const follow = () => {
      select(route());
      setTour(false);
      open(false);
    };
    window.addEventListener('hashchange', follow);
    return () => window.removeEventListener('hashchange', follow);
  }, [select, setTour]);
  useEffect(() => {
    document.title = view + ' · Curve';
    main.current?.scrollTo(0, 0);
    if (hash(view) !== window.location.hash) history.pushState(null, '', hash(view));
  }, [view, projectId, setup]);
  useEffect(() => {
    if (!tour) return;
    const escape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setTour(false);
    };
    window.addEventListener('keydown', escape);
    return () => window.removeEventListener('keydown', escape);
  }, [tour, setTour]);
  useEffect(() => {
    set([]);
    if (!projectId) return;
    const c = new AbortController();
    api<{ items: Notice[] }>('/api/projects/' + projectId + '/notifications', { signal: c.signal })
      .then((r) => {
        if (!c.signal.aborted) set(r.items);
      })
      .catch((e) => {
        if (!c.signal.aborted) problem(e.message);
      });
    return () => c.abort();
  }, [view, projectId]);
  useEffect(() => {
    setGrowth(null);
    if (!projectId || view !== 'Overview' || !query.startsWith('days=')) return;
    const c = new AbortController();
    api<{ metrics: { pageviews: { relativeChangePercent: number | null } } }>(
      '/api/projects/' + projectId + '/growth?' + query,
      { signal: c.signal },
    )
      .then((r) => {
        if (!c.signal.aborted) setGrowth(r.metrics.pageviews.relativeChangePercent);
      })
      .catch(() => {});
    return () => c.abort();
  }, [projectId, view, query]);
  const notifications = items.map((n) => ({
    ...n,
    timestamp: new Date(n.createdAt).toLocaleDateString(),
    unread: !n.read,
    group: 'workspace' as const,
    category: 'activity' as const,
    status: 'information' as const,
    actions: [{ id: 'open', label: 'Open' }],
  }));
  const markRead = async (id?: string) => {
    try {
      await api('/api/projects/' + projectId + '/notifications/' + (id ? id + '/read' : 'read-all'), {
        method: 'POST',
      });
      set((old) => old.map((n) => (!id || n.id === id ? { ...n, read: true } : n)));
    } catch (e) {
      problem((e as Error).message);
    }
  };
  const variant = variants[view];
  const collecting = comparisons.filter((o) => o.metrics.pageviews > 0 || o.metrics.apiRequests > 0).length;
  const onTour = (i: number) => {
    move(i);
    open(false);
    setTour(true);
    select(tourSteps[i][0]);
  };
  useEffect(() => {
    if (!tour) move(0);
  }, [tour]);

  const admin = view === 'Team & access';
  const settings = view === 'Settings';
  const overview = view === 'Overview';
  const canManage = project?.permissions?.manageMembers;

  const title = overview ? 'Your workspace, at a glance.' : view;
  const subtitle = overview
    ? 'Follow your audience, API performance and the quality of your data.'
    : admin
      ? 'Manage who can access this project and what they can do.'
      : settings
        ? 'Update project details and collection preferences.'
        : view === 'Data confidence'
          ? 'Check source availability, missing observations and exclusions.'
          : 'Get help connecting your website and API to Curve.';
  return (
    <NotificationContext.Provider value={{ notifications, markRead, onNavigate: (n) => navigate(toView(n)) }}>
      <div
        className={
          'curve-app-layout reference-workspace navbar-free-workspace boardui-team-scope working-shell' +
          (mobile ? ' nav-open' : '') +
          (setup ? ' setup-active' : '') +
          (!project ? ' before-project' : '')
        }
      >
        {mobile && <button className="nav-dismiss" aria-label="Close menu" onClick={() => open(false)} />}
        <Sidebar
          currentView={names[view] || (view as AppView)}
          onNavigate={(n) => navigate(toView(n))}
          projectName={project?.name || 'Projects'}
          account={{ name: account, role, signOut: logout }}
          projectMenu={
            <>
              {projects.map((p) => (
                <button
                  key={p.id}
                  aria-current={p.id === projectId ? 'true' : undefined}
                  onClick={() => {
                    open(false);
                    setTour(false);
                    change(p.id);
                  }}
                >
                  <span>{p.name}</span>
                  {p.id === projectId && <Check size={14} />}
                </button>
              ))}
              <button
                onClick={() => {
                  open(false);
                  action('add-project');
                }}
              >
                <Plus size={14} />
                Create project
              </button>
            </>
          }
        />
        <div className="curve-main-area">
          <button type="button" className="live-menu" onClick={() => open(true)}>
            <MenuIcon size={18} /> {view}
          </button>
          <main ref={main} className="curve-scroll-content live-scroll">
            <div
              className={
                'page-container ' +
                (variant === 'web'
                  ? 'analytics-page web-analytics-view'
                  : overview
                    ? 'overview-view overview-finished'
                    : admin
                      ? 'app-admin curve-team-page'
                      : variant + '-view')
              }
            >
              {variant === 'reports' ? <ReportHeader/> : variant === 'web' ? (
                <WebAnalyticsBanner onAction={action} hideActions={!project} />
              ) : variant ? (
                <HeroBanner
                  key={view}
                  hideActions={setup || (!project && variant !== 'projects')}
                  variant={variant}

                  showWebStat={false}
                  onAction={action}
                  connectionAction={
                    view === 'Integrations'
                      ? !configuring?'Connect a source':source === 'api'
                        ? 'Set up website tracking'
                        : 'Set up API telemetry'
                      : undefined
                  }
                  projectStats={{
                    total: projects.length,
                    collecting,
                    pending: Math.max(0, projects.length - collecting),
                  }}
                  heading={
                    variant === 'api'
                      ? {
                          label: 'API ANALYTICS',
                          title: 'Monitor your API',
                          subtitle: 'Inspect request volume, response times and errors by endpoint.',
                        }
                      : variant === 'integrations'
                        ? {
                            label: 'INTEGRATIONS',
                            title: 'Connect your stack to Curve',
                            subtitle: 'Set up website tracking and API telemetry, then verify incoming data.',
                          }
                        : undefined
                  }
                />
              ) : admin ? (
                <section className="hero-banner workspace-banner team-banner">
                  <WorkspaceNotifications />
                  <TeamBannerArt />
                  <div className="hero-content">
                    <div className="hero-tag">{project?.name || 'Workspace'}</div>
                    <h1 className="hero-title">{title}</h1>
                    <p className="hero-subtitle">{subtitle}</p>
                    {canManage && (
                      <button className="hero-btn-primary" onClick={() => action('invite')}>
                        <UserPlus size={14} /> Invite members
                      </button>
                    )}
                  </div>
                </section>
              ) : (
                <HeroBanner
                  variant="web"
                  showWebStat={false}
                  className="overview-ribbed-banner"
                  heading={{ label: overview ? 'Workspace overview' : project?.name || 'Curve', title, subtitle }}
                  artwork={
                    <>
                      <Suspense fallback={null}>
                        <Ribbed key={view} theme={overview ? 'ember' : settings ? 'frost' : 'solar'} />
                      </Suspense>
                      {growth != null && overview && (
                        <div title="Page view growth over completed UTC days">
                          <GrowthDial theme="ember" value={growth} />
                        </div>
                      )}
                    </>
                  }
                />
              )}
              <div className="live-ui live-body">{children}</div>
            </div>
          </main>
        </div>
        {tour && (
          <aside className="live-ui tour-pop" role="region" aria-label="Workspace tour" aria-live="polite">
            <button className="tour-x" aria-label="Close tour" onClick={() => setTour(false)}>
              <X />
            </button>
            <small>
              WORKSPACE TOUR · {step + 1} / {tourSteps.length}
            </small>
            <h3>{tourSteps[step][1]}</h3>
            <p>{tourSteps[step][2]}</p>
            <progress max={tourSteps.length} value={step + 1} />
            <footer>
              <button className="action" disabled={!step} onClick={() => onTour(step - 1)}>
                <ArrowLeft />
                Back
              </button>
              <button
                className="action primary"
                onClick={() => {
                  if (step === tourSteps.length - 1) {
                    setTour(false);
                    navigate('Overview');
                  } else onTour(step + 1);
                }}
              >
                {step === tourSteps.length - 1 ? 'Finish tour' : 'Next'}
                <ArrowRight />
              </button>
            </footer>
          </aside>
        )}
      </div>
    </NotificationContext.Provider>
  );
}
