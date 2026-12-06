-- ════════════════════════════════════════════════════════════════════════════
-- TapWatch — make ID photos / selfies private — 2026-12-02
--
-- The app used getPublicUrl() for files in the verification-documents bucket.
-- If that bucket was public, anyone holding a link could open a resident's ID
-- photo or selfie. This migration:
--   • forces the bucket to private (public URLs stop working),
--   • limits it to images, max 10 MB,
--   • replaces ALL existing storage policies for this bucket with:
--       - residents: upload into their own folder (<user id>/...) only
--       - residents: read their own files; admins: read all files
--       - admins only: delete
--     (no update policy — uploads use upsert:false)
--   • rewrites stored public URLs in user_verifications to bare storage paths.
--
-- Admins view files through short-lived signed URLs
-- (getVerificationDocumentUrl in src/lib/userVerification.js).
--
-- Run in the Supabase SQL Editor (as postgres). Safe to re-run.
-- Requires 20261020_security_hardening.sql (public.is_admin).
-- ════════════════════════════════════════════════════════════════════════════

begin;

-- ── 1. Bucket: private, images only, 10 MB ──────────────────────────────────
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'verification-documents', 'verification-documents', false, 10485760,
  array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif']
)
on conflict (id) do update
  set public             = false,
      file_size_limit    = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;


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
       and (coalesce(qual, '') || ' ' || coalesce(with_check, '')) like '%verification-documents%'
  loop
    execute format('drop policy if exists %I on storage.objects', p.policyname);
  end loop;
end;
$$;


-- ── 3. New policies ─────────────────────────────────────────────────────────
create policy "verification_docs_insert_own_folder" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'verification-documents'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "verification_docs_select_own_or_admin" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'verification-documents'
    and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin())
  );

create policy "verification_docs_delete_admin" on storage.objects
  for delete to authenticated
  using (bucket_id = 'verification-documents' and public.is_admin());


-- ── 4. Stored public URLs → storage paths ───────────────────────────────────
-- (The id_number trigger only fires on updates of id_number, so this is safe.)
update public.user_verifications
   set id_photo_url = regexp_replace(id_photo_url, '^.*/verification-documents/', '')
 where id_photo_url like 'http%/verification-documents/%';

update public.user_verifications
   set selfie_url = regexp_replace(selfie_url, '^.*/verification-documents/', '')
 where selfie_url like 'http%/verification-documents/%';

commit;
