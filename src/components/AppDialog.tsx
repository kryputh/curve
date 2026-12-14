import { useEffect, useRef, type ReactNode } from 'react';
import { X } from 'lucide-react';

export function AppDialog({ open, title, description, children, onClose, wide = false }: { open: boolean; title: string; description?: string; children: ReactNode; onClose: () => void; wide?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (open && dialog && !dialog.open) dialog.showModal();
    if (!open && dialog?.open) dialog.close();
  }, [open]);
  return <dialog ref={ref} className={`app-dialog${wide ? ' app-dialog-wide' : ''}`} aria-label={title} onClose={onClose} onClick={event => { if (event.target === event.currentTarget) onClose(); }}>
    <header className="app-dialog-header"><div><h2>{title}</h2>{description && <p>{description}</p>}</div><button type="button" className="app-icon-button" aria-label={`Close ${title}`} onClick={onClose}><X size={17}/></button></header>
    {open && children}
  </dialog>;
}
