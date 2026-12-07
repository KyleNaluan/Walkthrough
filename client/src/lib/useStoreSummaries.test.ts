import {act, renderHook} from '@testing-library/react';
import {describe, expect, it, vi} from 'vitest';
import type {StoreSummary} from '../types';
import {useStoreSummaries} from './useStoreSummaries';

const summary: StoreSummary = {
  openTickets: 1,
  overdueTickets: 0,
  lastInspection: null,
  lastCompleted: null,
};

/** Stubs fetch so each request waits until the test answers it. */
function deferredFetch() {
  const pending = new Map<string, (response: Response) => void>();
  const fetch = vi.fn(
    (path: string) =>
      new Promise<Response>((resolve) => pending.set(path, resolve)),
  );
  vi.stubGlobal('fetch', fetch);
  return {
    fetch,
    answer: async (path: string, response: Response) => {
      await act(async () => pending.get(path)!(response));
    },
  };
}

describe('useStoreSummaries', () => {
  it('asks for one summary per store and fills each in as it arrives', async () => {
    const {fetch, answer} = deferredFetch();
    const {result} = renderHook(() => useStoreSummaries([1, 2]));
    expect(fetch.mock.calls.map(([path]) => path)).toEqual([
      '/api/stores/1/summary',
      '/api/stores/2/summary',
    ]);
    expect(result.current(1)).toEqual({status: 'loading'});

    await answer('/api/stores/2/summary', Response.json(summary));
    expect(result.current(1)).toEqual({status: 'loading'});
    expect(result.current(2)).toEqual({status: 'done', data: summary});

    await answer('/api/stores/1/summary', Response.json(summary));
    expect(result.current(1)).toEqual({status: 'done', data: summary});
  });

  it('marks only the store whose summary failed', async () => {
    const {answer} = deferredFetch();
    const {result} = renderHook(() => useStoreSummaries([1, 2]));
    await answer(
      '/api/stores/1/summary',
      Response.json({error: 'Internal server error'}, {status: 500}),
    );
    await answer('/api/stores/2/summary', Response.json(summary));
    expect(result.current(1)).toEqual({status: 'error'});
    expect(result.current(2)).toEqual({status: 'done', data: summary});
  });

  it('asks for nothing while there are no stores', () => {
    const {fetch} = deferredFetch();
    renderHook(() => useStoreSummaries([]));
    expect(fetch).not.toHaveBeenCalled();
  });
});
