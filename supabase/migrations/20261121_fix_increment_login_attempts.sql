-- ════════════════════════════════════════════════════════════════════════════
-- Fix increment_login_attempts — 2026-11-21
--
-- The old version failed with 42702 "column reference locked_until is
-- ambiguous": its RETURNS TABLE output columns (attempts, locked_until) clashed
-- with profiles.locked_until, so every failed login fell back to the
-- sessionStorage counter (bypassable by refreshing / incognito).
--
-- Same contract the client expects (Login.jsx, AdminLogin.jsx):
--   rpc('increment_login_attempts', { p_email }) -> [{ attempts, locked_until }]
-- 4 failed attempts -> locked for 30 minutes.
--
-- Unknown emails get a neutral row back so the response doesn't reveal
-- whether an account exists.
--
-- Safe to re-run.
-- ════════════════════════════════════════════════════════════════════════════

begin;

drop function if exists public.increment_login_attempts(text);

create function public.increment_login_attempts(p_email text)
returns table(attempts integer, locked_until timestamptz)
language plpgsql security definer set search_path = public
as $$
#variable_conflict use_column
declare
  c_max_attempts constant integer  := 4;
  c_lockout      constant interval := interval '30 minutes';
  v_attempts integer;
  v_locked   timestamptz;
begin
  select coalesce(p.login_attempts, 0), p.locked_until
    into v_attempts, v_locked
    from public.profiles p
   where p.email = lower(trim(p_email))
   for update;

  if not found then
    return query select 1, null::timestamptz;
    return;
  end if;

  -- Still locked: don't extend the lock, just report it.
  if v_locked is not null and v_locked > now() then
    return query select v_attempts, v_locked;
    return;
  end if;

  -- Previous lock has expired: start counting again.
  if v_locked is not null then
    v_attempts := 0;
  end if;

  v_attempts := v_attempts + 1;
  v_locked   := case when v_attempts >= c_max_attempts then now() + c_lockout else null end;

  update public.profiles p
     set login_attempts = v_attempts,
         locked_until   = v_locked
   where p.email = lower(trim(p_email));

  return query select v_attempts, v_locked;
end;
$$;

revoke execute on function public.increment_login_attempts(text) from public;
grant  execute on function public.increment_login_attempts(text) to anon, authenticated;

commit;
