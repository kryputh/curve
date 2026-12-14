import { useEffect, useState, type CSSProperties } from 'react';
import { Globe2, Code2, ArrowRight, Check, Copy, ShieldCheck, Smartphone, ScrollText, Database, LockKeyhole } from 'lucide-react';
import { RiGlobalLine, RiCodeLine, RiPlanetLine } from '@remixicon/react';
import { HeroBanner } from '../components/HeroBanner';
import { Button } from '../components/base/buttons/button';
import { Modal, ModalHeader, ModalBody, ModalFooter } from '../components/base/modal/modal';
import { Input } from '../components/base/input/input';
import { useBrowserState } from '../lib/ui-state';
import { emitCurveNotice } from '../components/WorkspaceNotifications';
import {ConnectionHub} from '../components/ConnectionHub';
import './integrations-simple.css';
// Kept for previously implemented policy components. The legacy stored records are untouched.
export type ProviderSettings={retention:string;sampling:string;enabled:boolean};
type SourceId='website'|'opentelemetry'|'stellar';
type Draft={value:string;network:string;updatedAt:number};
const sources=[
 {id:'website' as const,name:'Website tracking',description:'Visits and page views',Icon:Globe2,modalIcon:RiGlobalLine,tag:'For web analytics',label:'Website address',placeholder:'https://your-project.com',help:'Enter the public address people visit to use your project.'},
 {id:'opentelemetry' as const,name:'API telemetry',description:'Requests and latency',Icon:Code2,modalIcon:RiCodeLine,tag:'For API analytics',label:'Service name',placeholder:'payments-api',help:'A short name for the API you want to measure.'},
 {id:'stellar' as const,name:'Stellar activity',description:'Optional on-chain data',Icon:ShieldCheck,modalIcon:RiPlanetLine,tag:'Optional',label:'Account or contract address',placeholder:'G... or C...',help:'Use a public Stellar address. Never enter a secret key.'},
];
export function IntegrationsPage({onAction}:{onAction?:(action:string)=>void}){
 const [drafts,setDrafts]=useBrowserState<Partial<Record<SourceId,Draft>>>('curve.ui.connection-drafts.v1',{});
 const [selected,setSelected]=useState<SourceId|null>(null),[value,setValue]=useState(''),[network,setNetwork]=useState('mainnet'),[step,setStep]=useState(1),[error,setError]=useState(''),[copied,setCopied]=useState(false);
 const source=sources.find(item=>item.id===selected);
 const choose=(id:SourceId)=>{const saved=drafts[id];setSelected(id);setValue(saved?.value??'');setNetwork(saved?.network??'mainnet');setStep(1);setError('');setCopied(false);};
 useEffect(()=>{const handler=(event:Event)=>{const id=(event as CustomEvent).detail?.id;choose(id==='stellar'?'stellar':id==='opentelemetry'?'opentelemetry':'website');};window.addEventListener('curve:integration-configure',handler);return()=>window.removeEventListener('curve:integration-configure',handler);},[drafts]);
 const next=()=>{let clean=value.trim();if(selected==='website'){try{const url=new URL(clean.includes('://')?clean:`https://${clean}`);if(!['http:','https:'].includes(url.protocol)||!url.hostname.includes('.'))throw Error();clean=url.origin;}catch{setError('Enter your website address, such as https://your-project.com.');return;}}else if(selected==='stellar'&&!/^[GC][A-Z2-7]{55}$/.test(clean)){setError('Enter a 56-character public account (G...) or contract (C...) address.');return;}else if(!clean){setError('Enter a service name to continue.');return;}setValue(clean);setError('');setStep(2);};
 const summary=source?`${source.name} setup\n${source.label}: ${value}\n${selected==='stellar'?`Network: ${network}\n`:''}${selected==='website'?'Install the Curve tracking code from your project installation settings before </head>.':selected==='opentelemetry'?'Configure your service with the project-issued Curve OpenTelemetry endpoint and credential.':'Link this public address to your project to include on-chain activity.'}\nSetup draft only. Collection is not verified.`:'';
 const save=()=>{if(!selected)return;setDrafts(current=>({...current,[selected]:{value,network,updatedAt:Date.now()}}));setSelected(null);emitCurveNotice({kind:'success',title:'Setup saved',description:'Your connection details are saved in this browser. Live collection has not been verified.'});};
 const copy=async()=>{try{await navigator.clipboard.writeText(summary);setCopied(true);}catch{setError('Clipboard unavailable. You can select the setup summary below.');}};
 const savedSources=sources.filter(item=>drafts[item.id]);
 const nextSource=sources.find(item=>item.id!=='stellar' && !drafts[item.id]);
 return <div className="page-container integrations-view workspace-finished">
  <HeroBanner variant="integrations" heading={{label:'Integrations',title:'Connect your project to Curve',subtitle:'Bring in your website, API and Stellar activity. Choose only what your project uses.'}} onAction={action=>action==='add-integration'?choose(nextSource?.id??'website'):action==='integration-guides'?onAction?.('integration-guides'):onAction?.(action)}/>
  <ConnectionHub preview status={Object.fromEntries(savedSources.map(s=>[s.id,'Setup saved']))} open={choose}/>
  <Modal isOpen={selected!==null} onOpenChange={open=>{if(!open)setSelected(null);}} className="boardui-team-scope" size="md" aria-label="Connect a source">
   <ModalHeader title={source?.name??'Connect a source'} description={`Step ${step} of 2 - ${step===1?'Your details':'Setup instructions'}`} icon={source?.modalIcon}/>
   <ModalBody>{source&&<div className="simple-setup-body">{step===1?<><Input label={source.label} value={value} onChange={setValue} placeholder={source.placeholder} hint={source.help} autoFocus/>{selected==='stellar'&&<fieldset className="simple-network-choice"><legend>Network</legend>{['mainnet','testnet'].map(item=><label key={item}><input type="radio" name="network" checked={network===item} onChange={()=>setNetwork(item)}/>{item==='mainnet'?'Mainnet':'Testnet'}</label>)}</fieldset>}<p className="text-body-2-regular text-text-secondary">{source.tag}. Curve handles the analytics service; you only connect your project.</p></>:<><div className="simple-setup-destination"><source.Icon size={20}/><div><strong>{value}</strong><span>{source.tag}</span></div></div><ol className="simple-setup-instructions">{(selected==='website'?['Open your website editor or codebase.','Add the tracking code issued for your Curve project before the closing </head> tag.','Publish your website and visit a page to send the first event.']:selected==='opentelemetry'?['Ask the person who maintains your API to enable OpenTelemetry.','Use the collector endpoint and credential issued for your Curve project.','Make a request to your API, then check collection in Curve.']:['Confirm the address belongs to the project you want to measure.','Use the selected network when linking the address to your project.','Curve can then include public activity for that address.']).map((text,i)=><li key={text}><span>{i+1}</span>{text}</li>)}</ol><p className="text-body-2-regular text-text-secondary">This saves your setup details. It does not claim the source is connected or generate a working credential.</p><Button variant="secondary" size="small" onClick={copy} leadingIcon={undefined}>{copied?'Copied':'Copy setup instructions'}</Button>{error.startsWith('Clipboard')&&<textarea aria-label="Setup summary" value={summary} readOnly/>}</>}{error&&<p role="alert" className="simple-setup-error">{error}</p>}</div>}</ModalBody>
   <ModalFooter><Button variant="secondary" onClick={()=>step===2?setStep(1):setSelected(null)}>{step===2?'Back':'Cancel'}</Button><Button onClick={()=>step===1?next():save()}>{step===1?'Continue':'Save setup'}</Button></ModalFooter>
  </Modal>
 </div>;
}
