import { ArrowUpRight } from 'lucide-react';
export function CurveMarketingHeader(){
 return <header className="site-header"><nav aria-label="Main navigation">
  <a href="#curve-home" className="curve-marketing-brand" aria-label="Curve home"><img src="/curve-mark.svg" width="28" height="28" alt=""/><span>curve<span style={{color:'#c3e648'}}>.</span></span></a>
  <div className="nav-items"><a href="#curve-analytics">Analytics</a><a href="#curve-integrations">Integrations</a><a href="#curve-sdk">Developers</a><a href="https://github.com/kryputh/curve/tree/curve-launch-20261221/docs">Docs</a></div>
  <div className="accounts"><a href="/login">Sign in</a><a className="button primary small" href="/signup">Get started <ArrowUpRight size={14}/></a></div>
 </nav></header>;
}
