import {expect, test} from '@playwright/test';
import {inspector, logInAs, mockApi, owner, reply, shell} from './helpers';

// Story 25: the printable inspection report.

const inspection = {
  id: 7,
  startedAt: '2026-10-14T14:05:00Z',
  storeId: 1,
  inspectorId: inspector.id,
  completedAt: '2026-10-14T15:20:00Z',
  store: {
    id: 1,
    name: 'Main St Diner',
    address: '1 Main St',
    ownerId: owner.id,
  },
  inspector: {firstName: 'Ina', lastName: 'Spector'},
  tickets: [
    {
      id: 12,
      // A long word that must wrap rather than widen the table.
      description:
        'Raw chicken stored above salad in walk-in cooler; see photo IMG_20261014_143002_0001_ABCDEFGHIJKLMNOPQRSTUVWXYZ',
      severity: 'medium',
      deadline: '2026-10-20',
      recordedAt: '2026-10-14T14:30:00Z',
      status: 'open',
      inspectionId: 7,
    },
  ],
  summary: {pass: 8, fail: 1, na: 1},
  // The grade the server sends since story 24.
  grade: {letter: 'B', passed: 8, counted: 9},
};

const checklist = Array.from({length: 10}, (_, i) => ({
  id: i + 1,
  text: `Checklist item ${i + 1}: a sentence long enough to wrap onto a second line`,
  answer: i === 8 ? 'fail' : i === 9 ? 'na' : 'pass',
  ticketId: i === 8 ? 12 : null,
}));

test('the report prints with no navigation or buttons, and every table fits a Letter page (AC 25.1, 25.2)', async ({
  page,
}) => {
  await logInAs(page, inspector);
  await mockApi(page, {
    ...shell,
    '/api/inspections/7': inspection,
    '/api/inspections/7/checklist': checklist,
  });
  // 7.5 inches: a Letter page less half-inch margins, at 96 px per inch.
  await page.setViewportSize({width: 720, height: 1000});
  await page.goto('/inspections/7/print');
  await expect(page.getByText('B · 8 of 9 items passed')).toBeVisible();

  await page.emulateMedia({media: 'print'});
  await expect(page.getByRole('button', {name: 'Print'})).toBeHidden();
  await expect(
    page.getByRole('link', {name: 'Back to inspection'}),
  ).toBeHidden();
  await expect(page.getByRole('link', {name: 'Stores'})).toHaveCount(0);
  for (const table of await page.getByRole('table').all()) {
    const box = await table.evaluate((el) => ({
      scroll: el.scrollWidth,
      width: el.getBoundingClientRect().right,
    }));
    expect(box.width).toBeLessThanOrEqual(720);
    expect(box.scroll).toBeLessThanOrEqual(720);
  }
});

test('an owner opens the report of their own store only (AC 25.3)', async ({
  page,
}) => {
  await logInAs(page, owner);
  await mockApi(page, {
    ...shell,
    '/api/inspections/7': inspection,
    '/api/inspections/7/checklist': checklist,
    '/api/inspections/8': reply(403, {error: 'Access denied'}),
    '/api/inspections/8/checklist': reply(403, {error: 'Access denied'}),
  });
  await page.goto('/inspections/7/print');
  await expect(page.getByRole('table', {name: 'Checklist'})).toBeVisible();
  await page.goto('/inspections/8/print');
  await expect(page.getByText('Access denied')).toBeVisible();
  await expect(page.getByRole('table')).toHaveCount(0);
});

test('an inspection in progress has no Print button (AC 25.4)', async ({
  page,
}) => {
  await logInAs(page, inspector);
  await mockApi(page, {
    ...shell,
    '/api/inspections/7': {
      ...inspection,
      completedAt: null,
      summary: null,
      grade: null,
    },
    '/api/inspections/7/checklist': checklist,
  });
  await page.goto('/inspections/7/print');
  await expect(page.getByText(/still in progress/)).toBeVisible();
  await expect(page.getByRole('button', {name: 'Print'})).toHaveCount(0);
});
