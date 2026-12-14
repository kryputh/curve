"use client";

import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { TooltipProvider } from "@/components/ui/tooltip";
import { useHeatCalendar } from "./context";

interface HeatCalendarGridProps {
  className?: string;
  children?: ReactNode;
}

export function HeatCalendarGrid({
  className,
  children,
}: HeatCalendarGridProps) {
  const { columns, weeks, palette, compact, setHovered, selectCell, selected } =
    useHeatCalendar();

  return (
    <TooltipProvider delayDuration={40}>
      <div
        className={cn("relative w-full select-none", className)}
        onMouseLeave={() => setHovered(null, null)}
      >
        <div
          className={cn(
            "grid w-full",
            compact ? "gap-[2.5px]" : "gap-[3px]",
          )}
          style={{
            gridTemplateColumns: `repeat(${weeks}, minmax(0, 1fr))`,
          }}
          role="grid"
          aria-label="Activity heatmap calendar"
        >
          {columns.map((col, wIdx) => (
            <div
              key={wIdx}
              className={cn(
                "grid grid-rows-7",
                compact ? "gap-[2.5px]" : "gap-[3px]",
              )}
              role="row"
            >
              {col.map((cell) => {
                const isSelected =
                  selected?.week === cell.week && selected?.day === cell.day;
                return (
                  <button
                    key={`${cell.week}-${cell.day}`}
                    type="button"
                    role="gridcell"
                    aria-label={`${cell.count} ${cell.dateLabel}`}
                    className={cn(
                      "aspect-square w-full border-0 p-0 transition-transform duration-100 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-foreground",
                      compact ? "rounded-[2px]" : "rounded-[3px]",
                      "hover:scale-[1.16] hover:z-10",
                      isSelected && "ring-1 ring-foreground/60",
                    )}
                    style={{ backgroundColor: palette[cell.level] }}
                    onMouseEnter={(e) =>
                      setHovered(cell, e.currentTarget.getBoundingClientRect())
                    }
                    onFocus={(e) =>
                      setHovered(cell, e.currentTarget.getBoundingClientRect())
                    }
                    onBlur={() => setHovered(null, null)}
                    onClick={() => selectCell(cell)}
                  />
                );
              })}
            </div>
          ))}
        </div>
        {children}
      </div>
    </TooltipProvider>
  );
}
