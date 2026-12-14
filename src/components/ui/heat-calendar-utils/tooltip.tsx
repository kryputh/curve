"use client";

import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useHeatCalendar } from "./context";

export function HeatCalendarTooltip() {
  const { activeCell, activeRect, unit } = useHeatCalendar();

  if (!activeCell || !activeRect) return null;

  return (
    <Tooltip open>
      <TooltipTrigger asChild>
        <span
          aria-hidden="true"
          style={{
            position: "fixed",
            left: activeRect.left + activeRect.width / 2,
            top: activeRect.top,
            width: 1,
            height: 1,
            pointerEvents: "none",
          }}
        />
      </TooltipTrigger>
      <TooltipContent
        side="top"
        sideOffset={6}
        className="pointer-events-none border-neutral-800 bg-neutral-950 px-2.5 py-1 text-[11px] font-medium text-white shadow-lg"
      >
        <span>
          <strong>{activeCell.count}</strong> {unit} · {activeCell.dateLabel}
        </span>
      </TooltipContent>
    </Tooltip>
  );
}
