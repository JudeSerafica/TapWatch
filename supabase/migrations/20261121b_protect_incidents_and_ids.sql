-- ════════════════════════════════════════════════════════════════════════════
-- TapWatch — protect reporter details and encrypt ID numbers — 2026-11-21
--
-- 1. incidents: any logged-in resident could read EVERY incident row, including
--    other reporters' reporter_contact (phone), reporter_name and the barangay's
--    official_notes — via REST and via realtime payloads.
--      • Base table: residents now read only their own rows; staff read all.
--      • Community feed: new view public.incident_feed. Same columns, but
--        reporter_name / reporter_contact / official_notes are blank unless you
--        are staff or the reporter.
--
-- 2. user_verifications.id_number: encrypted at rest (pgcrypto, key in
--    Supabase Vault). The plain column keeps only a masked value (*****1234).
--    Admins read the full number through reveal_id_number(), one at a time.
--    Residents can no longer submit a verification already marked approved.
--
-- Run in the Supabase SQL Editor (as postgres). Safe to re-run.
-- Requires 20261020_security_hardening.sql (is_admin / is_staff).
-- ════════════════════════════════════════════════════════════════════════════

begin;

-- pgcrypto lives in the "extensions" schema on Supabase.
set local search_path = public, extensions;

-- ── 1. incidents ────────────────────────────────────────────────────────────
drop policy if exists "Anyone can view incidents"      on public.incidents;
drop policy if exists "Users can view own incidents"   on public.incidents;
drop policy if exists "Staff can view all incidents"   on public.incidents;

create policy "Users can view own incidents" on public.incidents
  for select to authenticated using (user_id = auth.uid());

create policy "Staff can view all incidents" on public.incidents
  for select to authenticated using (public.is_staff());

-- Owned by postgres and not security_invoker, so it reads every row; the
-- sensitive columns are masked per viewer instead.
drop view if exists public.incident_feed;
create view public.incident_feed with (security_barrier = true) as
  select
    i.id, i.user_id, i.type, i.description, i.location, i.purok,
    i.latitude, i.longitude, i.status, i.media_url, i.media_name,
    i.ai_classification, i.ai_confidence, i.urgency_level,
    case when i.user_id = auth.uid() or public.is_staff() then i.reporter_name    end as reporter_name,
    case when i.user_id = auth.uid() or public.is_staff() then i.reporter_contact end as reporter_contact,
    case when i.user_id = auth.uid() or public.is_staff() then i.official_notes   end as official_notes,
    i.responder_id, i.responder_assigned_at, i.resolved_at,
    i.is_duplicate, i.duplicate_of, i.upvotes, i.downvotes, i.is_verified,
    i.created_at, i.updated_at, i.is_sos, i.template_id,
    i.image_is_authentic, i.image_authenticity_confidence, i.image_source_type,
    i.manipulation_detected, i.fakeness_indicators, i.requires_manual_review,
    i.ai_detected_objects, i.ai_reasoning, i.ai_source
  from public.incidents i;

revoke all    on public.incident_feed from public, anon;
grant  select on public.incident_feed to authenticated;


-- ── 2. user_verifications.id_number encryption ──────────────────────────────
-- Encryption key lives in Vault (encrypted at rest, never sent to the client).
do $$
begin
  if not exists (select 1 from vault.secrets where name = 'tapwatch_id_number_key') then
    perform vault.create_secret(
      encode(gen_random_bytes(32), 'base64'),
      'tapwatch_id_number_key',
      'Encrypts user_verifications.id_number. Do NOT delete: encrypted IDs become unreadable.');
  end if;
end;
$$;

alter table public.user_verifications add column if not exists id_number_encrypted bytea;

create or replace function public._id_number_key()
returns text
language sql stable security definer set search_path = public, extensions, vault
as $$
  select decrypted_secret from vault.decrypted_secrets where name = 'tapwatch_id_number_key';
$$;
revoke execute on function public._id_number_key() from public, anon, authenticated;

create or replace function public.protect_user_verification()
returns trigger
language plpgsql security definer set search_path = public, extensions
as $$
declare
  v_plain text := trim(new.id_number);
begin
  -- Encrypt anything that isn't already a masked value.
  if v_plain is not null and v_plain <> '' and v_plain not like '*%' then
    new.id_number_encrypted := pgp_sym_encrypt(v_plain, public._id_number_key());
    new.id_number := case
      when length(v_plain) > 4 then repeat('*', length(v_plain) - 4) || right(v_plain, 4)
      else repeat('*', length(v_plain))
    end;
  end if;

  -- A resident's own submission always starts as pending.
  if tg_op = 'INSERT' and not public.is_admin() and auth.uid() is not null then
    new.status      := 'pending';
    new.reviewed_at := null;
    new.review_notes := null;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_00_protect_user_verification on public.user_verifications;
create trigger trg_00_protect_user_verification
  before insert or update of id_number on public.user_verifications
  for each row execute function public.protect_user_verification();

-- Encrypt the ID numbers already stored.
update public.user_verifications
   set id_number = id_number
 where id_number is not null and id_number not like '*%';

-- Admin-only: decrypt one ID number for review.
create or replace function public.reveal_id_number(p_verification_id uuid)
returns text
language plpgsql stable security definer set search_path = public, extensions
as $$
declare
  v_enc bytea;
begin
  if not public.is_admin() then
    raise exception 'Admin access required.' using errcode = '42501';
  end if;

  select id_number_encrypted into v_enc
    from public.user_verifications where id = p_verification_id;

  if v_enc is null then
    return null;
  end if;
  return pgp_sym_decrypt(v_enc, public._id_number_key());
end;
$$;

revoke execute on function public.reveal_id_number(uuid) from public, anon;
grant  execute on function public.reveal_id_number(uuid) to authenticated;

commit;
