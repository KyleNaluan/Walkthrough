import type {ReactNode} from 'react';
import classes from './Empty.module.css';
import {Panel} from './Panel';

/**
 * A panel that says a list has nothing in it: a heading, an optional line
 * on why, and an optional way out, such as a button that clears a filter.
 */
export function Empty({
  title,
  children,
  action,
}: {
  title: string;
  children?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <Panel>
      <div className={classes.empty}>
        <h2 className={classes.title}>{title}</h2>
        {children && <p className={classes.body}>{children}</p>}
        {action && <div className={classes.action}>{action}</div>}
      </div>
    </Panel>
  );
}
