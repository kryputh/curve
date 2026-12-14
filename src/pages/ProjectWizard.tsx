import {ProjectSteps,type ProjectInput} from '../components/ProjectSteps';
import type {ProjectRecord} from './ProjectsPage';
export type NewProject = ProjectInput & Pick<ProjectRecord,'type'|'description'>;
export function ProjectWizard({projects,onCancel,onCreate}:{projects:ProjectRecord[];onCancel:()=>void;onCreate:(data:NewProject)=>void}){
 return <ProjectSteps preview projects={projects} cancel={onCancel} onCreate={data=>onCreate({...data,type:'Other',description:data.domain})}/>;
}