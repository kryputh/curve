import { useEffect, useState } from 'react';
import { readEvidenceFile } from './record-utils';

export function EvidenceFilePreview({ id }: { id: string }) {
  const [preview, setPreview] = useState<{ kind: 'text' | 'image' | 'pdf' | 'message'; content: string }>({ kind: 'message', content: 'Opening attached file...' });
  useEffect(() => {
    let alive = true; let url: string | undefined;
    void readEvidenceFile(id).then(async file => {
      if (!alive) return;
      if (!file) { if (alive) setPreview({ kind: 'message', content: 'The original file is unavailable in this browser.' }); return; }
      if (file.type.startsWith('image/')) { url = URL.createObjectURL(file); if (alive) setPreview({ kind: 'image', content: url }); }
      else if (file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')) { url = URL.createObjectURL(file); if (alive) setPreview({ kind: 'pdf', content: url }); }
      else if (file.type.startsWith('text/') || /\.(csv|json|txt|md|html)$/i.test(file.name)) { const text = await file.text(); if (alive) setPreview({ kind: 'text', content: text.slice(0, 100000) + (text.length > 100000 ? '\n\n[Preview limited to the first 100,000 characters.]' : '') }); }
      else if (alive) setPreview({ kind: 'message', content: 'Download the original file to view this format.' });
    }).catch(() => { if (alive) setPreview({ kind: 'message', content: 'The original file could not be opened. Try downloading it instead.' }); });
    return () => { alive = false; if (url) URL.revokeObjectURL(url); };
  }, [id]);
  return <div className="records-file-preview">{preview.kind === 'text' ? <pre>{preview.content}</pre> : preview.kind === 'image' ? <img src={preview.content} alt="Uploaded evidence"/> : preview.kind === 'pdf' ? <iframe title="Uploaded evidence PDF" src={preview.content}/> : <p>{preview.content}</p>}</div>;
}
