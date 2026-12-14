import React from 'react';
import ReactDOM from 'react-dom/client';
import DevelopmentApp from './DevelopmentApp';
import './development.css';
import '../index.css';
import '../styles.css';
import '../reference-desktop.css';
import '../pages/integrations-panels.css';
import '../pages/project-directory.css';
import '../styles/workspace-system.css';
import '../styles/shared-controls.css';
import '../styles/black-sidebar.css';
import '../styles/app-shell.css';
import '../styles/banner-chrome.css';
import '../styles/workspace-motion.css';
import '../styles/sidebar-motion.css';
import './workspace.css';
import './setup.css';
import './first-visit.css';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <DevelopmentApp />
  </React.StrictMode>,
);
