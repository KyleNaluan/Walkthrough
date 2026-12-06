import type {ReactNode} from 'react';
import {Link} from 'react-router';
import classes from './RowList.module.css';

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
  edge?: 'overdue' | 'unread';
  children: ReactNode;
}) {
  return (
    <li className={classes.row} data-edge={edge}>
      <Link to={to} className={classes.link}>
        {children}
      </Link>
    </li>
  );
}
