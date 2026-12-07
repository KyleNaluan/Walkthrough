import type {ReactNode} from 'react';
import classes from './Flag.module.css';

/**
 * A solid red flag for the states that need action now: "Overdue" and
 * "Suspended". Red is kept for these, so nothing else uses this.
 */
export function Flag({children}: {children: ReactNode}) {
  return <span className={classes.flag}>{children}</span>;
}
