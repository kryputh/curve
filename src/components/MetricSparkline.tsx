import { useId } from 'react';

const traces = [
  'M1 21 Q7 20 11 17 T19 16 Q23 17 27 12 T35 11 Q40 16 45 11 T53 8 Q58 9 63 3',
  'M1 21 Q6 20 11 21 T20 18 Q24 14 30 15 T39 12 Q43 8 48 10 T56 7 Q60 3 63 4',
  'M1 20 Q8 22 12 18 T21 16 Q27 17 32 11 T41 10 Q46 11 51 7 T60 5 L63 3',
];

export function MetricSparkline({ index = 0, down = false }: { index?: number; down?: boolean }) {
  const id = useId();
  const line = traces[index % traces.length];
  const stroke = down ? '#7a8176' : '#6f9750';
  const baseline = down ? 0 : 24;
  return <svg viewBox="0 0 64 24" preserveAspectRatio="none" aria-hidden="true">
    <defs><linearGradient id={id} x2="0" y2={down ? '0' : '1'} y1={down ? '1' : '0'}>
      <stop stopColor={stroke} stopOpacity=".27"/><stop offset="1" stopColor={stroke} stopOpacity="0"/>
    </linearGradient></defs>
    <g transform={down ? 'translate(0 24) scale(1 -1)' : undefined}>
      <path d={`${line}V${baseline}H1Z`} fill={`url(#${id})`}/>
      <path d={line} fill="none" stroke={stroke} strokeWidth="1.2" vectorEffect="non-scaling-stroke"/>
    </g>
  </svg>;
}
