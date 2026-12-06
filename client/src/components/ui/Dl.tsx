import type {ReactNode} from 'react';
import classes from './Dl.module.css';

/**
 * Labels and their values, one pair per line, such as a store's name,
 * address and owner. `stack` puts each label above its value on phones.
 */
export function Dl({
  rows,
  stack,
}: {
  rows: [label: string, value: ReactNode][];
  stack?: boolean;
}) {
  return (
    <dl className={classes.dl} data-stack={stack || undefined}>
      {rows.map(([label, value]) => (
        <div key={label} className={classes.row}>
          <dt className={classes.label}>{label}</dt>
          <dd className={classes.value}>{value}</dd>
        </div>
      ))}
    </dl>
  );
}
