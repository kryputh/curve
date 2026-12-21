import {useWorkspace} from '../connected/workspace';
import {projectStudio} from '../components/reports/studio';
import {api} from '../connected/api';
import { useMemo } from 'react';
import { ArrowRight, Code2, FileText, ShieldCheck } from 'lucide-react';
import { ReportInbox } from '../components/reports/ReportInbox';
import { TemplatePrint } from '../components/reports/ReportOverview';
import { defaultDraft,reportSections,reportMetrics,reportHtml,reportCsv,type ReportDraft,type SavedReport } from '../components/records/report-model';
import { downloadRecord } from '../components/records/record-utils';
import type { Entry, Studio, Schedule } from '../components/reports/studio';

const templates = [
  { title: 'SCF evaluation', description: 'Usage, reliability and supporting methodology for your next funding review.', type: 'SCF evaluation', icon: ShieldCheck, web: true, api: true, sections: reportSections },
  { title: 'Project performance', description: 'Website engagement and service performance in one concise report.', type: 'Project performance', icon: FileText, web: true, api: true, sections: reportSections.slice(0, 4) },
  { title: 'API reliability', description: 'Request volume, error rates and latency across your services.', type: 'API reliability', icon: Code2, web: false, api: true, sections: ['API performance', 'Errors & reliability', 'Methodology & notes'] },
];

// Retained for future use. Templates have no navigation entry.
export function ReportTemplates({onChoose}:{onChoose:(draft:ReportDraft)=>void}){
  return <div className="records-template-grid">{templates.map((template,index) => <button className="records-template-card" key={template.title} onClick={() => { onChoose({ ...defaultDraft(), type: template.type, title: `${template.title} report`, web: template.web, api: template.api, sections: [...template.sections] }); }}><TemplatePrint index={index}/><div className="template-source"><template.icon size={15}/>{template.web?"Web + API":"API"} · {template.sections.length} sections</div><h3>{template.title}</h3><p>{template.description}</p><span>Use template<ArrowRight size={13}/></span></button>)}</div>;
}
function seedReports(): SavedReport[] { return ['Project performance', 'API reliability', 'SCF evaluation'].map((type, index) => { const draft = defaultDraft(); return { id: `sample-report-${index}`, draft: { ...draft, title: `${type} - November`, type, web: type !== 'API reliability' }, created: '2026-11-30T12:00:00Z', updated: '2026-11-30T12:00:00Z' }; }); }

const key='curve.ui.reports.v2';
function previewEntry(row:SavedReport):Entry{
  const d=row.draft;
  const metrics=reportMetrics(d);
  function metric(name:string,unit:string){
    const value=metrics.find(m=>m.label===name)?.value;
    return {value:value?parseFloat(value.replaceAll(',','')):null,unit};
  }
  return {id:row.id,origin:'manual',document:{
    project:{id:'layout',name:'Stellar ecosystem'},draft:d,generatedAt:row.updated,
    sourceStatus:{web:d.web?'synthetic':undefined,api:d.api?'synthetic':undefined},
    sections:{
      'Traffic & engagement':{web:{visitors:metric('Visitors','count'),pageviews:metric('Page views','count')}},
      'API performance':{api:{apiRequests:metric('API requests','count'),p95Latency:metric('p95 latency','milliseconds'),errorRate:metric('Error rate','percent')}},
      'Methodology & notes':{notes:d.notes}
    },
    limitations:['Example totals are scaled to the selected period. Daily observations are unavailable in the layout preview.']
  }};
}

function previewStudio():Studio{
  const read=():SavedReport[]=>JSON.parse(localStorage.getItem(key)??'null')??seedReports();
  return {
    sample:true,editable:true,name:'Stellar ecosystem',
    async list(){return {items:read().sort((a,b)=>b.updated.localeCompare(a.updated)).map(previewEntry),next:null}},
    async schedules(){const items:Schedule[]=JSON.parse(localStorage.getItem('curve.ui.report-schedules.v2')??'[]');return {items,next:null}},
    async generate(draft){
      const now=new Date().toISOString();
      const item=previewEntry({id:crypto.randomUUID(),draft,created:now,updated:now});
      return {...item,origin:'preview'};
    },
    async save(item){
      const {generatedAt,draft}=item.document;
      localStorage.setItem(key,JSON.stringify([{id:item.id,draft,created:generatedAt,updated:generatedAt},...read()]));
      return {...item,origin:'manual'};
    },
    async download(item,format){
      const draft=item.document.draft;
      const file=draft.title+'.'+format;
      if(format==='csv')downloadRecord(file,reportCsv(draft),'text/csv;charset=utf-8');
      if(format==='html')downloadRecord(file,reportHtml(draft),'text/html;charset=utf-8');
      if(format==='json')downloadRecord(file,JSON.stringify({...draft,dataset:'Sample data',metrics:reportMetrics(draft),generated:item.document.generatedAt},null,2),'application/json');
    }
  };
}
const unavailable=async():Promise<never>=>{throw new Error('No reports available.')};
const emptyStudio:import('../components/reports/studio').Studio={
  name:'',editable:false,list:async()=>({items:[],next:null}),schedules:async()=>({items:[],next:null}),
  generate:unavailable,save:unavailable,download:unavailable
};
export function ReportsPage(_: {onAction?:(action:string)=>void}){
  const {project}=useWorkspace();
  const studio=useMemo(()=>project?projectStudio(project,api):emptyStudio,[project]);
  return <div className="page-container reports-view"><ReportInbox studio={studio} layout/></div>;
}
