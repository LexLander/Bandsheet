-- Посилення безпеки: права на старі таблиці й функції. Дані не змінюються.
-- Разом із міграцією потрібен код цієї ж гілки: сторінка запрошення читає
-- invitation_by_token, а пристрій адміністратора записує сервер.

begin;

-- 1. Профіль: користувач змінює лише власні опис і налаштування.
-- Роль, тариф, блокування й email змінює тільки сервер (service_role).
revoke all on public.profiles from anon, authenticated;
grant select on public.profiles to authenticated;
grant insert (id, name, avatar_url, bio, settings) on public.profiles to authenticated;
grant update (id, name, avatar_url, bio, settings) on public.profiles to authenticated;

-- 2. Запрошення: токени й email більше не можна прочитати списком.
drop policy "Приглашение можно получить по токену" on public.invitations;

create function public.invitation_by_token(p_token text)
returns table (
  email text,
  role public.group_role,
  status public.invitation_status,
  expires_at timestamptz,
  is_for_caller boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  select i.email, i.role, i.status, i.expires_at,
    i.invited_user_id is null or i.invited_user_id is not distinct from auth.uid()
  from public.invitations i
  where i.token = p_token
    and ((i.status = 'pending' and i.expires_at > now()) or i.invited_user_id = auth.uid());
$$;

-- Прийняти запрошення можна лише від свого імені.
create or replace function public.accept_invitation(p_token text, p_user_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  inv record;
begin
  if auth.uid() is null or p_user_id is distinct from auth.uid() then
    raise exception 'Invitation can only be accepted for yourself';
  end if;

  select * into inv
  from public.invitations
  where token = p_token
  for update;

  if not found then
    raise exception 'Invitation not found';
  end if;

  if inv.status <> 'pending' then
    raise exception 'Invitation is not pending';
  end if;

  if inv.expires_at is not null and inv.expires_at < now() then
    raise exception 'Invitation has expired';
  end if;

  if inv.invited_user_id is not null and inv.invited_user_id <> p_user_id then
    raise exception 'Invitation is not for this user';
  end if;

  insert into public.group_members (group_id, user_id, role)
  values (inv.group_id, p_user_id, inv.role)
  on conflict (group_id, user_id) do nothing;

  update public.invitations
  set status = 'accepted', invited_user_id = p_user_id, accepted_at = now()
  where id = inv.id;

  return inv.group_id;
end;
$$;

-- Шукає лише власні щойно створені групи.
create or replace function public.find_recent_group_by_leader_name(
  p_leader uuid,
  p_name text,
  p_seconds int default 30
)
returns table (id uuid, created_at timestamptz)
language sql
security definer
set search_path = ''
as $$
  select g.id, g.created_at
  from public.groups g
  where g.leader_id = p_leader
    and g.leader_id = auth.uid()
    and g.name = p_name
    and g.created_at > now() - (p_seconds || ' seconds')::interval
  order by g.created_at desc
  limit 1;
$$;

-- 3. Налаштування сайту читають усі, крім ключа ШІ. Записує лише сервер.
alter policy "Public can read site settings" on public.site_settings
  using (id <> 'ai_api_key');

-- 4. Права на таблиці. Без входу доступне лише те, що справді публічне.
revoke all on
  public.admin_audit_logs, public.admin_device_registry, public.events, public.group_members,
  public.groups, public.i18n_languages, public.i18n_values, public.i18n_variables,
  public.invitations, public.library_items, public.plan_features, public.plan_limits,
  public.plans, public.setlist_items, public.setlists, public.site_settings,
  public.songs_private, public.songs_public
from anon, authenticated;

grant select on
  public.i18n_languages, public.i18n_values, public.i18n_variables,
  public.site_settings, public.songs_public
to anon, authenticated;

-- Довіреним пристрій робить лише сервер після перевірки коду.
grant select on
  public.admin_audit_logs, public.admin_device_registry,
  public.plan_features, public.plan_limits, public.plans
to authenticated;

-- Тут рядки й далі обмежують наявні політики RLS.
grant select, insert, update, delete on
  public.events, public.group_members, public.groups, public.invitations,
  public.library_items, public.setlist_items, public.setlists,
  public.songs_private, public.songs_public
to authenticated;

-- 5. Функції: тригерні не викликає ніхто, решту — лише користувачі зі входом.
revoke execute on function
  public.handle_new_user(),
  public.update_setlist_timestamp(),
  public.touch_i18n_updated_at(),
  public.touch_i18n_value_updated_at(),
  public.touch_site_settings_updated_at(),
  public.guard_core_i18n_language(),
  public.accept_invitation(text, uuid),
  public.find_recent_group_by_leader_name(uuid, text, int),
  public.is_group_leader(uuid),
  public.is_group_member(uuid),
  public.invitation_by_token(text)
from public, anon, authenticated;

grant execute on function
  public.accept_invitation(text, uuid),
  public.find_recent_group_by_leader_name(uuid, text, int),
  public.is_group_leader(uuid),
  public.is_group_member(uuid)
to authenticated;
grant execute on function public.invitation_by_token(text) to anon, authenticated;

-- Цю функцію створює Supabase, у чистій базі її може не бути.
do $$
begin
  if to_regprocedure('public.rls_auto_enable()') is not null then
    revoke execute on function public.rls_auto_enable() from public, anon, authenticated;
  end if;
end;
$$;

-- 6. Сталий search_path.
alter function public.update_setlist_timestamp() set search_path = public, pg_temp;
alter function public.touch_i18n_updated_at() set search_path = '';
alter function public.touch_i18n_value_updated_at() set search_path = '';
alter function public.touch_site_settings_updated_at() set search_path = '';
alter function public.guard_core_i18n_language() set search_path = '';

commit;
