import React from 'react';

function BrandTile() {
  return <span className="brand-tile" aria-hidden="true"><img width="44" src="/curve-mark.svg" alt=""/></span>;
}

function AnimatedRing() {
  return <div className="ring-art" aria-hidden="true">
    <img className="plate-ring centered" src="https://assets.21st.dev/42nd/studio/b893547474fd3e727e829905b0e017b558caa569b57e35f93aa5a428d6046aed/assets/plate-ring.svg" alt="" draggable="false"/>
    <img className="ring-ticks centered" src="https://assets.21st.dev/42nd/studio/b893547474fd3e727e829905b0e017b558caa569b57e35f93aa5a428d6046aed/assets/plate-ring-ticks@1x.avif" alt="" draggable="false"/>
    <div className="ring-stage centered">
      <div className="light-band"><div className="light-band-inner"><img className="lit-ticks" src="https://assets.21st.dev/42nd/studio/b893547474fd3e727e829905b0e017b558caa569b57e35f93aa5a428d6046aed/assets/plate-ring-ticks-lit@1x.avif" alt="" draggable="false"/></div></div>
      <div className="light-band"><div className="light-band-inner"><img className="plate-ring-lit centered" src="https://assets.21st.dev/42nd/studio/b893547474fd3e727e829905b0e017b558caa569b57e35f93aa5a428d6046aed/assets/plate-ring-lit.svg" alt="" draggable="false"/></div></div>
    </div>
  </div>;
}

export default function App() {
  return <main><section id="banner" aria-labelledby="cta-heading"><div className="cta-band">
    <div className="glow" aria-hidden="true"><img src="https://assets.21st.dev/42nd/studio/b893547474fd3e727e829905b0e017b558caa569b57e35f93aa5a428d6046aed/assets/cta-glow.avif" alt="" draggable="false"/><div className="glow-fade"/></div>
    <div className="container"><div className="cta-card">
      <AnimatedRing/>
      <div className="cta-content">
        <BrandTile/>
        <div className="cta-copy"><h2 id="cta-heading">Your Stellar app. Clearly measured.</h2><p>Connect your website or install CDK in your API.<br/> Turn project usage into reports you can share.</p></div>
        <div className="cta-actions"><a className="button primary" href="/signup">Get started</a><a className="button secondary" href="#curve-sdk">Setup guide</a></div>
      </div>
    </div></div>
  </div></section></main>;
}
