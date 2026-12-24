-- 025_song_core_schema.sql
-- Спільне ядро пісень: таблиці, службові колонки, курсор синхронізації.
--
-- Старі таблиці (songs_public, songs_private, setlists, setlist_items) не змінюються.
-- setlists / setlist_items уже зайняті старою моделлю, тому сетлисти ядра мають префікс core_.
-- «Команда» = groups, ролі беруться з group_members.

begin;

-- Одна глобальна послідовність для всіх таблиць ядра: курсор sync_pull(since_seq).
create sequence if not exists public.core_server_seq as bigint;

-- ============================================================
-- Таблиці
-- ============================================================

create table public.songs (
  id uuid primary key default gen_random_uuid(),
  group_id uuid references public.groups(id) on delete cascade,
  -- null лише для перенесених пісень без автора або після видалення профілю
  owner_id uuid references public.profiles(id) on delete set null,
  title text not null,
  authors text[] not null default '{}',
  original_key text,
  tempo_bpm integer,
  time_signature text,
  tags text[] not null default '{}',
  ccli text,
  status text not null default 'draft' check (status in ('draft', 'published', 'archived')),
  visibility text not null default 'private' check (visibility in ('private', 'team', 'public')),
  -- 'public:<uuid>' або 'private:<uuid>': id у songs_public / songs_private
  legacy_id text unique,
  rev integer not null default 1,
  server_seq bigint not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles(id) on delete set null,
  deleted_at timestamptz,
  constraint songs_team_has_group check (visibility <> 'team' or group_id is not null)
);

create table public.song_versions (
  id uuid primary key default gen_random_uuid(),
  song_id uuid not null references public.songs(id) on delete cascade,
  language text not null,
  kind text not null default 'original' check (kind in ('original', 'translation', 'arrangement')),
  label text,
  -- null = тональність пісні (у старих даних вона буває порожня)
  key text,
  capo integer,
  chordpro text not null default '',
  sections jsonb not null default '[]'::jsonb check (jsonb_typeof(sections) = 'array'),
  arrangement text[] not null default '{}',
  chord_overrides jsonb not null default '{}'::jsonb check (jsonb_typeof(chord_overrides) = 'object'),
  rev integer not null default 1,
  server_seq bigint not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles(id) on delete set null,
  deleted_at timestamptz
);

create table public.media_items (
  id uuid primary key default gen_random_uuid(),
  song_id uuid not null references public.songs(id) on delete cascade,
  version_id uuid references public.song_versions(id) on delete set null,
  kind text not null check (kind in ('reference', 'audio', 'video', 'multitrack', 'sheet', 'click')),
  title text not null,
  -- {type:'upload', storageKey, sizeBytes} | {type:'link', url}
  source jsonb not null,
  key text,
  tempo_bpm integer,
  stems text[],
  uploaded_by uuid references public.profiles(id) on delete set null,
  rev integer not null default 1,
  server_seq bigint not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles(id) on delete set null,
  deleted_at timestamptz,
  constraint media_items_source_shape check (
    coalesce(
      (source->>'type' = 'link' and jsonb_typeof(source->'url') = 'string')
      or (
        source->>'type' = 'upload'
        and jsonb_typeof(source->'storageKey') = 'string'
        and jsonb_typeof(source->'sizeBytes') = 'number'
      ),
      false
    )
  ),
  -- мультитреки зберігаються лише посиланням
  constraint media_items_multitrack_is_link check (kind <> 'multitrack' or source->>'type' = 'link')
);

create table public.core_setlists (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups(id) on delete cascade,
  title text not null,
  starts_at timestamptz,
  -- ведучий служіння, а не роль у групі: прав на запис не дає
  leader_id uuid references public.profiles(id) on delete set null,
  status text not null default 'draft' check (status in ('draft', 'ready', 'done')),
  legacy_id text unique, -- id у старій setlists
  rev integer not null default 1,
  server_seq bigint not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles(id) on delete set null,
  deleted_at timestamptz
);

create table public.core_setlist_items (
  id uuid primary key default gen_random_uuid(),
  setlist_id uuid not null references public.core_setlists(id) on delete cascade,
  version_id uuid not null references public.song_versions(id) on delete cascade,
  -- дробовий індекс без unique: перестановки з двох пристроїв мають зливатися
  position numeric not null,
  key_override text,
  arrangement_override text[],
  tempo_override integer,
  media_ids uuid[] not null default '{}',
  note text,
  segue boolean not null default false,
  legacy_id text unique, -- id у старій setlist_items
  rev integer not null default 1,
  server_seq bigint not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles(id) on delete set null,
  deleted_at timestamptz
);

create table public.edit_proposals (
  id uuid primary key default gen_random_uuid(),
  entity_type text not null
    check (entity_type in ('song', 'song_version', 'media_item', 'setlist', 'setlist_item')),
  entity_id uuid not null,
  base_rev integer not null,
  -- { поле: { base: старе значення, value: нове } }
  patch jsonb not null check (jsonb_typeof(patch) = 'object'),
  reason text not null check (reason in ('member_edit', 'offline_conflict')),
  author_id uuid references public.profiles(id) on delete set null,
  status text not null default 'pending' check (status in ('pending', 'accepted', 'rejected')),
  resolved_by uuid references public.profiles(id) on delete set null,
  resolved_at timestamptz,
  rev integer not null default 1,
  server_seq bigint not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles(id) on delete set null,
  deleted_at timestamptz
);

-- ============================================================
-- Індекси
-- ============================================================

create unique index songs_server_seq_idx on public.songs (server_seq);
create unique index song_versions_server_seq_idx on public.song_versions (server_seq);
create unique index media_items_server_seq_idx on public.media_items (server_seq);
create unique index core_setlists_server_seq_idx on public.core_setlists (server_seq);
create unique index core_setlist_items_server_seq_idx on public.core_setlist_items (server_seq);
create unique index edit_proposals_server_seq_idx on public.edit_proposals (server_seq);

create index songs_group_id_idx on public.songs (group_id);
create index songs_owner_id_idx on public.songs (owner_id);
create index song_versions_song_id_idx on public.song_versions (song_id);
create index media_items_song_id_idx on public.media_items (song_id);
create index media_items_version_id_idx on public.media_items (version_id);
create index core_setlists_group_id_idx on public.core_setlists (group_id);
create index core_setlist_items_setlist_id_idx on public.core_setlist_items (setlist_id, position);
create index core_setlist_items_version_id_idx on public.core_setlist_items (version_id);
create index edit_proposals_entity_idx on public.edit_proposals (entity_type, entity_id, status);
create index edit_proposals_author_id_idx on public.edit_proposals (author_id);

-- ============================================================
-- Службові колонки
-- ============================================================

-- Номери server_seq мають ставати видимими у порядку зростання. Без цього замка
-- транзакція з меншим номером може завершитися пізніше за транзакцію з більшим,
-- і клієнт, що вже зсунув курсор, пропустить її рядки назавжди.
-- Замок береться до блокування рядків (тригер рівня оператора), щоб не було взаємних блокувань.
create or replace function public.core_lock_seq()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  perform pg_catalog.pg_advisory_xact_lock(7205601, 1);
  return null;
end;
$$;

-- security definer: клієнтам не потрібні права на саму послідовність.
create or replace function public.core_touch_row()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    new.rev := 1;
    new.updated_by := coalesce(auth.uid(), new.updated_by);
  else
    new.id := old.id;
    new.created_at := old.created_at;
    new.rev := old.rev + 1;
    if new.updated_by is not distinct from old.updated_by then
      new.updated_by := coalesce(auth.uid(), new.updated_by);
    end if;
  end if;

  new.updated_at := now();
  new.server_seq := nextval('public.core_server_seq');
  return new;
end;
$$;

do $$
declare
  t text;
begin
  foreach t in array array[
    'songs', 'song_versions', 'media_items', 'core_setlists', 'core_setlist_items', 'edit_proposals'
  ] loop
    execute format(
      'create trigger core_lock_seq before insert or update on public.%I
         for each statement execute function public.core_lock_seq()', t);
    execute format(
      'create trigger core_touch_row before insert or update on public.%I
         for each row execute function public.core_touch_row()', t);
  end loop;
end
$$;

commit;
