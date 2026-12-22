import {api} from '../connected/api';
import {useWorkspace,useProjectResource} from '../connected/workspace';
import { createPortal } from "react-dom";
import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Bell, Check, X } from 'lucide-react';
import type { AppView } from './Sidebar';
import { NotificationCenter, type NotificationCenterItem } from './application/notification-center/notification-center';
import { useBrowserState } from '../lib/ui-state';
import '../styles/workspace-notifications.css';

export type CurveNotice = { kind: 'success' | 'info' | 'warning' | 'error'; title: string; description?: string };
export function emitCurveNotice(notice: CurveNotice) { window.dispatchEvent(new CustomEvent<CurveNotice>('curve:notice', { detail: notice })); }
type WorkspaceNotification = NotificationCenterItem & { view?: AppView };
type StoredNotification = Partial<WorkspaceNotification> & { id: string; read?: boolean; body?: string };
const initialNotifications: WorkspaceNotification[] = [
  { id: 'setup', category: 'system', group: 'workspace', title: 'Review your collection setup', description: 'Configure website and API sources for this workspace.', timestamp: 'Workspace setup', status: 'information', unread: false, view: 'Integrations', actions: [{ id: 'open', label: 'Open' }] },
  { id: 'report', category: 'activity', group: 'workspace', title: 'Your report studio is ready', description: 'Choose sources, preview a report and save your draft.', timestamp: 'Workspace setup', status: 'success', unread: false, view: 'Reports', actions: [{ id: 'open', label: 'Open' }] },
];
type NotificationContextValue = { notifications: WorkspaceNotification[]; markRead: (id?: string) => void; onNavigate: (view: AppView) => void };
export const NotificationContext = createContext<NotificationContextValue | null>(null);
export function WorkspaceNotificationsProvider({ children, onNavigate }: { children: ReactNode; onNavigate: (view: AppView) => void }) {
  const [storedNotifications, setStoredNotifications] = useState<StoredNotification[]>([]);
  const local = useMemo<WorkspaceNotification[]>(() => storedNotifications.map(item => ({ ...item, category: item.category ?? 'activity', group: item.group ?? 'workspace', title: item.title ?? 'Workspace notification', description: item.description ?? item.body ?? '', timestamp: item.timestamp ?? 'Earlier', unread: typeof item.unread === 'boolean' ? item.unread : item.read !== true } as WorkspaceNotification)), [storedNotifications]);
  const {project}=useWorkspace();
  useEffect(()=>setStoredNotifications([]),[project?.id]);
  const feed=useProjectResource<{items:{id:string;title:string;description:string;createdAt:string;read:boolean;view:AppView}[]}>('notifications',30000);
  const notifications:WorkspaceNotification[]=[...local,...(feed.data?.items??[]).map(item=>({...item,timestamp:new Date(item.createdAt).toLocaleDateString(),unread:!item.read,group:'workspace' as const,category:'activity' as const,status:'information' as const,actions:[{id:'open',label:'Open'}]}))];
  const markRead = (id?:string)=>{
    if(project&&(!id||feed.data?.items.some(n=>n.id===id))){
      void api('/api/projects/'+project.id+'/notifications/'+(id?encodeURIComponent(id)+'/read':'read-all'),{method:'POST'}).then(feed.refresh).catch(()=>emitCurveNotice({kind:'error',title:'Could not mark notification read'}));
    }
    setStoredNotifications(current => current.map(item => !id || item.id === id ? { ...item, unread: false, read: true } : item));
  };
  useEffect(() => { const onNotice = (event: Event) => { const notice = (event as CustomEvent<CurveNotice>).detail; if (!notice?.title) return; const id = `notice-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`; const status: NotificationCenterItem['status'] = notice.kind === 'info' ? 'information' : notice.kind === 'warning' ? 'neutral' : notice.kind; setStoredNotifications(current => [{ id, category: 'activity' as const, group: 'feedback', title: notice.title, description: notice.description ?? '', timestamp: 'Just now', status, unread: true }, ...current].slice(0, 30)); }; window.addEventListener('curve:notice', onNotice); return () => window.removeEventListener('curve:notice', onNotice); }, [setStoredNotifications]);
  return <NotificationContext.Provider value={{ notifications, markRead, onNavigate }}>{children}</NotificationContext.Provider>;
}
export function WorkspaceNotifications() {
 const context=useContext(NotificationContext);
 const [open,setOpen]=useState(false);
 const [position,setPosition]=useState({top:60,right:18});
 const trigger=useRef<HTMLButtonElement>(null),panel=useRef<HTMLDivElement>(null);
 useEffect(()=>{
  if(!open)return;
  const place=()=>{const rect=trigger.current?.getBoundingClientRect();if(rect)setPosition({top:Math.min(rect.bottom+10,window.innerHeight-180),right:Math.max(12,window.innerWidth-rect.right)});};
  const outside=(event:PointerEvent)=>{if(!panel.current?.contains(event.target as Node)&&!trigger.current?.contains(event.target as Node))setOpen(false);};
  const escape=(event:KeyboardEvent)=>{if(event.key==='Escape'){setOpen(false);trigger.current?.focus();}};
  place();window.addEventListener('resize',place);document.addEventListener('scroll',place,true);document.addEventListener('pointerdown',outside);document.addEventListener('keydown',escape);
  return()=>{window.removeEventListener('resize',place);document.removeEventListener('scroll',place,true);document.removeEventListener('pointerdown',outside);document.removeEventListener('keydown',escape);};
 },[open]);
 if(!context)return null;
 const {notifications,markRead,onNavigate}=context;const unread=notifications.filter(item=>item.unread).length;
 return <div className="workspace-notifications"><button ref={trigger} type="button" className="workspace-notification-button" aria-label={`Notifications${unread?`, ${unread} unread`:''}`} aria-expanded={open} onClick={()=>setOpen(value=>!value)}><Bell size={17}/>{unread>0&&<span className="workspace-notification-count">{unread>9?'9+':unread}</span>}</button>{open&&createPortal(<div ref={panel} className="workspace-notification-popover boardui-team-scope" style={{top:position.top,right:position.right,maxHeight:`calc(100dvh - ${position.top+12}px)`}} role="dialog" aria-label="Workspace notifications"><NotificationCenter notifications={notifications} onClose={()=>{setOpen(false);trigger.current?.focus();}} onMarkAllRead={()=>markRead()} onAction={(id,action)=>{markRead(id);if(action==='open'){const target=notifications.find(item=>item.id===id)?.view;if(target){onNavigate(target);setOpen(false);}}}}/></div>,document.body)}</div>;
}
