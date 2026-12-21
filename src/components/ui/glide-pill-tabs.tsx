"use client";

import { useEffect, useLayoutEffect, useRef, type ReactNode } from "react";
import { Check } from "@phosphor-icons/react";
import { cn } from "@/lib/utils";
import "./glide-pill-tabs.css";

export interface GlidePillOption {
  key: string;
  label: string;
  icon?: ReactNode;
  completed?: boolean;
}

export interface GlidePillTabsProps {
  options: GlidePillOption[];
  value: string;
  onValueChange: (key: string) => void;
  ariaLabel?: string;
  size?: "default" | "sm";
  className?: string;
}

/**
 * Adapted from 21st.dev Glide Pill Tabs (@henriquegpb/microkit-glide-pill-tabs)
 * using Curve palette tokens (#000000, #FFFFFF, #C3E648, #15803D).
 */
export function GlidePillTabs({
  options,
  value,
  onValueChange,
  ariaLabel = "Steps",
  size = "default",
  className,
}: GlidePillTabsProps) {
  const trackRef = useRef<HTMLDivElement>(null);
  const indicatorRef = useRef<HTMLSpanElement>(null);
  const glideRef = useRef<HTMLSpanElement>(null);
  const placedRef = useRef(false);

  useLayoutEffect(() => {
    const track = trackRef.current;
    const indicator = indicatorRef.current;
    if (!track || !indicator) return;

    const place = (animate: boolean) => {
      const tab = track.querySelector<HTMLElement>(`[data-key="${CSS.escape(value)}"]`);
      if (!tab) return;
      if (!animate) indicator.style.transition = "none";
      indicator.style.transform = `translateX(${tab.offsetLeft}px)`;
      indicator.style.width = `${tab.offsetWidth}px`;
      indicator.dataset.visible = "true";
      if (!animate) {
        void indicator.offsetWidth;
        indicator.style.transition = "";
      }
      const left = tab.offsetLeft - 24;
      const right = tab.offsetLeft + tab.offsetWidth + 24;
      if (left < track.scrollLeft) {
        track.scrollTo({ left, behavior: animate ? "smooth" : "auto" });
      } else if (right > track.scrollLeft + track.clientWidth) {
        track.scrollTo({ left: right - track.clientWidth, behavior: animate ? "smooth" : "auto" });
      }
    };

    place(placedRef.current);
    placedRef.current = true;

    let lastWidth = track.getBoundingClientRect().width;
    const observer = new ResizeObserver(() => {
      const width = track.getBoundingClientRect().width;
      if (Math.abs(width - lastWidth) < 0.5) return;
      lastWidth = width;
      place(false);
    });
    observer.observe(track);
    return () => observer.disconnect();
  }, [value, options.length]);

  useEffect(() => {
    const track = trackRef.current;
    const glide = glideRef.current;
    if (!track || !glide) return;

    const controller = new AbortController();
    const { signal } = controller;
    let shown = false;

    const place = (tab: HTMLElement) => {
      const bounds = track.getBoundingClientRect();
      const rect = tab.getBoundingClientRect();
      const x = rect.left - bounds.left + track.scrollLeft - track.clientLeft;
      const y = rect.top - bounds.top + track.scrollTop - track.clientTop;
      if (!shown) glide.style.transition = "opacity 180ms ease";
      glide.style.transform = `translate(${x}px, ${y}px)`;
      glide.style.width = `${rect.width}px`;
      glide.style.height = `${rect.height}px`;
      if (!shown) {
        void glide.offsetWidth;
        glide.style.transition = "";
        shown = true;
      }
      glide.dataset.visible = "true";
    };

    const hide = () => {
      shown = false;
      delete glide.dataset.visible;
    };

    for (const type of ["pointerover", "focusin"]) {
      track.addEventListener(
        type,
        (event) => {
          const tab =
            event.target instanceof Element
              ? event.target.closest<HTMLElement>("[data-pill-tab]")
              : null;
          if (tab && track.contains(tab)) place(tab);
        },
        { signal },
      );
    }
    track.addEventListener("pointerleave", hide, { signal });
    track.addEventListener(
      "focusout",
      (event) => {
        const inside = event.relatedTarget instanceof Node && track.contains(event.relatedTarget);
        if (!inside && !track.matches(":hover")) hide();
      },
      { signal },
    );

    return () => controller.abort();
  }, []);

  const isSmall = size === "sm";

  return (
    <div
      className={cn("glide-pill-track", isSmall && "is-sm", className)}
      role="tablist"
      aria-label={ariaLabel}
      ref={trackRef}
    >
      <span className="glide-pill-hover" ref={glideRef} aria-hidden="true" />
      <span className="glide-pill-indicator" ref={indicatorRef} aria-hidden="true" />
      {options.map((option) => {
        const selected = value === option.key;
        return (
          <button
            key={option.key}
            type="button"
            role="tab"
            className="glide-pill-btn"
            data-pill-tab=""
            data-key={option.key}
            data-selected={selected ? "" : undefined}
            aria-selected={selected}
            onClick={() => onValueChange(option.key)}
          >
            {option.completed && !selected ? (
              <span className="glide-pill-icon is-done">
                <Check size={isSmall ? 12 : 13.5} weight="bold" />
              </span>
            ) : option.icon ? (
              <span className={cn("glide-pill-icon", selected && "is-selected")}>
                {option.icon}
              </span>
            ) : null}
            <span>{option.label}</span>
          </button>
        );
      })}
    </div>
  );
}

export default GlidePillTabs;
