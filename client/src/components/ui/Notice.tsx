import {IconAlertCircle, IconCircleCheck} from '@tabler/icons-react';
import type {ReactNode} from 'react';
import classes from './Notice.module.css';
import {Panel} from './Panel';

/**
 * A panel that reports an outcome: green for success, red for a problem.
 * A problem is an alert, so screen readers announce it straight away.
 */
export function Notice({
  tone,
  title,
  children,
}: {
  tone: 'ok' | 'bad';
  title: ReactNode;
  children?: ReactNode;
}) {
  const Icon = tone === 'ok' ? IconCircleCheck : IconAlertCircle;
  return (
    <Panel tone={tone}>
      <div
        className={classes.notice}
        data-tone={tone}
        role={tone === 'bad' ? 'alert' : 'status'}
      >
        <Icon size={20} aria-hidden />
        <div>
          <p className={classes.title}>{title}</p>
          {children && <div className={classes.body}>{children}</div>}
        </div>
      </div>
    </Panel>
  );
}
