-- ════════════════════════════════════════════════════════════════════════════
-- TapWatch — SOS only from inside Barangay East Tapinac — 2026-12-07
--
-- The app already refuses to send an SOS when the resident's GPS location is
-- outside the barangay boundary (src/lib/geofence.js). This migration enforces
-- the same rule in the database, so an SOS can't be inserted by calling the
-- API directly with an outside (or missing) location.
--
--   • public.is_inside_east_tapinac(lat, lng): point-in-polygon test against
--     the boundary in src/data/EastTapinac.js (same points, same order).
--   • Trigger on incidents: for residents, a row with is_sos = true must have
--     latitude/longitude inside the boundary. Staff and service_role are exempt.
--
-- If the boundary in EastTapinac.js changes, update the points below too.
-- Run in the Supabase SQL Editor (as postgres). Safe to re-run.
-- Requires 20261020_security_hardening.sql (is_staff).
-- ════════════════════════════════════════════════════════════════════════════

begin;

create or replace function public.is_inside_east_tapinac(p_lat double precision, p_lng double precision)
returns boolean
language plpgsql
immutable
set search_path = public
as $$
declare
  -- Boundary ring as (lng, lat) pairs.
  ring constant double precision[][] := array[
      [120.28298015550479, 14.838103511024215], [120.28208196595614, 14.83788277246569], [120.28196211083196, 14.837770070522296],
      [120.28162791808228, 14.837603651265638], [120.281415249968, 14.83746660001674], [120.28144537553396, 14.837472772881256],
      [120.28130860431077, 14.837296491822997], [120.28124477774003, 14.83712902468477], [120.28119918733142, 14.836873416697344],
      [120.28119918733142, 14.836582552069089], [120.28119918733142, 14.836124219133438], [120.2812083054132, 14.835824539381306],
      [120.28122654157664, 14.835339762432014], [120.28117183308751, 14.834819727770238], [120.28113536076069, 14.834334948569136],
      [120.28109888843511, 14.8338766108713], [120.28082534598747, 14.833488785906837], [120.2808227962069, 14.833515477584555],
      [120.28066566983313, 14.833175533145095], [120.28067315204049, 14.832669231926502], [120.28070308087422, 14.83215569662292],
      [120.28062077658257, 14.831671091768385], [120.28047861462574, 14.831099690618743], [120.28020925512669, 14.830116009157734],
      [120.28020393991534, 14.830121649051932], [120.27988968716585, 14.828877574949288], [120.28096712516191, 14.828595487384476],
      [120.28155073741044, 14.828581021346423], [120.28190988340839, 14.828769079775995], [120.28183506132632, 14.82892097300315],
      [120.28231392265695, 14.829159662145315], [120.2825683177391, 14.828718448675602], [120.28360834469407, 14.82925369112965],
      [120.28431915448266, 14.829593641730668], [120.28430929665114, 14.829603902594727], [120.28523934097217, 14.830317865378646],
      [120.28571348121375, 14.830934868355854], [120.28635174692363, 14.83188681235562], [120.2872088465922, 14.83352626164806],
      [120.28792917503631, 14.834989415578406], [120.28732738165195, 14.83499822972884], [120.28655234471887, 14.834592778442286],
      [120.28598702366139, 14.834469380074381], [120.28535787603192, 14.83470736257783], [120.2849566804428, 14.835280282348961],
      [120.28498534787468, 14.83519964039182], [120.2848576947332, 14.835684417655145], [120.28462062461244, 14.835957655270704],
      [120.2844200268172, 14.836433616743648], [120.2843562002464, 14.836706853411542], [120.28413736628909, 14.837129928863021],
      [120.28351733674134, 14.837746912412143], [120.28326203045708, 14.838073031577323], [120.28294289760214, 14.838108287673137]
  ];
  n      int := array_length(ring, 1);
  inside boolean := false;
  i      int;
  j      int;
  xi double precision; yi double precision;
  xj double precision; yj double precision;
begin
  if p_lat is null or p_lng is null then
    return false;
  end if;

  -- Ray casting: count how many boundary edges a ray from the point crosses.
  j := n;
  for i in 1..n loop
    xi := ring[i][1]; yi := ring[i][2];
    xj := ring[j][1]; yj := ring[j][2];
    if ((yi > p_lat) <> (yj > p_lat))
       and (p_lng < (xj - xi) * (p_lat - yi) / (yj - yi) + xi) then
      inside := not inside;
    end if;
    j := i;
  end loop;

  return inside;
end;
$$;

grant execute on function public.is_inside_east_tapinac(double precision, double precision)
  to authenticated, service_role;


create or replace function public.enforce_sos_boundary()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if current_user in ('postgres', 'service_role', 'supabase_admin') or public.is_staff() then
    return new;
  end if;

  if coalesce(new.is_sos, false) then
    if new.latitude is null or new.longitude is null then
      raise exception 'SOS needs your location. SOS is only available inside Barangay East Tapinac.'
        using errcode = '42501';
    end if;

    if not public.is_inside_east_tapinac(new.latitude::double precision, new.longitude::double precision) then
      raise exception 'SOS blocked: your location is outside Barangay East Tapinac.'
        using errcode = '42501';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_01_enforce_sos_boundary on public.incidents;
create trigger trg_01_enforce_sos_boundary
  before insert or update of is_sos, latitude, longitude on public.incidents
  for each row execute function public.enforce_sos_boundary();

commit;
