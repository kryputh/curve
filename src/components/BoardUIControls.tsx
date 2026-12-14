import { FileText, CalendarClock, LayoutTemplate, Users, UserPlus, UserX, Globe2, Code2, ShieldCheck, Layers, Folder, BarChart3, Settings, Save } from 'lucide-react';
import { Children, cloneElement, isValidElement, type ReactNode, type ReactElement, type InputHTMLAttributes } from 'react';
import { RiSearchLine, RiCloseCircleFill } from '@remixicon/react';
import { Tabs, TabList, Tab } from './base/tabs/tabs';

type LegacyTabProps={children?:ReactNode;className?:string;onClick?:()=>void;'aria-selected'?:boolean;'aria-pressed'?:boolean};
const textOf=(node:ReactNode):string=>Children.toArray(node).map(child=>typeof child==='string'||typeof child==='number'?String(child):isValidElement(child)?textOf((child.props as {children?:ReactNode}).children):'').join(' ');
function tabIcon(label:string){if(/schedule/i.test(label))return CalendarClock;if(/template/i.test(label))return LayoutTemplate;if(/saved/i.test(label))return Save;if(/deactiv/i.test(label))return UserX;if(/invit/i.test(label))return UserPlus;if(/member|audience/i.test(label))return Users;if(/api|endpoint|code/i.test(label))return Code2;if(/traffic|analytic/i.test(label))return BarChart3;if(/privacy|confidence/i.test(label))return ShieldCheck;if(/project|archive/i.test(label))return Folder;if(/setting|configuration/i.test(label))return Settings;if(/integrat|source/i.test(label))return Layers;return FileText;}
/** Pass labels, icons and counts into the library's own slots, not nested legacy badges. */
export function BoardTabs({children,label}:{children:ReactNode;label:string}){
 const buttons=Children.toArray(children).filter(isValidElement) as ReactElement<LegacyTabProps>[];
 const selected=Math.max(0,buttons.findIndex(button=>button.props['aria-selected']===true||button.props['aria-pressed']===true||/\b(active|selected)\b/.test(button.props.className||'')));
 return <Tabs className="boardui-adapted-tabs" selectedKey={String(selected)} onSelectionChange={key=>buttons[Number(key)]?.props.onClick?.()}><TabList aria-label={label}>{buttons.map((button,index)=>{
  const nodes=Children.toArray(button.props.children);let count:ReactNode;
  const content=nodes.filter(node=>{if(isValidElement(node)&&node.type==='span'){const props=node.props as {children?:ReactNode;className?:string};if(/count/.test(props.className||'')||/^\d+$/.test(textOf(props.children).trim())){count=props.children;return false;}}return true;});
  const iconElement=content.find(node=>isValidElement(node)&&typeof node.type!=='string') as ReactElement<{className?:string;size?:number}>|undefined;
  const Icon=iconElement?({className}:{className?:string})=>cloneElement(iconElement,{className,size:16}):tabIcon(textOf(content));
  return <Tab id={String(index)} key={index} icon={Icon} count={count}>{content.filter(node=>node!==iconElement)}</Tab>;
 })}</TabList></Tabs>;
}
/** The installed command palette's search row, rendered inline without its overlay. */
export function CommandSearch({children}:{children:ReactNode}) {
 const nodes=Children.toArray(children);const input=nodes.find(child=>isValidElement(child)&&child.type==='input') as ReactElement<InputHTMLAttributes<HTMLInputElement>>|undefined;
 if(!input)return <>{children}</>;
 return <label className="boardui-command-inline group/search flex h-10 items-center gap-2.5 rounded-2lg border border-separator-border bg-background-primary-default ps-3.5 pe-2.5"><RiSearchLine className="size-4 shrink-0 text-foreground-icon-secondary" aria-hidden/>{cloneElement(input,{className:'min-w-0 flex-1 bg-transparent text-body-medium text-text-primary outline-none placeholder:text-text-tertiary [&::-webkit-search-cancel-button]:hidden'})}{nodes.filter(child=>isValidElement(child)&&child.type==='button').map((child,index)=>cloneElement(child as ReactElement<any>,{key:index,className:'flex size-5 shrink-0 items-center justify-center rounded-full text-foreground-icon-tertiary'},<RiCloseCircleFill className="size-4"/>))}</label>;
}
