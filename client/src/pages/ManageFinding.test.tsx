import {fireEvent, screen, waitFor, within} from '@testing-library/react';
import {describe, expect, it} from 'vitest';
import {AppRoutes} from '../routes';
import {renderWithAuth} from '../test/renderWithAuth';
import {stubApi} from '../test/stubApi';
import {inspector, owner} from '../test/users';
import type {FixSubmission, TicketDetail, TicketStatus} from '../types';

const PATH = '/api/tickets/4';
const WITHDRAW_PATH = '/api/tickets/4/withdraw';
const REASON_REQUIRED = 'A reason is required to withdraw a finding';

const fix: FixSubmission = {
  id: 9,
  description: 'Moved the chicken',
  submittedAt: '2026-11-02T15:00:00Z',
  review: null,
};

function ticket(
  status: TicketStatus,
  extra: Partial<TicketDetail> = {},
): TicketDetail {
  return {
    id: 4,
    description: 'Raw chicken stored above salad',
    severity: 'medium',
    deadline: '2099-01-10',
    recordedAt: '2026-11-01T15:00:00Z',
    status,
    overdue: false,
    inspectionId: 1,
    store: {id: 1, name: 'Main St Diner'},
    fixes: [],
    reinspections: [],
    extensionRequests: [],
    acknowledgement: null,
    withdrawal: null,
    edit: null,
    ...extra,
  };
}

const edited = ticket('open', {
  description: 'Raw chicken stored above lettuce',
  severity: 'high',
  deadline: '2099-02-01',
  edit: {editedAt: '2026-11-04T15:00:00Z', inspectorName: 'Jordan Reyes'},
});

const withdrawn = ticket('withdrawn', {
  withdrawal: {
    withdrawnAt: '2026-11-05T15:00:00Z',
    inspectorName: 'Jordan Reyes',
    reason: 'Recorded at the wrong store',
  },
});

function openTicket(
  user: typeof owner,
  initial: TicketDetail,
  answers: Record<string, unknown> = {},
) {
  const fetch = stubApi({
    '/api/tickets/4/photo': {url: 'https://signed.test/ticket.png'},
    [`GET ${PATH}`]: initial,
    ...answers,
  });
  renderWithAuth(<AppRoutes />, {user, route: '/tickets/4'});
  return fetch;
}

function sent(fetch: ReturnType<typeof stubApi>, method: string, path: string) {
  const call = fetch.mock.calls.find(
    ([url, init]) => url === path && init?.method === method,
  ) as [string, RequestInit] | undefined;
  return call && JSON.parse(call[1].body as string);
}

async function heading() {
  return screen.findByRole('heading', {level: 1});
}

describe('edit or withdraw a finding (story 30)', () => {
  it('saves a new description, severity and deadline and shows the edit (AC 30.1)', async () => {
    const fetch = openTicket(inspector, ticket('open'), {
      [`PUT ${PATH}`]: edited,
    });
    fireEvent.click(await screen.findByRole('button', {name: 'Edit finding'}));
    fireEvent.change(screen.getByLabelText(/^Description/), {
      target: {value: '  Raw chicken stored above lettuce  '},
    });
    fireEvent.click(screen.getByLabelText('High'));
    const deadline = screen.getByLabelText(/^Deadline/);
    fireEvent.change(deadline, {target: {value: '2099-02-01'}});
    fireEvent.blur(deadline);
    fireEvent.click(screen.getByRole('button', {name: 'Save changes'}));

    expect(
      await screen.findByRole('heading', {
        name: 'Raw chicken stored above lettuce',
      }),
    ).toBeInTheDocument();
    expect(sent(fetch, 'PUT', PATH)).toEqual({
      description: 'Raw chicken stored above lettuce',
      severity: 'high',
      deadline: '2099-02-01',
    });
    expect(screen.getByRole('group', {name: 'Finding edit'})).toHaveTextContent(
      'by Jordan Reyes',
    );
    expect(screen.getByText(/^Edited by Jordan Reyes/)).toBeInTheDocument();
  });

  it('marks a blank description and sends nothing (AC 30.1)', async () => {
    const fetch = openTicket(inspector, ticket('open'));
    fireEvent.click(await screen.findByRole('button', {name: 'Edit finding'}));
    fireEvent.change(screen.getByLabelText(/^Description/), {
      target: {value: '   '},
    });
    fireEvent.click(screen.getByRole('button', {name: 'Save changes'}));
    expect(
      await screen.findByText('Description is required'),
    ).toBeInTheDocument();
    expect(sent(fetch, 'PUT', PATH)).toBeUndefined();
  });

  it('marks a new deadline in the past and sends nothing (AC 30.1)', async () => {
    const fetch = openTicket(inspector, ticket('open'));
    fireEvent.click(await screen.findByRole('button', {name: 'Edit finding'}));
    const deadline = screen.getByLabelText(/^Deadline/);
    fireEvent.change(deadline, {target: {value: '2020-01-10'}});
    fireEvent.blur(deadline);
    fireEvent.click(screen.getByRole('button', {name: 'Save changes'}));
    expect(
      await screen.findByText('Deadline cannot be in the past'),
    ).toBeInTheDocument();
    expect(sent(fetch, 'PUT', PATH)).toBeUndefined();
  });

  it('offers no edit once the owner has sent a fix, and says why (AC 30.2)', async () => {
    openTicket(inspector, ticket('pending_review', {fixes: [fix]}));
    expect(
      await screen.findByText(/The owner has already responded/),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', {name: 'Edit finding'})).toBeNull();
    expect(
      screen.getByRole('button', {name: 'Withdraw finding'}),
    ).toBeInTheDocument();
  });

  it('shows "The owner has already responded" if the server refuses (AC 30.2)', async () => {
    openTicket(inspector, ticket('open'), {
      [`PUT ${PATH}`]: Response.json(
        {error: 'The owner has already responded'},
        {status: 409},
      ),
    });
    fireEvent.click(await screen.findByRole('button', {name: 'Edit finding'}));
    fireEvent.click(screen.getByRole('button', {name: 'Save changes'}));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'The owner has already responded',
    );
  });

  it('withdraws with a reason and shows it in the timeline (AC 30.3)', async () => {
    const fetch = openTicket(inspector, ticket('open'), {
      [WITHDRAW_PATH]: withdrawn,
    });
    fireEvent.click(
      await screen.findByRole('button', {name: 'Withdraw finding'}),
    );
    fireEvent.change(screen.getByLabelText(/^Reason/), {
      target: {value: '  Recorded at the wrong store  '},
    });
    fireEvent.click(screen.getByRole('button', {name: 'Withdraw finding'}));

    const entry = await screen.findByRole('group', {name: 'Withdrawal'});
    expect(entry).toHaveTextContent('Finding withdrawn');
    expect(entry).toHaveTextContent('Recorded at the wrong store');
    expect(sent(fetch, 'POST', WITHDRAW_PATH)).toEqual({
      reason: 'Recorded at the wrong store',
    });
    expect(
      within(screen.getByRole('list', {name: 'Ticket status'})).getByText(
        'Withdrawn',
      ),
    ).toBeInTheDocument();
    expect(screen.queryByText('Change this finding')).toBeNull();
  });

  it.each(['', '   '])(
    'marks reason %j as required and sends nothing (AC 30.3)',
    async (reason) => {
      const fetch = openTicket(inspector, ticket('open'));
      fireEvent.click(
        await screen.findByRole('button', {name: 'Withdraw finding'}),
      );
      fireEvent.change(screen.getByLabelText(/^Reason/), {
        target: {value: reason},
      });
      fireEvent.click(screen.getByRole('button', {name: 'Withdraw finding'}));
      expect(await screen.findByText(REASON_REQUIRED)).toBeInTheDocument();
      expect(sent(fetch, 'POST', WITHDRAW_PATH)).toBeUndefined();
    },
  );

  it('shows the owner a withdrawn finding as closed, with the reason (AC 30.3)', async () => {
    openTicket(owner, withdrawn);
    expect(
      await screen.findByText('Withdrawn by Jordan Reyes'),
    ).toBeInTheDocument();
    expect(
      screen.getByText('This finding is closed. Nothing more is needed.'),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', {name: /Submit|Send fix/})).toBeNull();
    expect(
      screen.queryByRole('button', {name: 'Acknowledge finding'}),
    ).toBeNull();
    expect(
      screen.queryByRole('button', {name: 'Request a later deadline'}),
    ).toBeNull();
  });

  it('offers a store owner no way to edit or withdraw (AC 30.4)', async () => {
    openTicket(owner, ticket('open'));
    await heading();
    await waitFor(() =>
      expect(screen.queryByRole('button', {name: 'Edit finding'})).toBeNull(),
    );
    expect(screen.queryByRole('button', {name: 'Withdraw finding'})).toBeNull();
    expect(screen.queryByText('Change this finding')).toBeNull();
  });

  it('offers no changes on a Resolved ticket', async () => {
    openTicket(inspector, ticket('resolved', {fixes: [fix]}));
    await heading();
    expect(screen.queryByText('Change this finding')).toBeNull();
  });
});
