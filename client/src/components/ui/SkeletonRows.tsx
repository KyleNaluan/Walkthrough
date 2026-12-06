import {Skeleton} from '@mantine/core';
import classes from './SkeletonRows.module.css';

/** Grey placeholder rows while a list loads, in place of a spinner. */
export function SkeletonRows({rows = 3}: {rows?: number}) {
  return (
    <div role="status" aria-label="Loading">
      {Array.from({length: rows}, (_, i) => (
        <div key={i} className={classes.row} aria-hidden>
          <Skeleton width={28} height={28} radius="xs" />
          <Skeleton height={12} width="45%" radius="xs" />
          <Skeleton height={10} width="70%" radius="xs" />
        </div>
      ))}
    </div>
  );
}
