import { useMemo } from 'react';
import { RiHome5Line, RiGlobalLine, RiCodeLine, RiFileShield2Line, RiStackLine, RiFolderLine, RiBarChartLine, RiGroupLine, RiShieldCheckLine, RiSettings3Line, RiBookOpenLine, RiQuestionLine, RiAddLine, RiFileChartLine, RiPlugLine } from '@remixicon/react';
import { CommandPalette as SourceCommandPalette, CommandPaletteItem, CommandPaletteSection } from './base/command-palette/command-palette';
import type { AppView } from './Sidebar';
export const appViews:AppView[]=['Overview','Web Analytics','API Analytics','Evidence Room','Integrations','Projects','Reports','Team & access','Data confidence','Settings','Documentation','Support'];
const icons=[RiHome5Line,RiGlobalLine,RiCodeLine,RiFileShield2Line,RiStackLine,RiFolderLine,RiBarChartLine,RiGroupLine,RiShieldCheckLine,RiSettings3Line,RiBookOpenLine,RiQuestionLine];
export function CommandPalette({open,onClose,onNavigate,onAction,onOpenProject}:{open:boolean;onClose:()=>void;onNavigate:(view:AppView)=>void;onAction:(action:string)=>void;onOpenProject:(id:string)=>void}){
 const projects=useMemo(()=>{if(!open)return [];try{return (JSON.parse(localStorage.getItem('curve.ui.projects.v1')||'[]') as {id:string;name:string;domain:string;archived?:boolean}[]).filter(row=>!row.archived);}catch{return [];}},[open]);
 return <SourceCommandPalette isOpen={open} onOpenChange={next=>{if(!next)onClose();}} shortcut={false} className="boardui-team-scope" aria-label="Search Curve" placeholder="Search pages, projects and actions..." onAction={key=>{const id=String(key);if(id.startsWith('page:'))onNavigate(id.slice(5) as AppView);else if(id.startsWith('project:'))onOpenProject(id.slice(8));else onAction(id);}}>
  <CommandPaletteSection title="Actions"><CommandPaletteItem id="add-project" icon={RiAddLine}>Add project</CommandPaletteItem><CommandPaletteItem id="add-integration" icon={RiPlugLine}>Connect a source</CommandPaletteItem><CommandPaletteItem id="generate-report" icon={RiFileChartLine}>Create report</CommandPaletteItem></CommandPaletteSection>
  <CommandPaletteSection title="Navigation">{appViews.map((view,index)=><CommandPaletteItem key={view} id={`page:${view}`} icon={icons[index]} description="Go to">{view}</CommandPaletteItem>)}</CommandPaletteSection>
  {projects.length>0&&<CommandPaletteSection title="Projects">{projects.map(project=><CommandPaletteItem key={project.id} id={`project:${project.id}`} icon={RiFolderLine} description={project.domain} textValue={`${project.name} ${project.domain}`}>{project.name}</CommandPaletteItem>)}</CommandPaletteSection>}
 </SourceCommandPalette>;
}
