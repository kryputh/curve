import { useEffect, useRef, type ReactNode } from 'react';
import { X } from 'lucide-react';

export function RecordsDialog({ title, onClose, children, wide = false }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => { const element = dialog.current; if (element && !element.open) element.showModal(); return () => { if (element?.open) element.close(); }; }, []);
  return <dialog ref={dialog} className={`records-dialog${wide ? ' records-dialog-wide' : ''}`} aria-label={title} onCancel={event => { event.preventDefault(); onClose(); }} onClick={event => { if (event.target === event.currentTarget) onClose(); }}>
    <header><h2>{title}</h2><button type="button" className="records-icon-button" aria-label={`Close ${title.toLowerCase()}`} onClick={onClose}><X size={17}/></button></header>
    {children}
  </dialog>;
}
