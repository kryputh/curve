import { useId, useState, type CSSProperties, type PointerEvent } from 'react';
import { ArrowUpRight, Code2, Download, FileText, Globe2, Layers3 } from 'lucide-react';
import './evidence-glass-folder.css';

type FolderRecord = { id: string; title: string; type: string; source: string };

/** Independent adaptation of the public Glass Folder Cards preview on 21st.dev. */
export function EvidenceGlassFolder({ records, onSelect }: {
  records: FolderRecord[];
  onSelect: (id: string) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const clipId = `evidence-folder-${useId().replace(/:/g, '')}`;
  const visible = records.slice(0, 5);
  const lean = (event: PointerEvent<HTMLDivElement>) => {
    if (event.pointerType !== 'mouse' || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const box = event.currentTarget.getBoundingClientRect();
    event.currentTarget.style.setProperty('--folder-rx', `${(0.5 - (event.clientY - box.top) / box.height) * 6}deg`);
    event.currentTarget.style.setProperty('--folder-ry', `${((event.clientX - box.left) / box.width - 0.5) * 7}deg`);
  };
  const resetLean = (event: PointerEvent<HTMLDivElement>) => {
    event.currentTarget.style.setProperty('--folder-rx', '0deg');
    event.currentTarget.style.setProperty('--folder-ry', '0deg');
  };
  return <section className="evidence-folder-desk" aria-label="Evidence folder">
    <svg className="evidence-folder-defs" aria-hidden="true" width="0" height="0">
      <defs><clipPath id={clipId} clipPathUnits="objectBoundingBox">
        <path d="M.065 .19H.34C.38 .19 .4 .2 .425 .23L.47 .28C.495 .31 .515 .32 .55 .32H.935Q1 .32 1 .415V.91Q1 1 .935 1H.065Q0 1 0 .91V.285Q0 .19 .065 .19Z"/>
      </clipPath></defs>
    </svg>
    <div className="evidence-folder-object" data-expanded={expanded} onPointerMove={lean} onPointerLeave={resetLean} onKeyDown={event => { if (event.key === 'Escape') { event.stopPropagation(); setExpanded(false); event.currentTarget.querySelector<HTMLButtonElement>('.evidence-folder-front')?.focus(); } }}>
      <div className="evidence-folder-back" aria-hidden="true"/>
      <div className="evidence-folder-art" aria-hidden="true"/>
      <button type="button" className="evidence-folder-front" style={{ clipPath: `url(#${clipId})` }} aria-label={expanded ? 'Close evidence folder' : 'Open evidence folder'} aria-expanded={expanded} aria-controls={`${clipId}-files`} onClick={() => setExpanded(value => !value)}>
        <svg className="evidence-folder-outline" viewBox="0 0 360 240" preserveAspectRatio="none" aria-hidden="true"><path d="M23.4 45.6H122.4C136.8 45.6 144 48 153 55.2L169.2 67.2C178.2 74.4 185.4 76.8 198 76.8H336.6Q360 76.8 360 99.6V218.4Q360 240 336.6 240H23.4Q0 240 0 218.4V68.4Q0 45.6 23.4 45.6Z"/></svg>
        <span className="evidence-folder-label"><strong>Evidence</strong><span>{records.length} {records.length === 1 ? 'record' : 'records'}</span></span>
        <span className="evidence-folder-open" aria-hidden="true"><ArrowUpRight size={21} strokeWidth={1.5}/></span>
      </button>
      <div className="evidence-folder-papers" id={`${clipId}-files`}>
        {visible.map((record, index) => {
          const Icon = record.type === 'Integration' ? Code2 : record.type === 'Verification' ? Globe2 : record.type === 'Activity' ? Layers3 : record.type === 'Data export' ? Download : FileText;
          const position = index - (visible.length - 1) / 2;
          return <button type="button" key={record.id} className={`evidence-folder-paper paper-${index % 3}`} aria-hidden={!expanded} tabIndex={expanded ? 0 : -1}
            style={{ '--paper-index': index, '--paper-x': `${position * 44}px`, '--paper-angle': `${position * 7}deg`, '--paper-rise': `${-87 - (1 - Math.abs(position) / 2) * 24}px` } as CSSProperties}
            onClick={() => onSelect(record.id)}>
            <span className="evidence-folder-paper-kind"><Icon size={13}/>{record.type}</span>
            <strong>{record.title}</strong>
            <span className="evidence-folder-paper-rule"/><span className="evidence-folder-paper-rule"/><span className="evidence-folder-paper-rule short"/>
            <small>{record.source}<ArrowUpRight size={12}/></small>
          </button>;
        })}
      </div>
    </div>
    <p className="evidence-folder-hint">{expanded ? 'Choose a record to inspect' : 'Open your evidence folder'}</p>
  </section>;
}
