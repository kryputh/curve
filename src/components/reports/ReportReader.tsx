import { useId } from 'react';
import { Globe2, Braces } from 'lucide-react';
import type { Document, Metric } from './studio';

const labels:Record<string,string>={pageviews:'Page views',visitors:'Estimated visitors',sessions:'Sessions',bounceRate:'Bounce rate',avgDuration:'Average session',apiRequests:'Requests',successRate:'Success rate',errorRate:'Error rate',p50Latency:'Median latency',p95Latency:'p95 latency'};
const fields={web:['pageviews','visitors','sessions','bounceRate','avgDuration'],api:['apiRequests','successRate','errorRate','p50Latency','p95Latency']};
const units:Record<string,string>={percent:'%',milliseconds:' ms',seconds:' s'};
function number(metric?:Metric){
  return metric?.value==null?'Unavailable':metric.value.toLocaleString('en-US',{maximumFractionDigits:15})+(units[metric.unit]??'');
}
function metrics(doc:Document,key:'web'|'api'){
  const state=doc.sourceStatus[key];
  if(state!=='connected'&&state!=='synthetic')return {};
  return {...doc.sections[key==='web'?'Traffic & engagement':'API performance']?.[key],...doc.sections['Errors & reliability']?.[key]};
}
function Trend({doc,source}:{doc:Document;source:'web'|'api'}){
  const id=useId();
  const values=doc.series??[];
  const present=values.flatMap(row=>row[source]==null?[]:[row[source]]);
  if(!present.length)return null;
  const peak=Math.max(...present,1);
  const step=520/values.length;
  const label=source==='web'?'Daily page views':'Daily requests';
  return <figure className="ri-trend">
    <figcaption>{label}</figcaption>
    <svg viewBox="0 0 520 96" preserveAspectRatio="none" role="img" aria-label={label}>
      <defs><linearGradient id={id} x2="0" y2="1"><stop stopColor="currentColor"/><stop offset="1" stopColor="currentColor" stopOpacity=".55"/></linearGradient></defs>
      {[10,38,66,94].map(y=><path key={y} d={'M0 '+y+'H520'} stroke="#dce2e3" strokeDasharray="3 4"/>)}
      {values.map((point,i)=>{
        const v=point[source];if(v==null)return null;
        const h=v*86/peak,w=Math.min(step*.72,32);
        return <rect key={point.date} x={step*(i+.5)-w/2} y={94-h} height={h||1} width={w} rx={Math.min(w/3,2)} fill={'url(#'+id+')'}><title>{point.date} · {v.toLocaleString('en-US')}</title></rect>
      })}
    </svg>
    <div><span>{values[0].date.slice(0,10)}</span><span>{values.length>1?values.at(-1)?.date.slice(0,10):''}</span></div>
    <details><summary>Daily values</summary><div className="ri-days"><table><tbody>{values.map(point=><tr key={point.date}><th scope="row">{point.date.slice(0,10)}</th><td>{point[source]?.toLocaleString('en-US')??'Unavailable'}</td></tr>)}</tbody></table></div></details>
  </figure>
}

export {labels,fields,number,metrics};
export function ReportReader({doc}:{doc:Document}){
  const web=metrics(doc,'web'),api=metrics(doc,'api');
  const methodology=doc.sections['Methodology & notes'];
  const warnings=doc.sections['Data confidence']?.confidence?.warnings??[];
  const statusCodes=doc.sections['API performance']?.statusCodes;
  const summary=[
    web.pageviews?.value!=null?'The site recorded '+number(web.pageviews)+' page views'+(web.visitors?.value!=null?' from '+number(web.visitors)+' estimated visitors':'')+'.':'',
    api.apiRequests?.value!=null?'The API handled '+number(api.apiRequests)+' requests'+(api.errorRate?.value!=null?' with a '+number(api.errorRate)+' error rate':'')+'.':''
  ].filter(Boolean).join(' ');
  return <>
    <section className="ri-brief"><h3>Summary</h3><p>{summary||'Traffic totals are unavailable for the selected sources and dates.'}</p>
      {methodology?.notes&&<p>{methodology.notes}</p>}</section>
    {(['web','api'] as const).map(key=>{
      if(!doc.draft[key])return null;
      const data=key==='web'?web:api;
      const chart=doc.series?.some(row=>row[key]!=null)&&data[key==='web'?'pageviews':'apiRequests']?.value!=null;
      return <section key={key} className={'ri-block ri-'+key}>
        <h3>{key==='web'?<><Globe2/>Web Analytics</>:<><Braces/>API Performance</>}</h3>
        <div className="ri-data">
          {chart?<Trend doc={doc} source={key}/>:<div className="ri-missing">{doc.draft.charts?'Daily trend unavailable for this period.':'Daily trends were excluded from this report.'}</div>}
          <table aria-label={key==='web'?'Web analytics metrics':'API performance metrics'}><tbody>
            {fields[key].map(k=><tr key={k}><th scope="row">{labels[k]}</th><td>{number(data[k])}</td></tr>)}
          </tbody></table>
        </div>
        {key==='api'&&api.apiRequests?.value!=null&&!!statusCodes?.length&&<details><summary>HTTP status codes</summary><table><tbody>{statusCodes.map(s=><tr key={s.status}><th scope="row">HTTP {s.status}</th><td>{s.count.toLocaleString('en-US')}</td></tr>)}</tbody></table></details>}
      </section>
    })}
    <section className="ri-notes"><h3>Methodology and limitations</h3>
      {methodology?.methodology?.notes?.map((note,i)=><p key={i}>{note}</p>)}
      {warnings.map((w,i)=><p key={i}>{w.message}</p>)}
      {doc.limitations.map((l,i)=><p key={i}>{l}</p>)}
      {doc.digest&&<details><summary>Report digest</summary><code>{doc.digest}</code></details>}
    </section>
  </>
}
