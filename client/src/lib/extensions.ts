import type {ExtensionRequest, TicketDetail} from '../types';
import {isClosed} from './closed';

/**
 * The ticket's extension request waiting for an inspector, if any. A
 * resolved or withdrawn ticket has none: closing it closes the request (007,
 * 008).
 */
export function pendingExtension(
  ticket: TicketDetail,
): ExtensionRequest | undefined {
  if (isClosed(ticket.status)) return undefined;
  return ticket.extensionRequests.find((r) => r.status === 'pending');
}
