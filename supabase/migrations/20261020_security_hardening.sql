-- ════════════════════════════════════════════════════════════════════════════
-- TapWatch security hardening — 2026-10-20
--
-- Fixes found in the security review:
--   • otp_codes readable/writable by anyone (signup verification bypass)
--   • profiles readable by anyone, and users could promote themselves to admin
--   • any logged-in user could delete any incident; incident status/verification
--     could be set by the reporter
--   • anyone (even logged out) could create notifications / audit logs and
--     rewrite call history
--   • login lockout could be reset for any email by anyone
--   • any user could overwrite/delete emergency-contact photos
--
-- Safe to re-run. Runs in a single transaction: if anything fails, nothing
-- is applied.
-- ════════════════════════════════════════════════════════════════════════════

begin;

-- ── Safety check ────────────────────────────────────────────────────────────
-- The SECURITY DEFINER helpers below read tables while bypassing RLS. That only
-- works if the role running this script owns those tables (or has BYPASSRLS).
-- If not, abort BEFORE changing anything — otherwise is_admin() would always
-- be false and admins would be locked out.
do $$
declare
  v_bad text;
begin
  select string_agg(c.relname, ', ') into v_bad
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'public'
     and c.relname in ('profiles', 'notifications', 'call_history', 'responders')
     and (c.relforcerowsecurity
          or (c.relowner <> (select oid from pg_roles where rolname = current_user)
              and not (select rolbypassrls from pg_roles where rolname = current_user)));
  if v_bad is not null then
    raise exception 'Aborting: role % cannot bypass RLS on: %. Run this in the Supabase SQL Editor (as postgres).', current_user, v_bad;
  end if;
end;
$$;

-- ── 0. Helpers ──────────────────────────────────────────────────────────────
-- SECURITY DEFINER so they can read profiles without hitting profiles' own RLS
-- (avoids "infinite recursion detected in policy").

create or replace function public.is_admin()
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin');
$$;

create or replace function public.is_staff()
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role in ('admin', 'responder'));
$$;

create or replace function public.is_admin_user(p_user_id uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (select 1 from public.profiles where id = p_user_id and role = 'admin');
$$;

revoke execute on function public.is_admin_user(uuid) from public, anon;
grant  execute on function public.is_admin_user(uuid) to authenticated;


-- ── 1. otp_codes: server (service role) only ────────────────────────────────
-- The service role bypasses RLS, so with RLS on and no policies, only the
-- server API can touch this table.
drop policy if exists "service_role_all" on public.otp_codes;

-- Per-code guess counter used by api/verify.js (5 tries per code).
alter table public.otp_codes add column if not exists attempts int not null default 0;


-- ── 2. profiles: no public reads, no self-promotion ─────────────────────────
drop policy if exists "Public profiles are viewable by everyone" on public.profiles;
drop policy if exists "Users can insert their own profile"       on public.profiles; -- profiles are created by handle_new_user / server only
drop policy if exists "Users can view own profile"               on public.profiles;
drop policy if exists "Admins can view all profiles"             on public.profiles;

create policy "Users can view own profile" on public.profiles
  for select to authenticated using (id = auth.uid());

create policy "Admins can view all profiles" on public.profiles
  for select to authenticated using (public.is_admin());

-- Limited directory so residents can still see names (comments, calls,
-- leaderboard) without exposing email, phone, address or account state.
create or replace view public.profile_directory as
  select id, full_name, avatar_url, purok, role
  from public.profiles;

revoke all    on public.profile_directory from public, anon;
grant  select on public.profile_directory to authenticated;

-- Block non-admins from changing admin-controlled columns, including on their
-- own row. SECURITY INVOKER on purpose: current_user is then the real caller
-- ('authenticated'), while the service role, the SQL editor and SECURITY
-- DEFINER functions (owner 'postgres') pass through.
create or replace function public.guard_profile_columns()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if current_user in ('postgres', 'service_role', 'supabase_admin') or public.is_admin() then
    return new;
  end if;

  if new.id                    is distinct from old.id
  or new.email                 is distinct from old.email
  or new.role                  is distinct from old.role
  or new.verification_status   is distinct from old.verification_status
  or new.resident_id           is distinct from old.resident_id
  or new.is_suspended          is distinct from old.is_suspended
  or new.suspension_started_at is distinct from old.suspension_started_at
  or new.suspension_expires_at is distinct from old.suspension_expires_at
  or new.suspension_reason     is distinct from old.suspension_reason
  or new.suspended_by          is distinct from old.suspended_by
  or new.login_attempts        is distinct from old.login_attempts
  or new.locked_until          is distinct from old.locked_until
  then
    raise exception 'You are not allowed to change these profile fields.'
      using errcode = '42501';
  end if;

  return new;
end;
$$;

drop trigger if exists trg_00_guard_profile_columns on public.profiles;
create trigger trg_00_guard_profile_columns
  before update on public.profiles
  for each row execute function public.guard_profile_columns();


-- ── 3. Login lockout RPCs ───────────────────────────────────────────────────
-- Reset now only clears the signed-in user's own counter (p_email is ignored
-- but kept so existing client calls keep working).
create or replace function public.reset_login_attempts(p_email text)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  update public.profiles
     set login_attempts = 0,
         locked_until   = null
   where id = auth.uid();
end;
$$;

revoke execute on function public.reset_login_attempts(text) from public, anon;
grant  execute on function public.reset_login_attempts(text) to authenticated;

-- Pre-login lock check that reveals only "locked until X" (no profile data).
create or replace function public.get_login_lock(p_email text)
returns timestamptz
language sql stable security definer set search_path = public
as $$
  select locked_until
    from public.profiles
   where email = lower(trim(p_email))
     and locked_until > now()
   limit 1;
$$;

grant execute on function public.get_login_lock(text) to anon, authenticated;


-- ── 4. incidents ────────────────────────────────────────────────────────────
drop policy if exists "Public can view incidents"         on public.incidents; -- anon read
drop policy if exists "Users can delete incidents"        on public.incidents; -- any logged-in user could delete any incident
drop policy if exists "Allow all authenticated inserts"   on public.incidents;
drop policy if exists "Users can report incidents as themselves" on public.incidents;

create policy "Users can report incidents as themselves" on public.incidents
  for insert to authenticated with check (user_id = auth.uid());

-- Reporters can't set or change workflow fields; only admins/responders can.
create or replace function public.guard_incident_columns()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if current_user in ('postgres', 'service_role', 'supabase_admin') or public.is_staff() then
    return new;
  end if;

  if tg_op = 'INSERT' then
    new.status                := 'pending';
    new.is_verified           := false;
    new.official_notes        := null;
    new.responder_id          := null;
    new.responder_assigned_at := null;
    new.resolved_at           := null;
    return new;
  end if;

  if new.user_id               is distinct from old.user_id
  or new.status                is distinct from old.status
  or new.is_verified           is distinct from old.is_verified
  or new.official_notes        is distinct from old.official_notes
  or new.responder_id          is distinct from old.responder_id
  or new.responder_assigned_at is distinct from old.responder_assigned_at
  or new.resolved_at           is distinct from old.resolved_at
  then
    raise exception 'Only barangay staff can change the status of a report.'
      using errcode = '42501';
  end if;

  return new;
end;
$$;

drop trigger if exists trg_00_guard_incident_columns on public.incidents;
create trigger trg_00_guard_incident_columns
  before insert or update on public.incidents
  for each row execute function public.guard_incident_columns();


-- ── 5. Notifications ────────────────────────────────────────────────────────
-- Rule: admins may notify anyone; everyone else may notify only themselves
-- or admins.
drop policy if exists "System can insert notifications"   on public.notifications;
drop policy if exists "Users can create allowed notifications" on public.notifications;

create policy "Users can create allowed notifications" on public.notifications
  for insert to authenticated
  with check (user_id = auth.uid() or public.is_admin() or public.is_admin_user(user_id));

create or replace function public.create_notification(
  p_user_id uuid, p_title text, p_message text,
  p_type text default 'info', p_incident_id uuid default null)
returns table(id uuid, user_id uuid, title text, message text, type text,
              incident_id uuid, is_read boolean, created_at timestamptz)
language plpgsql security definer set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'Authentication required.' using errcode = '42501';
  end if;
  if not (p_user_id = auth.uid() or public.is_admin() or public.is_admin_user(p_user_id)) then
    raise exception 'Not allowed to notify this user.' using errcode = '42501';
  end if;

  return query
  insert into notifications (user_id, title, message, type, incident_id, is_read, created_at)
  values (p_user_id, p_title, p_message, p_type, p_incident_id, false, now())
  returning notifications.id, notifications.user_id, notifications.title, notifications.message,
            notifications.type, notifications.incident_id, notifications.is_read, notifications.created_at;
end;
$$;

create or replace function public.create_bulk_notifications(
  p_user_ids uuid[], p_title text, p_message text,
  p_type text default 'info', p_incident_id uuid default null)
returns table(id uuid, user_id uuid, title text, message text, type text,
              incident_id uuid, is_read boolean, created_at timestamptz)
language plpgsql security definer set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'Authentication required.' using errcode = '42501';
  end if;
  if not public.is_admin() and exists (
    select 1 from unnest(p_user_ids) as u(uid)
     where u.uid <> auth.uid() and not public.is_admin_user(u.uid)
  ) then
    raise exception 'Not allowed to notify these users.' using errcode = '42501';
  end if;

  return query
  insert into notifications (user_id, title, message, type, incident_id, is_read, created_at)
  select unnest(p_user_ids), p_title, p_message, p_type, p_incident_id, false, now()
  returning notifications.id, notifications.user_id, notifications.title, notifications.message,
            notifications.type, notifications.incident_id, notifications.is_read, notifications.created_at;
end;
$$;

-- Residents can no longer list admins, so notifying them goes through here.
create or replace function public.notify_admins(
  p_title text, p_message text, p_type text default 'alert', p_incident_id uuid default null)
returns integer
language plpgsql security definer set search_path = public
as $$
declare
  v_count integer;
begin
  if auth.uid() is null then
    raise exception 'Authentication required.' using errcode = '42501';
  end if;

  insert into notifications (user_id, title, message, type, incident_id, is_read, created_at)
  select p.id, p_title, p_message, p_type, p_incident_id, false, now()
    from profiles p
   where p.role = 'admin';

  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

revoke execute on function public.create_notification(uuid, text, text, text, uuid)         from public, anon;
revoke execute on function public.create_bulk_notifications(uuid[], text, text, text, uuid) from public, anon;
revoke execute on function public.notify_admins(text, text, text, uuid)                      from public, anon;
grant  execute on function public.create_notification(uuid, text, text, text, uuid)         to authenticated;
grant  execute on function public.create_bulk_notifications(uuid[], text, text, text, uuid) to authenticated;
grant  execute on function public.notify_admins(text, text, text, uuid)                      to authenticated;

-- This trigger looks up admins; it must keep working now that residents
-- can't read admin profiles.
alter function public.notify_incident_creation() security definer;
alter function public.notify_incident_creation() set search_path = public;


-- ── 6. audit_logs: no forged entries ────────────────────────────────────────
drop policy if exists "System can insert audit logs"     on public.audit_logs;
drop policy if exists "Users can insert own audit logs"  on public.audit_logs;

create policy "Users can insert own audit logs" on public.audit_logs
  for insert to authenticated with check (user_id = auth.uid());


-- ── 7. call_history: written only by triggers ───────────────────────────────
drop policy if exists "System can create call history" on public.call_history;
drop policy if exists "System can update call history" on public.call_history;

alter function public.create_call_history() security definer;
alter function public.create_call_history() set search_path = public;
alter function public.update_call_history() security definer;
alter function public.update_call_history() set search_path = public;


-- ── 8. Logged-in-only reads (were open to anonymous visitors) ───────────────
drop policy if exists "Anyone can view comments"   on public.incident_comments;
drop policy if exists "Public can view comments"   on public.incident_comments;
drop policy if exists "Signed-in users can view comments" on public.incident_comments;
create policy "Signed-in users can view comments" on public.incident_comments
  for select to authenticated using (true);

drop policy if exists "Anyone can view votes"  on public.incident_votes;
drop policy if exists "Users can view votes"   on public.incident_votes;
drop policy if exists "Signed-in users can view votes" on public.incident_votes;
create policy "Signed-in users can view votes" on public.incident_votes
  for select to authenticated using (true);

drop policy if exists "Users can view evidence for incidents they can see" on public.incident_evidence;
drop policy if exists "Signed-in users can view evidence" on public.incident_evidence;
create policy "Signed-in users can view evidence" on public.incident_evidence
  for select to authenticated using (true);

drop policy if exists "Public can view reputation" on public.user_reputation; -- "Anyone can view reputation" (authenticated) remains


-- ── 9. Storage: only admins manage emergency-contact photos ─────────────────
-- (Admin-only insert/update/delete policies already exist.)
drop policy if exists "Authenticated users can upload emergency contact photos" on storage.objects;
drop policy if exists "Authenticated users can update emergency contact photos" on storage.objects;
drop policy if exists "Authenticated users can delete emergency contact photos" on storage.objects;


-- ── 10. Lock down remaining SECURITY DEFINER functions ──────────────────────
create or replace function public.increment_responder_assignments(responder_id uuid)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'Admin access required.' using errcode = '42501';
  end if;
  update responders
     set assigned_count = assigned_count + 1,
         updated_at     = now()
   where id = responder_id;
end;
$$;

revoke execute on function public.increment_responder_assignments(uuid) from public, anon;
grant  execute on function public.increment_responder_assignments(uuid) to authenticated;

revoke execute on function public.count_active_sos_alerts()   from public, anon;
grant  execute on function public.count_active_sos_alerts()   to authenticated;
revoke execute on function public.get_incident_statistics(text) from public, anon;
grant  execute on function public.get_incident_statistics(text) to authenticated;
revoke execute on function public.generate_resident_id()      from public, anon, authenticated; -- only used by a trigger

-- Pin search_path on definer functions that didn't set one.
alter function public.update_sos_response_time()     set search_path = public;
alter function public.count_active_sos_alerts()      set search_path = public;
alter function public.log_incident_change()          set search_path = public;
alter function public.handle_new_user()              set search_path = public;
alter function public.log_sos_incident()             set search_path = public;
alter function public.generate_resident_id()         set search_path = public;
alter function public.assign_resident_id_on_verify() set search_path = public;

commit;
