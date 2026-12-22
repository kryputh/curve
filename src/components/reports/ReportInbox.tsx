import {Spinner} from '@/components/ui/spinner-1'
import {useEffect,useRef,useState,type ReactNode} from 'react';
import {ArrowLeft,CalendarClock,Check,Download,FileText,Plus,Bookmark} from 'lucide-react';
import {BoardTabs} from '../BoardUIControls';
import {HeroBanner} from '../HeroBanner';
import {ReportBannerArt} from './ReportOverview';
import {ReportTables} from './ReportTables';
import {CurveFeedback,useCurveFeedback} from '../CurveFeedback';
import '../../pages/records-workspace.css';
import {AppDialog} from '../AppDialog';
import {day,period,reportDraft,scheduleDraft,type Entry,type Schedule,type Studio} from './studio';
import {ReportReader} from './ReportReader';
import './report-inbox.css';

const tabs=['Report Studio','Saved Reports','Scheduled Reports'];
const status:Record<string,string>={connected:'Connected',synthetic:'Sample data','not-configured':'Not configured','awaiting-data':'Awaiting data',unavailable:'Unavailable'};
type Panel='generate'|'schedule'|null;
export function ReportHeader({tab=0}:{tab?:number}){
  return <HeroBanner variant="reports" className="report-hero" artwork={<ReportBannerArt/>}
    heading={{label:'Reports',title:['Report studio','Saved reports','Scheduled reports'][tab],
      subtitle:['Choose your sources and shape the report as you go.','Reopen, edit or download a saved snapshot.','Manage recurring reports and upcoming runs.'][tab]}}/>;
}
export function ReportInbox({studio,start,onStart,layout=false}:{studio:Studio;layout?:boolean;start?:boolean;onStart?:()=>void}){
  const [tab,setTab]=useState(0);
  const [items,setItems]=useState<Entry[]>([]);
  const [selected,setSelected]=useState('');
  const [schedules,setSchedules]=useState<Schedule[]>([]);
  const [offset,setOffset]=useState<number|null>(null);
  const [nextSchedules,setNextSchedules]=useState<number|null>(null);
  const [loading,setLoading]=useState(true);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [notice,setNotice]=useState('');
  const [panel,setPanel]=useState<Panel>(null);
  useCurveFeedback(notice);
  const [editing,edit]=useState<Schedule>();
  const [mobileReader,setReader]=useState(false);
  const reader=useRef<HTMLElement>(null);
  const [retry,reload]=useState(0);
  const current=items.find(row=>row.id===selected);
  const doc=current?.document;
  const list=tab===1?items.filter(item=>item.origin!=='preview'):items;
  const [draft,setDraft]=useState(()=>reportDraft(studio.name));
  const canGenerate=studio.editable;
  function select(item:Entry){
    setSelected(item.id);setReader(true);setNotice('');
    requestAnimationFrame(()=>{reader.current?.scrollTo(0,0);reader.current?.focus({preventScroll:true})});
  }
  function changeTab(i:number){
    setTab(i);setReader(false);setNotice('');
    if(i===1&&current?.origin==='preview')setSelected(items.find(r=>r.origin!=='preview')?.id??'');
    if(i===0&&!selected)setSelected(items[0]?.id??'');
  }
  function open(kind:Panel){
    if(kind==='schedule'&&(!studio.schedule||!current)){window.dispatchEvent(new CustomEvent('curve:notice',{detail:{title:'No reports available.',kind:'info'}}));return}
    edit(undefined);setPanel(kind);setError('');setNotice('');
    if(kind==='generate')setDraft(reportDraft(studio.name));
  }
  useEffect(()=>{
    if(start&&canGenerate){open('generate');onStart?.()}
  },[start,canGenerate]);
  useEffect(()=>{
    let active=true;
    setLoading(true);setError('');
    studio.list(0).then(page=>{
      if(!active)return;
      setItems(page.items);setOffset(page.next);
      const linked=new URLSearchParams(location.search).get('report');
      setSelected((page.items.find(r=>r.id===linked)??page.items[0])?.id??'');
    }).catch(e=>{if(active)setError(e.message)}).finally(()=>{if(active)setLoading(false)});
    return ()=>{active=false};
  },[studio,retry]);
  useEffect(()=>{

    let active=true;
    studio.schedules(0).then(page=>{
      if(active){setSchedules(page.items);setNextSchedules(page.next)}
    }).catch(e=>{if(active)setError(e.message)});
    return ()=>{active=false};
  },[studio,retry]);
  async function perform(fn:()=>Promise<void>){
    if(busy)return;
    setBusy(true);setError('');setNotice('');
    try{await fn()}catch(e){setError(e instanceof Error?e.message:'The report action failed.')}
    finally{setBusy(false)}
  }
  function pdf(item:Entry){
    void perform(async()=>{const {savePdf}=await import('./savePdf');savePdf(item.document)});
  }
  function save(){
    if(!current||current.origin!=='preview'||!studio.editable)return;
    void perform(async()=>{
      const saved=await studio.save(current);
      setItems(old=>old.map(r=>r.id===current.id?saved:r));select(saved);
      const {savePdf}=await import('./savePdf');savePdf(saved.document);
    });
  }
  useEffect(()=>{
    function handle(e:Event){
      const {action}=(e as CustomEvent).detail;
      if(action==='generate-report'&&canGenerate)open('generate');
      else if(!current)return;
      else if(action==='save-report')save();
      else if(action==='schedule-report')open('schedule');
      else if(action?.startsWith('export-'))pdf(current);
    }
    window.addEventListener('curve:report-action',handle);
    return ()=>window.removeEventListener('curve:report-action',handle);
  });
  const generate=<button className="ri-button ri-primary" disabled={busy||loading} onClick={()=>open('generate')}><Plus/>Generate Report</button>;
  const message=error?<p className="ri-error" role="alert">{error}</p>:null;
  let body:ReactNode=null;
  if(panel==='generate')body=<form onSubmit={event=>{
    event.preventDefault();
    void perform(async()=>{
      const result=await studio.generate({...draft,title:draft.title.trim(),sections:draft.sections.filter(s=>s!=='API performance'||draft.api).filter(s=>s!=='Traffic & engagement'||draft.web)});
      setItems(old=>[result,...old]);setTab(0);select(result);setPanel(null);
    });
  }}>
    <label>Report name<input required maxLength={160} value={draft.title} onChange={e=>setDraft({...draft,title:e.target.value})}/></label>
    <div className="ri-dates">{(['from','to'] as const).map(field=><label key={field}>{field==='from'?'From':'To'} (UTC)
      <input required type="date" min={field==='to'?draft.from:undefined} max={field==='from'?draft.to:day()} value={draft[field]} onChange={e=>setDraft({...draft,[field]:e.target.value})}/></label>)}</div>
    <fieldset><legend>Sources</legend>{(['web','api'] as const).map(k=><label key={k}><input type="checkbox" checked={draft[k]} onChange={()=>setDraft({...draft,[k]:!draft[k]})}/>{k==='web'?'Web Analytics':'API Performance'}</label>)}</fieldset>
    {!draft.web&&!draft.api&&<p>Select at least one source.</p>}
    <button className="ri-button ri-primary" disabled={busy||!draft.title.trim()||(!draft.web&&!draft.api)}>{busy?'Generating…':'Generate'}</button>
  </form>;
  if(panel==='schedule'&&(doc||editing))body=studio.schedule?<form onSubmit={event=>{
    event.preventDefault();
    const data=new FormData(event.currentTarget);
    const next=String(data.get('next'));
    if(next<=day()){setError('Choose a future date in UTC.');return}
    void perform(async()=>{
      const saved=await studio.schedule!({title:editing?.title??doc!.draft.title,frequency:String(data.get('frequency')),next,enabled:true,recipients:String(data.get('recipients')).split(',').map(s=>s.trim()),draft:editing?.draft??scheduleDraft(doc!)},editing);
      setSchedules(old=>[saved,...old.filter(s=>s.id!==saved.id)]);setPanel(null);changeTab(2);setNotice('Schedule saved.');
    });
  }}>
    <p>{editing?.title??doc?.draft.title}</p>
    <label>First run at midnight UTC<input name="next" type="date" min={day(1)} defaultValue={editing?.next.slice(0,10)??day(1)} required/></label>
    <label>Repeat<select name="frequency" defaultValue={editing?.frequency}>{['Weekly','Monthly','Quarterly'].map(v=><option key={v}>{v}</option>)}</select></label>
    <label>Recipients<input type="email" name="recipients" defaultValue={editing?.recipients.join(", ")} multiple required placeholder="name@example.com"/></label>
    <p>Each run covers the preceding period. The scheduler must be running. Email delivery requires a configured sender.</p>
    <button disabled={busy} className="ri-button ri-primary">Save schedule</button>
  </form>:<p>This preview has no scheduler. Open a connected project to schedule a report.</p>;
  return <>
    {layout||studio.sample?<ReportHeader tab={tab}/>:<CurveFeedback/>}
    <div className="ri" aria-busy={busy||loading}>
    <div className="ri-nav"><BoardTabs label="Report views">{tabs.map((name,i)=><button key={name} disabled={busy} role="tab" className={i===tab?'active':''} aria-selected={i===tab} onClick={()=>changeTab(i)}>{name}</button>)}</BoardTabs>
      {tab!==0&&canGenerate&&<button className="ri-button ri-primary" onClick={()=>open('generate')}><Plus/>New report</button>}
    </div>
    {!panel&&error&&<div className="ri-message">{message}<button onClick={()=>{if(!items.length)reload(n=>n+1);setError('')}}>{items.length?'Dismiss':'Retry'}</button></div>}
    {loading&&!items.length?<Spinner size={32} className="mx-auto my-8"/>:tab!==0?<ReportTables scheduled={tab===2} schedules={schedules} items={items.filter(r=>r.origin!=='preview')} editable={studio.editable||!studio.name}
      onView={r=>{setTab(0);select(r)}} onDownload={pdf}
      onEdit={r=>{open('generate');setDraft(scheduleDraft(r.document))}}
      onShare={r=>perform(async()=>{const link=new URL(location.href);link.searchParams.set('report',r.id);await navigator.clipboard.writeText(link.href);setNotice('Report link copied. Access is required.')})}
      onSchedule={s=>{
        if(!s||!studio.schedule){open('schedule');return}
        edit(s);setPanel('schedule');
      }}
      onChange={(s,remove)=>perform(async()=>{
        if(!studio.updateSchedule){setNotice('No project connected yet.');return}
        if(remove&&!window.confirm('Delete this schedule?'))return;
        const updated=await studio.updateSchedule(s,remove);
        setSchedules(rows=>rows.flatMap(row=>row.id!==s.id?[row]:updated?[updated]:[]));
      })}
      more={tab===1?offset:nextSchedules} onMore={()=>perform(async()=>{
        if(tab===1&&offset!==null){const page=await studio.list(offset);setItems(old=>[...old,...page.items]);setOffset(page.next)}
        if(tab===2&&nextSchedules!==null){const page=await studio.schedules(nextSchedules);setSchedules(old=>[...old,...page.items]);setNextSchedules(page.next)}
      })}/>: <div className="ri-inbox" data-reader={mobileReader&&!!current}>
      <aside aria-label="Report list">
        {tab===0&&canGenerate&&generate}
        <div className="ri-list">{list.map(r=><button key={r.id} disabled={busy} aria-current={selected===r.id?'true':undefined} onClick={()=>select(r)}>
          <FileText/><span><strong>{r.document.draft.title}</strong><small>{period(r.document.draft)}</small>
          {r.origin!=='manual'&&<em>{r.origin==='scheduled'?'Scheduled':'Unsaved'}</em>}</span>
        </button>)}
        {offset!=null&&<button className="ri-button" onClick={()=>perform(async()=>{const page=await studio.list(offset);setItems(old=>[...old,...page.items]);setOffset(page.next)})}>Load more</button>}</div>
        {!list.length&&(
          <div className="ri-aside-empty">
            <div className="ri-aside-skeleton" aria-hidden="true">
              {[0,1,2].map(index=>(
                <div className="ri-ghost-row" key={index}>
                  <span className="ri-ghost-icon"><FileText size={14} strokeWidth={1.75}/></span>
                  <span className="ri-ghost-lines">
                    <i/>
                    <b/>
                  </span>
                </div>
              ))}
            </div>
            <h3>No reports available</h3>
            <p>{canGenerate?'Choose dates and sources to generate a report.':'Reports generated for this project will appear here.'}</p>
          </div>
        )}
      </aside>
      <article ref={reader} tabIndex={-1} className="ri-reader" aria-label="Report reader">
        {doc&&current?<><button className="ri-back ri-button" onClick={()=>setReader(false)}><ArrowLeft/>Back to reports</button>
          <header><div><span>{doc.project.name}</span><h2>{doc.draft.title}</h2><p>{period(doc.draft)} · UTC</p></div>
          <div className="ri-tools">
            {studio.editable&&<button className="ri-button" disabled={busy||current.origin!=='preview'} onClick={save}>{current.origin==='preview'?<><Bookmark/>Save PDF</>:<><Check/>Saved</>}</button>}
            {studio.editable&&<button className="ri-button" disabled={busy} onClick={()=>open('schedule')}><CalendarClock/>Schedule</button>}
            {(!studio.editable||current.origin!=='preview')&&<button className="ri-button ri-primary" disabled={busy} onClick={()=>pdf(current)}><Download/>Download PDF</button>}
          </div></header>
          <div className="ri-sources">{(['web','api'] as const).map(k=><span key={k} data-state={doc.sourceStatus[k]}>{k==='web'?'Web':'API'} · {doc.draft[k]?(status[doc.sourceStatus[k]??'']??'Unavailable'):'Excluded'}</span>)}</div>
          <ReportReader doc={doc}/>
        </>:<div className="ri-empty"><FileText/><h2>No reports yet</h2><p>{canGenerate?'Generate a report to see your project’s traffic and API performance.':'A project administrator can generate the first report.'}</p></div>}
      </article>
    </div>}
    <AppDialog open={panel!==null} title={panel==='generate'?'Generate Report':'Schedule report'} onClose={()=>{if(!busy)open(null)}}>
      <div className="ri-dialog">{body}{message}</div>
    </AppDialog>
  </div></>
}

export function UnconnectedReports(){
  const [notice,setNotice]=useState('');
  const [tab,setTab]=useState(0);
  useCurveFeedback(notice);
  return <div className="ri">
    <CurveFeedback/>
    <BoardTabs label="Report views">{tabs.map((name,i)=><button key={name} role="tab" aria-selected={i===tab} className={i===tab?'active':''} onClick={()=>{setTab(i);setNotice('')}}>{name}</button>)}</BoardTabs>
    {tab===2?<div className="ri-empty-schedule"><button className="ri-button" onClick={()=>window.dispatchEvent(new CustomEvent('curve:notice',{detail:{title:'No reports available.',kind:'info'}}))}><Plus/>Add schedule</button></div>:<div className="ri-message">No project connected yet.</div>}
  </div>
}
