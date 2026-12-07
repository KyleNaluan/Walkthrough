import type {Grade} from '../../types';
import classes from './GradePlacard.module.css';

/**
 * An inspection's grade as a solid square with its letter, or a drawn dash
 * when there is no grade yet (AC 24.5). Screen readers hear "Grade A" or
 * "Not graded".
 */
export function GradePlacard({
  grade,
  size = 28,
}: {
  grade: Grade | null;
  /** Width and height in pixels. */
  size?: number;
}) {
  return (
    <span
      role="img"
      aria-label={grade ? `Grade ${grade.letter}` : 'Not graded'}
      className={classes.placard}
      data-grade={grade ? grade.letter : 'none'}
      data-small={size < 40 || undefined}
      style={{width: size, height: size, fontSize: Math.round(size * 0.54)}}
    >
      {grade?.letter}
    </span>
  );
}
