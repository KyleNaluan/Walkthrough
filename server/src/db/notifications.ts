import {getSupabaseAdmin} from '../lib/supabase.js';
import type {Notification, NotificationKind} from './types.js';

interface NotificationRow {
  notification_id: number;
  kind: NotificationKind;
  ticket_id: number;
  deadline: string | null;
  created_at: string;
  read_at: string | null;
  ticket: {description: string; inspection: {store: {name: string}}};
}

const columns = `
  notification_id, kind, ticket_id, deadline, created_at, read_at,
  ticket!inner(description, inspection!inner(store!inner(name)))`;

function toNotification(row: NotificationRow): Notification {
  return {
    id: row.notification_id,
    kind: row.kind,
    ticketId: row.ticket_id,
    ticketDescription: row.ticket.description,
    storeName: row.ticket.inspection.store.name,
    deadline: row.deadline,
    createdAt: row.created_at,
    readAt: row.read_at,
  };
}

/** A user's own notifications, newest first (AC 27.5). */
export async function listNotifications(
  userId: string,
  limit = 50,
): Promise<Notification[]> {
  const {data, error} = await getSupabaseAdmin()
    .from('notification')
    .select(columns)
    .eq('user_id', userId)
    .order('created_at', {ascending: false})
    .order('notification_id', {ascending: false})
    .limit(limit)
    .overrideTypes<NotificationRow[], {merge: false}>();
  if (error) throw error;
  return data.map(toNotification);
}

/** How many of a user's notifications are unread. */
export async function countUnread(userId: string): Promise<number> {
  const {count, error} = await getSupabaseAdmin()
    .from('notification')
    .select('notification_id', {count: 'exact', head: true})
    .eq('user_id', userId)
    .is('read_at', null);
  if (error) throw error;
  return count ?? 0;
}

/**
 * Marks one of the user's notifications read, keeping the first time it was
 * read. False if it is not theirs or does not exist (AC 27.5).
 */
export async function markRead(
  userId: string,
  notificationId: number,
): Promise<boolean> {
  const db = getSupabaseAdmin();
  const {data, error} = await db
    .from('notification')
    .select('read_at')
    .eq('notification_id', notificationId)
    .eq('user_id', userId)
    .maybeSingle<{read_at: string | null}>();
  if (error) throw error;
  if (!data) return false;
  if (data.read_at) return true;
  const {error: updateError} = await db
    .from('notification')
    .update({read_at: new Date().toISOString()})
    .eq('notification_id', notificationId)
    .eq('user_id', userId)
    .is('read_at', null);
  if (updateError) throw updateError;
  return true;
}

/**
 * Adds a deadline_soon notification for each of the owner's unresolved
 * tickets due from `today` to 3 days later, once per ticket and deadline
 * (notify_deadlines_soon in 009, AC 27.3). Returns how many were added.
 */
export async function notifyDeadlinesSoon(
  ownerId: string,
  today: string,
): Promise<number> {
  const {data, error} = await getSupabaseAdmin().rpc('notify_deadlines_soon', {
    p_owner_id: ownerId,
    p_today: today,
  });
  if (error) throw error;
  return data as number;
}
