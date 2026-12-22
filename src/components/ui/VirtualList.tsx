/**
 * Thin wrapper over @tanstack/react-virtual for the long entry lists
 * (inventory, enemy intel, schema entries). Fixes the old UI's lag at the
 * root: only visible rows render.
 */
import { useVirtualizer } from "@tanstack/react-virtual";
import { useRef, type ReactNode } from "react";

interface VirtualListProps<T> {
  items: T[];
  itemHeight: number;
  height?: number | string;
  overscan?: number;
  className?: string;
  /** For lists of plain text: makes the list itself focusable, so the arrow keys scroll it. */
  label?: string;
  renderItem: (item: T, index: number) => ReactNode;
}

export function VirtualList<T>({ items, itemHeight, height = "100%", overscan = 8, className, label, renderItem }: VirtualListProps<T>) {
  const parentRef = useRef<HTMLDivElement>(null);

  // TanStack Virtual exposes instance methods the React Compiler intentionally skips.
  // eslint-disable-next-line react-hooks/incompatible-library
  const virtualizer = useVirtualizer({
    count: items.length,
    getScrollElement: () => parentRef.current,
    estimateSize: () => itemHeight,
    overscan,
  });

  return (
    <div
      ref={parentRef}
      className={className}
      style={{ height, overflowY: "auto", contain: "strict" }}
      {...(label ? { "aria-label": label, "data-nav": "", role: "region", tabIndex: 0 } : {})}
    >
      <div style={{ height: virtualizer.getTotalSize(), position: "relative", width: "100%" }}>
        {virtualizer.getVirtualItems().map((row) => (
          <div
            key={row.key}
            data-index={row.index}
            style={{ position: "absolute", top: 0, left: 0, width: "100%", transform: `translateY(${row.start}px)` }}
          >
            {renderItem(items[row.index], row.index)}
          </div>
        ))}
      </div>
    </div>
  );
}
