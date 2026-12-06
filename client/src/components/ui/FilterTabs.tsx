import type {ReactNode} from 'react';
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
 * pressed. `full` stretches the tabs across the width.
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
  return (
    <div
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
