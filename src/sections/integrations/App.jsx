import React from 'react';
import './style.css';

const integrations = [
  {name:'Amazon S3',src:'https://assets.21st.dev/42nd/studio/efd32d1b879766fe11cf60fae9a87f379a0b21c33ce5ad0223503bbafa8f56f8/assets/s3.svg',width:70,glow:'#E15343'},
  {name:'Google Cloud Storage',src:'https://assets.21st.dev/42nd/studio/efd32d1b879766fe11cf60fae9a87f379a0b21c33ce5ad0223503bbafa8f56f8/assets/google-cloud.svg',width:53,glow:'#4387FD',halo:true},
  {name:'PostHog',src:'https://assets.21st.dev/42nd/studio/efd32d1b879766fe11cf60fae9a87f379a0b21c33ce5ad0223503bbafa8f56f8/assets/posthog.svg',width:89,glow:'#1D4AFF'},
  {name:'Amplitude',src:'https://assets.21st.dev/42nd/studio/efd32d1b879766fe11cf60fae9a87f379a0b21c33ce5ad0223503bbafa8f56f8/assets/amplitude.svg',width:73,glow:'#007FD2'},
  {name:'Firebase',src:'https://assets.21st.dev/42nd/studio/efd32d1b879766fe11cf60fae9a87f379a0b21c33ce5ad0223503bbafa8f56f8/assets/firebase.svg',width:63,glow:'#F57C00'},
  {name:'Meta',src:'https://assets.21st.dev/42nd/studio/efd32d1b879766fe11cf60fae9a87f379a0b21c33ce5ad0223503bbafa8f56f8/assets/meta.svg',width:93,glow:'#006CE8'},
  {name:'Slack',src:'https://assets.21st.dev/42nd/studio/efd32d1b879766fe11cf60fae9a87f379a0b21c33ce5ad0223503bbafa8f56f8/assets/slack.svg',width:75,glow:'#36C5F0'},
  {name:'Mixpanel',src:'https://assets.21st.dev/42nd/studio/efd32d1b879766fe11cf60fae9a87f379a0b21c33ce5ad0223503bbafa8f56f8/assets/mixpanel.svg',width:70,glow:'#6720ff'},
  {name:'AppsFlyer',src:'https://assets.21st.dev/42nd/studio/efd32d1b879766fe11cf60fae9a87f379a0b21c33ce5ad0223503bbafa8f56f8/assets/appsflyer.svg',width:53,glow:'#008ECF',halo:true},
  {name:'AppMetrica',src:'https://assets.21st.dev/42nd/studio/efd32d1b879766fe11cf60fae9a87f379a0b21c33ce5ad0223503bbafa8f56f8/assets/appmetrica.svg',width:72,glow:'#4643B9'},
  {name:'Adjust',src:'https://assets.21st.dev/42nd/studio/efd32d1b879766fe11cf60fae9a87f379a0b21c33ce5ad0223503bbafa8f56f8/assets/adjust.svg',width:79,glow:'#08D1FF'},
];
function IntegrationTile({item,duplicate}) {
  return <li className="wall-tile" aria-hidden={duplicate||undefined} style={{'--tile-glow':item.glow}}>
    <span className="tile-halo" />
    <span className="tile-lift"><span className="tile-ink"/><span className="tile-core"/>
      <img src={item.src} alt="" className={item.halo?'logo-halo':''} style={{width:`${item.width/146*100}%`}}/>
    </span>
    <span className="tile-pill">{item.name}</span>
  </li>;
}
export default function App(){
 return <main><section id="integrations" aria-labelledby="integrations-heading"><div className="container">
   <div className="heading-block"><div className="intro"><div className="title"><p className="eyebrow">Integrations</p><h2 id="integrations-heading">Your whole stack,<br/> powered with traffic events</h2></div>
   <div className="subtitle"><p>Start with website tracking or API telemetry. Add Stellar activity when your project needs it.</p><a href="https://github.com/kryputh/curve/tree/curve-launch-20261221/docs">Explore <span>integrations<svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true"><path className="arrow-line" d="M0 5h7"/><path className="arrow-tip" d="M1 1l4 4-4 4"/></svg></span></a></div></div></div>
   <div className="wall"><ul className="wall-lane">{[0,1].flatMap(copy=>integrations.map(item=><IntegrationTile key={`${copy}-${item.name}`} item={item} duplicate={copy===1}/>))}</ul><span className="fade left"/><span className="fade right"/></div>
 </div></section></main>
}
