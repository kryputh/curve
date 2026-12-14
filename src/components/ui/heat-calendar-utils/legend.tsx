"use client";

import { cn } from "@/lib/utils";
import { useHeatCalendar } from "./context";

interface HeatCalendarLegendProps {
  className?: string;
}

export function HeatCalendarLegend({ className }: HeatCalendarLegendProps) {
  const { palette, compact } = useHeatCalendar();

  return (
    <div
      className={cn(
        "flex items-center justify-between text-[10px] text-muted-foreground",
        compact ? "mt-1.5" : "mt-2.5",
        className,
      )}
    >
      <span>Less</span>
      <div className="flex items-center gap-[3px]" aria-hidden="true">
        {palette.map((color, idx) => (
          <span
            key={idx}
            className={cn(
              "inline-block",
              compact ? "h-[7px] w-[7px] rounded-[2px]" : "h-[9px] w-[9px] rounded-[2px]",
            )}
            style={{ backgroundColor: color }}
          />
        ))}
      </div>
      <span>More</span>
    </div>
  );
}
