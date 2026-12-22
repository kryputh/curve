import {useEffect,useRef,useState} from 'react';
import {HeroBanner} from '../components/HeroBanner';
import {ConnectionHub} from '../components/ConnectionHub';
import {IntegrationFlow} from '../components/IntegrationFlow';
import type {Integration} from '../dev/DevelopmentApp';
import {useWorkspace,useProjectResource,type Metrics} from '../connected/workspace';
import {api} from '../connected/api';
import './integrations-simple.css';

export type ProviderSettings={retention:string;sampling:string;enabled:boolean};

export function IntegrationsPage({onAction}:{onAction?:(action:string)=>void}){
 const {project,refresh}=useWorkspace();
 const [selected,choose]=useState<'website'|'opentelemetry'|'stellar'|null>(null);
 const requested=useRef(false);
 const [error,fail]=useState('');
 const [checking,setChecking]=useState(false);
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
 // Only prepare a tracker after the user explicitly enters website setup.
 useEffect(()=>{
   if(selected!=='website'){requested.current=false;return;}
   if(project?.domain && !requested.current && !detail.data?.script && detail.data?.canProvision){
     requested.current=true;
     void provision('web');
   }
 },[selected,project?.id,detail.data]);
 async function provision(action:'web'|'rotate'|'revoke'){
   if(!project||busy)return;
   wait(true);fail('');
   try{
     const route=action==='web'?'web':action==='rotate'?'keys/rotate':'keys';
     const result=await api<{apiKey?:string}>('/api/projects/'+project.id+'/'+route,{method:action==='revoke'?'DELETE':'POST'});
     if(action!=='web')issued(result.apiKey??'');
     detail.refresh();overview.refresh();if(action!=='web')await refresh();
   }catch(e){fail((e as Error).message)}finally{wait(false)}
 }
 const webConnected=status?.web==='connected' && (overview.data?.metrics?.pageviews??0)>0;
 const apiConnected=status?.api==='connected';
 return <div className="page-container integrations-view workspace-finished">
  <HeroBanner variant="integrations" heading={{label:'Integrations',title:'Connect your project to Curve',subtitle:'Bring in your website, API and Stellar activity. Choose only what your project uses.'}} onAction={action=>action==='add-integration'?choose('opentelemetry'):onAction?.(action)}/>
  {(error||detail.error||overview.error)&&<p role="alert">{error||detail.error||overview.error}</p>}
  {selected==='website'&&!project?.domain?<div className="wu-empty" role="status">
    <h3>Create a project first</h3>
    <p>Website tracking uses the domain saved on your project.</p>
    <button className="wu-button" onClick={()=>onAction?.('add-project')}>Create project</button>
    <button className="wu-button" onClick={()=>choose(null)}>Back</button>
  </div>:(!selected||selected==='stellar')?<>
    <ConnectionHub status={{website:webConnected?'Connected':undefined,opentelemetry:apiConnected?'Connected':undefined}} open={choose}/>
    {project&&selected==='stellar'&&<p role="status">Stellar account linking is unavailable.</p>}
  </>:(
    <IntegrationFlow
      key={selected}
      channel={selected==='website'?'web':'api'}
      project={project??null}
      integration={detail.data??null}
      webStatus={webConnected?'connected':'awaiting-data'}
      apiStatus={apiConnected?'connected':(status?.api??'unknown')}
      connectingWeb={busy||detail.loading}
      keyBusy={busy}
      issuedKey={key}
      loading={checking||overview.loading||detail.loading}
      onBack={()=>choose(null)}
      onComplete={()=>choose(null)}
      onCheck={async()=>{
        setChecking(true);
        try{await overview.reload()}finally{setChecking(false)}
      }}
      onConnectWeb={()=>provision('web')}
      onChangeKey={provision}
      onOpenAnalytics={()=>onAction?.(selected==='website'?'open-web':'open-api')}
      onCopy={async text=>{try{await navigator.clipboard.writeText(text);return true;}catch{fail('Select and copy the snippet manually.');return false;}}}
    />
  )}
 </div>;
}
