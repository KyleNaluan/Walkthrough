import type {ReactNode} from 'react';
import {Panel} from './Panel';
import classes from './SoloPage.module.css';

/**
 * A page with no app around it, such as the login page: the wordmark and
 * one centered panel on the grey page, with an optional line under it.
 */
export function SoloPage({
  record,
  title,
  sub,
  foot,
  children,
}: {
  /** A small mono line above the title, such as "Error 404". */
  record?: string;
  title: string;
  sub?: ReactNode;
  foot?: ReactNode;
  children: ReactNode;
}) {
  return (
    <main className={classes.page}>
      <div className={classes.box}>
        <Panel>
          <div className={classes.pad}>
            <p className={classes.word}>Walkthrough</p>
            {record && <p className={classes.record}>{record}</p>}
            <h1 className={classes.title}>{title}</h1>
            {sub && <p className={classes.sub}>{sub}</p>}
            {children}
          </div>
        </Panel>
      </div>
      {foot && <p className={classes.foot}>{foot}</p>}
    </main>
  );
}
