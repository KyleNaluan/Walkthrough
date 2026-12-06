import {fireEvent, screen, waitFor, within} from '@testing-library/react';
import {describe, expect, it} from 'vitest';
import {AppRoutes} from '../routes';
import {renderWithAuth} from '../test/renderWithAuth';
import {stubApi} from '../test/stubApi';
import {inspector, owner} from '../test/users';
import type {Acknowledgement, TicketDetail, TicketStatus} from '../types';

const ACK_PATH = '/api/tickets/4/acknowledge';
const acknowledged: Acknowledgement = {
  acknowledgedAt: '2026-11-03T15:00:00Z',
  ownerName: 'Sam Carter',
};

function ticket(
  status: TicketStatus,
  acknowledgement: Acknowledgement | null = null,
): TicketDetail {
  return {
    id: 4,
    description: 'Raw chicken stored above salad',
    severity: 'high',
    deadline: '2099-01-10',
    recordedAt: '2026-11-01T15:00:00Z',
    status,
    overdue: false,
    inspectionId: 1,
    store: {id: 1, name: 'Main St Diner'},
    fixes: [],
    reinspections: [],
    extensionRequests: [],
    acknowledgement,
    withdrawal: null,
    edit: null,
  };
}

function openTicket(
  user: typeof owner,
  initial: TicketDetail,
  answers: Record<string, unknown> = {},
) {
  const fetch = stubApi({
    '/api/tickets/4/photo': {url: 'https://signed.test/ticket.png'},
    '/api/tickets/4': initial,
    ...answers,
  });
  renderWithAuth(<AppRoutes />, {user, route: '/tickets/4'});
  return fetch;
}

function sentTo(fetch: ReturnType<typeof stubApi>, path: string) {
  return fetch.mock.calls.filter(
    ([url, init]) => url === path && init?.method === 'POST',
  );
}

/** The label next to the status, not the timeline title. */
function badge(text: string) {
  const flags = screen.queryByRole('list', {name: 'Ticket status'});
  return flags && within(flags).queryByText(text);
}

describe('acknowledge a finding (story 26)', () => {
  it('records the acknowledgement and shows "Acknowledged by" in the timeline (AC 26.1)', async () => {
    const fetch = openTicket(owner, ticket('open'), {
      [ACK_PATH]: ticket('open', acknowledged),
    });
    fireEvent.click(
      await screen.findByRole('button', {name: 'Acknowledge finding'}),
    );
    expect(
      await screen.findByRole('group', {name: 'Acknowledgement'}),
    ).toHaveTextContent('Acknowledged by Sam Carter');
    expect(sentTo(fetch, ACK_PATH)).toHaveLength(1);
    expect(badge('Acknowledged')).toBeInTheDocument();
    expect(
      screen.queryByRole('button', {name: 'Acknowledge finding'}),
    ).toBeNull();
  });

  it.each(['open', 'pending_review', 'changes_requested'] as const)(
    'offers the owner the button on a %s ticket (AC 26.1)',
    async (status) => {
      openTicket(owner, ticket(status));
      expect(
        await screen.findByRole('button', {name: 'Acknowledge finding'}),
      ).toBeInTheDocument();
    },
  );

  it('offers no button once acknowledged (AC 26.2)', async () => {
    openTicket(owner, ticket('open', acknowledged));
    await screen.findByRole('group', {name: 'Acknowledgement'});
    expect(
      screen.queryByRole('button', {name: 'Acknowledge finding'}),
    ).toBeNull();
  });

  it('shows "Already acknowledged" if the server refuses (AC 26.2)', async () => {
    openTicket(owner, ticket('open'), {
      [ACK_PATH]: Response.json({error: 'Already acknowledged'}, {status: 409}),
    });
    fireEvent.click(
      await screen.findByRole('button', {name: 'Acknowledge finding'}),
    );
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Already acknowledged',
    );
  });

  it('offers an inspector no way to acknowledge (AC 26.3)', async () => {
    const fetch = openTicket(inspector, ticket('open'));
    await screen.findByRole('heading', {
      name: 'Raw chicken stored above salad',
    });
    expect(
      screen.queryByRole('button', {name: 'Acknowledge finding'}),
    ).toBeNull();
    await waitFor(() => expect(sentTo(fetch, ACK_PATH)).toHaveLength(0));
  });

  it('shows an inspector "Not acknowledged yet" (AC 26.4)', async () => {
    openTicket(inspector, ticket('open'));
    await screen.findByRole('heading', {
      name: 'Raw chicken stored above salad',
    });
    expect(badge('Not acknowledged yet')).toBeInTheDocument();
    expect(badge('Acknowledged')).toBeNull();
  });

  it('shows an inspector "Acknowledged" and who did it (AC 26.4)', async () => {
    openTicket(inspector, ticket('open', acknowledged));
    expect(
      await screen.findByRole('group', {name: 'Acknowledgement'}),
    ).toHaveTextContent('Acknowledged by Sam Carter');
    expect(badge('Acknowledged')).toBeInTheDocument();
    expect(badge('Not acknowledged yet')).toBeNull();
  });

  it('offers nothing on a Resolved ticket', async () => {
    openTicket(owner, ticket('resolved'));
    await screen.findByRole('heading', {
      name: 'Raw chicken stored above salad',
    });
    expect(
      screen.queryByRole('button', {name: 'Acknowledge finding'}),
    ).toBeNull();
  });
});
