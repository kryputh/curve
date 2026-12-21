import { useState } from 'react';
import { Check, CopySimple } from '@phosphor-icons/react';
import { cn } from '@/lib/utils';

export interface SnippetProps {
  text: string;
  prompt?: boolean;
  multiline?: boolean;
  onCopy: (text: string) => Promise<boolean>;
  className?: string;
  ariaLabel?: string;
}

/**
 * Geist Snippet component (@shugar/components/snippet)
 * Compact copy box with right-pinned icon copy trigger.
 */
export function Snippet({
  text,
  prompt = false,
  multiline = false,
  onCopy,
  className,
  ariaLabel = 'Copy snippet',
}: SnippetProps) {
  const [copied, setCopied] = useState(false);

  async function handleCopy() {
    const ok = await onCopy(text);
    if (ok) {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    }
  }

  return (
    <div className={cn('geist-snippet', multiline && 'is-multiline', className)}>
      <pre className="geist-snippet-pre">
        {prompt && <span className="geist-snippet-prefix" aria-hidden="true">$ </span>}
        <span>{text}</span>
      </pre>
      <button
        type="button"
        className={cn('geist-snippet-copy', copied && 'is-copied')}
        aria-label={ariaLabel}
        title={copied ? 'Copied' : 'Copy'}
        onClick={() => void handleCopy()}
      >
        {copied ? <Check size={15} weight="bold" /> : <CopySimple size={15} weight="regular" />}
      </button>
    </div>
  );
}

export default Snippet;
