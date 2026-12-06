import {useEffect, useState} from 'react';
import {apiGet} from '../api';
import type {StoreSummary} from '../types';

export type SummaryState =
  | {status: 'loading'}
  | {status: 'error'}
  | {status: 'done'; data: StoreSummary};

const LOADING: SummaryState = {status: 'loading'};

/**
 * Each store's summary (grade, open and overdue findings, last inspection),
 * one request per store, since the store list does not carry them. A row
 * fills in as soon as its own summary arrives, and a failed one marks only
 * that row.
 */
export function useStoreSummaries(
  storeIds: number[],
): (storeId: number) => SummaryState {
  const key = storeIds.join(',');
  const [summaries, setSummaries] = useState<{
    key: string;
    byId: Record<number, SummaryState>;
  }>({key, byId: {}});

  useEffect(() => {
    if (!key) return;
    let active = true;
    const settle = (id: number, state: SummaryState) => {
      if (!active) return;
      setSummaries((prev) =>
        prev.key === key
          ? {key, byId: {...prev.byId, [id]: state}}
          : {key, byId: {[id]: state}},
      );
    };
    for (const id of key.split(',').map(Number)) {
      apiGet<StoreSummary>(`/api/stores/${id}/summary`).then(
        (data) => settle(id, {status: 'done', data}),
        () => settle(id, {status: 'error'}),
      );
    }
    return () => {
      active = false;
    };
  }, [key]);

  // Summaries for an earlier list are stale until the new ones arrive.
  return (storeId) =>
    (summaries.key === key && summaries.byId[storeId]) || LOADING;
}
