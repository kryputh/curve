import {LoadingScreen} from '@/components/ui/spinner-1'
import {PreviewInterval} from '../components/analytics/useSampleAnalyticsStream';
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import {api} from './api';
import type {Project} from '../dev/DevelopmentApp';

type Account = {signOut?:()=>void; name:string; role:string; id:string};
type Directory = {projects:Project[]; account:Account};
type Workspace = Directory & {
  project?:Project;
  select:(id:string)=>void;
  refresh:()=>Promise<void>;
  guard: {current:boolean};
};
export const DirectoryContext=createContext<Project[]>([]);
const Context = createContext<Workspace | null>(null);
export function useWorkspace(){
  const value=useContext(Context);
  if(!value) throw new Error('Workspace provider required');
  return value;
}
export function WorkspaceProvider({children,signOut}:{children:ReactNode;signOut?:()=>void}){
  const [directory,setDirectory]=useState<Directory>();
  const [id,select]=useState(()=>new URL(location.href).searchParams.get('project')??'');
  const [error,fail]=useState('');
  const guard=useRef(false);
  const version=useRef(0);
  const refresh=useCallback(async()=>{
    const current=++version.current;
    const {user}=await api<{user:Account}>('/api/auth/me');
    const {projects}=await api<{projects:Project[]}>('/api/projects');
    if(current!==version.current)return;
    setDirectory({account:{...user,signOut},projects:projects.filter(p=>!p.isDemo)});
    fail('');
  },[signOut]);
  useEffect(()=>{
    const expired=()=>{version.current++;setDirectory(undefined);select('');fail('Sign in to access this workspace.')};
    window.addEventListener('curve:expired',expired);
    void refresh().catch(e=>fail(prev=>prev||e.message));
    return ()=>{version.current++;window.removeEventListener('curve:expired',expired)};
  },[refresh]);
  if(!directory&&!error)return <LoadingScreen/>
  if(!directory)return <main className="wu-empty" role="status">{error}{error&&<button className="wu-button" onClick={()=>location.reload()}>Retry</button>}</main>;
  const project=directory.projects.find(p=>p.id===id)??directory.projects[0];
  return <Context.Provider value={{...directory,project,select,refresh,guard}}><DirectoryContext.Provider value={directory.projects}>{children}</DirectoryContext.Provider></Context.Provider>;
}

// A response belongs only to the exact project, query and resource requested.
// Serial refresh avoids request overlap when an upstream source is slow.
export function useResource<T>(path:string|null,interval=0){
  const preferred=useContext(PreviewInterval);
  if(interval && preferred!=null)interval=preferred===0?0:Math.max(3000,preferred);
  const [result,set]=useState<{path:string;data?:T;error?:string}>();
  const [revision,update]=useState(0);
  const refresh=useCallback(()=>update(i=>i+1),[]);
  useEffect(()=>{
    if(!path)return;
    const controller=new AbortController();
    let timer:number|undefined;
    let pending=false;
    async function load(){
      if(!path||pending||controller.signal.aborted)return;
      window.clearTimeout(timer);
      pending=true;
      try{
        const data=await api<T>(path,{signal:controller.signal});
        if(!controller.signal.aborted)set({path,data});
      }catch(e){
        if(!controller.signal.aborted)set({path,error:e instanceof Error?e.message:'Unable to load measurements'});
      }finally{
        pending=false;
        if(interval&&!controller.signal.aborted&&!document.hidden)timer=window.setTimeout(load,interval);
      }
    }
    const visible=()=>{if(document.hidden)window.clearTimeout(timer);else void load()};
    if(interval)document.addEventListener('visibilitychange',visible);
    void load();
    return ()=>{controller.abort();window.clearTimeout(timer);document.removeEventListener('visibilitychange',visible)};
  },[interval,path,revision]);
  const current=result?.path===path?result:undefined;
  return {data:current?.data,error:current?.error,loading:!!path&&!current,refresh};
}
export function useProjectResource<T>(route:string|null,interval=0){
  const {project}=useWorkspace();
  return useResource<T>(project&&route?'/api/projects/'+encodeURIComponent(project.id)+'/'+route:null,interval);
}
export function periodQuery(range:{from:Date;to:Date},preset?:string){
  const days:Record<string,number>={'24 hours':1,'7 days':7,'1 month':30,'Last 24 hours':1,'Last 7 days':7,'Last 30 days':30,'Last 90 days':90};
  const day=(d:Date)=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
  return preset&&days[preset]?'days='+days[preset]:'from='+day(range.from)+'&to='+day(range.to);
}
export type WebHistory={series:{date:string;dailyVisitors:number;visits:number|null;bounces:number|null;totalDuration:number|null}[]};
export type ProjectSettings={version:number;name:string;timeZone:string;alerts:boolean};
export type Metrics={
  metrics:Record<string,number|null>;
  series:{date:string;web:number|null;api:number|null}[];
  pages:{path:string;views:number}[];
  endpoints:{path:string;requests:number;errorRate:number;p95Latency:number|null}[];
  recentEvents:{id:string;path:string;timestamp:string;status?:number;source:string;type:string}[];
  sourceStatus:{web:string;api:string};
  quality:{duplicate:number;invalid:number;lastEventAt:string|null};
  web?:Record<string,unknown>;
};
