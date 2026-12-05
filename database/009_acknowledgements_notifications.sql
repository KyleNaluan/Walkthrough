-- database/009_acknowledgements_notifications.sql
-- Owner acknowledges a finding (story 26) and in-app notifications (story
-- 27). Run once in the Supabase SQL editor, after 008_withdrawn_findings.sql
-- has run. It only adds things, so it is safe to run before the code that
-- uses it is merged.
--
-- Notifications are written by triggers on ticket, fix_submission and
-- reinspection, so the routes that record findings, fixes, reviews and
-- re-inspections need no change. The server writes only the deadline-soon
-- ones, through notify_deadlines_soon, and marks notifications read.

-- Acknowledgement (story 26) -------------------------------------------
-- One per ticket: who acknowledged it and when.

alter table ticket
  add column acknowledged_at timestamptz,
  add column acknowledged_by uuid,
  add constraint ticket_acknowledged_by_fkey
    foreign key (acknowledged_by) references app_user (user_id),
  add constraint acknowledgement_is_complete
    check ((acknowledged_at is null) = (acknowledged_by is null));

create index ticket_acknowledged_by_idx on ticket (acknowledged_by);

create function acknowledge_ticket(p_ticket_id bigint, p_owner_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_status ticket_status;
  v_acknowledged_at timestamptz;
begin
  select status, acknowledged_at into v_status, v_acknowledged_at
    from ticket
    where ticket_id = p_ticket_id
    for update;
  if not found then
    raise exception 'Ticket not found' using errcode = 'P0001';
  end if;
  if v_status = 'resolved' then
    raise exception 'This ticket is already resolved' using errcode = 'P0001';
  end if;
  if v_status = 'withdrawn' then
    raise exception 'This finding was withdrawn' using errcode = 'P0001';
  end if;
  -- AC 26.2.
  if v_acknowledged_at is not null then
    raise exception 'Already acknowledged' using errcode = 'P0001';
  end if;

  update ticket
    set acknowledged_at = now(), acknowledged_by = p_owner_id
    where ticket_id = p_ticket_id;
end;
$$;

-- Notification (story 27) ----------------------------------------------

create type notification_kind as enum (
  'new_finding',            -- to the store's owner
  'fix_submitted',          -- to the inspector who recorded the finding
  'fix_approved',           -- review decisions, to the owner
  'changes_requested',
  'reinspection_scheduled',
  'reinspection_passed',    -- re-inspection results, to the owner
  'reinspection_failed',
  'deadline_soon'           -- to the owner, once per ticket and deadline
);

create table notification (
  notification_id bigint generated always as identity primary key,
  -- Deleting a user or a ticket (e.g. the seed script) deletes these too.
  user_id uuid not null references app_user (user_id) on delete cascade,
  ticket_id bigint not null references ticket (ticket_id) on delete cascade,
  kind notification_kind not null,
  -- Only deadline_soon: the deadline it warned about.
  deadline date,
  created_at timestamptz not null default now(),
  read_at timestamptz,
  constraint deadline_only_when_due_soon
    check ((kind = 'deadline_soon') = (deadline is not null))
);

-- A user's list, newest first, and their unread count.
create index notification_user_created_idx
  on notification (user_id, created_at desc);
create index notification_unread_idx
  on notification (user_id) where read_at is null;
create index notification_ticket_id_idx on notification (ticket_id);
-- "Once" (AC 27.3): one deadline_soon per ticket and deadline, so a new
-- deadline after an extension or an edit can warn again.
create unique index notification_deadline_once_idx
  on notification (ticket_id, deadline) where kind = 'deadline_soon';

-- The owner of a ticket's store.
create function ticket_owner(p_ticket_id bigint)
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select s.owner_id
    from ticket t
    join inspection i on i.inspection_id = t.inspection_id
    join store s on s.store_id = i.store_id
    where t.ticket_id = p_ticket_id
$$;

-- New finding: tell the store's owner (AC 27.1).
create function notify_new_finding()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into notification (user_id, ticket_id, kind)
    values (ticket_owner(new.ticket_id), new.ticket_id, 'new_finding');
  return null;
end;
$$;

create trigger notify_new_finding
  after insert on ticket
  for each row
  execute function notify_new_finding();

-- Fix submitted: tell the inspector who recorded the finding (AC 27.1).
create function notify_fix_submitted()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into notification (user_id, ticket_id, kind)
    select i.inspector_id, new.ticket_id, 'fix_submitted'
      from ticket t
      join inspection i on i.inspection_id = t.inspection_id
      where t.ticket_id = new.ticket_id;
  return null;
end;
$$;

create trigger notify_fix_submitted
  after insert on fix_submission
  for each row
  execute function notify_fix_submitted();

-- Fix reviewed: tell the owner the decision (AC 27.2).
create function notify_fix_reviewed()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into notification (user_id, ticket_id, kind)
    values (
      ticket_owner(new.ticket_id),
      new.ticket_id,
      case new.review_decision
        when 'approved' then 'fix_approved'::notification_kind
        when 'changes_requested' then 'changes_requested'::notification_kind
        else 'reinspection_scheduled'::notification_kind
      end
    );
  return null;
end;
$$;

create trigger notify_fix_reviewed
  after update of review_decision on fix_submission
  for each row
  when (old.review_decision is null and new.review_decision is not null)
  execute function notify_fix_reviewed();

-- Re-inspection result: tell the owner whether it passed.
create function notify_reinspection_result()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into notification (user_id, ticket_id, kind)
    values (
      ticket_owner(new.ticket_id),
      new.ticket_id,
      case new.outcome
        when 'passed' then 'reinspection_passed'::notification_kind
        else 'reinspection_failed'::notification_kind
      end
    );
  return null;
end;
$$;

create trigger notify_reinspection_result
  after update of outcome on reinspection
  for each row
  when (old.outcome = 'pending' and new.outcome <> 'pending')
  execute function notify_reinspection_result();

-- Deadline soon (AC 27.3) ----------------------------------------------
-- Run by the server when an owner loads their notifications: one
-- notification for each of their unresolved tickets due between p_today
-- and 3 days later, unless that ticket and deadline already had one.
-- p_today is the server's date in America/Chicago, like isOverdue.

create function notify_deadlines_soon(p_owner_id uuid, p_today date)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_added integer;
begin
  insert into notification (user_id, ticket_id, kind, deadline)
    select p_owner_id, t.ticket_id, 'deadline_soon', t.deadline
      from ticket t
      join inspection i on i.inspection_id = t.inspection_id
      join store s on s.store_id = i.store_id
      where s.owner_id = p_owner_id
        and t.status not in ('resolved', 'withdrawn')
        and t.deadline between p_today and p_today + 3
    on conflict (ticket_id, deadline) where kind = 'deadline_soon'
      do nothing;
  get diagnostics v_added = row_count;
  return v_added;
end;
$$;

-- Access ----------------------------------------------------------------
-- As in 001-008, only the Express server, with the secret key, reaches the
-- table and calls the functions. The trigger functions are never called
-- directly, so nobody gets them.

alter table notification enable row level security;

grant select, insert, update, delete on notification to service_role;

revoke execute on function
  acknowledge_ticket(bigint, uuid),
  notify_deadlines_soon(uuid, date),
  ticket_owner(bigint),
  notify_new_finding(),
  notify_fix_submitted(),
  notify_fix_reviewed(),
  notify_reinspection_result()
  from public, anon, authenticated;

grant execute on function
  acknowledge_ticket(bigint, uuid),
  notify_deadlines_soon(uuid, date)
  to service_role;
