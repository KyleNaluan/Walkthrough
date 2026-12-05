import {HttpError} from '../lib/errors.js';
import {getSupabaseAdmin} from '../lib/supabase.js';
import type {StoreSuspension, StoreSuspensionRow} from './types.js';

// Story 29: suspend a store and lift the suspension
// (database/010_store_suspensions.sql).

const suspensionColumns =
  'store_suspension_id, store_id, reason, suspended_at, lifted_at';

/** The message for suspending a store that is already suspended (AC 29.3). */
export const ALREADY_SUSPENDED = 'Store is already suspended';

/** The message for lifting a suspension from a store that has none. */
export const NOT_SUSPENDED = 'Store is not suspended';

function toSuspension(row: StoreSuspensionRow): StoreSuspension {
  return {
    id: row.store_suspension_id,
    storeId: row.store_id,
    reason: row.reason,
    suspendedAt: row.suspended_at,
    liftedAt: row.lifted_at,
  };
}

/**
 * The active suspensions of the given stores, or of every store when
 * `storeIds` is omitted. A store has at most one.
 */
export async function listActiveSuspensions(
  storeIds?: number[],
): Promise<StoreSuspension[]> {
  let query = getSupabaseAdmin()
    .from('store_suspension')
    .select(suspensionColumns)
    .is('lifted_at', null);
  if (storeIds) query = query.in('store_id', storeIds);
  const {data, error} = await query.overrideTypes<
    StoreSuspensionRow[],
    {merge: false}
  >();
  if (error) throw error;
  return data.map(toSuspension);
}

/** Every suspension of a store, lifted or not, newest first (AC 29.4). */
export async function listSuspensions(
  storeId: number,
): Promise<StoreSuspension[]> {
  const {data, error} = await getSupabaseAdmin()
    .from('store_suspension')
    .select(suspensionColumns)
    .eq('store_id', storeId)
    .order('suspended_at', {ascending: false})
    .order('store_suspension_id', {ascending: false})
    .overrideTypes<StoreSuspensionRow[], {merge: false}>();
  if (error) throw error;
  return data.map(toSuspension);
}

/**
 * Suspends a store (AC 29.1). The one-active-suspension index refuses a
 * second one, even if two arrive at once, and the first is kept (AC 29.3).
 */
export async function suspendStore(
  storeId: number,
  inspectorId: string,
  reason: string,
): Promise<StoreSuspension> {
  const {data, error} = await getSupabaseAdmin()
    .from('store_suspension')
    .insert({store_id: storeId, suspended_by: inspectorId, reason})
    .select(suspensionColumns)
    .single<StoreSuspensionRow>();
  if (error) {
    if (error.code === '23505') throw new HttpError(409, ALREADY_SUSPENDED);
    throw error;
  }
  return toSuspension(data);
}

/**
 * Lifts a store's active suspension and returns it. The row stays, with its
 * reason and both dates (AC 29.4). Only an active one is changed, so a
 * second lift finds nothing and is refused.
 */
export async function liftSuspension(
  storeId: number,
  inspectorId: string,
): Promise<StoreSuspension> {
  const {data, error} = await getSupabaseAdmin()
    .from('store_suspension')
    .update({lifted_by: inspectorId, lifted_at: new Date().toISOString()})
    .eq('store_id', storeId)
    .is('lifted_at', null)
    .select(suspensionColumns)
    .maybeSingle<StoreSuspensionRow>();
  if (error) throw error;
  if (!data) throw new HttpError(409, NOT_SUSPENDED);
  return toSuspension(data);
}
