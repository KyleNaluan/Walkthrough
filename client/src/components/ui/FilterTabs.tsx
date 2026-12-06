import {useEffect, useRef, type ReactNode} from 'react';
import classes from './FilterTabs.module.css';

export interface FilterTab<K extends string> {
  key: K;
  label: ReactNode;
  count?: number;
  /** Show the count in red while it is above zero, as for overdue tickets. */
  red?: boolean;
}

/**
 * Square tabs that filter a list, each with its count. The chosen tab is
 * pressed. `full` stretches the tabs across the width. Tabs that do not fit
 * scroll sideways, and the pressed one is scrolled into view, so a filter
 * opened from a link is never hidden off the edge.
 */
export function FilterTabs<K extends string>({
  label,
  tabs,
  value,
  onChange,
  full,
}: {
  label: string;
  tabs: FilterTab<K>[];
  value: K;
  onChange: (key: K) => void;
  full?: boolean;
}) {
  const group = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const box = group.current;
    if (!box) return;
    // Sideways only, so the page itself never jumps.
    const reveal = () => {
      const pressed = box.querySelector<HTMLElement>('[aria-pressed="true"]');
      if (!pressed) return;
      const right = pressed.offsetLeft + pressed.offsetWidth;
      if (pressed.offsetLeft < box.scrollLeft) {
        box.scrollLeft = pressed.offsetLeft;
      } else if (right > box.scrollLeft + box.clientWidth) {
        box.scrollLeft = right - box.clientWidth;
      }
    };
    reveal();
    // Tabs grow when the web font or their counts arrive, so measure again.
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(reveal);
    for (const tab of box.children) observer.observe(tab);
    return () => observer.disconnect();
  }, [value]);
  return (
    <div
      ref={group}
      role="group"
      aria-label={label}
      className={classes.tabs}
      data-full={full || undefined}
    >
      {tabs.map((tab) => (
        <button
          key={tab.key}
          type="button"
          className={classes.tab}
          aria-pressed={tab.key === value}
          onClick={() => onChange(tab.key)}
        >
          {tab.label}{' '}
          {tab.count !== undefined && (
            <span
              className={classes.count}
              data-red={(tab.red && tab.count > 0) || undefined}
            >
              {tab.count}
            </span>
          )}
        </button>
      ))}
    </div>
  );
}
