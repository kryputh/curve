import {useEffect,useState} from 'react';
import {HeroBanner} from '../components/HeroBanner';
import {ConnectionHub} from '../components/ConnectionHub';
import {IntegrationFlow} from '../components/IntegrationFlow';
import type {Integration} from '../dev/DevelopmentApp';
import {useWorkspace,useProjectResource,type Metrics} from '../connected/workspace';
import {api} from '../connected/api';
import './integrations-simple.css';

export type ProviderSettings={retention:string;sampling:string;enabled:boolean};

const COMPLETED_STORAGE_KEY='curve:completed-integrations';

function readCompleted():Partial<Record<'website'|'opentelemetry',boolean>>{
 try{
  const raw=sessionStorage.getItem(COMPLETED_STORAGE_KEY);
  return raw?JSON.parse(raw):{};
 }catch{return {};}
}

export function IntegrationsPage({onAction}:{onAction?:(action:string)=>void}){
 const {project,refresh}=useWorkspace();
 const [selected,choose]=useState<'website'|'opentelemetry'|'stellar'|null>(null);
 const [completed,setCompleted]=useState<Partial<Record<'website'|'opentelemetry',boolean>>>(readCompleted);
 const [error,fail]=useState('');
 const [busy,wait]=useState(false);
 const [key,issued]=useState('');
 const detail=useProjectResource<Integration>(project?'integration':null);
 const overview=useProjectResource<Metrics>(project?'overview?days=1':null,30000);
 const status=overview.data?.sourceStatus;
 useEffect(()=>{
   const handler=(event:Event)=>choose((event as CustomEvent).detail.id);
   const sidebarClick=(event:MouseEvent)=>{
     const btn=(event.target as Element|null)?.closest?.('aside button, nav button');
     if(btn && btn.textContent?.trim()==='Integrations') choose(null);
   };
   window.addEventListener('curve:integration-configure',handler);
   document.addEventListener('click',sidebarClick);
   return ()=>{
     window.removeEventListener('curve:integration-configure',handler);
     document.removeEventListener('click',sidebarClick);
   };
 },[]);
 function markConnected(channel:'website'|'opentelemetry'){
   setCompleted(prev=>{
     const next={...prev,[channel]:true};
     try{sessionStorage.setItem(COMPLETED_STORAGE_KEY,JSON.stringify(next));}catch{}
     return next;
   });
   choose(null);
 }
 async function provision(action:'web'|'rotate'|'revoke'){
   if(!project||busy)return;
   wait(true);fail('');
   try{
     const route=action==='web'?'web':action==='rotate'?'keys/rotate':'keys';
     const result=await api<{apiKey?:string}>('/api/projects/'+project.id+'/'+route,{method:action==='revoke'?'DELETE':'POST'});
     if(action!=='web')issued(result.apiKey??'');
     detail.refresh();overview.refresh();await refresh();
   }catch(e){fail((e as Error).message)}finally{wait(false)}
 }
 const webConnected=status?.web==='connected'||Boolean(completed.website);
 const apiConnected=status?.api==='connected'||Boolean(completed.opentelemetry);
 return <div className="page-container integrations-view workspace-finished">
  <HeroBanner variant="integrations" heading={{label:'Integrations',title:'Connect your project to Curve',subtitle:'Bring in your website, API and Stellar activity. Choose only what your project uses.'}} onAction={action=>action==='add-integration'?choose('opentelemetry'):onAction?.(action)}/>
  {(error||detail.error||overview.error)&&<p role="alert">{error||detail.error||overview.error}</p>}
  {(!selected||selected==='stellar')?<>
    <ConnectionHub status={{website:webConnected?'Connected':undefined,opentelemetry:apiConnected?'Connected':undefined}} open={choose}/>
    {project&&selected==='stellar'&&<p role="status">Stellar account linking is unavailable.</p>}
  </>:(
    <IntegrationFlow
      key={selected}
      channel={selected==='website'?'web':'api'}
      project={project??null}
      integration={detail.data??null}
      webStatus={webConnected?'connected':(status?.web??'unknown')}
      apiStatus={apiConnected?'connected':(status?.api??'unknown')}
      connectingWeb={busy}
      keyBusy={busy}
      issuedKey={key}
      loading={project?(overview.loading||detail.loading):false}
      onBack={()=>choose(null)}
      onComplete={()=>markConnected(selected)}
      onCheck={async()=>{if(project){overview.refresh();detail.refresh()}}}
      onConnectWeb={()=>provision('web')}
      onChangeKey={provision}
      onOpenAnalytics={()=>onAction?.(selected==='website'?'open-web':'open-api')}
      onCopy={async text=>{try{await navigator.clipboard.writeText(text);return true;}catch{fail('Select and copy the snippet manually.');return false;}}}
    />
  )}
 </div>;
}
