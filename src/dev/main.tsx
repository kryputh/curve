import React, { lazy, Suspense, useEffect, useState } from 'react';
import ReactDOM from 'react-dom/client';
import { LandingPage } from '../pages/LandingPage';
import '../index.css';

const Auth=lazy(()=>import('../pages/AccountEntry'));
const DevWorkspaceShell = lazy(() => import('./DevWorkspaceShell'));

function isLandingRoute() {
  const hash = window.location.hash.toLowerCase();
  const path = window.location.pathname.toLowerCase();
  return path === '/landing' || hash === '' || hash === '#landing';
}

function DevRoot() {
  const [landing, setLanding] = useState(isLandingRoute);

  useEffect(() => {
    const sync = () => setLanding(isLandingRoute());
    window.addEventListener('hashchange', sync);
    window.addEventListener('popstate', sync);
    return () => {
      window.removeEventListener('hashchange', sync);
      window.removeEventListener('popstate', sync);
    };
  }, []);

  if(['/login','/signup','/app'].includes(location.pathname))return <Suspense fallback={null}><Auth/></Suspense>
  if (landing) return <LandingPage/>;

  return (
    <Suspense fallback={<div style={{ padding: 24 }}>Loading workspace…</div>}>
      <DevWorkspaceShell />
    </Suspense>
  );
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <DevRoot />
  </React.StrictMode>,
);
