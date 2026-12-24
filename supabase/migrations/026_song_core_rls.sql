-- 026_song_core_rls.sql
-- Права ядра пісень.
--   читати: учасники групи (пісні й сетлисти групи), усі (опубліковані публічні пісні)
--   писати напряму: власник пісні або лідер групи
--   учасник: лише створює edit_proposals

begin;

-- ============================================================
-- Допоміжні функції
-- ============================================================

-- Єдине місце, де вирішено, хто «лідер» для ядра. Як і в наявних політиках
-- songs_private та events, це leader і deputy.
create or replace function public.is_group_editor(p_group_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.group_members gm
    where gm.group_id = p_group_id
      and gm.user_id = auth.uid()
      and gm.role in ('leader', 'deputy')
  );
$$;

-- Пісня «своя»: власник (для пісні групи лише поки він у групі) або учасник групи.
-- Приватну пісню бачить тільки власник, навіть якщо вона прив'язана до групи.
create or replace function public.core_is_own_song(p_owner uuid, p_group uuid, p_visibility text)
returns boolean
language sql
stable
set search_path = ''
as $$
  select coalesce(
    case
      when p_group is null then p_owner = auth.uid()
      when p_visibility = 'private' then p_owner = auth.uid() and public.is_group_member(p_group)
      else public.is_group_member(p_group)
    end, false);
$$;

create or replace function public.core_can_write_song(p_owner uuid, p_group uuid, p_visibility text)
returns boolean
language sql
stable
set search_path = ''
as $$
  select coalesce(
    (p_owner = auth.uid() and (p_group is null or public.is_group_member(p_group)))
    or (p_group is not null and p_visibility <> 'private' and public.is_group_editor(p_group)),
    false);
$$;

-- p_review = false: чи може користувач пропонувати правку (учасник групи, якій належить запис)
-- p_review = true:  чи бачить він чужі пропозиції (той, хто може правити напряму)
-- security definer: політика не має залежати від RLS кожної з таблиць.
create or replace function public.core_proposal_access(
  p_entity_type text,
  p_entity_id uuid,
  p_review boolean
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when p_entity_type in ('song', 'song_version', 'media_item') then exists (
      select 1 from public.songs s
      where s.id = case p_entity_type
          when 'song' then p_entity_id
          when 'song_version' then
            (select v.song_id from public.song_versions v where v.id = p_entity_id)
          else (select m.song_id from public.media_items m where m.id = p_entity_id)
        end
        and case
          when p_review then public.core_can_write_song(s.owner_id, s.group_id, s.visibility)
          else s.group_id is not null
            and public.core_is_own_song(s.owner_id, s.group_id, s.visibility)
        end
    )
    when p_entity_type in ('setlist', 'setlist_item') then exists (
      select 1 from public.core_setlists l
      where l.id = case p_entity_type
          when 'setlist' then p_entity_id
          else (select i.setlist_id from public.core_setlist_items i where i.id = p_entity_id)
        end
        and case
          when p_review then public.is_group_editor(l.group_id)
          else public.is_group_member(l.group_id)
        end
    )
    else false
  end;
$$;

-- Перенести пісню в групу може лише лідер цієї групи. RLS не бачить старого рядка,
-- тому без тригера власник міг би підкласти свою пісню в групу, де він звичайний учасник.
create or replace function public.core_check_song_group()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.group_id is distinct from old.group_id
    and new.group_id is not null
    and auth.uid() is not null
    and not public.is_group_editor(new.group_id)
  then
    raise exception 'only a group leader can move a song into the group'
      using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger core_check_song_group
  before update of group_id on public.songs
  for each row execute function public.core_check_song_group();

-- ============================================================
-- Привілеї
-- ============================================================

-- Фізичного видалення для клієнтів немає, тільки deleted_at.
-- Службові колонки (rev, server_seq, updated_*, legacy_id) та власника клієнт не пише:
-- їх просто немає у списках колонок.
revoke all on
  public.songs, public.song_versions, public.media_items,
  public.core_setlists, public.core_setlist_items, public.edit_proposals
from public, anon, authenticated;

revoke all on sequence public.core_server_seq from public, anon, authenticated;

grant select on public.songs, public.song_versions, public.media_items to anon;
grant select on
  public.songs, public.song_versions, public.media_items,
  public.core_setlists, public.core_setlist_items, public.edit_proposals
to authenticated;
grant all on
  public.songs, public.song_versions, public.media_items,
  public.core_setlists, public.core_setlist_items, public.edit_proposals
to service_role;

grant
  insert (id, group_id, owner_id, title, authors, original_key, tempo_bpm, time_signature,
          tags, ccli, status, visibility, created_at, deleted_at),
  update (group_id, title, authors, original_key, tempo_bpm, time_signature,
          tags, ccli, status, visibility, deleted_at)
on public.songs to authenticated;

grant
  insert (id, song_id, language, kind, label, key, capo, chordpro, sections, arrangement,
          chord_overrides, created_at, deleted_at),
  update (language, kind, label, key, capo, chordpro, sections, arrangement,
          chord_overrides, deleted_at)
on public.song_versions to authenticated;

grant
  insert (id, song_id, version_id, kind, title, source, key, tempo_bpm, stems, uploaded_by,
          created_at, deleted_at),
  update (version_id, kind, title, source, key, tempo_bpm, stems, deleted_at)
on public.media_items to authenticated;

grant
  insert (id, group_id, title, starts_at, leader_id, status, created_at, deleted_at),
  update (title, starts_at, leader_id, status, deleted_at)
on public.core_setlists to authenticated;

grant
  insert (id, setlist_id, version_id, position, key_override, arrangement_override,
          tempo_override, media_ids, note, segue, created_at, deleted_at),
  update (version_id, position, key_override, arrangement_override,
          tempo_override, media_ids, note, segue, deleted_at)
on public.core_setlist_items to authenticated;

grant insert (id, entity_type, entity_id, base_rev, patch, reason, author_id, created_at)
on public.edit_proposals to authenticated;

revoke execute on function
  public.is_group_editor(uuid),
  public.core_is_own_song(uuid, uuid, text),
  public.core_can_write_song(uuid, uuid, text),
  public.core_proposal_access(text, uuid, boolean),
  public.core_lock_seq(),
  public.core_touch_row(),
  public.core_check_song_group()
from public, anon, authenticated;

grant execute on function
  public.is_group_editor(uuid),
  public.core_is_own_song(uuid, uuid, text),
  public.core_can_write_song(uuid, uuid, text),
  public.core_proposal_access(text, uuid, boolean)
to authenticated, service_role;

-- ============================================================
-- Політики
-- ============================================================

alter table public.songs enable row level security;
alter table public.song_versions enable row level security;
alter table public.media_items enable row level security;
alter table public.core_setlists enable row level security;
alter table public.core_setlist_items enable row level security;
alter table public.edit_proposals enable row level security;

-- М'яко видалені рядки бачать лише «свої»: вони потрібні для синхронізації видалень.
-- Сторонні читачі публічної бібліотеки видаленого не бачать.
create policy songs_select_public on public.songs for select
  to anon, authenticated
  using (status = 'published' and visibility = 'public' and deleted_at is null);

create policy songs_select_own on public.songs for select
  to authenticated
  using (public.core_is_own_song(owner_id, group_id, visibility));

create policy songs_insert on public.songs for insert
  to authenticated
  with check (
    owner_id = auth.uid()
    and (group_id is null or public.is_group_editor(group_id))
  );

create policy songs_update on public.songs for update
  to authenticated
  using (public.core_can_write_song(owner_id, group_id, visibility))
  with check (public.core_can_write_song(owner_id, group_id, visibility));

-- Підзапити до songs проходять через її RLS, тож версію видно тільки разом з піснею.
create policy song_versions_select_public on public.song_versions for select
  to anon, authenticated
  using (deleted_at is null and exists (select 1 from public.songs s where s.id = song_id));

create policy song_versions_select_own on public.song_versions for select
  to authenticated
  using (exists (
    select 1 from public.songs s
    where s.id = song_id and public.core_is_own_song(s.owner_id, s.group_id, s.visibility)
  ));

create policy song_versions_insert on public.song_versions for insert
  to authenticated
  with check (exists (
    select 1 from public.songs s
    where s.id = song_id and public.core_can_write_song(s.owner_id, s.group_id, s.visibility)
  ));

create policy song_versions_update on public.song_versions for update
  to authenticated
  using (exists (
    select 1 from public.songs s
    where s.id = song_id and public.core_can_write_song(s.owner_id, s.group_id, s.visibility)
  ));

create policy media_items_select_public on public.media_items for select
  to anon, authenticated
  using (deleted_at is null and exists (select 1 from public.songs s where s.id = song_id));

create policy media_items_select_own on public.media_items for select
  to authenticated
  using (exists (
    select 1 from public.songs s
    where s.id = song_id and public.core_is_own_song(s.owner_id, s.group_id, s.visibility)
  ));

create policy media_items_insert on public.media_items for insert
  to authenticated
  with check (
    uploaded_by = auth.uid()
    and exists (
      select 1 from public.songs s
      where s.id = song_id and public.core_can_write_song(s.owner_id, s.group_id, s.visibility)
    )
  );

create policy media_items_update on public.media_items for update
  to authenticated
  using (exists (
    select 1 from public.songs s
    where s.id = song_id and public.core_can_write_song(s.owner_id, s.group_id, s.visibility)
  ));

create policy core_setlists_select on public.core_setlists for select
  to authenticated
  using (public.is_group_member(group_id));

create policy core_setlists_insert on public.core_setlists for insert
  to authenticated
  with check (public.is_group_editor(group_id));

create policy core_setlists_update on public.core_setlists for update
  to authenticated
  using (public.is_group_editor(group_id));

create policy core_setlist_items_select on public.core_setlist_items for select
  to authenticated
  using (exists (select 1 from public.core_setlists l where l.id = setlist_id));

create policy core_setlist_items_insert on public.core_setlist_items for insert
  to authenticated
  with check (exists (
    select 1 from public.core_setlists l
    where l.id = setlist_id and public.is_group_editor(l.group_id)
  ));

create policy core_setlist_items_update on public.core_setlist_items for update
  to authenticated
  using (exists (
    select 1 from public.core_setlists l
    where l.id = setlist_id and public.is_group_editor(l.group_id)
  ));

create policy edit_proposals_select on public.edit_proposals for select
  to authenticated
  using (
    author_id = auth.uid()
    or public.core_proposal_access(entity_type, entity_id, true)
  );

-- Конфлікти (offline_conflict) створюватиме лише сервер у sync_push.
-- Політики update немає: прийняття й відхилення теж ідуть через серверну функцію (частина 1Б).
create policy edit_proposals_insert on public.edit_proposals for insert
  to authenticated
  with check (
    author_id = auth.uid()
    and reason = 'member_edit'
    and status = 'pending'
    and public.core_proposal_access(entity_type, entity_id, false)
  );

commit;
