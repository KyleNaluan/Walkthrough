import type {ReactNode} from 'react';
import {Link} from 'react-router';
import classes from './RowList.module.css';

/** What an edge on a row's left marks: red overdue, navy unread. */
type Edge = 'overdue' | 'unread';

/** Rows split by hairlines inside a panel, never a card per item. */
export function RowList({
  label,
  children,
}: {
  /** Names the list for screen readers when the panel title does not. */
  label?: string;
  children: ReactNode;
}) {
  return (
    <ul className={classes.list} aria-label={label}>
      {children}
    </ul>
  );
}

/**
 * One row of a RowList that opens `to`. An `edge` marks the row on its left:
 * red when it is overdue, navy when it is unread.
 */
export function RowLink({
  to,
  edge,
  children,
}: {
  to: string;
  edge?: Edge;
  children: ReactNode;
}) {
  return (
    <li className={classes.row} data-edge={edge}>
      <Link to={to} className={classes.action}>
        {children}
      </Link>
    </li>
  );
}

/**
 * One row of a RowList that does something when pressed, such as marking a
 * notification read before it opens. `label` names the button when its text
 * alone would not.
 */
export function RowButton({
  onClick,
  label,
  edge,
  children,
}: {
  onClick: () => void;
  label?: string;
  edge?: Edge;
  children: ReactNode;
}) {
  return (
    <li className={classes.row} data-edge={edge}>
      <button
        type="button"
        className={classes.action}
        aria-label={label}
        onClick={onClick}
      >
        {children}
      </button>
    </li>
  );
}

/** One row of a RowList that opens nothing, laid out like the others. */
export function Row({edge, children}: {edge?: Edge; children: ReactNode}) {
  return (
    <li className={classes.row} data-edge={edge}>
      <div className={classes.body}>{children}</div>
    </li>
  );
}
