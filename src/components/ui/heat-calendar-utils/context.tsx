"use client";

import {
  createContext,
  useContext,
  useMemo,
  useState,
} from "react";
import type {
  HeatCalendarCell,
  HeatCalendarProps,
  HeatCalendarSelection,
  HeatLevel,
} from "./types";

const DEFAULT_PALETTE = [
  "#e6ebe5",
  "#cfe8b8",
  "#9bd471",
  "#47a447",
  "#176533",
] as const;

export interface HeatCalendarModel {
  weeks: number;
  maxCount: number;
  unit: string;
  compact: boolean;
  palette: readonly [string, string, string, string, string];
  columns: HeatCalendarCell[][];
  totalCount: number;
  activeCell: HeatCalendarCell | null;
  activeRect: DOMRect | null;
  setHovered: (cell: HeatCalendarCell | null, rect: DOMRect | null) => void;
  selected: HeatCalendarSelection | null;
  selectCell: (cell: HeatCalendarCell) => void;
}

export const HeatCalendarContext = createContext<HeatCalendarModel | null>(null);

function toHeatLevel(normalized: number): HeatLevel {
  if (normalized <= 0.04) return 0;
  if (normalized < 0.28) return 1;
  if (normalized < 0.54) return 2;
  if (normalized < 0.78) return 3;
  return 4;
}

function formatShortDate(date: Date): string {
  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  });
}

export function useHeatCalendarModel({
  weeks: weeksProp,
  maxCount = 14,
  unit = "events",
  values,
  endDate,
  palette = DEFAULT_PALETTE,
  compact = false,
  onSelect,
}: HeatCalendarProps): HeatCalendarModel {
  const weeks = weeksProp ?? values?.length ?? 16;
  const [activeCell, setActiveCell] = useState<HeatCalendarCell | null>(null);
  const [activeRect, setActiveRect] = useState<DOMRect | null>(null);
  const [selected, setSelected] = useState<HeatCalendarSelection | null>(null);

  const { columns, totalCount } = useMemo(() => {
    const anchor = endDate ? new Date(endDate) : new Date();
    anchor.setHours(0, 0, 0, 0);
    const totalDays = weeks * 7;
    const start = new Date(anchor);
    start.setDate(anchor.getDate() - (totalDays - 1));

    let runningTotal = 0;
    const cols: HeatCalendarCell[][] = [];

    for (let w = 0; w < weeks; w++) {
      const weekCol: HeatCalendarCell[] = [];
      for (let d = 0; d < 7; d++) {
        const raw = values?.[w]?.[d] ?? 0;
        const normalized =
          raw > 1 ? Math.min(1, raw / Math.max(1, maxCount)) : Math.max(0, Math.min(1, raw));
        const count = raw > 1 ? Math.round(raw) : Math.round(normalized * maxCount);
        const level = toHeatLevel(normalized);
        const cellDate = new Date(start);
        cellDate.setDate(start.getDate() + w * 7 + d);
        runningTotal += count;

        weekCol.push({
          week: w,
          day: d,
          value: normalized,
          count,
          level,
          date: cellDate,
          dateLabel: formatShortDate(cellDate),
        });
      }
      cols.push(weekCol);
    }

    return { columns: cols, totalCount: runningTotal };
  }, [weeks, maxCount, values, endDate]);

  const setHovered = (cell: HeatCalendarCell | null, rect: DOMRect | null) => {
    setActiveCell(cell);
    setActiveRect(rect);
  };

  const selectCell = (cell: HeatCalendarCell) => {
    const next: HeatCalendarSelection = {
      week: cell.week,
      day: cell.day,
      count: cell.count,
      value: cell.value,
      dateLabel: cell.dateLabel,
    };
    setSelected(next);
    onSelect?.(next);
  };

  return {
    weeks,
    maxCount,
    unit,
    compact,
    palette,
    columns,
    totalCount,
    activeCell,
    activeRect,
    setHovered,
    selected,
    selectCell,
  };
}

export function useHeatCalendar(): HeatCalendarModel {
  const ctx = useContext(HeatCalendarContext);
  if (!ctx) {
    throw new Error("HeatCalendar components must be used inside <HeatCalendar>.");
  }
  return ctx;
}
