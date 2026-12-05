import {expect, test} from '@playwright/test';
import {logInAs, mockApi, owner, reply, ticket} from './helpers';

// Story 27: in-app notifications.

test('the bell shows the unread count, and opening one goes to its ticket and marks it read (AC 27.4)', async ({
  page,
}) => {
  let unread = 2;
  const marked: string[] = [];
  const note = (id: number, kind: string, readAt: string | null) => ({
    id,
    kind,
    ticketId: 4,
    ticketDescription: 'Raw chicken stored above salad',
    storeName: 'Main St Diner',
    deadline: null,
    createdAt: `2026-11-1${id}T15:00:00Z`,
    readAt,
  });
  await logInAs(page, owner);
  await mockApi(page, {
    '/api/stores': [],
    '/api/notifications/unread-count': () => ({unread}),
    '/api/notifications': () => ({
      unread,
      notifications: [
        note(3, 'changes_requested', null),
        note(2, 'new_finding', null),
        note(1, 'fix_approved', '2026-11-11T18:00:00Z'),
      ],
    }),
    'POST /api/notifications/3/read': (route) => {
      marked.push(route.request().url());
      unread = 1;
      return reply(204);
    },
    'GET /api/tickets/4': ticket(),
    '/api/tickets/4/photo': {url: 'data:image/gif;base64,R0lGODlhAQABAAAAACw='},
  });
  await page.goto('/stores');
  await page.getByRole('link', {name: 'Notifications, 2 unread'}).click();
  await page.getByRole('button', {name: /^Unread: Changes requested/}).click();
  await expect(page).toHaveURL(/\/tickets\/4$/);
  await expect(
    page.getByRole('link', {name: 'Notifications, 1 unread'}),
  ).toBeVisible();
  expect(marked).toHaveLength(1);
});
