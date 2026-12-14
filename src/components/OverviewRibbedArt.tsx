import { ShaderBackground } from './ui/ribbed';
import type { GrowthTheme } from './GrowthDial';

export default function OverviewRibbedArt({theme='ember'}:{theme?:GrowthTheme}) {
  const hue=theme==='frost'?0:theme==='solar'?3.1:undefined;
  return <>
    <div className={`overview-ribbed-art overview-ribbed-${theme}`} aria-hidden="true">
      <ShaderBackground className="overview-ribbed-canvas" pointerScope="banner" hue={hue} />
      <div className="overview-ribbed-shade" />
    </div>
    <div className="overview-ribbed-pointer-layer" aria-hidden="true">
      <ShaderBackground className="overview-ribbed-pointer" interactionOnly pointerScope="banner" hue={hue} />
    </div>
  </>;
}
