import type {DashboardCount, DashboardCounts} from '../types';

/**
 * The dashboard's counts (story 28), in the order they are shown. `field` is
 * the count's name in GET /api/dashboard. `key` is its name in
 * /tickets?show=, which lists the same tickets (AC 28.3).
 */
export const DASHBOARD_COUNTS: {
  key: DashboardCount;
  field: keyof DashboardCounts;
  label: string;
  hint: string;
}[] = [
  {
    key: 'waiting-for-review',
    field: 'waitingForReview',
    label: 'Fixes waiting for review',
    hint: 'Owners have sent a fix',
  },
  {
    key: 'overdue',
    field: 'overdue',
    label: 'Overdue tickets',
    hint: 'Past their deadline',
  },
  {
    key: 'reinspection-due',
    field: 'reinspectionsDue',
    label: 'Re-inspections due',
    hint: 'In the next 7 days, or already late',
  },
];

/** The dashboard count named in ?show=, or undefined if it isn't one. */
export function dashboardCountFor(show: string | null) {
  return DASHBOARD_COUNTS.find((count) => count.key === show);
}
