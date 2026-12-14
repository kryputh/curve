import { lazy, Suspense, useState } from 'react';
import { ChevronRight, Globe2, Radio, PanelsTopLeft, Users, Plug } from 'lucide-react';
import { DataConfidencePage } from './DataConfidencePage';
import { useCurveFeedback } from '../components/CurveFeedback';
import { defaultRefresh } from '../components/analytics/useSampleAnalyticsStream';
import './workspace-options.css';

const TeamAccessPage = lazy(() => import('./TeamAccessPage').then(module => ({ default: module.TeamAccessPage })));

export type WorkspaceSettings = { name: string; timezone: string; retention: string; excludeBots: boolean; stripQueries: boolean; alerts: boolean; refreshMs?: number; home?: string };
export const initialSettings: WorkspaceSettings = { name: 'Stellar ecosystem', timezone: 'UTC', retention: '90 days', excludeBots: true, stripQueries: true, alerts: true };

type Props = {
  view: 'Team & access' | 'Settings' | 'Data confidence';
  settings: WorkspaceSettings;
  onSettingsChange: (settings: WorkspaceSettings) => void;
  onAction: (action:string) => void;
  onClose?: () => void;
};

export function WorkspaceAdminPage({view,settings,onSettingsChange,onAction,onClose}:Props) {
  const [draft,setDraft]=useState(settings);
  const [notice,setNotice]=useState('');
  useCurveFeedback(notice);
  if(view==='Team & access') return <Suspense fallback={<div role="status">Loading team…</div>}><TeamAccessPage workspaceName={settings.name}/></Suspense>;
  if(view==='Data confidence') return <DataConfidencePage onAction={onAction} timezone={settings.timezone}/>;
  const zones=['UTC','Africa/Lagos','Africa/Nairobi','Europe/London','Europe/Paris','Asia/Kolkata','Asia/Singapore','America/New_York','America/Los_Angeles'];
  return <form className="workspace-options" onSubmit={event=>{
    event.preventDefault();
    if(!draft.name.trim())return;
    const next={...draft,name:draft.name.trim()};
    onSettingsChange(next);
    setDraft(next);
    setNotice('Settings updated for this browser.');
    onClose?.();
  }}>
    {!onClose&&<h1>Workspace settings</h1>}
    <label><Users/><span>Workspace name<small>Shown on Team &amp; access</small></span>
      <input required maxLength={60} value={draft.name} onChange={e=>setDraft({...draft,name:e.target.value})}/>
    </label>
    <label><PanelsTopLeft/><span>Start page<small>When you open Curve</small></span>
      <select value={draft.home??'Overview'} onChange={e=>setDraft({...draft,home:e.target.value})}>
        {['Overview','Web Analytics','API Analytics','Projects','Integrations','Reports','Data confidence'].map(name=><option key={name}>{name}</option>)}
      </select>
    </label>
    <label><Radio/><span>Preview updates<small>Analytics and confidence charts</small></span>
      <select value={draft.refreshMs??defaultRefresh()} onChange={e=>setDraft({...draft,refreshMs:Number(e.target.value)})}>
        <option value={0}>Paused</option><option value={3000}>Every 3 seconds</option><option value={10000}>Every 10 seconds</option><option value={30000}>Every 30 seconds</option>
      </select>
    </label>
    <label><Globe2/><span>Time zone<small>Data confidence refresh time</small></span>
      <select value={draft.timezone} onChange={e=>setDraft({...draft,timezone:e.target.value})}>
        {Array.from(new Set([...zones,draft.timezone])).map(zone=><option key={zone} value={zone}>{zone.replaceAll('_',' ')}</option>)}
      </select>
    </label>
    <button className="workspace-connections" type="button" onClick={()=>{onClose?.();onAction('manage-integrations')}}><Plug/>Manage integrations<ChevronRight/></button>
    <footer><button type="button" onClick={()=>{setDraft(settings);onClose?.()}}>{onClose?'Cancel':'Discard changes'}</button>
      <button type="submit" disabled={!draft.name.trim()}>Save changes</button>
    </footer>
  </form>
}
