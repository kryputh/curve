import './report-art.css';
export {ReportBannerArt} from './ReportShader';
export function TemplatePrint({index}:{index:number}){
  return <div className="template-print" aria-hidden="true"><div>
    <b>curve.</b><i/><i/><svg viewBox="0 0 200 59">
      {index===0 ? <><circle cx="34" cy="29" r="20" fill="none" stroke="currentColor" strokeWidth="13" strokeDasharray="99 27"/><path d="M75 12h117M75 30h80M75 48h96" fill="none" stroke="currentColor" strokeWidth="8"/></> :
      index===1 ? <path d="M0 52 16 43 28 48 45 24 64 36 82 25 92 31 110 7 132 28 147 21 164 33 178 16 199 3" fill="none" stroke="currentColor" strokeWidth="4"/> :
      Array.from({length:45},(_,j)=><rect key={j} x={j*4.47} width="3" height={j%8===3?50:21+j%5*4} y={j%8===3?6:35-j%5*4} fill={j%8===3?'#dc2626':'currentColor'}/>)}
    </svg></div></div>
}
