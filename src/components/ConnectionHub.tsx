import { useState, type CSSProperties } from 'react';
import { ArrowRight, Check, Globe2, LockKeyhole, Smartphone, ScrollText, Database } from 'lucide-react';
import { ToolMesh,type ToolMeshCategory } from './ui/tool-mesh';
import { integrationBrandArtwork } from './integration-brand-assets';
import './connection-hub.css';

const mesh: ToolMeshCategory[]=integrationBrandArtwork.map(app=>({job:app?.name??'Curve',tools:[app?{name:app.name,logo:app.src,fullColor:true}:{name:'Curve',logo:'/curve-mark.svg'}]}));
const channels=[
 {id:'website',name:'Website tracking',description:'Visits and page views',hint:'Add the tracking script to your website, then open a page and check for your first visit.'},
 {id:'opentelemetry',name:'API telemetry',description:'Requests and latency',hint:'Set your server environment variables, import CDK before your HTTP server starts and send a request.'},
 {id:'stellar',name:'Stellar activity',description:'Optional on-chain data',hint:'Choose a Stellar network and enter an account or contract address.'}
] as const;
type Channel=typeof channels[number]['id'];
const future=[
 {name:'Mobile apps',detail:'App sessions',Icon:Smartphone,color:'#7c3aed'},
 {name:'Server logs',detail:'Log-based events',Icon:ScrollText,color:'#b45309'},
 {name:'Data imports',detail:'Historical metrics',Icon:Database,color:'#087c9b'}
];

export function ConnectionHub({preview=false,status={},open}:{preview?:boolean;status?:Partial<Record<Channel,string>>;open?:(id:Channel)=>void}){
 const [info,explain]=useState<Channel|null>(null);
 const next=channels.find(c=>c.id!=='stellar'&&!status[c.id]);
 const active=channels.filter(c=>status[c.id]);
 const selected=channels.find(c=>c.id===info);
 return <div className="connection-hub">
  <section className="hub-list">
    <header><h2>Project connections</h2><p>Choose the sources your project uses.</p></header>
    {channels.map(({id,name,description})=>{
      const disabled=!preview&&id==='stellar';
      return <div className="hub-row" key={id}>
       {id==='website'?<Globe2 color="#2563eb"/>:<img src={id==='stellar'?'/brands/stellar.svg':'/brands/opentelemetry.svg'} alt=""/>}
       <div><strong>{name}</strong><small>{description}</small>{status[id]&&<small className="hub-connected"><Check/>{status[id]}</small>}</div>
       {disabled?<span><LockKeyhole/>Coming soon</span>:<button type="button" aria-label={name+' '+description+' '+(open?(status[id]?'Manage':'Connect'):'How it works')} onClick={()=>open?open(id):explain(id===info?null:id)}>{open?(status[id]?'Manage':'Connect'):info===id?'Close':'How it works'}</button>}
      </div>
    })}
    {future.map(({name,detail,Icon,color})=><div className="hub-row" key={name}><Icon color={color}/><div><strong>{name}</strong><small>{detail}</small></div><span><LockKeyhole/>Coming soon</span></div>)}
  </section>
  <section className="hub-surface">
   <div className="hub-copy">
    <span className="hub-label"><i/>Source setup</span>
    <h2>{selected?.name??(active.length? active.length+' source'+(active.length===1?'':'s')+(preview?' saved':' connected'):'Choose what to measure')}</h2>
    <p>{selected?.hint??(active.length?(preview?'Setup drafts are saved in this browser. No live data is being sent.':'Check your connections and verify incoming data for this project.'):'Track website visits with a script or measure requests and latency with CDK.')}</p>
    {open ? <button type="button" className="hub-start" onClick={()=>open(next?.id??'website')}>{!next?'Manage website tracking':next.id==='website'?'Set up website tracking':'Set up API telemetry'}<ArrowRight/></button>:<p className="hub-hint">Create a project in the sidebar to start collecting data.</p>}
   </div>
   <div className="hub-art" aria-hidden="true"><ToolMesh categories={mesh} accent="#15803d" fadeInto="#f6faf7" style={{'--color-foreground':'#111111'} as CSSProperties}/></div>
  </section>
 </div>
}