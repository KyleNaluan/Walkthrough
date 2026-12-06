import dayjs from 'dayjs';

/** A YYYY-MM-DD date (a deadline) as "Oct 20, 2026", with no time zone shift. */
export function formatDate(date: string): string {
  return dayjs(date).format('MMM D, YYYY');
}

/** A timestamp as "Oct 14, 2026, 3:05 PM" in the browser's time zone. */
export function formatDateTime(timestamp: string): string {
  return dayjs(timestamp).format('MMM D, YYYY, h:mm A');
}

/**
 * A date or timestamp as "Oct 14" when it is this year, else "Oct 14, 2025",
 * for narrow places such as a phone row.
 */
export function formatShortDate(date: string): string {
  const day = dayjs(date);
  return day.format(day.year() === dayjs().year() ? 'MMM D' : 'MMM D, YYYY');
}
