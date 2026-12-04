import {expect, test} from '@playwright/test';
import {inspector, logInAs, mockApi, owner, shell, ticket} from './helpers';

// Story 30: an inspector edits or withdraws a finding.

test('the inspector edits a finding before any fix (AC 30.1)', async ({
  page,
}) => {
  let sent: unknown;
  await logInAs(page, inspector);
  await mockApi(page, {
    ...shell,
    'GET /api/tickets/4': ticket(),
    'PUT /api/tickets/4': (route) => {
      sent = route.request().postDataJSON();
      return ticket({
        description: 'Raw chicken stored above lettuce',
        severity: 'medium',
        edit: {editedAt: '2026-11-04T15:00:00Z', inspectorName: 'Ina Spector'},
      });
    },
  });
  await page.goto('/tickets/4');
  await page.getByRole('button', {name: 'Edit finding'}).click();
  await page.getByLabel('Description').fill('Raw chicken stored above lettuce');
  await page.getByLabel('Medium').check();
  await page.getByRole('button', {name: 'Save changes'}).click();
  await expect(
    page.getByRole('heading', {name: 'Raw chicken stored above lettuce'}),
  ).toBeVisible();
  await expect(page.getByRole('group', {name: 'Finding edit'})).toBeVisible();
  expect(sent).toEqual({
    description: 'Raw chicken stored above lettuce',
    severity: 'medium',
    deadline: '2099-01-10',
  });
});

test('the inspector withdraws a finding with a reason (AC 30.3)', async ({
  page,
}) => {
  await logInAs(page, inspector);
  await mockApi(page, {
    ...shell,
    'GET /api/tickets/4': ticket(),
    'POST /api/tickets/4/withdraw': ticket({
      status: 'withdrawn',
      withdrawal: {
        withdrawnAt: '2026-11-05T15:00:00Z',
        inspectorName: 'Ina Spector',
        reason: 'Recorded at the wrong store',
      },
    }),
  });
  await page.goto('/tickets/4');
  await page.getByRole('button', {name: 'Withdraw finding'}).click();
  // A blank reason is stopped before anything is sent.
  await page.getByRole('button', {name: 'Withdraw finding'}).click();
  await expect(
    page.getByText('A reason is required to withdraw a finding'),
  ).toBeVisible();
  await page.getByLabel('Reason').fill('Recorded at the wrong store');
  await page.getByRole('button', {name: 'Withdraw finding'}).click();
  await expect(page.getByRole('group', {name: 'Withdrawal'})).toContainText(
    'Recorded at the wrong store',
  );
  await expect(page.getByText('Change this finding')).toHaveCount(0);
});

test('a store owner sees no way to edit or withdraw (AC 30.4)', async ({
  page,
}) => {
  await logInAs(page, owner);
  await mockApi(page, {...shell, 'GET /api/tickets/4': ticket()});
  await page.goto('/tickets/4');
  await expect(
    page.getByRole('heading', {name: 'Raw chicken stored above salad'}),
  ).toBeVisible();
  await expect(page.getByRole('button', {name: 'Edit finding'})).toHaveCount(0);
  await expect(
    page.getByRole('button', {name: 'Withdraw finding'}),
  ).toHaveCount(0);
});
