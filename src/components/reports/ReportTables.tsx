import {useState} from 'react';
import {Download,Eye,FileText,Pause,Pencil,Play,Plus,Search,Share2,Trash2} from 'lucide-react';
import {CommandSearch} from '../BoardUIControls';
import AnimatedDropdown,{dropdownOptions} from '../ui/animated-dropdown';
import {period,type Entry,type Schedule} from './studio';

type Props={
  scheduled:boolean; schedules:Schedule[];items:Entry[];editable:boolean;
  onView:(item:Entry)=>void;onEdit:(item:Entry)=>void;onShare:(item:Entry)=>void;onDownload:(item:Entry)=>void;
  onSchedule:(s?:Schedule)=>void;onChange:(s:Schedule,remove:boolean)=>void;
  more:number|null;onMore:()=>void;
};
const date=(value:string)=>new Date(value).toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'});

export function ReportTables(p:Props){
  const [query,search]=useState('');
  const [sort,order]=useState('Last updated');
  const rows=p.items.filter(r=>r.document.draft.title.toLowerCase().includes(query.trim().toLowerCase()));
  if(sort==='Name')rows.sort((a,b)=>a.document.draft.title.localeCompare(b.document.draft.title));
  const columns=p.scheduled?['Report','Frequency','Recipients','Next configured date','Status','Actions']:['Report','Period','Updated','Sources','Actions'];
  return <div className="records-page ri-library">
    <section className="records-panel">
      <div className="records-panel-head">
        {p.scheduled?<><h2>Scheduled reports</h2>{p.schedules.length>0&&p.editable&&<button className="records-button" onClick={()=>p.onSchedule()}><Plus size={13}/>Add schedule</button>}</>:
        <><h2>Saved reports <span className="records-count">{p.items.length}{p.more!==null?'+':''}</span></h2>
          <div className="records-actions"><CommandSearch><Search size={14}/><input aria-label="Search saved reports" placeholder="Search reports..." value={query} onChange={e=>search(e.target.value)}/></CommandSearch>
            <AnimatedDropdown label="Sort saved reports" value={sort} onValueChange={order} options={dropdownOptions(['Last updated','Name'])}/></div></>}
      </div>
      {p.scheduled&&!p.schedules.length?<div className="ri-empty-schedule">{p.editable&&<button className="records-button" onClick={()=>p.onSchedule()}><Plus size={14}/>Add schedule</button>}</div>:<div className="ri-overflow"><table className="records-data-table"><thead><tr>{columns.map(name=><th key={name}>{name}</th>)}</tr></thead>
      <tbody>{p.scheduled?p.schedules.map(s=><tr key={s.id}>
        <td><strong>{s.title}</strong></td><td>{s.frequency}</td><td>{s.recipients.join(', ')}</td><td>{date(s.next)}</td>
        <td><span className="ri-config" data-on={s.enabled}>{s.enabled?'Configured':'Paused'}</span></td>
        <td>{p.editable&&<>
          <button className="records-icon-button" aria-label="Edit schedule" onClick={()=>p.onSchedule(s)}><Pencil/></button>
          <button className="records-icon-button" aria-label={s.enabled?'Pause schedule':'Resume schedule'} onClick={()=>p.onChange(s,false)}>{s.enabled?<Pause/>:<Play/>}</button>
          <button className="records-icon-button" aria-label="Delete schedule" onClick={()=>p.onChange(s,true)}><Trash2/></button>
        </>}</td></tr>):
        rows.map(r=><tr key={r.id}><td><button className="ri-open" onClick={()=>p.onView(r)}><FileText/><span><strong>{r.document.draft.title}</strong><small>{r.document.draft.type}</small></span></button></td>
          <td>{period(r.document.draft)}</td><td>{date(r.document.generatedAt)}</td><td>{[r.document.draft.web&&'Web',r.document.draft.api&&'API'].filter(Boolean).join(' + ')}</td>
          <td><button className="records-icon-button" aria-label="View report" onClick={()=>p.onView(r)}><Eye/></button>
          <button className="records-icon-button" aria-label="Download" onClick={()=>p.onDownload(r)}><Download/></button>
          <button className="records-icon-button" aria-label="Copy report link" onClick={()=>p.onShare(r)}><Share2/></button>
          {p.editable&&<button className="records-icon-button" aria-label="Edit as new report" onClick={()=>p.onEdit(r)}><Pencil/></button>}</td></tr>)}
      {!(p.scheduled?p.schedules:rows).length&&<tr><td colSpan={columns.length}>{p.scheduled?'No scheduled reports.':query?'No matching reports.':'No saved reports.'}</td></tr>}
      </tbody></table></div>}
      {p.more!==null&&<button className="records-button" onClick={p.onMore}>Load more</button>}
    </section>
  </div>
}
