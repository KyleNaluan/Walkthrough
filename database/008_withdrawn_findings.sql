-- database/008_withdrawn_findings.sql
-- Edit or withdraw a finding (story 30). Run once in the Supabase SQL
-- editor, after 007_extension_requests.sql and on its own (not pasted
-- together with 009). It only adds things, so it is safe to run before the
-- code that uses it is merged.
--
-- A withdrawn finding is a ticket with the new status 'withdrawn': closed,
-- like 'resolved', so it counts as neither open nor overdue. Same rules as
-- 002: the functions check the ticket, not who is calling. The server checks
-- the caller's role and store access first and passes their ID. A refused
-- step raises P0001 with a message the server shows as is (a 409).
--
-- A new enum value can't be used in the transaction that adds it, so this
-- script only names 'withdrawn' inside function bodies and as text
-- (status::text). That keeps it safe however the SQL editor batches it.

-- Value lists -----------------------------------------------------------

alter type ticket_status add value if not exists 'withdrawn';

-- Ticket: who withdrew or last edited a finding, and why ----------------

alter table ticket
  add column withdrawn_at timestamptz,
  add column withdrawn_by uuid,
  add column withdrawal_reason text,
  add column edited_at timestamptz,
  add column edited_by uuid,
  -- Named, so the server can tell the links to app_user apart.
  add constraint ticket_withdrawn_by_fkey
    foreign key (withdrawn_by) references app_user (user_id),
  add constraint ticket_edited_by_fkey
    foreign key (edited_by) references app_user (user_id),
  -- A withdrawn ticket has who, when and why; any other status has none.
  add constraint withdrawal_is_complete check (
    (status::text = 'withdrawn') = (
      withdrawn_at is not null
      and withdrawn_by is not null
      and withdrawal_reason is not null
    )
  ),
  -- Withdrawing needs a reason (AC 30.3).
  add constraint withdrawal_reason_given
    check (withdrawal_reason is null or btrim(withdrawal_reason) <> ''),
  add constraint edit_is_complete
    check ((edited_at is null) = (edited_by is null));

create index ticket_withdrawn_by_idx on ticket (withdrawn_by);
create index ticket_edited_by_idx on ticket (edited_by);

-- Edit: description, severity and deadline, until the owner responds ----

create function edit_finding(
  p_ticket_id bigint,
  p_inspector_id uuid,
  p_description text,
  p_severity severity,
  p_deadline date
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_status ticket_status;
  v_deadline date;
begin
  -- Lock the ticket first, like submit_fix, so a fix sent at the same time
  -- is either seen here or waits for this edit.
  select status, deadline into v_status, v_deadline
    from ticket
    where ticket_id = p_ticket_id
    for update;
  if not found then
    raise exception 'Ticket not found' using errcode = 'P0001';
  end if;
  if v_status::text = 'withdrawn' then
    raise exception 'This finding was withdrawn' using errcode = 'P0001';
  end if;
  -- Any fix, reviewed or not, is the owner's response (AC 30.2).
  if exists (select 1 from fix_submission where ticket_id = p_ticket_id) then
    raise exception 'The owner has already responded' using errcode = 'P0001';
  end if;
  if btrim(coalesce(p_description, '')) = '' then
    raise exception 'Description is required' using errcode = 'P0001';
  end if;
  if p_severity is null then
    raise exception 'Severity is required' using errcode = 'P0001';
  end if;
  if p_deadline is null then
    raise exception 'Deadline is required' using errcode = 'P0001';
  end if;
  -- A waiting extension request was made against the current deadline.
  if p_deadline <> v_deadline and exists (
    select 1 from extension_request
      where ticket_id = p_ticket_id and status = 'pending'
  ) then
    raise exception 'Decide the waiting extension request before changing the deadline'
      using errcode = 'P0001';
  end if;

  update ticket
    set description = btrim(p_description),
        severity = p_severity,
        deadline = p_deadline,
        edited_at = now(),
        edited_by = p_inspector_id
    where ticket_id = p_ticket_id;
end;
$$;

-- Withdraw: close a finding that should not have been recorded ----------

create function withdraw_finding(
  p_ticket_id bigint,
  p_inspector_id uuid,
  p_reason text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_status ticket_status;
begin
  select status into v_status
    from ticket
    where ticket_id = p_ticket_id
    for update;
  if not found then
    raise exception 'Ticket not found' using errcode = 'P0001';
  end if;
  if v_status::text = 'resolved' then
    raise exception 'This ticket is already resolved' using errcode = 'P0001';
  end if;
  if v_status::text = 'withdrawn' then
    raise exception 'This finding was already withdrawn'
      using errcode = 'P0001';
  end if;
  if btrim(coalesce(p_reason, '')) = '' then
    raise exception 'A reason is required to withdraw a finding'
      using errcode = 'P0001';
  end if;

  update ticket
    set status = 'withdrawn',
        withdrawn_at = now(),
        withdrawn_by = p_inspector_id,
        withdrawal_reason = btrim(p_reason)
    where ticket_id = p_ticket_id;
end;
$$;

-- Withdrawing closes a waiting extension request, as resolving does ------
-- close_extension_requests() is the trigger function from 007.

create trigger close_extension_requests_on_withdraw
  after update of status on ticket
  for each row
  when (new.status::text = 'withdrawn' and old.status::text <> 'withdrawn')
  execute function close_extension_requests();

-- Extensions on a withdrawn finding --------------------------------------
-- The same functions as in 007, plus a refusal for a withdrawn ticket.

create or replace function request_extension(
  p_ticket_id bigint,
  p_owner_id uuid,
  p_deadline date,
  p_reason text
)
returns bigint
language plpgsql
security definer
set search_path = public
as $$
declare
  v_status ticket_status;
  v_deadline date;
  v_request_id bigint;
begin
  select status, deadline into v_status, v_deadline
    from ticket
    where ticket_id = p_ticket_id
    for update;
  if not found then
    raise exception 'Ticket not found' using errcode = 'P0001';
  end if;
  if v_status::text = 'resolved' then
    raise exception 'This ticket is already resolved'
      using errcode = 'P0001';
  end if;
  if v_status::text = 'withdrawn' then
    raise exception 'This finding was withdrawn' using errcode = 'P0001';
  end if;
  if exists (
    select 1 from extension_request
      where ticket_id = p_ticket_id and status = 'pending'
  ) then
    raise exception 'An extension request is already waiting'
      using errcode = 'P0001';
  end if;
  if p_deadline is null or p_deadline <= v_deadline then
    raise exception 'New deadline must be after the current one'
      using errcode = 'P0001';
  end if;
  if btrim(coalesce(p_reason, '')) = '' then
    raise exception 'Reason is required' using errcode = 'P0001';
  end if;

  insert into extension_request (
    ticket_id, previous_deadline, requested_deadline, reason, requested_by
  )
    values (p_ticket_id, v_deadline, p_deadline, btrim(p_reason), p_owner_id)
    returning extension_request_id into v_request_id;

  return v_request_id;
end;
$$;

create or replace function decide_extension(
  p_request_id bigint,
  p_inspector_id uuid,
  p_decision extension_status,
  p_comment text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_ticket_id bigint;
  v_ticket_status ticket_status;
  v_requested date;
  v_status extension_status;
  v_comment text := nullif(btrim(p_comment), '');
begin
  if p_decision is null or p_decision not in ('approved', 'denied') then
    raise exception 'Decision must be approved or denied'
      using errcode = 'P0001';
  end if;

  select ticket_id into v_ticket_id
    from extension_request
    where extension_request_id = p_request_id;
  if not found then
    raise exception 'No extension request is waiting' using errcode = 'P0001';
  end if;

  select status into v_ticket_status
    from ticket
    where ticket_id = v_ticket_id
    for update;
  if v_ticket_status::text = 'resolved' then
    raise exception 'This ticket is already resolved'
      using errcode = 'P0001';
  end if;
  if v_ticket_status::text = 'withdrawn' then
    raise exception 'This finding was withdrawn' using errcode = 'P0001';
  end if;
  select status, requested_deadline into v_status, v_requested
    from extension_request
    where extension_request_id = p_request_id
    for update;
  if v_status <> 'pending' then
    raise exception 'This extension request has already been decided'
      using errcode = 'P0001';
  end if;

  if p_decision = 'denied' and v_comment is null then
    raise exception 'A comment is required to deny a request'
      using errcode = 'P0001';
  end if;

  update extension_request
    set status = p_decision,
        decided_by = p_inspector_id,
        decided_at = now(),
        decision_comment = v_comment
    where extension_request_id = p_request_id;

  if p_decision = 'approved' then
    update ticket set deadline = v_requested where ticket_id = v_ticket_id;
  end if;
end;
$$;

-- Access ----------------------------------------------------------------
-- As in 002-007, only the Express server, with the secret key, calls these.

revoke execute on function
  edit_finding(bigint, uuid, text, severity, date),
  withdraw_finding(bigint, uuid, text)
  from public, anon, authenticated;

grant execute on function
  edit_finding(bigint, uuid, text, severity, date),
  withdraw_finding(bigint, uuid, text)
  to service_role;
