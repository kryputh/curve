import {useWorkspace} from './connected/workspace';
import { PreviewInterval } from './components/analytics/useSampleAnalyticsStream';
import { PopoverFocusLayer } from './components/PopoverFocusLayer';
import './styles/boardui-app.css';
import { CurveSettingsModal } from './components/CurveSettingsModal';
import { CurveFeedback } from './components/CurveFeedback';
import { emitCurveNotice } from './components/WorkspaceNotifications';
import { memo, useState, useEffect, useLayoutEffect, useCallback, useRef, type ComponentRef } from 'react';
import { Plus, FolderClosed } from 'lucide-react';
import SimpleBar from 'simplebar-react';
import 'simplebar-react/dist/simplebar.min.css';
import { Sidebar, type AppView } from './components/Sidebar';
import { WorkspaceNotifications, WorkspaceNotificationsProvider } from './components/WorkspaceNotifications';
import { CommandPalette, appViews } from './components/CommandPalette';
import { WebAnalyticsPage } from './pages/WebAnalyticsPage';
import { ApiAnalyticsPage } from './pages/ApiAnalyticsPage';
import { EvidenceRoomPage } from './pages/EvidenceRoomPage';
import { IntegrationsPage } from './pages/IntegrationsPage';
import { ProjectsPage } from './pages/ProjectsPage';
import { ReportsPage } from './pages/ReportsPage';
import { OverviewPage } from './pages/OverviewPage';
import { WorkspaceAdminPage, initialSettings } from './pages/WorkspaceAdminPage';
import { ResourcePage } from './pages/ResourcePage';
import { useBrowserState } from './lib/ui-state';
import { useWorkspaceScrolling } from './components/WorkspaceMotion';

const StableSidebar = memo(Sidebar);
const PageContent = memo(function PageContent({creating,currentView,settings,onSettingsChange,onNavigate,onAction}: {creating:boolean;currentView:AppView;settings:typeof initialSettings;onSettingsChange:(settings:typeof initialSettings)=>void;onNavigate:(view:AppView)=>void;onAction:(action:string)=>void}) {
  switch (currentView) {
    case 'Overview': return <OverviewPage onNavigate={onNavigate} onAction={onAction}/>;
    case 'Web Analytics': return <WebAnalyticsPage onAction={onAction}/>;
    case 'API Analytics': return <ApiAnalyticsPage onAction={onAction}/>;
    case 'Evidence Room': return <EvidenceRoomPage onAction={onAction}/>;
    case 'Integrations': return <IntegrationsPage onAction={onAction}/>;
    case 'Projects': return <ProjectsPage creating={creating} onAction={onAction} onSelectProject={()=>onNavigate('Web Analytics')}/>;
    case 'Reports': return <ReportsPage onAction={onAction}/>;
    case 'Team & access': case 'Settings': case 'Data confidence': return <WorkspaceAdminPage key={currentView} view={currentView} settings={settings} onSettingsChange={onSettingsChange} onAction={onAction}/>;
    case 'Documentation': case 'Support': return <ResourcePage key={currentView} view={currentView} onAction={onAction}/>;
  }
});

const viewToHash = Object.fromEntries(appViews.map(view=>[view,`#${view.toLowerCase().replaceAll(' & ','-').replaceAll(' ','-')}`])) as Record<AppView,string>;
const hashToView = Object.fromEntries(Object.entries(viewToHash).map(([view,hash])=>[hash,view])) as Record<string,AppView>;
const getInitialView = ():AppView => {
  if(window.location.hash) return hashToView[window.location.hash.toLowerCase()] || 'Overview';
  try {
    const home=JSON.parse(localStorage.getItem('curve.ui.workspace-settings.v1')||'{}').home;
    if(appViews.includes(home)) return home;
  } catch { /* No stored preference. */ }
  return 'Overview';
};


export default function App() {
  const [currentView,setCurrentView]=useState<AppView>(getInitialView);
  const [settings,setSettings]=useBrowserState('curve.ui.workspace-settings.v1',initialSettings);
  const [commandOpen,setCommandOpen]=useState(false);
  const [settingsOpen,setSettingsOpen]=useState(false);
  const [creating,setCreating]=useState(false);
  const {projects:directory,account,project,select,guard}=useWorkspace();
  const [toast,setToast]=useState('');
  const pageScroll=useRef<ComponentRef<typeof SimpleBar>>(null);
  const pendingAction=useRef<{view:AppView;eventName:string;detail:unknown}|null>(null);
  useEffect(()=>{if(toast){emitCurveNotice({kind:/fail|error|could not/i.test(toast)?'error':/connect|preview|draft/i.test(toast)?'info':'success',title:toast});setToast('');}},[toast]);
  useWorkspaceScrolling();
  const navigateTo=useCallback((view:AppView)=>{if(guard.current)return;if(view==='Settings'){setSettingsOpen(true);return;}setCreating(false);setCurrentView(view);if(window.location.hash!==viewToHash[view])history.pushState(null,'',viewToHash[view]);},[guard]);
  useEffect(()=>{const handle=()=>{if(guard.current){history.replaceState(null,'',viewToHash[currentView]);return;}const next=getInitialView();if(next!=='Projects')setCreating(false);setCurrentView(next)};window.addEventListener('hashchange',handle);window.addEventListener('popstate',handle);return()=>{window.removeEventListener('hashchange',handle);window.removeEventListener('popstate',handle)};},[currentView,guard]);
  useLayoutEffect(()=>{pageScroll.current?.getScrollElement()?.scrollTo({top:0,behavior:'instant'});document.title=`${currentView} · Curve`;},[currentView,creating]);
  useEffect(()=>{const handle=(event:KeyboardEvent)=>{if((event.metaKey||event.ctrlKey)&&event.key.toLowerCase()==='k'){event.preventDefault();setCommandOpen(current=>!current);}};window.addEventListener('keydown',handle);return()=>window.removeEventListener('keydown',handle);},[]);
  useEffect(()=>{if(!toast)return;const timer=setTimeout(()=>setToast(''),4500);return()=>clearTimeout(timer);},[toast]);
  useEffect(()=>{const action=pendingAction.current;if(action?.view===currentView){pendingAction.current=null;window.dispatchEvent(new CustomEvent(action.eventName,{detail:action.detail}));}},[currentView]);
  const dispatchAfterNavigation=useCallback((view:AppView,eventName:string,detail:unknown)=>{if(view===currentView){window.dispatchEvent(new CustomEvent(eventName,{detail}));return;}pendingAction.current={view,eventName,detail};navigateTo(view);},[navigateTo,currentView]);
  const openProject=useCallback((id:string)=>{if(guard.current)return;select(id);navigateTo('Overview')},[navigateTo,select,guard]);
  const handleAction=useCallback((action:string)=>{
    if(action==='add-project'){if(guard.current)return;navigateTo('Projects');setCreating(true);return;}
    if(action==='project-directory'){setCreating(false);return;}
    if(action==='setup-api'||action==='setup-web'){dispatchAfterNavigation('Integrations','curve:integration-configure',{id:action==='setup-api'?'opentelemetry':'website'});return;}
    if(action==='add-integration'){dispatchAfterNavigation('Integrations','curve:integration-configure',{id:currentView==='API Analytics'?'opentelemetry':'website'});return;}
    const routes:Record<string,AppView>={'open-web':'Web Analytics','open-api':'API Analytics','manage-integrations':'Integrations','integration-guides':'Documentation','documentation':'Documentation','support':'Support','data-confidence':'Data confidence','settings':'Settings','projects':'Projects','view-projects':'Projects','view-evidence':'Evidence Room','view-reports':'Reports'};
    if(routes[action]){navigateTo(routes[action]);return;}
    if(['generate-report','save-report','export-report','schedule-report'].includes(action)||action.startsWith('export-')){dispatchAfterNavigation('Reports','curve:report-action',{action});return;}
    console.warn('Unmapped workspace action',action);
  },[navigateTo,dispatchAfterNavigation,currentView]);
  const hasBanner = ['Overview','Web Analytics','API Analytics','Evidence Room','Integrations','Projects','Reports','Team & access','Data confidence'].includes(currentView);
  return <WorkspaceNotificationsProvider onNavigate={navigateTo}><div className="curve-app-layout reference-workspace navbar-free-workspace boardui-team-scope layout-preview">
    <StableSidebar currentView={currentView} onNavigate={navigateTo} account={account} projectName={project?.name??"Projects"} projectMenu={<>
      {directory.map(item=><button key={item.id} onClick={()=>openProject(item.id)}><FolderClosed size={14}/><span>{item.name}</span></button>)}
      <button onClick={()=>handleAction('add-project')}><Plus size={14}/>Create project</button>
    </>}/>
    <div className={`curve-main-area${hasBanner ? '' : ' banner-free-page'}`}>
      {!hasBanner && <div className="page-corner-controls"><WorkspaceNotifications/></div>}
      <SimpleBar ref={pageScroll} autoHide={false} className="page-scroll" ariaLabel={`${currentView} content`}><main key={currentView==='Projects'?currentView:currentView+':'+(project?.id??'')} className="curve-scroll-content workspace-route-enter">
        <PreviewInterval.Provider value={settings.refreshMs}><PageContent creating={creating} currentView={currentView} settings={settings} onSettingsChange={setSettings} onNavigate={navigateTo} onAction={handleAction}/></PreviewInterval.Provider>
      </main></SimpleBar>
    </div>
    <CommandPalette open={commandOpen} onClose={()=>setCommandOpen(false)} onNavigate={navigateTo} onAction={handleAction} onOpenProject={openProject}/>
    <PopoverFocusLayer/>
    <CurveFeedback/>
    <CurveSettingsModal key={project?.id} isOpen={settingsOpen} onClose={()=>setSettingsOpen(false)} settings={settings} onSettingsChange={setSettings} onAction={handleAction}/>

  </div></WorkspaceNotificationsProvider>;
}
