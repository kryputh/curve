import { useEffect, useId, useRef } from 'react';
import { ArrowDownToLine, X } from 'lucide-react';
import './analytics-finish.css';

export type AnalyticsDetail = {
  title: string;
  context: string;
  description?: string;
  values: { label: string; value: string | number }[];
};

export function downloadAnalytics(filename: string, rows: (string | number)[][]) {
  const csv = rows.map(row => row.map(value => `"${String(value).replaceAll('"', '""')}"`).join(',')).join('\r\n');
  downloadText(filename, csv, 'text/csv;charset=utf-8');
}

export function downloadText(filename: string, contents: string, type: string) {
  const url = URL.createObjectURL(new Blob([contents], { type }));
  const link = document.createElement('a');
  link.href = url; link.download = filename; link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function AnalyticsInspector({ detail, onClose }: { detail: AnalyticsDetail | null; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId=useId();
  useEffect(() => {
    const element = dialog.current;
    if (detail && element && !element.open) element.showModal();
    else if (!detail && element?.open) element.close();
  }, [detail]);
  return <dialog ref={dialog} className="analytics-inspector" aria-labelledby={titleId} onClose={onClose}
    onClick={event => { if (event.target === event.currentTarget) dialog.current?.close(); }}>
    {detail && <>
      <header><span>{detail.context}</span><button type="button" aria-label="Close analytics detail" onClick={() => dialog.current?.close()}><X size={17}/></button></header>
      <h2 id={titleId}>{detail.title}</h2>
      {detail.description && <p>{detail.description}</p>}
      <dl>{detail.values.map(({ label, value }) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
      <footer><span>Workspace sample data</span><button type="button" onClick={() => downloadAnalytics(`curve-${detail.title.toLowerCase().replace(/[^a-z0-9]+/g,'-')}.csv`, [['Metric','Value'],...detail.values.map(({ label, value }) => [label,value])])}><ArrowDownToLine size={14}/>Export detail</button></footer>
    </>}
  </dialog>;
}
