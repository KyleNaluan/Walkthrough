import {afterEach, describe, expect, it, vi} from 'vitest';
import {
  liftSuspension,
  listActiveSuspensions,
  listSuspensions,
  suspendStore,
} from '../src/db/suspensions.js';
import {HttpError} from '../src/lib/errors.js';
import {getSupabaseAdmin} from '../src/lib/supabase.js';

const INSPECTOR_ID = '00000000-0000-4000-8000-000000000001';

const row = {
  store_suspension_id: 5,
  store_id: 1,
  reason: 'Pest activity',
  suspended_at: '2026-11-20T15:00:00+00:00',
  lifted_at: null,
};

const suspension = {
  id: 5,
  storeId: 1,
  reason: 'Pest activity',
  suspendedAt: '2026-11-20T15:00:00+00:00',
  liftedAt: null,
};

/**
 * A fake Supabase client. Every call on the query is recorded in `calls` as
 * [method, ...args], and the query ends with `result`.
 */
function fakeClient(result: {data: unknown; error: unknown}) {
  const calls: unknown[][] = [];
  const query: Record<string, unknown> = {};
  for (const method of [
    'from',
    'select',
    'insert',
    'update',
    'eq',
    'is',
    'in',
    'order',
  ]) {
    query[method] = (...args: unknown[]) => {
      calls.push([method, ...args]);
      return query;
    };
  }
  for (const end of ['single', 'maybeSingle', 'overrideTypes']) {
    query[end] = async () => {
      calls.push([end]);
      return result;
    };
  }
  vi.mocked(getSupabaseAdmin).mockReturnValue(
    query as unknown as ReturnType<typeof getSupabaseAdmin>,
  );
  return calls;
}

afterEach(() => {
  vi.useRealTimers();
});

describe('suspendStore (story 29)', () => {
  it('saves the store, the inspector and the reason (AC 29.1)', async () => {
    const calls = fakeClient({data: row, error: null});
    await expect(
      suspendStore(1, INSPECTOR_ID, 'Pest activity'),
    ).resolves.toEqual(suspension);
    expect(calls).toContainEqual(['from', 'store_suspension']);
    expect(calls).toContainEqual([
      'insert',
      {store_id: 1, suspended_by: INSPECTOR_ID, reason: 'Pest activity'},
    ]);
  });

  it('refuses a second active suspension with "Store is already suspended" (AC 29.3)', async () => {
    // The one-active-suspension index refuses the insert.
    fakeClient({
      data: null,
      error: {code: '23505', message: 'duplicate key value'},
    });
    const err = await suspendStore(1, INSPECTOR_ID, 'No hot water').catch(
      (e: unknown) => e,
    );
    expect(err).toBeInstanceOf(HttpError);
    expect(err).toMatchObject({
      status: 409,
      message: 'Store is already suspended',
    });
  });

  it('passes on any other database error', async () => {
    const error = {code: '23503', message: 'store does not exist'};
    fakeClient({data: null, error});
    await expect(suspendStore(99, INSPECTOR_ID, 'Pest')).rejects.toBe(error);
  });
});

describe('liftSuspension (story 29)', () => {
  it('sets who lifted it and when, on the active suspension only (AC 29.4)', async () => {
    vi.useFakeTimers({toFake: ['Date']});
    vi.setSystemTime(new Date('2026-11-27T16:30:00.000Z'));
    const lifted = {...row, lifted_at: '2026-11-27T16:30:00+00:00'};
    const calls = fakeClient({data: lifted, error: null});
    await expect(liftSuspension(1, INSPECTOR_ID)).resolves.toEqual({
      ...suspension,
      liftedAt: '2026-11-27T16:30:00+00:00',
    });
    expect(calls).toContainEqual([
      'update',
      {lifted_by: INSPECTOR_ID, lifted_at: '2026-11-27T16:30:00.000Z'},
    ]);
    expect(calls).toContainEqual(['eq', 'store_id', 1]);
    expect(calls).toContainEqual(['is', 'lifted_at', null]);
    // An update, never a delete: the row stays in the history.
    expect(calls.some(([method]) => method === 'delete')).toBe(false);
  });

  it('refuses a store with no active suspension with "Store is not suspended"', async () => {
    fakeClient({data: null, error: null});
    await expect(liftSuspension(1, INSPECTOR_ID)).rejects.toMatchObject({
      status: 409,
      message: 'Store is not suspended',
    });
  });
});

describe('listActiveSuspensions (story 29)', () => {
  it('reads only the active suspensions of the given stores', async () => {
    const calls = fakeClient({data: [row], error: null});
    await expect(listActiveSuspensions([1, 2])).resolves.toEqual([suspension]);
    expect(calls).toContainEqual(['is', 'lifted_at', null]);
    expect(calls).toContainEqual(['in', 'store_id', [1, 2]]);
  });

  it('reads every store when none are given', async () => {
    const calls = fakeClient({data: [], error: null});
    await listActiveSuspensions();
    expect(calls).toContainEqual(['is', 'lifted_at', null]);
    expect(calls.some(([method]) => method === 'in')).toBe(false);
  });
});

describe('listSuspensions (story 29)', () => {
  it("reads a store's suspensions, lifted or not, newest first (AC 29.4)", async () => {
    const calls = fakeClient({data: [row], error: null});
    await expect(listSuspensions(1)).resolves.toEqual([suspension]);
    expect(calls).toContainEqual(['eq', 'store_id', 1]);
    expect(calls).toContainEqual(['order', 'suspended_at', {ascending: false}]);
    expect(calls.some(([method]) => method === 'is')).toBe(false);
  });
});
