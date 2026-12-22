import TeamRoles from '../sections/built-for-every-team/App.jsx';
import '../sections/built-for-every-team/style.css';
import Journey from '../sections/build-and-test-your-purchase/App.jsx';
import '../sections/build-and-test-your-purchase/style.css';
import Integrations from '../sections/integrations/App.jsx';
import '../sections/integrations/style.css';
import Collection from '../sections/reliability-and-compliance/App.jsx';
import '../sections/reliability-and-compliance/style.css';
import RevenueosForSubscription from '../sections/revenueos-for-subscription/App.jsx';
import '../sections/revenueos-for-subscription/style.css';
import MoreWaysToGrow from '../sections/more-ways-to-grow/App.jsx';
import '../sections/more-ways-to-grow/style.css';
import SdkIntegrationSetup from '../sections/sdk-integration-setup/App.jsx';
import '../sections/sdk-integration-setup/style.css';
import RevenueosClosingCallTo from '../sections/revenueos-closing-call-to/App.jsx';
import '../sections/revenueos-closing-call-to/style.css';
import Footer from '../sections/footer/App.jsx';
import '../sections/footer/style.css';
import './landing-page.css';
import './curve-brand.css';

export function LandingPage({
  onEnterApp,
}: {
  onEnterApp?: (mode: 'signin' | 'register') => void;
}) {
  return (
    <div className="adapty-landing-page" onClickCapture={event=>{
      const link=event.target instanceof Element?event.target.closest('a'):null;
      if(!link || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey)return;
      const href=link.getAttribute('href')||'';
      if((href==='/signup'||href==='/login')&&onEnterApp){event.preventDefault();onEnterApp(href==='/login'?'signin':'register');}
      else if(href.startsWith('#')){
        const target=document.getElementById(href.slice(1));
        if(target){event.preventDefault();target.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});}
      }
    }}>
      <div id="curve-home" className="revenueos-for-subscription-root"><RevenueosForSubscription /></div>
      <div className="built-for-every-team-root"><TeamRoles /></div>
      <div id="curve-analytics" className="build-and-test-your-purchase-root"><Journey /></div>
      <div className="more-ways-to-grow-root"><MoreWaysToGrow /></div>
      <div id="curve-integrations" className="integrations-root"><Integrations /></div>
      <div id="curve-sdk" className="sdk-integration-setup-root"><SdkIntegrationSetup /></div>
      <div className="reliability-and-compliance-root"><Collection /></div>
      <div className="revenueos-closing-call-to-root"><RevenueosClosingCallTo /></div>
      <div className="footer-root"><Footer /></div>
    </div>
  );
}

export default LandingPage;
