import type {ReactNode} from 'react';
import classes from './Facts.module.css';

/**
 * A short summary line, such as "3 open · 1 overdue · Last inspected Nov 20",
 * with the facts joined by middle dots. Empty facts are left out.
 */
export function Facts({items}: {items: ReactNode[]}) {
  const facts = items.filter(
    (item) => item !== null && item !== undefined && item !== false,
  );
  return (
    <div className={classes.facts}>
      <ul className={classes.line}>
        {facts.map((fact, i) => (
          <li key={i} className={classes.fact}>
            {fact}
          </li>
        ))}
      </ul>
    </div>
  );
}
