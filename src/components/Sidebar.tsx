import React from 'react';
import SimpleBar from 'simplebar-react';
import * as Menu from '@radix-ui/react-dropdown-menu';
import { useSidebarSelection } from './useSidebarSelection';
import {
  LayoutGrid,
  Globe,
  Braces,
  ShieldCheck,
  Layers,
  FolderClosed,
  FileBarChart2,
  Activity,
  Users,
  Settings,
  BookOpen,
  LifeBuoy,
  ArrowUpRight,
  ArrowRight,
  ChevronsUpDown,
  MoreHorizontal
} from 'lucide-react';

export type MainNavView = 'Overview' | 'Web Analytics' | 'API Analytics' | 'Evidence Room' | 'Integrations' | 'Projects' | 'Reports';
export type AppView = MainNavView | 'Team & access' | 'Data confidence' | 'Settings' | 'Documentation' | 'Support';

interface SidebarProps {
  currentView: AppView;
  onNavigate: (view: AppView) => void;
  projectName?: string;
  account?: {name:string; role:string; signOut?:()=>void};
  projectMenu?: React.ReactNode;
}

export function Sidebar({ currentView, onNavigate, account, projectMenu, projectName = 'Stellar ecosystem' }: SidebarProps) {
  const [expanded, expand] = React.useState(false);
  const { bodyRef, indicatorRef, select } = useSidebarSelection(currentView, onNavigate);
  const workspaceItems: { name: MainNavView; label: string; icon: React.ElementType; hasDot?: boolean }[] = [
    { name: 'Overview', label: 'Overview', icon: LayoutGrid },
    { name: 'Web Analytics', label: 'Web analytics', icon: Globe },
    { name: 'API Analytics', label: 'API analytics', icon: Braces },
    { name: 'Evidence Room', label: 'Evidence room', icon: ShieldCheck, hasDot: !account },
    { name: 'Integrations', label: 'Integrations', icon: Layers },
    { name: 'Projects', label: 'Projects', icon: FolderClosed },
    { name: 'Reports', label: 'Reports', icon: FileBarChart2 },
  ];

  const manageItems: { name: AppView; icon: React.ElementType }[] = [
    { name: 'Team & access', icon: Users },
    { name: 'Data confidence', icon: Activity },
    { name: 'Settings', icon: Settings },
  ];

  const resourceItems: { name: AppView; icon: React.ElementType }[] = [
    { name: 'Documentation', icon: BookOpen },
    { name: 'Support', icon: LifeBuoy },
  ];

  return (
    <aside className="curve-sidebar">
      {/* Brand Header */}
      <div className="sidebar-brand-row">
        <a href="#overview" className="sidebar-brand" aria-label="Curve overview" onClick={(e) => { e.preventDefault(); onNavigate('Overview'); }}>
          <span className="brand-logo-mark">
            <img src="/curve-mark.svg" className="brand-curve-svg" alt="" />
          </span>
          <span className="brand-name">curve<span className="brand-dot">.</span></span>
        </a>
      </div>

      {/* Workspace Selector */}
      {projectMenu ? <div className="side-projects" onKeyDown={e=>{if(e.key==='Escape'){expand(false);e.currentTarget.querySelector('button')?.focus()}}}>
        <button className="sidebar-workspace-card" aria-expanded={expanded} aria-controls="project-list" aria-label={projectName==='Projects'?'Choose project':`Projects: ${projectName}`} onClick={()=>expand(!expanded)}>
          <span className="workspace-stellar-mark" aria-hidden="true" />
          <span className="workspace-info"><strong className="workspace-name">{projectName}</strong></span>
          <ChevronsUpDown size={13} className="workspace-chevron" />
        </button>
        <div id="project-list" hidden={!expanded} onClick={event=>{if((event.target as Element).closest('button'))expand(false)}}>{projectMenu}</div>
      </div> : <Menu.Root><Menu.Trigger className="sidebar-workspace-card" aria-label={`Workspace options for ${projectName}`}>
        <span className="workspace-stellar-mark" aria-hidden="true" />
        <span className="workspace-info">
          <strong className="workspace-name">{projectName}</strong>
        </span>
        <ChevronsUpDown size={13} className="workspace-chevron" />
      </Menu.Trigger><Menu.Portal><Menu.Content className="curve-select-menu app-workspace-menu" side="right" sideOffset={10} collisionPadding={10}><Menu.Label className="app-menu-label">{projectName}</Menu.Label>{projectMenu}{(['Projects','Settings','Team & access'] as AppView[]).map(view => <Menu.Item className="curve-select-option" key={view} onSelect={() => onNavigate(view)}>{view === 'Projects' ? 'Manage projects' : view === 'Settings' ? 'Workspace settings' : view}</Menu.Item>)}</Menu.Content></Menu.Portal></Menu.Root>}

      {/* Navigation Sections */}
      <SimpleBar autoHide={false} className="sidebar-nav-scroll" ariaLabel="Workspace navigation">
        <div ref={bodyRef} className="sidebar-navigation-body">
        <div ref={indicatorRef} className="sidebar-selection-indicator" aria-hidden="true"/>
        <div className="sidebar-section">
          <div className="sidebar-section-title">WORKSPACE</div>
          <nav className="sidebar-menu">
            {workspaceItems.map(({ name, label, icon: Icon, hasDot }) => {
              const active = currentView === name;
              return (
                <button
                  key={name}
                  type="button"
                  data-sidebar-view={name}
                  aria-label={label}
                  aria-current={active ? 'page' : undefined}
                  className={`sidebar-nav-item ${active ? 'active' : ''}`}
                  onClick={() => select(name)}
                >
                  <span className="nav-icon-slot" aria-hidden="true">
                    <Icon size={15} strokeWidth={1.6} className="nav-item-icon" />
                  </span>
                  <span className="nav-item-label">{label}</span>
                  {hasDot && <span className="nav-active-dot" />}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="sidebar-section">
          <div className="sidebar-section-title">MANAGE</div>
          <nav className="sidebar-menu">
            {manageItems.map(({ name, icon: Icon }) => (
              <button
                key={name}
                type="button"
                data-sidebar-view={name}
                aria-label={name}
                className={`sidebar-nav-item ${currentView === name ? 'active' : ''}`}
                aria-current={currentView === name ? 'page' : undefined}
                onClick={() => select(name)}
              >
                <span className="nav-icon-slot" aria-hidden="true">
                  <Icon size={15} strokeWidth={1.6} className="nav-item-icon" />
                </span>
                <span className="nav-item-label">{name}</span>
              </button>
            ))}
          </nav>
        </div>

        <div className="sidebar-section">
          <div className="sidebar-section-title">RESOURCES</div>
          <nav className="sidebar-menu">
            {resourceItems.map(({ name, icon: Icon }) => (
              <button
                key={name}
                type="button"
                data-sidebar-view={name}
                aria-label={name}
                className={`sidebar-nav-item ${currentView === name ? 'active' : ''}`}
                aria-current={currentView === name ? 'page' : undefined}
                onClick={() => select(name)}
              >
                <span className="nav-icon-slot" aria-hidden="true">
                  <Icon size={15} strokeWidth={1.6} className="nav-item-icon" />
                </span>
                <span className="nav-item-label">{name}</span>
                {name === 'Documentation' ? <ArrowRight size={13} strokeWidth={1.6} className="nav-ext-icon" /> : <ArrowUpRight size={13} strokeWidth={1.6} className="nav-ext-icon" />}
              </button>
            ))}
          </nav>
        </div>
        </div>
      </SimpleBar>

      {/* Bottom User / Session Card */}
      <div className="sidebar-bottom-card">
        <div className="session-avatar">{account ? account.name.slice(0,2).toUpperCase() : <img src="/avatars/kryputh.png" alt="Kryputh" width="30" height="30"/>}</div>
        <div className="session-text">
          <span className="session-title">{account?.name ?? 'Kryputh'}</span>
          <span className="session-subtitle">{account?.role ?? 'Account owner'}</span>
        </div>
        <Menu.Root><Menu.Trigger className="session-more-btn" aria-label="Session options">
          <MoreHorizontal size={15} />
        </Menu.Trigger><Menu.Portal><Menu.Content className="curve-select-menu" side="right" sideOffset={10}><Menu.Label className="app-menu-label">{account?.name ?? 'Kryputh'} ? {account?.role ?? 'Account owner'}</Menu.Label>{account?.signOut && <Menu.Item className="curve-select-option" onSelect={account.signOut}>Sign out</Menu.Item>}<Menu.Item className="curve-select-option" onSelect={() => onNavigate('Settings')}>Workspace settings</Menu.Item><Menu.Item className="curve-select-option" onSelect={() => onNavigate('Support')}>Get support</Menu.Item></Menu.Content></Menu.Portal></Menu.Root>
      </div>
    </aside>
  );
}
