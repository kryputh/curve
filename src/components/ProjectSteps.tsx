import {useEffect,useRef,useState,type FormEvent} from 'react';
import {ArrowLeft, ArrowRight, Check, CodeXml, Globe2, Layers3, Pencil, Radio, X} from 'lucide-react';
import './project-steps.css';

export type ProjectInput = {name:string;domain:string;network:string;source:'web'|'api'};
const sources = [
  {
    id: 'web',
    title: 'Website tracking',
    text: 'Measure visits, page views and referrals with a script in your site header.',
    icon: Globe2,
  },
  {
    id: 'api',
    title: 'API telemetry',
    text: 'Track request volume, latency and errors with CDK or OpenTelemetry.',
    icon: CodeXml,
  },
] as const;

export function hostFor(input: string) {
  const raw = input
    .trim()
    .replace(/^https?:\/\//i, '')
    .replace(/\/$/, '');
  if (!raw || raw.length > 253 || /[\s/?#@\\]/.test(raw)) return '';
  const [host, port, ...more] = raw.split(':');
  if (more.length || (port !== undefined && (!/^\d+$/.test(port) || +port < 1 || +port > 65535))) return '';
  if (host.split('.').some((label) => !/^([a-z\d]|[a-z\d][a-z\d-]{0,61}[a-z\d])$/i.test(label))) return '';
  if (
    /^[\d.]+$/.test(host) &&
    (host.split('.').length !== 4 || host.split('.').some((x) => +x > 255 || String(+x) !== x))
  )
    return '';
  return host.toLowerCase() + (port ? ':' + Number(port) : '');
}


const steps=['Project name','Website domain','Stellar network','Data source','Review'];
const headings=['Name your project','Where does it run?','Choose a network','What will you track first?','Review your project'];
type Props={projects:{domain:string;network:string}[];cancel:()=>void;onCreate:(input:ProjectInput)=>Promise<void>|void;preview?:boolean};
export function ProjectSteps({projects,cancel,onCreate,preview}:Props){
 const [step,go]=useState(0);
 const [name,setName]=useState('');
 const [domain,setDomain]=useState('');
 const [network,setNetwork]=useState('mainnet');
 const [source,choose]=useState<ProjectInput['source']>('web');
 const [error,fail]=useState('');
 const [busy,setBusy]=useState(false);
 const lock=useRef(false);
 const target=useRef<HTMLHeadingElement>(null);
 const host=hostFor(domain);
 const values=[name.trim(),host,network==='mainnet'?'Mainnet':'Testnet',source==='web'?'Website tracking':'API telemetry'];
 const jump=(n:number)=>{fail('');go(n)};
 useEffect(()=>{target.current?.focus({preventScroll:true})},[step]);
 async function submit(e:FormEvent){
   e.preventDefault();
   if(lock.current)return;
   if(!name.trim())return fail('Enter a project name.');
   if(step>=1&&!host)return fail('Enter a hostname without a path, query or credentials.');
   if(step>=2&&projects.some(p=>p.domain.toLowerCase()===host&&p.network===network))return fail('This domain is already in your projects on '+values[2]+'. Choose another network or change the domain.');
   if(step<4)return jump(step+1);
   lock.current=true;setBusy(true);fail('');
   try{await onCreate({name:name.trim(),domain:host,network,source})}
   catch(err){fail((err as Error).message)}
   finally{setBusy(false);lock.current=false}
 }
 return <section className="project-creation curve-setup">
   <form onSubmit={submit}>
    <header><span>New project</span><button type="button" onClick={cancel} disabled={busy}><X/>Cancel</button></header>
    <div className="cs-stage" key={step}>
     <h2 ref={target} tabIndex={-1}>{headings[step]}</h2>
     <p>{['Choose a name your team will recognize in the project list.','Enter the hostname of your website or API.','Keep production traffic separate from test activity.','You can add the other source later in Integrations.',preview?'This preview saves the project in this browser.':'After creating the project, save your private write key.'][step]}</p>
     {step===0&&<label>Project name<div className="cs-field"><Layers3/><input maxLength={80} value={name} placeholder="Orbit Payments" autoComplete="off" onChange={e=>{fail('');setName(e.target.value)}}/></div></label>}
     {step===1&&<label>Domain<div className="cs-field"><Globe2/><input maxLength={265} value={domain} placeholder="app.example.org" spellCheck={false} autoCapitalize="none" onChange={e=>{fail('');setDomain(e.target.value)}}/></div></label>}
     {step===2&&<div className="cs-options">{['mainnet','testnet'].map((n,i)=><button type="button" key={n} aria-label={i?'Testnet':'Mainnet'} aria-pressed={network===n} onClick={()=>{fail('');setNetwork(n)}}><Radio/><span>{i?'Testnet':'Mainnet'}<small>{i?'Test and development activity':'Production activity'}</small></span>{network===n&&<Check/>}</button>)}</div>}
     {step===3&&<div className="cs-options">{sources.map(s=><button type="button" key={s.id} aria-pressed={source===s.id} onClick={()=>choose(s.id)}><s.icon/><span>{s.title}<small>{s.text}</small></span>{source===s.id&&<Check/>}</button>)}</div>}
     {step===4&&<dl>{values.map((v,i)=><div key={i}><dt>{steps[i]}</dt><dd>{v}</dd><button type="button" aria-label={'Edit '+steps[i]} disabled={busy} onClick={()=>jump(i)}><Pencil/></button></div>)}</dl>}
     {error&&<p role="alert">{error}</p>}
    </div>
    <footer>{step>0&&<button type="button" disabled={busy} onClick={()=>jump(step-1)}><ArrowLeft/>Back</button>}<button type="submit" disabled={busy}>{busy?'Creating…':step===4?'Create project':'Continue'}<ArrowRight/></button></footer>
   </form>
   <aside aria-label="Project setup progress">
     <h3>Setup progress <span>{step} / {steps.length}</span></h3>
     <ol>{steps.map((title,i)=><li key={title} data-state={step>i?'completed':step===i?'active':'inactive'}>
       <button type="button" aria-current={step===i?'step':undefined} onClick={()=>jump(i)} disabled={i>=step||busy}><b>{step>i?<Check/>:i+1}</b><span>{title}{step>i&&<small>{values[i]}</small>}</span></button>
     </li>)}</ol>
   </aside>
 </section>
}