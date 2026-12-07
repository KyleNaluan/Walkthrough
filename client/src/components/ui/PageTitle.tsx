import type {ReactNode} from 'react';
import classes from './PageTitle.module.css';

/**
 * The top of a page: an optional record number above the title (such as
 * S-0003), the title with an optional count, a sub line, and the page's one
 * action on the right.
 */
export function PageTitle({
  record,
  title,
  count,
  sub,
  action,
}: {
  record?: ReactNode;
  title: ReactNode;
  count?: number;
  sub?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className={classes.bar}>
      <div className={classes.text}>
        {record && <p className={classes.record}>{record}</p>}
        <h1 className={classes.title}>
          {title}{' '}
          {count !== undefined && (
            <span className={classes.count}>{count}</span>
          )}
        </h1>
        {sub && <p className={classes.sub}>{sub}</p>}
      </div>
      {action && <div className={classes.action}>{action}</div>}
    </div>
  );
}
