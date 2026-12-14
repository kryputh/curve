import { useEffect, useRef, type ReactNode } from 'react';
import { X } from 'lucide-react';
import './workspace-controls.css';

export function WorkspaceDialog({ open, title, onClose, children }: { open: boolean; title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (open && dialog && !dialog.open) dialog.showModal();
    if (!open && dialog?.open) dialog.close();
  }, [open]);
  return <dialog ref={ref} className="wu-dialog" aria-label={title} onClose={onClose} onClick={event => { if (event.target === event.currentTarget) ref.current?.close(); }}>
    <header><h2>{title}</h2><button type="button" aria-label="Close dialog" onClick={() => ref.current?.close()}><X size={17}/></button></header>
    {open && children}
  </dialog>;
}

export function readWorkspace<T>(key: string, fallback: T): T {
  try { const value = localStorage.getItem(key); return value ? JSON.parse(value) : fallback; } catch { return fallback; }
}
export function saveWorkspace(key: string, value: unknown) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* The current session stays usable when storage is full. */ }
}
export function downloadWorkspace(name: string, content: string, type = 'text/csv;charset=utf-8') {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const anchor = document.createElement('a'); anchor.href = url; anchor.download = name; anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}
