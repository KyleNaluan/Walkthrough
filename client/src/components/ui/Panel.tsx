import {useId, type ReactNode} from 'react';
import classes from './Panel.module.css';

/**
 * One section of a page: a white panel with a header line (title, count,
 * a sub line and something on the right, such as a link). With a title,
 * the panel is a region named by it.
 */
export function Panel({
  title,
  count,
  sub,
  aside,
  tone,
  children,
}: {
  title?: ReactNode;
  count?: number;
  sub?: ReactNode;
  aside?: ReactNode;
  /** A green edge for success, a red edge and tint for a problem. */
  tone?: 'ok' | 'bad';
  children: ReactNode;
}) {
  const titleId = useId();
  return (
    <section
      className={classes.panel}
      data-tone={tone}
      aria-labelledby={title ? titleId : undefined}
    >
      {title && (
        <header className={classes.head}>
          <div>
            <h2 className={classes.title}>
              <span id={titleId}>{title}</span>{' '}
              {count !== undefined && (
                <span className={classes.count}>{count}</span>
              )}
            </h2>
            {sub && <p className={classes.sub}>{sub}</p>}
          </div>
          {aside}
        </header>
      )}
      {children}
    </section>
  );
}
