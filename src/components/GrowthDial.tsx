// Growth adaptation of abushaidislam7's Thermal Dial Widget, retrieved from 21st.dev.
// https://21st.dev/@abushaidislam7/components/thermal-dial-widget
import { useId, type CSSProperties } from 'react';
import './growth-dial.css';

const DIGIT_PATHS: Record<string, string> = {
  '0': `
    M 0 26 Q 0 0 26 0 H 110 Q 136 0 136 26 V 154 Q 136 180 110 180 H 26 Q 0 180 0 154 Z
    M 26 36 Q 26 26 36 26 H 100 Q 110 26 110 36 V 144 Q 110 154 100 154 H 36 Q 26 154 26 144 Z
  `,
  '1': `
    M 30 12 Q 30 0 42 0 H 84 Q 108 0 108 24 V 154 H 128 Q 136 154 136 162 V 172 Q 136 180 128 180 H 28 Q 20 180 20 172 V 162 Q 20 154 28 154 H 82 V 26 H 42 Q 30 26 30 14 Z
  `,
  '2': `
    M 0 26 Q 0 0 26 0 H 110 Q 136 0 136 26 V 68 Q 136 102 108 102 H 36 Q 26 102 26 112 V 154 H 126 Q 136 154 136 164 V 170 Q 136 180 126 180 H 20 Q 0 180 0 160 V 104 Q 0 78 26 78 H 100 Q 110 78 110 68 V 36 Q 110 26 100 26 H 36 Q 26 26 26 36 V 50 H 0 Z
  `,
  '3': `
    M 0 26 Q 0 0 26 0 H 110 Q 136 0 136 26 V 62 Q 136 84 116 90 Q 136 96 136 118 V 154 Q 136 180 110 180 H 26 Q 0 180 0 154 V 128 H 26 V 144 Q 26 154 36 154 H 100 Q 110 154 110 144 V 112 Q 110 102 100 102 H 44 V 78 H 100 Q 110 78 110 68 V 36 Q 110 26 100 26 H 36 Q 26 26 26 36 V 52 H 0 Z
  `,
  '4': `
    M 0 12 Q 0 0 12 0 H 26 V 80 Q 26 90 36 90 H 102 V 12 Q 102 0 114 0 H 128 V 168 Q 128 180 116 180 H 102 V 116 H 24 Q 0 116 0 92 Z
  `,
  '5': `
    M 2 14 Q 2 0 16 0 H 122 Q 134 0 134 12 V 26 H 28 V 72 Q 28 78 36 78 H 110 Q 136 78 136 104 V 154 Q 136 180 110 180 H 26 Q 0 180 0 154 V 130 H 26 V 144 Q 26 154 36 154 H 100 Q 110 154 110 144 V 112 Q 110 102 100 102 H 24 Q 2 102 2 80 Z
  `,
  '6': `
    M 0 26 Q 0 0 26 0 H 110 Q 134 0 134 24 V 46 H 108 V 36 Q 108 26 98 26 H 36 Q 26 26 26 36 V 78 H 110 Q 136 78 136 104 V 154 Q 136 180 110 180 H 26 Q 0 180 0 154 Z
    M 26 112 Q 26 102 36 102 H 100 Q 110 102 110 112 V 144 Q 110 154 100 154 H 36 Q 26 154 26 144 Z
  `,
  '7': `
    M 4 12 Q 4 0 16 0 H 114 Q 136 0 136 22 V 34 Q 136 52 124 76 L 82 170 Q 78 180 66 180 H 52 L 100 66 Q 108 46 108 32 V 26 H 30 V 46 H 4 Z
  `,
  '8': `
    M 0 26 Q 0 0 26 0 H 110 Q 136 0 136 26 V 62 Q 136 84 116 90 Q 136 96 136 118 V 154 Q 136 180 110 180 H 26 Q 0 180 0 154 V 118 Q 0 96 20 90 Q 0 84 0 62 Z
    M 26 36 Q 26 26 36 26 H 100 Q 110 26 110 36 V 68 Q 110 78 100 78 H 36 Q 26 78 26 68 Z
    M 26 112 Q 26 102 36 102 H 100 Q 110 102 110 112 V 144 Q 110 154 100 154 H 36 Q 26 154 26 144 Z
  `,
  '9': `
    M 0 26 Q 0 0 26 0 H 110 Q 136 0 136 26 V 154 Q 136 180 110 180 H 26 Q 2 180 2 156 V 134 H 28 V 144 Q 28 154 38 154 H 100 Q 110 154 110 144 V 102 H 26 Q 0 102 0 76 Z
    M 26 36 Q 26 26 36 26 H 100 Q 110 26 110 36 V 68 Q 110 78 100 78 H 36 Q 26 78 26 68 Z
  `,
};


export type GrowthTheme='ember'|'frost'|'solar';
// Frost and solar use the original thermal widget palettes. Ember is unchanged.
const themes={
 ember:{glow:'radial-gradient(125% 88% at 50% 105%,#fff5e6 0%,#f8a83f 11%,#eb5a04 24%,#b82101 40%,#4a0804 58%,#120201 74%,#040c08 90%)',white:'#f8f6f7',mid:'#f3eeee',tint:'#d7aaa1',end:'#bd624d',tick:'#6d4b46',active:'#c4aea4'},
 frost:{glow:'radial-gradient(125% 88% at 50% 105%,#f0f9ff 0%,#38bdf8 11%,#0284c7 24%,#075985 40%,#082f49 58%,#020c14 74%,#040c08 90%)',white:'#f0f9ff',mid:'#e7f4ff',tint:'#8ab4cf',end:'#38bdf8',tick:'#475e6e',active:'#b8d5e8'},
 solar:{glow:'radial-gradient(125% 88% at 50% 105%,#fffbeb 0%,#facc15 11%,#f97316 24%,#b45309 40%,#451a03 58%,#140801 74%,#040c08 90%)',white:'#fffbeb',mid:'#fef9e8',tint:'#dec08e',end:'#ca8a04',tick:'#715d43',active:'#decaa5'},
};
export function GrowthDial({ value = 18.7,theme='ember' }: { value?: number;theme?:GrowthTheme }) {
  const palette=themes[theme];
  const id = useId().replace(/:/g, '');
  const positive = value >= 0;
  const characters = Math.min(99.9, Math.abs(value)).toFixed(1).padStart(4, '0');
  const digitValues = [characters[0], characters[1], characters[3]];
  const positions = [[72,266],[172,236],[284,266]];
  const angle = -72 + Math.min(1, Math.abs(value) / 50) * 144;
  const point = (degrees: number, radius: number) => ({ x: 233.5 + Math.sin(degrees * Math.PI / 180) * radius, y: 358 - Math.cos(degrees * Math.PI / 180) * radius });
  const needleStart = point(angle, 135), needleEnd = point(angle, 222);
  return <div className="overview-growth-dial" role="img" aria-label={`Sample page-view growth: ${Math.abs(value)} percent ${positive ? 'increase' : 'decrease'}`}>
    <div className="growth-dial-core" style={{'--growth-glow':palette.glow} as CSSProperties}>
      <svg viewBox="0 0 466 473" aria-hidden="true">
        <defs><linearGradient id={id} x1="0" y1="0" x2="0" y2="1"><stop stopColor={palette.white}/><stop offset=".5" stopColor={palette.mid}/><stop offset=".8" stopColor={palette.tint}/><stop offset="1" stopColor={palette.end} stopOpacity=".35"/></linearGradient></defs>
        <text x="233" y="95" textAnchor="middle" fill="#fff" fontSize="30" fontFamily="Inter, sans-serif" fontWeight="500">Growth %</text>
        <g strokeWidth="2.1">{Array.from({length:57},(_,i)=>{const a=-72+i*144/56; const start=point(a,207),end=point(a,223);return <line key={i} x1={start.x} y1={start.y} x2={end.x} y2={end.y} stroke={a<=angle?palette.active:palette.tick}/>;})}</g>
        <line x1={needleStart.x} y1={needleStart.y} x2={needleEnd.x} y2={needleEnd.y} stroke="#d9d9d9" strokeWidth="2.4"/>
        {digitValues.map((digit,i)=><g key={i} transform={`translate(${positions[i][0]},${positions[i][1]}) scale(.73)`}><path d={DIGIT_PATHS[digit]} fill={`url(#${id})`} fillRule="evenodd"/></g>)}
        <circle cx="279" cy="392" r="4.5" fill="#eddfdf"/>
        <g transform={positive?'translate(400 229)':'translate(400 253) scale(1 -1)'} fill="none" stroke="#f1ebea" strokeWidth="4.3" strokeLinecap="round" strokeLinejoin="round"><path d="M0 23V0M-9 9 0 0 9 9"/></g>
      </svg>
    </div>
  </div>;
}

