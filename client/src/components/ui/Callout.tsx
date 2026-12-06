import type {ReactNode} from 'react';
import classes from './Callout.module.css';

/**
 * A short message inside a panel, such as a form's error or a request
 * waiting for someone. A problem is an alert, so screen readers announce
 * it straight away; anything else is a status.
 */
export function Callout({
  tone,
  title,
  icon,
  children,
}: {
  /** Red for a problem, navy for something waiting on someone else. */
  tone: 'bad' | 'wait';
  title?: ReactNode;
  icon?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div
      className={classes.callout}
      data-tone={tone}
      role={tone === 'bad' ? 'alert' : 'status'}
    >
      {icon}
      <div className={classes.text}>
        {title && <p className={classes.title}>{title}</p>}
        {children && <div className={classes.body}>{children}</div>}
      </div>
    </div>
  );
}
