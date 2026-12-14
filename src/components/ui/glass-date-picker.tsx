// Local date-range adaptation of deepraj21's Glass Date Picker visual reference.
// https://21st.dev/@deepraj21/components/glass-date-picker
import { useId, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react';
import { CalendarDays, ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';
import * as Menu from '@radix-ui/react-dropdown-menu';
import '../../styles/shared-controls.css';

export type DateRange = { from: Date; to: Date };
const dayMs = 86400000;
const stamp = (date: Date) => Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
const monthLabel = new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric' });
const shortLabel = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' });
export const rangeDays = (range: DateRange) => Math.round((stamp(range.to) - stamp(range.from)) / dayMs) + 1;
export const rangeLabel = (range: DateRange) => `${shortLabel.format(range.from)} – ${shortLabel.format(range.to)}`;
export const lastDays = (days: number, end = new Date()) => ({ from: new Date(end.getFullYear(), end.getMonth(), end.getDate() - days + 1), to: new Date(end.getFullYear(), end.getMonth(), end.getDate()) });

export function GlassDatePicker({ maxDate,maxDays,value, onChange, label, className = '', quickSelect = false, showIcon = true, presets = [{ days:7,label:'Last 7 days' },{ days:30,label:'Last 30 days' },{ days:90,label:'Last 90 days' }] }: {
  maxDate?:Date;maxDays?:number;value: DateRange; onChange: (range: DateRange, preset?: string) => void; label?: string; className?: string;
  quickSelect?: boolean; showIcon?: boolean; presets?: { days:number; label:string }[];
}) {
  const id = `curve-date-${useId().replace(/:/g, '')}`;
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const [month, setMonth] = useState(new Date(value.to.getFullYear(), value.to.getMonth(), 1));
  const [draft, setDraft] = useState<DateRange>(value);
  const [choosingEnd, setChoosingEnd] = useState(false);
  const [position, setPosition] = useState({ left: 0, top: 0 });
  const first = new Date(month.getFullYear(), month.getMonth(), 1 - month.getDay());
  const dates = Array.from({ length: 42 }, (_, index) => new Date(first.getFullYear(), first.getMonth(), first.getDate() + index));
  const moveMonth = (step: number) => setMonth(current => new Date(current.getFullYear(), current.getMonth() + step, 1));
  const selectPreset = (days:number, presetLabel:string) => {
    const end = new Date();
    onChange(quickSelect ? { from:new Date(end.getTime() - days * dayMs + 1),to:end } : lastDays(days,maxDate??value.to), presetLabel);
    if (panel.current?.matches(':popover-open')) panel.current.hidePopover();
  };
  const overLimit=maxDays!==undefined&&rangeDays(draft)>maxDays;
  const choose = (date: Date) => {
    if (!choosingEnd) { setDraft({ from: date, to: date }); setChoosingEnd(true); }
    else { setDraft(stamp(date) < stamp(draft.from) ? { from: date, to: draft.from } : { from: draft.from, to: date }); setChoosingEnd(false); }
  };
  const navigateDays = (event: KeyboardEvent<HTMLDivElement>) => {
    const shifts: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
    if (!(event.key in shifts)) return;
    const buttons = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('.curve-calendar-day'));
    const index = buttons.indexOf(document.activeElement as HTMLButtonElement);
    if (index < 0) return;
    event.preventDefault();
    const next = index + shifts[event.key];
    if (next >= 0 && next < buttons.length) buttons[next].focus();
  };
  return <>
    {quickSelect ? <Menu.Root><Menu.Trigger ref={trigger} className={`curve-date-trigger ${className}`} aria-label="Choose date range">{showIcon && <CalendarDays size={14}/>}<span>{label ?? rangeLabel(value)}</span><ChevronDown size={13}/></Menu.Trigger><Menu.Portal><Menu.Content className="curve-select-menu" align="end" sideOffset={7}>{presets.map(preset => <Menu.Item key={preset.label} className="curve-select-option" onSelect={() => selectPreset(preset.days,preset.label)}>{preset.label}</Menu.Item>)}<Menu.Separator className="curve-date-menu-separator"/><Menu.Item className="curve-select-option" onSelect={() => requestAnimationFrame(() => panel.current?.showPopover())}>Custom range<CalendarDays size={13}/></Menu.Item></Menu.Content></Menu.Portal></Menu.Root>
    : <button ref={trigger} type="button" className={`curve-date-trigger ${className}`} popoverTarget={id} aria-label="Choose date range">{showIcon && <CalendarDays size={14}/>}<span>{label ?? rangeLabel(value)}</span><ChevronDown size={13}/></button>}
    <div id={id} ref={panel} popover="auto" className={maxDate?"curve-calendar report-calendar":"curve-calendar"} role="dialog" aria-label="Date range calendar"
      style={{ left: position.left, top: position.top } as CSSProperties}
      onToggle={event => {
        if (event.newState !== 'open') return;
        const box = trigger.current!.getBoundingClientRect();
        setPosition({ left: Math.max(12, Math.min(box.right - 304, window.innerWidth - 316)), top: Math.max(12, Math.min(box.bottom + 8, window.innerHeight - (panel.current?.offsetHeight||410) - 12)) });
        setDraft(value); setChoosingEnd(false); setMonth(new Date(value.to.getFullYear(), value.to.getMonth(), 1));
      }}>
      <header><strong>{monthLabel.format(month)}</strong><div><button type="button" aria-label="Previous month" onClick={() => moveMonth(-1)}><ChevronLeft size={16} /></button><button type="button" disabled={!!maxDate&&stamp(new Date(month.getFullYear(),month.getMonth()+1,1))>stamp(maxDate)} aria-label="Next month" onClick={() => moveMonth(1)}><ChevronRight size={16} /></button></div></header>
      <div className="curve-calendar-weekdays" aria-hidden="true">{['S','M','T','W','T','F','S'].map((day,index) => <span key={index}>{day}</span>)}</div>
      <div className="curve-calendar-grid" onKeyDown={navigateDays}>
        {dates.map(date => {
          const selected = stamp(date) >= stamp(draft.from) && stamp(date) <= stamp(draft.to);
          const edge = stamp(date) === stamp(draft.from) || stamp(date) === stamp(draft.to);
          return <button type="button" key={date.toISOString()} className={`curve-calendar-day${selected ? ' in-range' : ''}${edge ? ' range-edge' : ''}${date.getMonth() !== month.getMonth() ? ' outside-month' : ''}`} disabled={!!maxDate&&stamp(date)>stamp(maxDate)} aria-label={date.toDateString()} aria-pressed={selected} onClick={() => choose(date)}>{date.getDate()}</button>;
        })}
      </div>
      <div className="curve-calendar-presets">{presets.map(preset => <button type="button" key={preset.label} onClick={() => selectPreset(preset.days,preset.label)}>{preset.label}</button>)}</div>
      <footer><span aria-live="polite">{overLimit?"Maximum "+maxDays+" days":choosingEnd ? 'Choose an end date' : rangeLabel(draft)}</span>{maxDate&&<button className="discard" type="button" onClick={()=>panel.current?.hidePopover()}>Cancel</button>}<button type="button" disabled={choosingEnd||overLimit} onClick={() => { onChange(draft); panel.current?.hidePopover(); }}>Apply</button></footer>
    </div>
  </>;
}
