export interface MetricShare {
 name:string; value:string; source:string; period:string; change:number|null;
 sample:boolean; points:number[];
}
export function metricShareText(metric:MetricShare):string {
 const change=metric.change===null?'':` (${metric.change>=0?'+':''}${metric.change.toFixed(1)}%)`;
 return `${metric.name}: ${metric.value}${change}\n${metric.period} | ${metric.source}\n${metric.sample?'Sample data preview | ':''}Curve - analytics for Stellar projects.`;
}
export function metricSocialURL(platform:'x'|'whatsapp',metric:MetricShare):string {
 const text=encodeURIComponent(metricShareText(metric));
 return platform==='x'?`https://twitter.com/intent/tweet?text=${text}`:`https://wa.me/?text=${text}`;
}
/** Local image export only. No analytics values are uploaded or posted. */
export async function downloadMetricImage(metric:MetricShare):Promise<void>{
 const canvas=document.createElement('canvas');canvas.width=1200;canvas.height=630;
 const ctx=canvas.getContext('2d');if(!ctx)throw new Error('Image export is unavailable in this browser.');
 await document.fonts.ready;
 ctx.fillStyle='#07150e';ctx.fillRect(0,0,1200,630);
 const glow=ctx.createRadialGradient(1050,500,0,1050,500,650);glow.addColorStop(0,'#294e35');glow.addColorStop(1,'#07150e');ctx.fillStyle=glow;ctx.fillRect(0,0,1200,630);
 ctx.fillStyle='#f3f4e9';ctx.font='600 36px Inter, sans-serif';ctx.fillText('curve.',64,82);
 ctx.fillStyle='#c3e648';ctx.font='500 16px Inter, sans-serif';ctx.fillText(metric.sample?'SAMPLE DATA PREVIEW':'WORKSPACE STATS',64,143);
 ctx.fillStyle='#f3f4e9';ctx.font='500 28px Inter, sans-serif';ctx.fillText(metric.name,64,207);
 ctx.font='600 104px Inter, sans-serif';ctx.fillText(metric.value,60,326);
 if(metric.change!==null){ctx.fillStyle='#c3e648';ctx.font='500 28px Inter, sans-serif';ctx.fillText(`${metric.change>=0?'+':''}${metric.change.toFixed(1)}% vs. previous period`,66,375);}
 const points=metric.points.filter(Number.isFinite),max=Math.max(1,...points);
 if(points.length){ctx.beginPath();ctx.moveTo(66,505);points.forEach((value,index)=>ctx.lineTo(66+index/Math.max(1,points.length-1)*1068,505-value/max*80));ctx.strokeStyle='#c3e648';ctx.lineWidth=3;ctx.stroke();}
 ctx.fillStyle='#dce4d9';ctx.font='400 18px Inter, sans-serif';ctx.fillText(`${metric.period} | ${metric.source}`,64,566);
 ctx.font='400 14px Inter, sans-serif';ctx.fillText(metric.sample?'Illustrative observations, not live collected traffic.':'Shared from Curve.',64,598);
 const blob=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(value=>value?resolve(value):reject(new Error('Image export failed.')),'image/png'));
 const url=URL.createObjectURL(blob),link=document.createElement('a');link.href=url;link.download=`curve-${metric.name.toLowerCase().replace(/[^a-z0-9]+/g,'-')}-stats.png`;link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
