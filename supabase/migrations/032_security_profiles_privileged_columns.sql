begin;

create or replace function public.guard_profile_privileged_columns()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  -- Only direct client calls (anon/authenticated) are restricted.
  -- Service role and SECURITY DEFINER functions run as another role and pass.
  if current_user not in ('anon', 'authenticated') then
    return new;
  end if;

  if tg_op = 'INSERT' then
    new.platform_role := 'user';
    new.is_root_admin := false;
    new.is_blocked := false;
    new.is_blacklisted := false;
    new.blocked_reason := null;
    new.blacklisted_reason := null;
    new.plan_id := null;
    new.plan_granted_by := null;
    new.plan_expires_at := null;
    return new;
  end if;

  if new.platform_role is distinct from old.platform_role
     or new.is_root_admin is distinct from old.is_root_admin
     or new.is_blocked is distinct from old.is_blocked
     or new.is_blacklisted is distinct from old.is_blacklisted
     or new.blocked_reason is distinct from old.blocked_reason
     or new.blacklisted_reason is distinct from old.blacklisted_reason
     or new.plan_id is distinct from old.plan_id
     or new.plan_granted_by is distinct from old.plan_granted_by
     or new.plan_expires_at is distinct from old.plan_expires_at
  then
    raise exception 'Changing role, plan or block status of a profile is not allowed'
      using errcode = '42501';
  end if;

  return new;
end;
$$;

revoke all on function public.guard_profile_privileged_columns() from public, anon, authenticated;

drop trigger if exists guard_profile_privileged_columns on public.profiles;
create trigger guard_profile_privileged_columns
  before insert or update on public.profiles
  for each row execute function public.guard_profile_privileged_columns();

-- Mutable search_path fixes
alter function public.update_setlist_timestamp() set search_path = public, pg_temp;
alter function public.touch_i18n_value_updated_at() set search_path = public, pg_temp;
alter function public.touch_site_settings_updated_at() set search_path = public, pg_temp;
alter function public.touch_i18n_updated_at() set search_path = public, pg_temp;
alter function public.guard_core_i18n_language() set search_path = public, pg_temp;
alter function public.accept_invitation(text, uuid) set search_path = public, pg_temp;

-- Internal functions must not be callable through the API
revoke execute on function public.handle_new_user() from public, anon, authenticated;
-- Цю функцію створює Supabase, у чистій базі її може не бути.
do $do$
begin
  if to_regprocedure('public.rls_auto_enable()') is not null then
    revoke execute on function public.rls_auto_enable() from public, anon, authenticated;
  end if;
end;
$do$;

-- Functions that need a signed-in user: not for anon
revoke execute on function public.accept_invitation(text, uuid) from public, anon;
revoke execute on function public.find_recent_group_by_leader_name(uuid, text, integer) from public, anon;
revoke execute on function public.is_group_leader(uuid) from public, anon;
revoke execute on function public.is_group_member(uuid) from public, anon;

-- Admin tables: not readable from the client API
revoke select on public.admin_audit_logs, public.admin_device_registry from anon, authenticated;
revoke select on public.invitations, public.profiles, public.songs_private from anon;

commit;
