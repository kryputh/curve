import {LoadingScreen} from '@/components/ui/spinner-1'
import {WorkspaceProvider} from './connected/workspace';
import React from 'react';
import ReactDOM from 'react-dom/client';
import {lazy,Suspense} from 'react';
const App=lazy(()=>import('./WorkspaceApp'));
const Landing=lazy(()=>import('./pages/LandingPage'));
const Auth=lazy(()=>import('./pages/AccountEntry'));
import './index.css';

const layout = (import.meta as ImportMeta & {env:{MODE:string}}).env.MODE==='layout';
const home=['/','/landing'].includes(location.pathname)
ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode><Suspense fallback={<LoadingScreen/>}>
    {layout ? <WorkspaceProvider><App/></WorkspaceProvider> : home ? <Landing/> : <Auth/>}
  </Suspense></React.StrictMode>
);
