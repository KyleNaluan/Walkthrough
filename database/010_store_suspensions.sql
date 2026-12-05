-- database/010_store_suspensions.sql
-- Store suspensions (story 29): an inspector suspends a store with a reason,
-- and later lifts it. A lifted suspension stays as a row, with its reason and
-- both dates, so the store keeps its history (AC 29.4). Run once in the
-- Supabase SQL editor, after 009_acknowledgements_notifications.sql. It only
-- adds things, so it is safe to run before the code that uses it is merged.
--
-- The server checks the caller is an inspector before it writes here, and
-- sets suspended_by and lifted_by to that inspector.

-- StoreSuspension -------------------------------------------------------
-- A suspension is active while lifted_at is empty. lifted_by and lifted_at
-- are set together when it is lifted. lifted_at comes from the server's
-- clock, like inspection.completed_at, so it is not checked against
-- suspended_at: two clocks a moment apart must not refuse a lift.

create table store_suspension (
  store_suspension_id bigint generated always as identity primary key,
  store_id bigint not null references store (store_id),
  reason text not null,
  suspended_by uuid not null,
  suspended_at timestamptz not null default now(),
  lifted_by uuid,
  lifted_at timestamptz,
  -- Named, so the server can tell the two links to app_user apart.
  constraint store_suspension_suspended_by_fkey
    foreign key (suspended_by) references app_user (user_id),
  constraint store_suspension_lifted_by_fkey
    foreign key (lifted_by) references app_user (user_id),
  -- A suspension always gives a reason (AC 29.2).
  constraint reason_given check (btrim(reason) <> ''),
  -- A lift has both who and when, or neither.
  constraint lift_is_complete check ((lifted_by is null) = (lifted_at is null))
);

-- One active suspension per store (AC 29.3), even if two arrive at once.
create unique index store_suspension_one_active_idx
  on store_suspension (store_id)
  where lifted_at is null;

create index store_suspension_store_id_idx on store_suspension (store_id);
create index store_suspension_suspended_by_idx
  on store_suspension (suspended_by);
create index store_suspension_lifted_by_idx on store_suspension (lifted_by);

-- Access ----------------------------------------------------------------
-- Same as 001: no policies, so only the server's secret key reaches it.

alter table store_suspension enable row level security;

grant select, insert, update on store_suspension to service_role;
