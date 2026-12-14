import { Layers3, Globe2, Terminal, FileCheck2, Code2, Database, ChevronsUpDown } from 'lucide-react';

type View = 'Overview' | 'Web analytics' | 'API analytics' | 'Evidence room' | 'Integrations' | 'Projects';

const navItems: { name: View; icon: typeof Layers3 }[] = [
  { name: 'Overview', icon: Layers3 },
  { name: 'Web analytics', icon: Globe2 },
  { name: 'API analytics', icon: Terminal },
  { name: 'Evidence room', icon: FileCheck2 },
  { name: 'Integrations', icon: Code2 },
  { name: 'Projects', icon: Database },
];

export function SidebarNavigation({
  view,
  navigate,
}: {
  view: View;
  navigate: (view: View) => void;
}) {
  return (
    <>
      <div className="nav-label">WORKSPACE</div>
      <nav className="workspace-navigation" aria-label="Workspace navigation">
        {navItems.map(({ name, icon: Icon }) => {
          const active = view === name;
          return (
            <button
              key={name}
              className={`nav-item ${active ? 'active' : ''}`}
              aria-current={active ? 'page' : undefined}
              onClick={() => navigate(name)}
            >
              <Icon size={18} />
              <span>{name}</span>
              {name === 'API analytics' && <ChevronsUpDown className="nav-expand-icon" size={16} aria-hidden="true" />}
              {name === 'Evidence room' && <span className="nav-dot" />}
            </button>
          );
        })}
      </nav>
    </>
  );
}
