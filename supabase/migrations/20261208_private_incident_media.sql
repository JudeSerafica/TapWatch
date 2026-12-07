-- ════════════════════════════════════════════════════════════════════════════
-- TapWatch — make incident photos / videos private — 2026-12-08
--
-- ReportIncident saved getPublicUrl() links for files in the incident-media
-- bucket, so anyone holding a link (even logged out) could open a resident's
-- report photo or video. This migration:
--   • forces the bucket to private (public URLs stop working),
--   • replaces ALL existing storage policies for this bucket with:
--       - residents: upload into their own folder (<user id>/...) only
--       - residents: read their own files; staff (admin/responder): read all
--       - admins only: delete
--     (no update policy — uploads use upsert:false)
--   • rewrites stored public URLs in incidents.media_url to bare storage paths,
--   • hides media_url / media_name in the incident_feed view from residents
--     who are not the reporter (they could not open the file anyway).
--
-- The app shows these files through short-lived signed URLs
-- (getIncidentMediaUrl in src/lib/incidentMedia.js).
--
-- Run in the Supabase SQL Editor (as postgres). Safe to re-run.
-- Requires 20261020_security_hardening.sql (is_admin / is_staff) and
-- 20261121b_protect_incidents_and_ids.sql (incident_feed).
-- ════════════════════════════════════════════════════════════════════════════

begin;

-- ── 1. Bucket: private (size / type limits left as they are) ────────────────
insert into storage.buckets (id, name, public)
values ('incident-media', 'incident-media', false)
on conflict (id) do update
  set public = false;


-- ── 2. Drop every existing policy that mentions this bucket ─────────────────
-- Policy names are unknown (created in the dashboard), and any leftover
-- permissive policy would still let other users read these files.
do $$
declare
  p record;
begin
  for p in
    select policyname
      from pg_policies
     where schemaname = 'storage'
       and tablename  = 'objects'
       and (coalesce(qual, '') || ' ' || coalesce(with_check, '')) like '%incident-media%'
  loop
    execute format('drop policy if exists %I on storage.objects', p.policyname);
  end loop;
end;
$$;


-- ── 3. New policies ─────────────────────────────────────────────────────────
create policy "incident_media_insert_own_folder" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'incident-media'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "incident_media_select_own_or_staff" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'incident-media'
    and ((storage.foldername(name))[1] = auth.uid()::text or public.is_staff())
  );

create policy "incident_media_delete_admin" on storage.objects
  for delete to authenticated
  using (bucket_id = 'incident-media' and public.is_admin());


-- ── 4. Stored public URLs → storage paths ───────────────────────────────────
-- ".../storage/v1/object/public/incident-media/<uid>/<file>" → "<uid>/<file>".
-- Old rows holding inline data: URLs are left untouched.
update public.incidents
   set media_url = regexp_replace(media_url, '^.*/incident-media/', '')
 where media_url like '%/incident-media/%';


-- ── 5. incident_feed: media only for the reporter and staff ─────────────────
-- Same view as 20261121b, except media_url / media_name are now masked too.
drop view if exists public.incident_feed;
create view public.incident_feed with (security_barrier = true) as
  select
    i.id, i.user_id, i.type, i.description, i.location, i.purok,
    i.latitude, i.longitude, i.status,
    case when i.user_id = auth.uid() or public.is_staff() then i.media_url        end as media_url,
    case when i.user_id = auth.uid() or public.is_staff() then i.media_name       end as media_name,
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

commit;
