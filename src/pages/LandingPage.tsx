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
      <section className="curve-story" id="curve-analytics">
        <div>
          <p>Web analytics</p>
          <h2>Understand the journey.</h2>
          <span>See where visitors come from, which pages they open and where they spend time. Compare traffic by day or hour to spot changes after a release.</span>
        </div>
        <img loading="lazy" src="/preview/web-analytics.png" alt="Website visits by hour and day in Curve" width="1366" height="768"/>
      </section>
      <section className="curve-story curve-reverse">
        <div>
          <p>API telemetry</p>
          <h2>Find the slow endpoint.</h2>
          <span>Follow request volume, errors and latency down to each endpoint. Check recent requests to see when a problem started.</span>
        </div>
        <img loading="lazy" src="/preview/api-analytics.png" alt="Endpoint health, latency and recent API requests in Curve" width="1366" height="768"/>
      </section>
      <div className="more-ways-to-grow-root"><MoreWaysToGrow /></div>
      <section className="curve-story" id="curve-integrations">
        <div>
          <p>Integrations</p>
          <h2>Connect your project.</h2>
          <span>Add a tracking script to your website or use the development kit for your Node.js API. Connect Stellar activity when you need on-chain context.</span>
        </div>
        <img loading="lazy" src="/preview/integrations.png" alt="Curve connections for websites, APIs and Stellar activity" width="1366" height="768"/>
      </section>
      <div id="curve-sdk" className="sdk-integration-setup-root"><SdkIntegrationSetup /></div>
      <div className="revenueos-closing-call-to-root"><RevenueosClosingCallTo /></div>
      <div className="footer-root"><Footer /></div>
    </div>
  );
}

export default LandingPage;
