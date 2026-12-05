import {expect, test} from '@playwright/test';
import {inspector, logInAs, mockApi, owner, shell, ticket} from './helpers';

// Story 26: the owner acknowledges a finding.

test('the owner acknowledges a finding and it shows in the timeline (AC 26.1)', async ({
  page,
}) => {
  let acknowledged = false;
  await logInAs(page, owner);
  await mockApi(page, {
    ...shell,
    'GET /api/tickets/4': () => ticket(),
    'POST /api/tickets/4/acknowledge': () => {
      acknowledged = true;
      return ticket({
        acknowledgement: {
          acknowledgedAt: '2026-11-03T15:00:00Z',
          ownerName: 'Olivia Owner',
        },
      });
    },
  });
  await page.goto('/tickets/4');
  await page.getByRole('button', {name: 'Acknowledge finding'}).click();
  await expect(
    page.getByRole('group', {name: 'Acknowledgement'}),
  ).toContainText('Acknowledged by Olivia Owner');
  await expect(
    page.getByRole('button', {name: 'Acknowledge finding'}),
  ).toHaveCount(0);
  expect(acknowledged).toBe(true);
});

test('the inspector sees "Not acknowledged yet" and cannot acknowledge (AC 26.3, 26.4)', async ({
  page,
}) => {
  await logInAs(page, inspector);
  await mockApi(page, {...shell, 'GET /api/tickets/4': ticket()});
  await page.goto('/tickets/4');
  await expect(page.getByText('Not acknowledged yet')).toBeVisible();
  await expect(
    page.getByRole('button', {name: 'Acknowledge finding'}),
  ).toHaveCount(0);
});
