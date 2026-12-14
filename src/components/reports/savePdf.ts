import {jsPDF} from 'jspdf';
import {metrics,fields,labels,number} from './ReportReader';
import {period,type Document} from './studio';

export function savePdf(report:Document){
  const pdf=new jsPDF({unit:'pt',format:'a4',compress:true});
  const {draft,sections}=report;
  let y=42;
  function space(height:number){
    if(y+height>795){pdf.addPage();y=44}
  }
  function line(text:string,size=10,bold=false){
    pdf.setFont('helvetica',bold?'bold':'normal').setFontSize(size);
    for(const row of pdf.splitTextToSize(text,500)){
      space(size*1.5);
      pdf.text(row,46,y);
      y+=size*1.48;
    }
  }
  pdf.setTextColor('#10271d');
  line('curve.    /    '+report.project.name,13,true);
  y+=10;
  line(draft.title,22,true);
  line(period(draft)+' UTC');
  line('Generated '+report.generatedAt);
  for(const key of ['web','api'] as const){
    if(!draft[key])continue;
    space(205);y+=18;
    const data=metrics(report,key);
    const status=report.sourceStatus[key]??'Unavailable';
    line((key==='web'?'Web Analytics':'API Performance')+'   /   '+status,14,true);
    const rows=report.series??[];
    const peak=Math.max(1,...rows.map(row=>row[key]??0));
    if(data[key==='web'?'pageviews':'apiRequests']?.value!=null&&rows.some(row=>row[key]!=null)){
      line(key==='web'?'Daily page views':'Daily requests');
      pdf.setFillColor(key==='web'?'#15803d':'#2563eb');
      rows.forEach((row,i)=>{
        const value=row[key];if(value==null)return;
        const h=value*46/peak;
        pdf.rect(46+i*500/rows.length,y+44-h,400/rows.length,h,'F');
      });
      y+=58;
    }
    for(const field of fields[key]){
      space(20);
      pdf.setDrawColor('#dce2e4').line(46,y+4,546,y+4);
      pdf.setFont('helvetica','bold').setFontSize(10).text(number(data[field]),546,y,{align:'right'});
      line(labels[field]);y+=4;
    }
    if(key==='api'&&data.apiRequests?.value!=null)for(const row of sections['API performance']?.statusCodes??[])line('HTTP '+row.status+'   '+row.count);
  }
  space(58);y+=16;line('Methodology and limitations',14,true);
  const notes=sections['Methodology & notes'];
  for(const text of [notes?.notes,...(notes?.methodology?.notes??[]),...(sections['Data confidence']?.confidence?.warnings??[]).map(w=>w.message),...report.limitations])if(text)line(text);
  if(report.digest)line('Digest: '+report.digest,9);
  pdf.save((draft.title.replace(/[<>:"/\\|?*]/g,'-')||'Report')+'.pdf');
}
