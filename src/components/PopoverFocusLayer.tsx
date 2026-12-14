import {useEffect,useState} from 'react';
import {createPortal} from 'react-dom';
import '../styles/popover-focus.css';
/** One shared frost layer. Existing controls keep their own focus and dismissal. */
export function PopoverFocusLayer(){
 const [visible,setVisible]=useState(false);
 useEffect(()=>{
  let frame=0;
  const sidebar=document.querySelector<HTMLElement>('.curve-sidebar');
  const position=()=>document.documentElement.style.setProperty('--curve-sidebar-edge',`${sidebar?.getBoundingClientRect().right??0}px`);
  const sizeObserver=new ResizeObserver(position);if(sidebar)sizeObserver.observe(sidebar);position();window.addEventListener('resize',position);
  const inspect=()=>{frame=0;const candidates=[...document.querySelectorAll<HTMLElement>('.workspace-notification-popover,[data-placement],.curve-select-menu[data-state="open"],[popover]:popover-open')];const open=candidates.some(node=>node.getClientRects().length>0&&!node.hasAttribute('data-exiting')&&(node.matches('.workspace-notification-popover,[popover]:popover-open')||node.matches('[role="menu"],[role="listbox"]')||!!node.querySelector('[role="dialog"],[role="menu"],[role="listbox"]')));setVisible(open);document.documentElement.classList.toggle('curve-popover-focus-active',open);};
  const schedule=()=>{if(!frame)frame=requestAnimationFrame(inspect);};
  const observer=new MutationObserver(schedule);observer.observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['data-state','data-placement','data-entering','data-exiting','open']});document.addEventListener('toggle',schedule,true);inspect();
  return()=>{sizeObserver.disconnect();window.removeEventListener('resize',position);document.documentElement.style.removeProperty('--curve-sidebar-edge');observer.disconnect();cancelAnimationFrame(frame);document.removeEventListener('toggle',schedule,true);document.documentElement.classList.remove('curve-popover-focus-active');};
 },[]);
 return visible?createPortal(<div className="curve-popover-focus-layer" aria-hidden="true"><div className="curve-popover-focus-grain"/></div>,document.body):null;
}
