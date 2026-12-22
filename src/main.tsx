import {WorkspaceProvider} from './connected/workspace';
import React from 'react';
import ReactDOM from 'react-dom/client';
import {lazy,Suspense} from 'react';
const App=lazy(()=>import('./App'));
const Landing=lazy(()=>import('./pages/LandingPage'));
const Auth=lazy(()=>import('./pages/AccountEntry'));
import './index.css';
import './styles.css';
import './reference-desktop.css';
import './pages/integrations-panels.css';
import './pages/project-directory.css';
import './styles/workspace-system.css';
import './styles/shared-controls.css';
import './styles/black-sidebar.css';
import './styles/app-shell.css';
import './styles/banner-chrome.css';
import './styles/workspace-motion.css';
import './styles/sidebar-motion.css';
import './styles/layout-preview.css';

const layout = (import.meta as ImportMeta & {env:{MODE:string}}).env.MODE==='layout';
const home=['/','/landing'].includes(location.pathname)
ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode><Suspense fallback={null}>
    {layout ? <WorkspaceProvider><App/></WorkspaceProvider> : home ? <Landing/> : <Auth/>}
  </Suspense></React.StrictMode>
);
