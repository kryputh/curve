// Content adapted from BoardUI's complete Drawer example, not just its shell.
// Reference: https://www.boardui.com/components/drawer
import { useMemo, useState, type ReactNode } from 'react';
import { Drawer, DrawerBody, DrawerFooter, DrawerHeader } from './base/drawer/drawer';
import { Button } from './base/buttons/button';
import { MetricSharePopover } from './MetricSharePopover';
import { Chip } from './base/badges/chip';
import { SegmentedControl, SegmentedControlItem } from './base/segmented-control/segmented-control';
import { previewForRange, rollingPreviewRange, type PreviewObservation } from './overview-preview-period';
import type { DateRange } from './ui/glass-date-picker';

interface Props {
 open:boolean; onOpenChange:(open:boolean)=>void;
 name:string; source:string; icon:ReactNode; observations:PreviewObservation[];
 range:DateRange; destination:string; pulse?:boolean;
 onExplore:()=>void;
}
const number=new Intl.NumberFormat('en-US');
export function OverviewMetricDrawer({open,onOpenChange,name,source,icon,observations,range,destination,pulse=false,onExplore}:Props){
 const [selectedRange,setSelectedRange]=useState(range);
 const days=Math.round((selectedRange.to.getTime()-selectedRange.from.getTime())/86400000);
 const [selectedCell,setSelectedCell]=useState<number|null>(null);
 const reading=useMemo(()=>previewForRange(observations,selectedRange),[observations,selectedRange]);
 const selected=useMemo(()=>observations.filter(point=>point.at>=selectedRange.from.getTime()&&point.at<=selectedRange.to.getTime()),[observations,selectedRange]);
 const activeDays=new Set(selected.filter(point=>point.value>0).map(point=>new Date(point.at).toISOString().slice(0,10))).size;
 const recordedDays=new Set(selected.map(point=>new Date(point.at).toISOString().slice(0,10))).size;
 const coverage=recordedDays?Math.round(activeDays/recordedDays*100):0;
 const cells=useMemo(()=>Array.from({length:154},(_,i)=>{
  const start=Math.floor(i*selected.length/154),end=Math.floor((i+1)*selected.length/154);
  const bucket=selected.slice(start,end);
  return {value:bucket.reduce((sum,p)=>sum+p.value,0),label:bucket.length?new Date(bucket[0].at).toLocaleString('en-US',{month:'short',day:'numeric',hour:'numeric',timeZone:'UTC'})+' UTC':'No observations'};
 }),[selected]);
 const max=Math.max(1,...cells.map(cell=>cell.value));
 const colors=['#d4d4d4','#ddd6fe','#c4b5fd','#a78bfa','#8b5cf6','#7c3aed'];
 const stats=[
  {value:number.format(Math.max(0,...selected.map(p=>p.value))),label:pulse?'Peak daily activity':'Peak hourly volume'},
  {value:number.format(recordedDays?Math.round(reading.total/recordedDays):0),label:'Daily average'},
  {value:number.format(activeDays),label:'Active days'},
  {value:pulse?coverage+'%':number.format(selected.length),label:pulse?'Activity coverage':'Recorded hours'},
 ];
 return <Drawer isOpen={open} onOpenChange={onOpenChange} className="boardui-team-scope" size="md" aria-label="Metric details">
  <DrawerHeader title="Metric overview"/>
  <DrawerBody><div className="flex flex-col gap-5">
   <div className="relative -mx-2 mb-7">
    <div className="h-24 overflow-hidden rounded-2xl bg-background-tertiary-default"><img src="/hero-art/boardui-drawer-cover.png" alt="" className="size-full object-cover object-[50%_45%]"/></div>
    <span className="absolute start-2 -bottom-7 flex size-14 items-center justify-center rounded-full bg-avatar-neutral-background text-text-secondary ring-4 ring-background-full" aria-hidden>{icon}</span>
   </div>
   <div className="flex flex-col gap-0.5"><p className="text-headline-medium text-text-primary">{name}</p><div className="flex items-center gap-1.5"><span className="text-body-regular text-text-secondary">{source}</span><Chip variant="caption" color="neutral">Sample</Chip></div></div>
   <div className="flex flex-col gap-2">
    <div className="flex flex-col gap-0.5"><p className="text-body-medium text-text-secondary">{pulse?'Active days in this period':`Total ${name.toLowerCase()} in this period`}</p><div className="flex items-center gap-2"><p className="text-title-1-medium text-text-primary tabular-nums">{pulse?coverage+'%':number.format(reading.total)}</p>{!pulse&&reading.change!==null&&<Chip variant="bold" color="purple">{reading.change>=0?'+':''}{reading.change.toFixed(1)}%</Chip>}</div></div>
    <div className="grid grid-cols-2 gap-2">{stats.map(stat=><div key={stat.label} className="flex min-w-0 flex-col rounded-2lg bg-background-secondary-default p-2.5"><p className="truncate text-body-medium text-text-primary">{stat.value}</p><p className="truncate text-body-2-medium text-text-secondary">{stat.label}</p></div>)}</div>
   </div>
   <div className="flex flex-col gap-2.5">
    <div className="flex items-center justify-between ps-0.5"><p className="text-body-2-medium text-text-secondary">Activity</p><SegmentedControl variant="plain" aria-label="Activity period" selectedKeys={[String(days)]} onSelectionChange={keys=>{const next=Number([...(keys as Set<string>)][0]);if(next){setSelectedRange(rollingPreviewRange(next,range.to));setSelectedCell(null);}}}><SegmentedControlItem id="1">24h</SegmentedControlItem><SegmentedControlItem id="7">7 days</SegmentedControlItem><SegmentedControlItem id="30">30 days</SegmentedControlItem></SegmentedControl></div>
    <div className="metric-drawer-heatmap" aria-label="Sample activity intervals">{cells.map((cell,index)=><button type="button" key={index} aria-label={`${cell.label}: ${number.format(cell.value)} sample events`} aria-pressed={selectedCell===index} title={`${cell.label}: ${number.format(cell.value)}`} onClick={()=>setSelectedCell(index)} style={{backgroundColor:colors[cell.value===0?0:Math.min(5,1+Math.floor(cell.value/max*4))]}}/>)}</div>
    <p className="text-caption-1-regular text-text-secondary" aria-live="polite">{selectedCell===null?'Sample observations. Hover or select an interval to inspect.':`${cells[selectedCell].label}: ${number.format(cells[selectedCell].value)} sample events`}</p>
   </div>
  </div></DrawerBody>
  <DrawerFooter><MetricSharePopover metric={{name,value:pulse?coverage+'%':number.format(reading.total),source,period:`${selectedRange.from.toLocaleDateString()} - ${selectedRange.to.toLocaleDateString()}`,change:pulse?null:reading.change,sample:true,points:reading.points.map(point=>point.value)}}/><Button onClick={onExplore}>Open {destination}</Button></DrawerFooter>
 </Drawer>;
}

