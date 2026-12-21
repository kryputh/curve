import {useWorkspace,useProjectResource,type ProjectSettings} from '../connected/workspace';
import {api} from '../connected/api';
import {useEffect} from 'react';
import { lazy, Suspense, useState } from 'react';
import { ChevronRight, Globe2, Radio, PanelsTopLeft, Users, Plug } from 'lucide-react';
import { DataConfidencePage } from './DataConfidencePage';
import { useCurveFeedback } from '../components/CurveFeedback';
import { defaultRefresh } from '../components/analytics/useSampleAnalyticsStream';
import './workspace-options.css';

import {TeamAccessPage} from './TeamAccessPage';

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
  const {project,refresh}=useWorkspace();
  const {data,error}=useProjectResource<ProjectSettings>(view==='Settings'?'workspace-settings':null);
  const [draft,setDraft]=useState(settings);
  const [saving,setSaving]=useState(false);
  useEffect(()=>{if(data)setDraft(prev=>({...prev,name:data.name,timezone:data.timeZone,alerts:data.alerts}))},[data]);
  const readOnly=!!project&&(!data||!project.permissions?.configure);
  const [notice,setNotice]=useState('');
  useCurveFeedback(notice);
  if(view==='Team & access') return <TeamAccessPage workspaceName={project?.name??settings.name}/>;
  if(view==='Data confidence') return <DataConfidencePage onAction={onAction} timezone={settings.timezone}/>;
  const zones=['UTC','Africa/Lagos','Africa/Nairobi','Europe/London','Europe/Paris','Asia/Kolkata','Asia/Singapore','America/New_York','America/Los_Angeles'];
  return <form className="workspace-options" onSubmit={async event=>{
    event.preventDefault();
    if(!draft.name.trim())return;
    const next={...draft,name:draft.name.trim()};
    if(saving)return;
    if(project&&data&&!readOnly){
      setSaving(true);
      try{
        await api('/api/projects/'+project.id+'/workspace-settings',{method:'PATCH',body:JSON.stringify({expectedVersion:data.version,name:next.name,timeZone:next.timezone,alerts:data.alerts})});
        await refresh();
      }catch(e){setNotice((e as Error).message);return}finally{setSaving(false)}
    }
    onSettingsChange(project?{...settings,home:next.home,refreshMs:next.refreshMs}:next);
    setDraft(next);
    setNotice('Settings updated.');
    onClose?.();
  }}>
    {!onClose&&<h1>Workspace settings</h1>}
    <label><Users/><span>Workspace name<small>Shown on Team &amp; access</small></span>
      {error&&<span role="alert">{error}</span>}<input disabled={readOnly} required maxLength={60} value={draft.name} onChange={e=>setDraft({...draft,name:e.target.value})}/>
    </label>
    <label><PanelsTopLeft/><span>Start page<small>When you open Curve</small></span>
      <select value={draft.home??'Overview'} onChange={e=>setDraft({...draft,home:e.target.value})}>
        {['Overview','Web Analytics','API Analytics','Projects','Integrations','Reports','Data confidence'].map(name=><option key={name}>{name}</option>)}
      </select>
    </label>
    <label><Radio/><span>Refresh interval<small>Analytics and confidence charts</small></span>
      <select value={draft.refreshMs??defaultRefresh()} onChange={e=>setDraft({...draft,refreshMs:Number(e.target.value)})}>
        <option value={0}>Paused</option><option value={3000}>Every 3 seconds</option><option value={10000}>Every 10 seconds</option><option value={30000}>Every 30 seconds</option>
      </select>
    </label>
    <label><Globe2/><span>Time zone<small>Data confidence refresh time</small></span>
      <select disabled={readOnly} value={draft.timezone} onChange={e=>setDraft({...draft,timezone:e.target.value})}>
        {Array.from(new Set([...zones,draft.timezone])).map(zone=><option key={zone} value={zone}>{zone.replaceAll('_',' ')}</option>)}
      </select>
    </label>
    <button className="workspace-connections" type="button" onClick={()=>{onClose?.();onAction('manage-integrations')}}><Plug/>Manage integrations<ChevronRight/></button>
    <footer><button type="button" onClick={()=>{setDraft(settings);onClose?.()}}>{onClose?'Cancel':'Discard changes'}</button>
      <button type="submit" disabled={saving||!draft.name.trim()}>Save changes</button>
    </footer>
  </form>
}
