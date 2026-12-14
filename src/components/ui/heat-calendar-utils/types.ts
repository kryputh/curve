import type { ReactNode } from "react";

export type HeatLevel = 0 | 1 | 2 | 3 | 4;

export interface HeatCalendarCell {
  week: number;
  day: number;
  value: number;
  count: number;
  level: HeatLevel;
  date: Date;
  dateLabel: string;
}

export interface HeatCalendarSelection {
  week: number;
  day: number;
  count: number;
  value: number;
  dateLabel: string;
}

export interface HeatCalendarProps {
  /** Number of weeks (columns) rendered horizontally. Defaults to values.length or 16. */
  weeks?: number;
  /** Maximum count mapped to level 4 when values are normalized in [0, 1]. */
  maxCount?: number;
  /** Label unit rendered in tooltips (e.g. "commits", "events"). */
  unit?: string;
  /** Matrix of [week][day] activity levels (0..1 or counts > 1). */
  values?: number[][];
  /** End date of the trailing week; defaults to current date. */
  endDate?: Date | string;
  /** Five-step CSS color ramp for levels 0..4. */
  palette?: readonly [string, string, string, string, string];
  /** Compact layout mode for embedding inside summary cards. */
  compact?: boolean;
  /** Optional cell click callback. */
  onSelect?: (selection: HeatCalendarSelection | null) => void;
  className?: string;
  children?: ReactNode;
}
