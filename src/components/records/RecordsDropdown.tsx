import { useRef, useState } from 'react';
import * as Menu from '@radix-ui/react-dropdown-menu';
import { Check, ChevronDown } from 'lucide-react';

/* Keep menu portals inside a native dialog's top layer and focus scope. */
export function RecordsDropdown({ label, value, onValueChange, options }: { label: string; value: string; onValueChange: (value: string) => void; options: string[] }) {
  const trigger = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  return <Menu.Root open={open} onOpenChange={setOpen}><Menu.Trigger ref={trigger} className="curve-select-trigger" aria-label={label}><span>{value}</span><ChevronDown size={14}/></Menu.Trigger><Menu.Portal container={trigger.current?.closest('dialog') ?? undefined}><Menu.Content className="curve-select-menu" sideOffset={6} collisionPadding={12} aria-label={label}><Menu.RadioGroup value={value} onValueChange={onValueChange}>{options.map(option => <Menu.RadioItem className="curve-select-option" value={option} key={option}><span>{option}</span><Menu.ItemIndicator><Check size={14}/></Menu.ItemIndicator></Menu.RadioItem>)}</Menu.RadioGroup></Menu.Content></Menu.Portal></Menu.Root>;
}
