import {Globe,Code,Activity,FileText} from "lucide-react"
import React from 'react';
import './style.css';

const integrations = [
  {name:'Website tracking',icon:Globe,glow:'#6720ff'},
  {name:'OpenTelemetry',src:'/brands/opentelemetry.svg',glow:'#f59e0b'},
  {name:'API requests',icon:Code,glow:'#2563eb'},
  {name:'Stellar',src:'/brands/stellar.svg',glow:'#875ce4'},
  {name:'Curve',src:'/curve-mark.svg',glow:'#c3e648'},
  {name:'Service health',icon:Activity,glow:'#15803d'},
  {name:'Reports',icon:FileText,glow:'#6720ff'},
];
function IntegrationTile({item,duplicate}) {
  return <li className="wall-tile" aria-hidden={duplicate||undefined} style={{'--tile-glow':item.glow}}>
    <span className="tile-halo" />
    <span className="tile-lift"><span className="tile-ink"/><span className="tile-core"/>
      {item.icon?<item.icon size="34%"/>:<img src={item.src} alt="" style={{width:"38%"}}/>}
    </span>
    <span className="tile-pill">{item.name}</span>
  </li>;
}
export default function App(){
 return <main><section id="integrations" aria-labelledby="integrations-heading"><div className="container">
   <div className="heading-block"><div className="intro"><div className="title"><p className="eyebrow">Integrations</p><h2 id="integrations-heading">Connect your sources.<br/>See the results together.</h2></div>
   <div className="subtitle"><p>Start with website tracking or API telemetry. Add Stellar activity when your project needs it.</p><a href="#curve-sdk">Explore <span>integrations<svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true"><path className="arrow-line" d="M0 5h7"/><path className="arrow-tip" d="M1 1l4 4-4 4"/></svg></span></a></div></div></div>
   <div className="wall"><ul className="wall-lane">{[0,1].flatMap(copy=>integrations.map(item=><IntegrationTile key={`${copy}-${item.name}`} item={item} duplicate={copy===1}/>))}</ul><span className="fade left"/><span className="fade right"/></div>
 </div></section></main>
}
