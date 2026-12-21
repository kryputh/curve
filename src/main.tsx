import {WorkspaceProvider} from './connected/workspace';
import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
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

ReactDOM.createRoot(document.getElementById('root')!).render(<React.StrictMode><WorkspaceProvider><App /></WorkspaceProvider></React.StrictMode>);
