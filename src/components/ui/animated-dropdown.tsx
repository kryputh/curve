// Adapted from emerald-ui's Animated Dropdown (MIT), supplied by the user.
// Radix supplies focus management, arrow-key navigation and outside dismissal.
import { useRef, useState, type ReactNode } from 'react';
import * as Menu from '@radix-ui/react-dropdown-menu';
import { Check, ChevronDown } from 'lucide-react';
import '../../styles/shared-controls.css';

export type DropdownOption = { value: string; label: string; disabled?: boolean };
type Props = {
  value: string;
  onValueChange: (value: string) => void;
  options: DropdownOption[];
  label: string;
  icon?: ReactNode;
  className?: string;
};

export default function AnimatedDropdown({ value, onValueChange, options, label, icon, className = '' }: Props) {
  const trigger = useRef<HTMLButtonElement>(null);
  const [portalContainer, setPortalContainer] = useState<HTMLElement | undefined>(undefined);
  const selected = options.find(option => option.value === value);
  return <Menu.Root onOpenChange={open => { if (open) setPortalContainer(trigger.current?.closest('dialog') ?? undefined); }}>
    <Menu.Trigger ref={trigger} className={`curve-select-trigger ${className}`} aria-label={label}>
      {icon}<span>{selected?.label ?? value}</span><ChevronDown size={14} className="curve-select-chevron" aria-hidden="true" />
    </Menu.Trigger>
    <Menu.Portal container={portalContainer}>
      <Menu.Content className="curve-select-menu" sideOffset={6} collisionPadding={12} align="start" aria-label={label}>
        <Menu.RadioGroup value={value} onValueChange={onValueChange}>
          {options.map(option => <Menu.RadioItem className="curve-select-option" value={option.value} disabled={option.disabled} key={option.value}>
            <span>{option.label}</span><Menu.ItemIndicator><Check size={14} /></Menu.ItemIndicator>
          </Menu.RadioItem>)}
        </Menu.RadioGroup>
      </Menu.Content>
    </Menu.Portal>
  </Menu.Root>;
}

export const dropdownOptions = (values: string[]): DropdownOption[] => values.map(value => ({ value, label: value }));
