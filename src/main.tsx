import {LoadingScreen} from '@/components/ui/spinner-1'
import {WorkspaceProvider} from './connected/workspace';
import React from 'react';
import ReactDOM from 'react-dom/client';
import {lazy,Suspense} from 'react';
const App=lazy(()=>import('./WorkspaceApp'));
const Auth=lazy(()=>import('./pages/AccountEntry'));
import './index.css';

const layout = (import.meta as ImportMeta & {env:{MODE:string}}).env.MODE==='layout';
ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode><Suspense fallback={<LoadingScreen/>}>
    {layout ? <WorkspaceProvider><App/></WorkspaceProvider> : <Auth/>}
  </Suspense></React.StrictMode>
);
