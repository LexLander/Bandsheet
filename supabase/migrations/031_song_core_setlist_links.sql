-- 031_song_core_setlist_links.sql
-- Перегляд сетлиста за посиланням (QR-кодом) без входу, лише для читання.
--
-- Посилання: /s/<token>. Створює, змінює й відкликає його лідер або заступник групи;
-- у сетлиста не більше одного чинного посилання, і воно має строк дії.
-- Гість не отримує доступу до таблиць: усе, що він бачить, повертає shared_setlist(token).
-- Після зміни сетлиста або його пісень Realtime надсилає гостям порожній сигнал «changed»,
-- і їхній екран читає дані заново. Наявні таблиці й дані не змінюються.

begin;

create table public.core_setlist_links (
  id uuid primary key default gen_random_uuid(),
  setlist_id uuid not null references public.core_setlists(id) on delete cascade,
  token text not null unique,
  expires_at timestamptz not null,
  revoked_at timestamptz,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create unique index core_setlist_links_active_idx
  on public.core_setlist_links (setlist_id) where revoked_at is null;

alter table public.core_setlist_links enable row level security;
revoke all on public.core_setlist_links from public, anon, authenticated;
grant select on public.core_setlist_links to authenticated;

create policy core_setlist_links_select on public.core_setlist_links for select
  to authenticated
  using (exists (
    select 1 from public.core_setlists l
    where l.id = setlist_id and public.is_group_editor(l.group_id)
  ));

-- ============================================================
-- Сигнал гостям
-- ============================================================

-- Канал названо за id посилання, а не за токеном. Збій Realtime не має заважати запису.
create or replace function public.core_notify_setlist_guests(p_link_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform realtime.send('{}'::jsonb, 'changed', 'setlist:' || p_link_id::text, false);
exception when others then
  raise warning 'setlist guests were not notified: %', sqlerrm;
end;
$$;

create or replace function public.core_setlist_guests_trigger()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_setlists uuid[];
  v_link uuid;
begin
  if tg_table_name = 'core_setlists' then
    v_setlists := array[new.id];
  elsif tg_table_name = 'core_setlist_items' then
    v_setlists := array[new.setlist_id];
  elsif tg_table_name = 'song_versions' then
    select array_agg(distinct i.setlist_id) into v_setlists
    from public.core_setlist_items i
    where i.version_id = new.id and i.deleted_at is null;
  else
    select array_agg(distinct i.setlist_id) into v_setlists
    from public.song_versions v
    join public.core_setlist_items i on i.version_id = v.id and i.deleted_at is null
    where v.song_id = new.id;
  end if;

  for v_link in
    select k.id from public.core_setlist_links k
    where k.setlist_id = any (v_setlists) and k.revoked_at is null and k.expires_at > now()
  loop
    perform public.core_notify_setlist_guests(v_link);
  end loop;
  return null;
end;
$$;

create trigger core_setlist_guests after update on public.core_setlists
  for each row execute function public.core_setlist_guests_trigger();
create trigger core_setlist_guests after insert or update on public.core_setlist_items
  for each row execute function public.core_setlist_guests_trigger();
create trigger core_setlist_guests after update on public.songs
  for each row execute function public.core_setlist_guests_trigger();
create trigger core_setlist_guests after update on public.song_versions
  for each row execute function public.core_setlist_guests_trigger();

-- ============================================================
-- Для лідера: створити, замінити, відкликати
-- ============================================================

create or replace function public.setlist_link_revoke(p_setlist_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_link uuid;
begin
  -- Блокування рядка: два лідери одночасно не створять двох посилань.
  perform 1 from public.core_setlists l
  where l.id = p_setlist_id and public.is_group_editor(l.group_id)
  for update;
  if not found then
    raise exception 'setlist not found or not allowed' using errcode = '42501';
  end if;

  update public.core_setlist_links k set revoked_at = now()
  where k.setlist_id = p_setlist_id and k.revoked_at is null
  returning k.id into v_link;
  if v_link is not null then
    perform public.core_notify_setlist_guests(v_link);
  end if;
end;
$$;

-- Нове посилання; попереднє одразу перестає працювати.
create or replace function public.setlist_link_create(p_setlist_id uuid, p_days integer)
returns public.core_setlist_links
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_link public.core_setlist_links;
begin
  if p_days is null or p_days not between 1 and 90 then
    raise exception 'days must be between 1 and 90' using errcode = '22023';
  end if;
  perform public.setlist_link_revoke(p_setlist_id);
  if exists (
    select 1 from public.core_setlists l where l.id = p_setlist_id and l.deleted_at is not null
  ) then
    raise exception 'setlist is deleted' using errcode = '42501';
  end if;

  -- Два випадкові uuid: 244 випадкові біти, 64 символи.
  insert into public.core_setlist_links (setlist_id, token, expires_at, created_by)
  values (
    p_setlist_id,
    replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
    now() + make_interval(days => p_days),
    auth.uid()
  )
  returning * into v_link;
  return v_link;
end;
$$;

-- ============================================================
-- Для гостя
-- ============================================================

-- null, якщо посилання немає, його відкликали, строк минув або сетлист видалено.
-- Пісні — лише ті, які бачить уся група: чужу або приватну пісню посилання не відкриває,
-- навіть якщо її додали до сетлиста.
create or replace function public.shared_setlist(p_token text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with link as (
    select k.id, k.expires_at, l.id as setlist_id, l.group_id, l.title, l.starts_at
    from public.core_setlist_links k
    join public.core_setlists l on l.id = k.setlist_id and l.deleted_at is null
    join public.groups g on g.id = l.group_id and g.deleted_at is null
    where k.token = p_token and k.revoked_at is null and k.expires_at > now()
  ),
  items as (
    select i.* from public.core_setlist_items i
    join link on link.setlist_id = i.setlist_id
    where i.deleted_at is null
  ),
  songs as (
    select s.* from public.songs s, link
    where s.deleted_at is null
      and ((s.group_id = link.group_id and s.visibility <> 'private')
        or (s.visibility = 'public' and s.status = 'published'))
      and exists (
        select 1 from public.song_versions v join items i on i.version_id = v.id
        where v.song_id = s.id)
  )
  select jsonb_build_object(
    'channel', 'setlist:' || link.id::text,
    'expires_at', link.expires_at,
    'setlist', jsonb_build_object(
      'id', link.setlist_id, 'title', link.title, 'starts_at', link.starts_at),
    'items', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', i.id, 'setlist_id', i.setlist_id, 'version_id', i.version_id,
        'position', i.position, 'key_override', i.key_override,
        'tempo_override', i.tempo_override, 'arrangement_override', i.arrangement_override,
        'note', i.note, 'segue', i.segue))
      from items i), '[]'::jsonb),
    'songs', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', s.id, 'title', s.title, 'authors', s.authors, 'original_key', s.original_key,
        'tempo_bpm', s.tempo_bpm, 'time_signature', s.time_signature, 'ccli', s.ccli))
      from songs s), '[]'::jsonb),
    'versions', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', v.id, 'song_id', v.song_id, 'key', v.key, 'capo', v.capo,
        'chordpro', v.chordpro, 'arrangement', v.arrangement))
      from public.song_versions v join songs s on s.id = v.song_id
      where v.deleted_at is null and v.id in (select i.version_id from items i)), '[]'::jsonb))
  from link;
$$;

revoke execute on function
  public.core_notify_setlist_guests(uuid),
  public.core_setlist_guests_trigger(),
  public.setlist_link_revoke(uuid),
  public.setlist_link_create(uuid, integer),
  public.shared_setlist(text)
from public, anon, authenticated;

grant execute on function
  public.setlist_link_revoke(uuid),
  public.setlist_link_create(uuid, integer)
to authenticated;
grant execute on function public.shared_setlist(text) to anon, authenticated;

commit;
