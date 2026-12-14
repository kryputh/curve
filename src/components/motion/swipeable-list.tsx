"use client";
// beui.dev/components/blocks/swipeable-list

import { Ellipsis } from "lucide-react";
import {
  animate,
  motion,
  type PanInfo,
  useMotionValue,
  useReducedMotion,
} from "motion/react";
import {
  type KeyboardEvent,
  type ReactNode,
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";
import { useMessages } from "@/lib/i18n";
import { TOUCH_GESTURE_CONTENT_CLASS } from "@/lib/touch";
import { cn } from "@/lib/utils";

/** English defaults. Override per instance with `labels`, or app-wide with `LocaleProvider`. */
export const swipeableListMessages = {
  actionsFor: "Actions for {title}",
  showActions: "Show actions",
};

export type SwipeableListMessages = typeof swipeableListMessages;

export type SwipeSide = "left" | "right";

export type SwipeableListValue = {
  /** The `id` of the open row. */
  id: string;
  /** Which action rail is revealed on the open row. */
  side: SwipeSide;
};

export type SwipeActionTone =
  | "neutral"
  | "primary"
  | "success"
  | "warning"
  | "danger";

export type SwipeAction = {
  /** Unique key for the action within its row. */
  id: string;
  /** Screen-reader name of the button; strings also become its `aria-label`. */
  label: ReactNode;
  /** Icon shown inside the round action button. */
  icon: ReactNode;
  /** Icon color for the action. Default: "neutral" */
  tone?: SwipeActionTone;
  /** Dims the button and blocks presses. */
  disabled?: boolean;
  /** Called with the row when this action is pressed, before `onAction`. */
  onClick?: (item: SwipeableListItem) => void;
};

export type SwipeableListItem = {
  /** Unique key for the row, also used in `value`. */
  id: string;
  /** Main line of the row; a string also names its actions button. */
  title?: ReactNode;
  /** Muted line under the title. */
  description?: ReactNode;
  /** Small trailing content at the row end, such as a time. */
  meta?: ReactNode;
  /** Content before the text, such as an avatar or icon. */
  leading?: ReactNode;
  /** Custom row content in place of the default layout. */
  content?: ReactNode;
  /** Actions revealed on the left edge by swiping right. */
  leftActions?: SwipeAction[];
  /** Actions revealed on the right edge by swiping left. */
  rightActions?: SwipeAction[];
  /** Highlights the row when active/selected. */
  selected?: boolean;
  /** Dims the row and turns off swiping and its actions button. */
  disabled?: boolean;
};

export type SwipeableListClassNames = {
  /** Classes for the list wrapper. */
  root?: string;
  /** Classes for each row's outer frame. */
  item?: string;
  /** Classes for the layer behind the row that holds the actions. */
  rail?: string;
  /** Classes for each action button. */
  action?: string;
  /** Classes for the draggable card on top of the actions. */
  surface?: string;
  /** Classes for the wrapper around `leading`. */
  leading?: string;
  /** Classes for the column that holds the title and description. */
  content?: string;
  /** Classes for the title line. */
  title?: string;
  /** Classes for the description line. */
  description?: string;
  /** Classes for the trailing meta content. */
  meta?: string;
};

export interface SwipeableListProps {
  /** Rows to render, each with optional left and right swipe actions. */
  items: SwipeableListItem[];
  /** The open row and side, or null when all are closed, for controlled use. */
  value?: SwipeableListValue | null;
  /** The initially open row and side when uncontrolled. Default: null */
  defaultValue?: SwipeableListValue | null;
  /** Called with the open row and side, or null, when a row opens or closes. */
  onValueChange?: (value: SwipeableListValue | null) => void;
  /** Called with the row, action and side when an action button is pressed. */
  onAction?: (payload: {
    item: SwipeableListItem;
    action: SwipeAction;
    side: SwipeSide;
  }) => void;
  /** Called when a row surface is clicked/tapped without swiping. */
  onItemClick?: (item: SwipeableListItem) => void;
  /** Width of each revealed action button (px). Default: 56 */
  actionWidth?: number;
  /** Minimum drag distance that opens a row on release (px). Default: 34 */
  revealThreshold?: number;
  /** Close the row after one of its actions runs. Default: true */
  closeOnAction?: boolean;
  /** Classes merged onto the root element. */
  className?: string;
  /** Classes for each inner part, such as rows, rails, actions and text. */
  classNames?: SwipeableListClassNames;
  /** Custom content for a row's surface, in place of its title and description. */
  renderItem?: (item: SwipeableListItem) => ReactNode;
  /** Override any built-in string. */
  labels?: Partial<SwipeableListMessages>;
  /** Shared layoutId for animating the selection indicator across rows. */
  selectionLayoutId?: string;
}

// Distance-based release spring keeps short rebounds and full reveals feeling
// equally direct, closer to native mobile list interactions.
const ROW_SETTLE = {
  type: "spring",
  stiffness: 560,
  damping: 48,
  mass: 0.82,
  restDelta: 0.5,
  restSpeed: 8,
} as const;
const OPEN_DISTANCE_RATIO = 0.46;
const CLOSE_DISTANCE_RATIO = 0.72;
const OPEN_VELOCITY = 720;
const CLOSE_VELOCITY = 320;
const FLING_DISTANCE = 14;
const RELEASE_VELOCITY_LIMIT = 1500;

const ACTION_TONE_CLASS: Record<SwipeActionTone, string> = {
  neutral: "text-black group-hover:text-black",
  primary: "text-black",
  success: "text-black",
  warning: "text-black",
  danger: "text-black group-hover:text-red-600",
};

function useControllableSwipeValue({
  value,
  defaultValue,
  onValueChange,
}: {
  value?: SwipeableListValue | null;
  defaultValue?: SwipeableListValue | null;
  onValueChange?: (value: SwipeableListValue | null) => void;
}) {
  const [internalValue, setInternalValue] = useState(defaultValue ?? null);
  const isControlled = value !== undefined;
  const currentValue = isControlled ? value : internalValue;

  const setValue = useCallback(
    (next: SwipeableListValue | null) => {
      if (!isControlled) {
        setInternalValue(next);
      }

      onValueChange?.(next);
    },
    [isControlled, onValueChange],
  );

  return [currentValue, setValue] as const;
}

function isActionableSide(value: number, sideWidth: number) {
  return sideWidth > 0 && Math.abs(value) > 0;
}

function clampReleaseVelocity(velocity: number) {
  return Math.max(
    -RELEASE_VELOCITY_LIMIT,
    Math.min(RELEASE_VELOCITY_LIMIT, velocity),
  );
}

function SwipeActionButton({
  action,
  actionWidth,
  side,
  focusable,
  onAction,
  className,
}: {
  action: SwipeAction;
  actionWidth: number;
  side: SwipeSide;
  focusable: boolean;
  onAction: (action: SwipeAction, side: SwipeSide) => void;
  className?: string;
}) {
  return (
    <button
      type="button"
      disabled={action.disabled}
      tabIndex={focusable ? 0 : -1}
      aria-label={typeof action.label === "string" ? action.label : undefined}
      onClick={() => onAction(action, side)}
      className={cn(
        "group flex h-full shrink-0 items-center justify-center outline-none",
        "focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
        "disabled:pointer-events-none disabled:opacity-50",
        className,
      )}
      style={{ width: actionWidth }}
    >
      <span
        className={cn(
          "grid h-9 w-9 place-items-center rounded-full bg-white/85 shadow-xs transition-[background-color,color,transform] duration-150 group-hover:bg-white group-active:scale-95",
          ACTION_TONE_CLASS[action.tone ?? "neutral"],
        )}
      >
        {action.icon}
      </span>
      <span className="sr-only">{action.label}</span>
    </button>
  );
}

function SwipeableListRow({
  item,
  actionWidth,
  revealThreshold,
  openValue,
  setOpenValue,
  closeOnAction,
  onAction,
  onItemClick,
  classNames,
  renderItem,
  labels,
  selectionLayoutId,
}: {
  item: SwipeableListItem;
  actionWidth: number;
  revealThreshold: number;
  openValue: SwipeableListValue | null;
  setOpenValue: (value: SwipeableListValue | null) => void;
  closeOnAction: boolean;
  onAction?: SwipeableListProps["onAction"];
  onItemClick?: SwipeableListProps["onItemClick"];
  classNames?: SwipeableListClassNames;
  renderItem?: (item: SwipeableListItem) => ReactNode;
  labels?: Partial<SwipeableListMessages>;
  selectionLayoutId: string;
}) {
  const t = useMessages("swipeableList", swipeableListMessages, labels);
  const reduce = useReducedMotion();
  const railId = useId();
  const railRef = useRef<HTMLDivElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const focusActions = useRef(false);
  const x = useMotionValue(0);
  const animationRef = useRef<{ stop: () => void } | null>(null);
  const commandedTargetRef = useRef(0);
  const leftActions = item.leftActions ?? [];
  const rightActions = item.rightActions ?? [];
  const leftWidth = leftActions.length * actionWidth;
  const rightWidth = rightActions.length * actionWidth;
  const openSide = openValue?.id === item.id ? openValue.side : null;
  const targetX =
    openSide === "left" ? leftWidth : openSide === "right" ? -rightWidth : 0;

  const settleX = useCallback(
    (nextX: number, velocity = 0) => {
      commandedTargetRef.current = nextX;
      animationRef.current?.stop();

      if (reduce) {
        x.set(nextX);
        return;
      }

      animationRef.current = animate(x, nextX, {
        ...ROW_SETTLE,
        velocity: clampReleaseVelocity(velocity),
        onComplete: () => x.set(nextX),
      });
    },
    [reduce, x],
  );

  useEffect(() => {
    return () => animationRef.current?.stop();
  }, []);

  useEffect(() => {
    if (commandedTargetRef.current === targetX) {
      return;
    }

    settleX(targetX);
  }, [settleX, targetX]);

  const getTargetX = useCallback(
    (side: SwipeSide | null) =>
      side === "left" ? leftWidth : side === "right" ? -rightWidth : 0,
    [leftWidth, rightWidth],
  );

  const snapTo = useCallback(
    (side: SwipeSide | null, velocity = 0) => {
      setOpenValue(side ? { id: item.id, side } : null);
      settleX(getTargetX(side), velocity);
    },
    [getTargetX, item.id, setOpenValue, settleX],
  );

  const onDragStart = useCallback(() => {
    animationRef.current?.stop();

    if (openValue && openValue.id !== item.id) {
      setOpenValue(null);
    }
  }, [item.id, openValue, setOpenValue]);

  const onDragEnd = useCallback(
    (_: PointerEvent, info: PanInfo) => {
      const velocity = info.velocity.x;
      const latest = x.get();
      const leftOpenThreshold = Math.max(
        revealThreshold,
        leftWidth * OPEN_DISTANCE_RATIO,
      );
      const rightOpenThreshold = Math.max(
        revealThreshold,
        rightWidth * OPEN_DISTANCE_RATIO,
      );

      if (openSide === "left") {
        if (
          latest < leftWidth * CLOSE_DISTANCE_RATIO ||
          velocity < -CLOSE_VELOCITY
        ) {
          snapTo(null, velocity);
          return;
        }

        snapTo("left", velocity);
        return;
      }

      if (openSide === "right") {
        if (
          Math.abs(latest) < rightWidth * CLOSE_DISTANCE_RATIO ||
          velocity > CLOSE_VELOCITY
        ) {
          snapTo(null, velocity);
          return;
        }

        snapTo("right", velocity);
        return;
      }

      if (
        isActionableSide(latest, leftWidth) &&
        (latest > leftOpenThreshold ||
          (velocity > OPEN_VELOCITY && latest > FLING_DISTANCE))
      ) {
        snapTo("left", velocity);
        return;
      }

      if (
        isActionableSide(latest, rightWidth) &&
        (latest < -rightOpenThreshold ||
          (velocity < -OPEN_VELOCITY && latest < -FLING_DISTANCE))
      ) {
        snapTo("right", velocity);
        return;
      }

      snapTo(null, velocity);
    },
    [
      leftWidth,
      openSide,
      revealThreshold,
      rightWidth,
      snapTo,
      x,
    ],
  );

  const handleAction = useCallback(
    (action: SwipeAction, side: SwipeSide) => {
      action.onClick?.(item);
      onAction?.({ item, action, side });

      if (closeOnAction) {
        if (railRef.current?.contains(document.activeElement))
          toggleRef.current?.focus();
        snapTo(null);
      }
    },
    [closeOnAction, item, onAction, snapTo],
  );

  useEffect(() => {
    if (!openSide || !focusActions.current) return;
    focusActions.current = false;
    railRef.current
      ?.querySelector<HTMLButtonElement>(
        `[data-side="${openSide}"] button:not(:disabled)`,
      )
      ?.focus();
  }, [openSide]);

  const hasActions = leftWidth > 0 || rightWidth > 0;
  const openFromKeyboard = (side: SwipeSide) => {
    if ((side === "left" ? leftWidth : rightWidth) === 0) return;
    focusActions.current = true;
    snapTo(side);
  };

  const onToggleKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === "ArrowLeft") {
      event.preventDefault();
      if (openSide === "left") snapTo(null);
      else openFromKeyboard("right");
    } else if (event.key === "ArrowRight") {
      event.preventDefault();
      if (openSide === "right") snapTo(null);
      else openFromKeyboard("left");
    } else if (event.key === "Escape" && openSide) {
      event.preventDefault();
      snapTo(null);
    }
  };

  const onRailKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== "Escape") return;
    event.preventDefault();
    toggleRef.current?.focus();
    snapTo(null);
  };

  const defaultContent = (
    <div className="flex w-full min-w-0 items-center gap-3">
      {item.leading ? (
        <div className={cn("grid h-5 w-5 shrink-0 place-items-center text-black", classNames?.leading)}>
          {item.leading}
        </div>
      ) : null}
      <div className={cn("min-w-0 flex-1", classNames?.content)}>
        {item.title ? (
          <div
            className={cn(
              "truncate text-sm font-medium text-[#222a24] transition-colors duration-150",
              item.selected && "font-semibold text-black",
              classNames?.title,
            )}
          >
            {item.title}
          </div>
        ) : null}
        {item.description ? (
          <div
            className={cn(
              "mt-0.5 truncate text-xs text-muted-foreground",
              classNames?.description,
            )}
          >
            {item.description}
          </div>
        ) : null}
      </div>
      {item.meta ? (
        <div
          className={cn(
            "shrink-0 text-xs font-medium text-muted-foreground",
            classNames?.meta,
          )}
        >
          {item.meta}
        </div>
      ) : null}
      {item.selected ? (
        <motion.span
          layoutId={selectionLayoutId}
          transition={{ type: "spring", stiffness: 520, damping: 38 }}
          aria-hidden="true"
          className="ml-auto h-2 w-2 shrink-0 rounded-full bg-[#292218] ring-[3px] ring-[#eed6a1]"
        />
      ) : null}
    </div>
  );

  return (
    <div
      className={cn(
        "relative isolate overflow-hidden rounded-xl bg-[#edeae2] transition-shadow duration-200",
        item.selected &&
          "shadow-[0_10px_24px_-12px_rgba(92,70,28,0.28),0_2px_6px_-2px_rgba(92,70,28,0.08)]",
        item.disabled && "opacity-60",
        classNames?.item,
      )}
    >
      <div
        ref={railRef}
        id={railId}
        aria-hidden={!openSide}
        inert={!openSide}
        onKeyDown={onRailKeyDown}
        className={cn(
          "absolute inset-0 z-0 flex overflow-hidden rounded-xl",
          classNames?.rail,
        )}
      >
        <div
          data-side="left"
          className="flex h-full overflow-hidden rounded-l-xl"
        >
          {leftActions.map((action) => (
            <SwipeActionButton
              key={action.id}
              action={action}
              actionWidth={actionWidth}
              className={classNames?.action}
              focusable={openSide === "left"}
              onAction={handleAction}
              side="left"
            />
          ))}
        </div>
        <div
          data-side="right"
          className="ml-auto flex h-full overflow-hidden rounded-r-xl"
        >
          {rightActions.map((action) => (
            <SwipeActionButton
              key={action.id}
              action={action}
              actionWidth={actionWidth}
              className={classNames?.action}
              focusable={openSide === "right"}
              onAction={handleAction}
              side="right"
            />
          ))}
        </div>
      </div>

      <motion.div
        drag={item.disabled ? false : "x"}
        dragConstraints={{ left: -rightWidth, right: leftWidth }}
        dragElastic={0.04}
        dragMomentum={false}
        onDragStart={onDragStart}
        onDragEnd={onDragEnd}
        onTap={() => {
          if (openSide) {
            snapTo(null);
            return;
          }
          onItemClick?.(item);
        }}
        whileTap={item.disabled ? undefined : { scale: 0.992 }}
        style={{
          x,
          ...(item.selected
            ? {
                background:
                  "radial-gradient(ellipse at 92% 0%, rgba(234, 179, 8, 0.16), transparent 70%), linear-gradient(135deg, #fcf8ee 0%, #f3ecda 100%)",
              }
            : {}),
        }}
        className={cn(
          "relative z-10 flex min-h-[50px] w-full items-center cursor-grab touch-pan-y rounded-xl border border-[#e3e7e4] bg-[#fbfcfb] px-4 py-2.5 transition-[border-color,background-color,box-shadow] duration-200 hover:border-[#d5d2c8] hover:bg-[#faf8f3] active:cursor-grabbing",
          item.selected &&
            "border-transparent shadow-[inset_0_1px_0_rgba(255,255,255,0.88)] hover:border-transparent",
          TOUCH_GESTURE_CONTENT_CLASS,
          classNames?.surface,
        )}
      >
        {renderItem ? renderItem(item) : item.content ?? defaultContent}
        {hasActions && !item.disabled ? (
          <button
            ref={toggleRef}
            type="button"
            aria-label={
              typeof item.title === "string"
                ? t("actionsFor", { title: item.title })
                : t("showActions")
            }
            aria-expanded={openSide !== null}
            aria-controls={railId}
            onClick={(e) => {
              e.stopPropagation();
              if (openSide) snapTo(null);
              else openFromKeyboard(rightWidth > 0 ? "right" : "left");
            }}
            onKeyDown={onToggleKeyDown}
            className={cn(
              "sr-only grid place-items-center rounded-full bg-muted text-black outline-none",
              "focus-visible:not-sr-only focus-visible:absolute focus-visible:right-3 focus-visible:top-1/2 focus-visible:h-8 focus-visible:w-8 focus-visible:-translate-y-1/2 focus-visible:ring-2 focus-visible:ring-ring",
            )}
          >
            <Ellipsis aria-hidden className="h-4 w-4 text-black" />
          </button>
        ) : null}
      </motion.div>
    </div>
  );
}

export function SwipeableList({
  items,
  value,
  defaultValue = null,
  onValueChange,
  onAction,
  onItemClick,
  actionWidth = 56,
  revealThreshold = 34,
  closeOnAction = true,
  className,
  classNames,
  renderItem,
  labels,
  selectionLayoutId,
}: SwipeableListProps) {
  const autoLayoutId = useId();
  const [openValue, setOpenValue] = useControllableSwipeValue({
    value,
    defaultValue,
    onValueChange,
  });

  return (
    <div className={cn("flex w-full flex-col gap-2", className, classNames?.root)}>
      {items.map((item) => (
        <SwipeableListRow
          key={item.id}
          item={item}
          actionWidth={actionWidth}
          revealThreshold={revealThreshold}
          openValue={openValue}
          setOpenValue={setOpenValue}
          closeOnAction={closeOnAction}
          onAction={onAction}
          onItemClick={onItemClick}
          classNames={classNames}
          renderItem={renderItem}
          labels={labels}
          selectionLayoutId={selectionLayoutId ?? `swipe-select-${autoLayoutId}`}
        />
      ))}
    </div>
  );
}
