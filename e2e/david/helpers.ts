import type {Page, Route} from '@playwright/test';

/**
 * Helpers for David's specs (stories 25, 26, 27 and 30). They run the real
 * client in a browser with the API answered here, so no database is needed.
 */

// Not `unknown | ...`: that collapses to unknown, and the callbacks would
// lose their Route parameter type.
type Answer =
  ((route: Route) => unknown) | object | string | number | boolean | null;

/**
 * Answers /api/... requests from `routes`: a key like 'POST /api/x' answers
 * only that method, before the bare path. A value is a JSON body (200), a
 * {status, body} object, or a function returning either. Anything else gets
 * the server's 404, so the page never reaches a real backend.
 */
export async function mockApi(page: Page, routes: Record<string, Answer>) {
  await page.route('**/api/**', async (route) => {
    const url = new URL(route.request().url());
    const key = `${route.request().method()} ${url.pathname}${url.search}`;
    const found =
      routes[key] ??
      routes[`${route.request().method()} ${url.pathname}`] ??
      routes[url.pathname];
    const answer = typeof found === 'function' ? await found(route) : found;
    if (answer === undefined) {
      await route.fulfill({status: 404, json: {error: 'Not found'}});
    } else if (isReply(answer)) {
      await route.fulfill(
        answer.body === undefined
          ? {status: answer.status}
          : {status: answer.status, json: answer.body},
      );
    } else {
      await route.fulfill({status: 200, json: answer});
    }
  });
}

/** A non-200 answer for mockApi. */
export function reply(status: number, body: unknown = undefined) {
  return {__reply: true as const, status, body};
}

function isReply(
  value: unknown,
): value is {__reply: true; status: number; body: unknown} {
  return typeof value === 'object' && value !== null && '__reply' in value;
}

export const owner = {
  id: '00000000-0000-4000-8000-00000000000a',
  firstName: 'Olivia',
  lastName: 'Owner',
  email: 'owner1@walkthrough.test',
  role: 'store_owner' as const,
};

export const inspector = {
  id: '00000000-0000-4000-8000-000000000001',
  firstName: 'Ina',
  lastName: 'Spector',
  email: 'inspector1@walkthrough.test',
  role: 'inspector' as const,
};

/** Logs the page in as `user`, the way the login page stores a session. */
export async function logInAs(
  page: Page,
  user: typeof owner | typeof inspector,
) {
  await page.addInitScript(
    (session) => {
      sessionStorage.setItem('walkthrough.session', JSON.stringify(session));
    },
    {token: 'e2e', expiresAt: Math.floor(Date.now() / 1000) + 3600, user},
  );
}

/** A ticket as GET /api/tickets/:id sends it, with every field. */
export function ticket(extra: Record<string, unknown> = {}) {
  return {
    id: 4,
    description: 'Raw chicken stored above salad',
    severity: 'high',
    deadline: '2099-01-10',
    recordedAt: '2026-11-01T15:00:00Z',
    status: 'open',
    overdue: false,
    inspectionId: 7,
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

/** What every page asks for besides its own data. */
export const shell = {
  '/api/notifications/unread-count': {unread: 0},
  '/api/tickets/4/photo': {url: 'data:image/gif;base64,R0lGODlhAQABAAAAACw='},
};
