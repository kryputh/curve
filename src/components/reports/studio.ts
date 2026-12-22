import {curveFetch} from '@/connected/api';
import type { ReportDraft } from '../records/report-model';

export type Metric = {value:number|null; unit:string};
type Source = 'web'|'api';
type Section = {
  web?: Record<string, Metric>;
  api?: Record<string, Metric>;
  statusCodes?: { status: number; count: number }[];
  methodology?: { notes:string[]; version:string };
  notes?:string;
  confidence?: {warnings?:{message:string}[]};
};
export type Document = {
  draft:ReportDraft; generatedAt:string; project:{name:string;id:string};
  sourceStatus:Partial<Record<Source,string>>;
  sections: Record<string,Section>;
  series?:{date:string; web?:number|null;api?:number|null}[];
  limitations:string[];digest?:string;
};
export type Entry = {id:string;document:Document;origin:'manual'|'scheduled'|'preview';proof?:string};
export type Schedule = {version?:number;id:string;title:string;frequency:string;next:string;enabled:boolean;recipients:string[];draft:ReportDraft};
export type Format = 'html'|'csv'|'json';
type Page<T>={items:T[];next:number|null};
export type Studio = {
  name:string;
  editable:boolean;
  sample?:boolean;
  list:(offset:number)=>Promise<Page<Entry>>;
  schedules:(offset:number)=>Promise<Page<Schedule>>;
  generate:(draft:ReportDraft)=>Promise<Entry>;
  save:(item:Entry)=>Promise<Entry>;
  schedule?:(config:Omit<Schedule,'id'>,existing?:Schedule)=>Promise<Schedule>;
  updateSchedule?:(s:Schedule,remove:boolean)=>Promise<Schedule|null>;
  download:(item:Entry,format:Format)=>Promise<void>;
};

export const day = (offset=0) => new Date(Date.now()+86400000*offset).toISOString().slice(0,10);
export const period = (d:ReportDraft) => [d.from,d.to].map(x=>new Date(x.slice(0,10)+'T00:00Z').toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'})).join(' – ');
export function reportDraft(name:string):ReportDraft {
  return {title:name+' usage report',type:'Project performance',from:day(-29),to:day(),web:true,api:true,charts:true,notes:'',
    sections:['Traffic & engagement','API performance','Errors & reliability','Data confidence','Methodology & notes']};
}
export function scheduleDraft(document:Document) {
  const {title,type,web,api,charts,sections,notes,from,to}=document.draft;
  return {title,type,web,api,charts,sections,notes,from,to};
}

export function projectStudio(project:{id:string;name:string;permissions?:Record<string,boolean>},api:<T>(path:string,init?:RequestInit)=>Promise<T>):Studio{
  const base='/api/projects/'+encodeURIComponent(project.id);
  const post=(data:unknown)=>({method:'POST',body:JSON.stringify(data)});
  const selected=({document,proof}:Entry)=>({document,proof});
  return {
    name:project.name,editable:!!project.permissions?.configure,
    async list(offset){
      const page=await api<{reports:Entry[];nextOffset:number|null}>(base+'/report-library?limit=20&offset='+offset);
      return {items:page.reports,next:page.nextOffset};
    },
    async schedules(offset){
      const page=await api<{schedules:Schedule[];nextOffset:number|null}>(base+'/report-schedules?limit=20&offset='+offset);
      return {items:page.schedules,next:page.nextOffset};
    },
    async generate(draft){
      const {report,proof}=await api<{report:Document;proof:string}>(base+'/reports/preview?studio=1',post({draft}));
      return {id:crypto.randomUUID(),document:report,proof,origin:'preview'};
    },
    async save(item){
      const {id,digest}=await api<{id:string;digest:string}>(base+'/report-library/save',post(selected(item)));
      if(digest!==item.document.digest)throw Error('The saved report does not match this preview.');
      return {...item,id,origin:'manual'};
    },
    async schedule(config,existing){
      if(existing)return (await api<{schedule:Schedule}>(base+'/report-schedules/'+existing.id,{method:'PATCH',body:JSON.stringify({...config,expectedVersion:existing.version})})).schedule;
      const {schedule}=await api<{schedule:Schedule}>(base+'/report-schedules',post(config));
      return schedule;
    },
    async updateSchedule(s,remove){
      const path=base+'/report-schedules/'+s.id;
      const body=JSON.stringify({expectedVersion:s.version,...(!remove&&{enabled:!s.enabled})});
      if(remove){await api(path,{method:'DELETE',body});return null}
      return (await api<{schedule:Schedule}>(path,{method:'PATCH',body})).schedule;
    },
    async download(item,format){
      const res=await curveFetch(base+'/report-library/export?format='+format,{...post(selected(item)),headers:{'Content-Type':'application/json'}});
      if(!res.ok)throw Error((await res.json().catch(()=>null))?.error||'Download failed.');
      const href=URL.createObjectURL(await res.blob());
      const link=document.createElement('a');
      link.href=href;
      link.download='curve-report-'+item.document.digest?.slice(0,12)+'.'+format;
      link.click();
      setTimeout(()=>URL.revokeObjectURL(href),30000);
    }
  };
}
