import type {TicketStatus} from '../types';

/** Resolved and withdrawn (story 30) tickets need nothing more. */
export function isClosed(status: TicketStatus): boolean {
  return status === 'resolved' || status === 'withdrawn';
}
