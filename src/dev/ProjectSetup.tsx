import { useEffect, useState } from 'react';
import { ArrowRight, Check, Copy, Eye, EyeOff, KeyRound, ShieldCheck } from 'lucide-react';
import {api} from "../connected/api";
import { type Project } from './DevelopmentApp';
import { ProjectSteps,type ProjectInput } from '../components/ProjectSteps';
export {hostFor} from '../components/ProjectSteps';
export type Source = 'web' | 'api';
type Props = {
  guard: { current: boolean };
  projects: Project[];
  cancel: () => void;
  complete: (project: Project, source: Source) => void;
  refresh: () => Promise<void>;
};

export function ProjectSetup({guard,projects,cancel,complete,refresh}:Props){
 const [source,choose]=useState<Source>('web');
 const [busy,setBusy]=useState(false);
 const [error,fail]=useState('');
  const [result, created] = useState<{ project: Project; apiKey: string }>();
  const [copied, setCopied] = useState(false);
  const [visible, reveal] = useState(false);
  const [saved, confirm] = useState(false);
  useEffect(() => {
    if (!busy && (!result || saved)) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = true;
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [busy, result, saved]);

 async function create({source,name,domain,network}:ProjectInput){
   guard.current=true;setBusy(true);
   try{
     const data=await api<{project:Project;apiKey:string}>('/api/projects',{method:'POST',body:JSON.stringify({name,domain,network})});
     choose(source);created(data);
     void refresh().catch(()=>fail('Project created. Refresh the directory after saving your key.'));
   }catch(err){guard.current=false;throw err}
   finally{setBusy(false)}
 }
 if(!result)return <ProjectSteps projects={projects} cancel={cancel} onCreate={create}/>;
 return <section className="project-creation live-panel cs-key">
   <h2>Save your project key</h2>
{result && (
              <>
                <p>
                  Keep this key in your server’s secret manager. It only appears once. Never paste it into website
                  code.
                </p>
                <div className="secret-row">
                  <KeyRound />
                  <input
                    readOnly
                    aria-label="Project write key"
                    type={visible ? 'text' : 'password'}
                    value={result.apiKey}
                    onFocus={(e) => e.target.select()}
                  />
                  <button
                    type="button"
                    aria-label={visible ? 'Hide key' : 'Show key'}
                    onClick={() => reveal(!visible)}
                  >
                    {visible ? <EyeOff /> : <Eye />}
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(result.apiKey);
                        setCopied(true);
                        fail('');
                      } catch {
                        fail('Show and select your key to copy it manually.');
                      }
                    }}
                  >
                    {copied ? <Check /> : <Copy />}
                    {copied ? 'Copied' : 'Copy'}
                  </button>
                </div>
                <label className="confirm-key">
                  <input type="checkbox" checked={saved} onChange={(e) => confirm(e.target.checked)} />
                  I’ve saved my key securely
                </label>
                <div className="next-note">
                  <ShieldCheck />
                  {result.project.enrollment === 'pending'
                    ? 'Your project needs approval before it can collect data.'
                    : 'Next, follow the installation steps and check for incoming data.'}
                </div>
              </>
            )}
   {error&&<p role="alert">{error}</p>}
   <button type="button" className="action primary" disabled={!saved} onClick={()=>complete(result.project,source)}>Set up {source==='web'?'website':'API'}<ArrowRight/></button>
 </section>
}