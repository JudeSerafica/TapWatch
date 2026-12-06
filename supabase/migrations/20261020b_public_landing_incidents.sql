-- ════════════════════════════════════════════════════════════════════════════
-- TapWatch — public incident feed for the landing page — 2026-10-20
--
-- The security hardening migration removed anonymous read access to the
-- incidents table (it exposed reporter_name, reporter_contact, official_notes,
-- etc.). The public landing page still needs a live overview, so this exposes
-- ONLY non-sensitive fields through a narrow function.
--
-- Coordinates are rounded to 3 decimals (~100 m) so a public visitor can't
-- pinpoint a reporter's home (e.g. an SOS sent from a house).
-- ════════════════════════════════════════════════════════════════════════════

create or replace function public.get_public_incidents()
returns table (
  id         uuid,
  type       text,
  status     text,
  location   text,
  created_at timestamptz,
  latitude   double precision,
  longitude  double precision
)
language sql stable security definer set search_path = public
as $$
  select i.id,
         i.type::text,
         i.status::text,
         i.location::text,
         i.created_at,
         round(i.latitude::numeric,  3)::double precision,
         round(i.longitude::numeric, 3)::double precision
    from public.incidents i
   order by i.created_at desc
   limit 500;
$$;

revoke execute on function public.get_public_incidents() from public;
grant  execute on function public.get_public_incidents() to anon, authenticated;
