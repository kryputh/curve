import {LoadingScreen} from '@/components/ui/spinner-1'
import {PreviewInterval} from '../components/analytics/useSampleAnalyticsStream';
import { createContext, useCallback, useContext, useEffect, useRef, useMemo, useState, type ReactNode } from 'react';
import {api} from './api';
import type {Project} from '../dev/DevelopmentApp';

export type Account = {signOut?:()=>void; name:string; role:string; id:string};
type Directory = {projects:Project[]; account:Account};
type Workspace = Directory & {
  project?:Project;
  select:(id:string)=>void;
  selectCreated:(project:Project)=>void;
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
const Measurements=createContext<Map<string,{data:unknown;time:number}>|null>(null);
export function WorkspaceProvider({children,signOut,initialUser}:{children:ReactNode;signOut?:()=>void;initialUser?:Account}){
  const [directory,setDirectory]=useState<Directory>();
  const [id,select]=useState(()=>new URL(location.href).searchParams.get('project')??'');
  const selectCreated=useCallback((created:Project)=>{
    // The POST returned a real project. The permissions refresh may still be in flight.
    setDirectory(d=>!d||d.projects.some(p=>p.id===created.id)?d:{...d,projects:[...d.projects,created]});
    select(created.id);
  },[]);
  const [error,fail]=useState('');
  const guard=useRef(false);
  const version=useRef(0);
  const refresh=useCallback(async()=>{
    const current=++version.current;
    const [{user},{projects}]=await Promise.all([
      initialUser?{user:initialUser}:api<{user:Account}>('/api/auth/me'),
      api<{projects:Project[]}>('/api/projects')
    ]);
    if(current!==version.current)return;
    setDirectory({account:{...user,signOut},projects:projects.filter(p=>!p.isDemo)});
    fail('');
  },[signOut,initialUser]);
  useEffect(()=>{
    const expired=()=>{version.current++;setDirectory(undefined);select('');fail('Sign in to access this workspace.')};
    window.addEventListener('curve:expired',expired);
    void refresh().catch(e=>fail(prev=>prev||e.message));
    return ()=>{version.current++;window.removeEventListener('curve:expired',expired)};
  },[refresh]);
  const cache=useMemo(()=>new Map<string,{data:unknown;time:number}>(),[directory,id]);
  if(!directory&&!error)return <LoadingScreen/>
  if(!directory)return <main className="wu-empty" role="status">{error}{error&&<button className="wu-button" onClick={()=>location.reload()}>Retry</button>}</main>;
  const project=directory.projects.find(p=>p.id===id)??directory.projects[0];
  return <Context.Provider value={{...directory,project,select,selectCreated,refresh,guard}}><DirectoryContext.Provider value={directory.projects}><Measurements.Provider value={cache}>{children}</Measurements.Provider></DirectoryContext.Provider></Context.Provider>;
}

// A response belongs only to the exact project, query and resource requested.
// Serial refresh avoids request overlap when an upstream source is slow.
export function useResource<T>(path:string|null,interval=0){
  const store=useContext(Measurements);
  const cache=path&&/^\/api\/projects\/[^/]+\/(overview|growth|endpoints|endpoint-history)\?/.test(path)?store:null;
  const preferred=useContext(PreviewInterval);
  if(interval && preferred!=null)interval=preferred===0?0:Math.max(3000,preferred);
  const [result,set]=useState<{path:string;data?:T;error?:string}>();
  const loadNow=useRef<()=>Promise<void>>(async()=>{});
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
        if(!controller.signal.aborted){
          if(cache){
            cache.delete(path);
            if(cache.size>=24)cache.delete(cache.keys().next().value!);
            cache.set(path,{data,time:Date.now()});
          }
          set({path,data});
        }
      }catch(e){
        if(!controller.signal.aborted)cache?.delete(path);
        if(!controller.signal.aborted)set({path,error:e instanceof Error?e.message:'Unable to load measurements'});
      }finally{
        pending=false;
        if(interval&&!controller.signal.aborted&&!document.hidden)timer=window.setTimeout(load,interval);
      }
    }
    const visible=()=>{if(document.hidden)window.clearTimeout(timer);else void load()};
    if(interval)document.addEventListener('visibilitychange',visible);
    loadNow.current=load;
    void load();
    return ()=>{loadNow.current=async()=>{};controller.abort();window.clearTimeout(timer);document.removeEventListener('visibilitychange',visible)};
  },[cache,interval,path,revision]);
  const hit=path?cache?.get(path):undefined;
  const current=result?.path===path?result:hit&&Date.now()-hit.time<30000?{data:hit.data as T,error:undefined}:undefined;
  return {data:current?.data,error:current?.error,loading:!!path&&!current,refresh,reload:()=>loadNow.current()};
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
