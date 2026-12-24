-- 028_song_core_sync.sql
-- Синхронізація ядра пісень: sync_push, sync_pull, resolve_proposal, Realtime.
-- Тим самим шляхом користуються і веб, і нативні клієнти.
--
-- Операція (елемент масиву sync_push):
--   { "op_id": uuid, "entity": "song" | "song_version" | "media_item" | "setlist" | "setlist_item",
--     "entity_id": uuid, "base_rev": 0 для нового запису, інакше rev, який бачив клієнт,
--     "fields": { поле: { "base": попереднє значення, "value": нове } } }
-- Видалення — це правка поля deleted_at.
--
-- Правило злиття живе в одній чистій функції core_merge_operation.

begin;

-- ============================================================
-- Таблиці та колонки
-- ============================================================

-- Оброблені операції: повторна відправка повертає той самий результат.
create table public.core_sync_ops (
  user_id uuid not null references public.profiles(id) on delete cascade,
  op_id uuid not null,
  result jsonb not null,
  created_at timestamptz not null default now(),
  primary key (user_id, op_id)
);

-- Лічильник втрати доступу. Рядок, який користувач перестав бачити, не приходить у sync_pull,
-- тому клієнт має дізнатися про це інакше: змінюється scope, і він звіряє все заново.
-- audience = groups.id або нульовий uuid для публічної бібліотеки.
create table public.core_audience_epochs (
  audience uuid primary key,
  epoch bigint not null default 1
);

alter table public.core_sync_ops enable row level security;
alter table public.core_audience_epochs enable row level security;
revoke all on public.core_sync_ops, public.core_audience_epochs from public, anon, authenticated;
grant all on public.core_sync_ops, public.core_audience_epochs to service_role;

-- Пропозиція нового запису посилається на id, якого в базі ще немає,
-- тому групу, чий лідер її розглядає, треба зберігати окремо.
alter table public.edit_proposals
  add column group_id uuid references public.groups(id) on delete cascade;
create index edit_proposals_group_id_idx on public.edit_proposals (group_id);

drop policy edit_proposals_select on public.edit_proposals;
create policy edit_proposals_select on public.edit_proposals for select
  to authenticated
  using (
    author_id = auth.uid()
    or public.core_proposal_access(entity_type, entity_id, true)
    or public.is_group_editor(group_id)
  );

-- ============================================================
-- Службові тригери
-- ============================================================

-- Відмінність від 025: запис без змін оновлює лише server_seq, а rev не чіпає.
-- Так рядок можна повторно віддати клієнтам, яким він щойно став видимим.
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
    if to_jsonb(new) - 'server_seq' = to_jsonb(old) - 'server_seq' then
      new.server_seq := nextval('public.core_server_seq');
      return new;
    end if;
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

create or replace function public.core_bump_audience(p_audience uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.core_audience_epochs (audience) values (p_audience)
  on conflict (audience) do update set epoch = public.core_audience_epochs.epoch + 1;
$$;

create or replace function public.core_song_audience_changed()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_was_public boolean := old.status = 'published' and old.visibility = 'public' and old.deleted_at is null;
  v_is_public boolean := new.status = 'published' and new.visibility = 'public' and new.deleted_at is null;
begin
  if v_was_public and not v_is_public then
    perform public.core_bump_audience('00000000-0000-0000-0000-000000000000');
  end if;
  if old.group_id is not null and old.visibility <> 'private'
    and (new.group_id is distinct from old.group_id or new.visibility = 'private')
  then
    perform public.core_bump_audience(old.group_id);
  end if;

  -- Ті, хто щойно отримав доступ до пісні, мають отримати і її версії та медіа.
  update public.song_versions set server_seq = 0 where song_id = new.id;
  update public.media_items set server_seq = 0 where song_id = new.id;
  return null;
end;
$$;

create trigger core_song_audience_changed
  after update on public.songs
  for each row
  when (
    old.status is distinct from new.status
    or old.visibility is distinct from new.visibility
    or old.group_id is distinct from new.group_id
    or old.owner_id is distinct from new.owner_id
    or old.deleted_at is distinct from new.deleted_at
  )
  execute function public.core_song_audience_changed();

-- Видалену версію чи медіа публічної пісні сторонні читачі більше не бачать.
create or replace function public.core_song_child_deleted()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (
    select 1 from public.songs s
    where s.id = new.song_id and s.status = 'published' and s.visibility = 'public'
  ) then
    perform public.core_bump_audience('00000000-0000-0000-0000-000000000000');
  end if;
  return null;
end;
$$;

create trigger core_song_child_deleted
  after update on public.song_versions
  for each row when (old.deleted_at is null and new.deleted_at is not null)
  execute function public.core_song_child_deleted();
create trigger core_song_child_deleted
  after update on public.media_items
  for each row when (old.deleted_at is null and new.deleted_at is not null)
  execute function public.core_song_child_deleted();

-- ============================================================
-- Правило злиття (чиста функція, без звернень до таблиць)
-- ============================================================

-- p_current     рядок на сервері
-- p_can_write   автор операції — лідер або власник
-- p_foreign     після версії, яку бачив клієнт, рядок змінював хтось іще
-- p_fields      { поле: { base, value } }
-- Результат:    { apply: { поле: значення }, propose: { поле: { base, value } }, reason }
create or replace function public.core_merge_operation(
  p_current jsonb,
  p_can_write boolean,
  p_foreign boolean,
  p_fields jsonb
)
returns jsonb
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_apply jsonb := '{}';
  v_propose jsonb := '{}';
  v_deleted boolean := coalesce(p_current->'deleted_at', 'null') <> 'null';
  v_field text;
  v_change jsonb;
  v_server jsonb;
begin
  for v_field, v_change in select key, value from jsonb_each(p_fields) loop
    v_server := coalesce(p_current->v_field, 'null');
    if v_server = v_change->'value'
      or (v_field = 'deleted_at' and v_deleted and v_change->'value' <> 'null')
    then
      continue; -- на сервері вже так
    elsif p_can_write
      and v_server = v_change->'base'
      and (not v_deleted or p_fields ? 'deleted_at')
    then
      v_apply := v_apply || jsonb_build_object(v_field, v_change->'value');
    else
      v_propose := v_propose || jsonb_build_object(v_field, v_change);
    end if;
  end loop;

  -- Правили видалений запис: «відновити й застосувати».
  if v_deleted and not p_fields ? 'deleted_at' and v_propose <> '{}' then
    v_propose := v_propose || jsonb_build_object(
      'deleted_at', jsonb_build_object('base', p_current->'deleted_at', 'value', null));
  end if;

  -- Видалили запис, який тим часом правили: правка вже в рядку, лишається запропонувати відновлення.
  if p_foreign and coalesce(v_apply->'deleted_at', 'null') <> 'null' then
    v_propose := v_propose || jsonb_build_object(
      'deleted_at', jsonb_build_object('base', v_apply->'deleted_at', 'value', null));
  end if;

  return jsonb_build_object(
    'apply', v_apply,
    'propose', v_propose,
    'reason', case when p_can_write then 'offline_conflict' else 'member_edit' end);
end;
$$;

-- ============================================================
-- Внутрішні функції
-- ============================================================

create or replace function public.core_entity_table(p_entity text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case p_entity
    when 'song' then 'songs'
    when 'song_version' then 'song_versions'
    when 'media_item' then 'media_items'
    when 'setlist' then 'core_setlists'
    when 'setlist_item' then 'core_setlist_items'
  end;
$$;

-- Перевіряє форму полів і приводить значення до типів колонок, щоб
-- '2026-01-01T00:00:00.000Z' і '2026-01-01T00:00:00+00:00' порівнювалися як рівні.
create or replace function public.core_normalize_fields(p_table text, p_fields jsonb)
returns jsonb
language plpgsql
stable
set search_path = ''
as $$
declare
  v_bases jsonb;
  v_values jsonb;
  v_result jsonb;
  v_bad text;
begin
  if p_fields is null or jsonb_typeof(p_fields) <> 'object' or p_fields = '{}' then
    raise exception 'fields must be a non-empty object' using errcode = '22023';
  end if;

  select f.key into v_bad
  from jsonb_each(p_fields) f
  where jsonb_typeof(f.value) <> 'object'
    or not f.value ? 'value'
    or not exists (
      select 1 from pg_catalog.pg_attribute a
      where a.attrelid = ('public.' || p_table)::regclass
        and a.attname = f.key and a.attnum > 0 and not a.attisdropped)
  limit 1;
  if v_bad is not null then
    raise exception 'invalid field: %', v_bad using errcode = '22023';
  end if;

  select jsonb_object_agg(key, coalesce(value->'base', 'null')), jsonb_object_agg(key, value->'value')
  into v_bases, v_values
  from jsonb_each(p_fields);

  execute format(
    'select to_jsonb(jsonb_populate_record(null::public.%1$I, $1)),
            to_jsonb(jsonb_populate_record(null::public.%1$I, $2))', p_table)
  into v_bases, v_values using v_bases, v_values;

  select jsonb_object_agg(key, jsonb_build_object('base', v_bases->key, 'value', v_values->key))
  into v_result
  from jsonb_object_keys(p_fields) key;
  return v_result;
end;
$$;

-- Дозволені для запису колонки визначені один раз: привілеями authenticated у міграції 026.
create or replace function public.core_check_columns(p_table text, p_values jsonb, p_privilege text)
returns void
language plpgsql
stable
set search_path = ''
as $$
declare
  v_bad text;
begin
  select key into v_bad
  from jsonb_object_keys(p_values) key
  where not has_column_privilege('authenticated', 'public.' || p_table, key, p_privilege)
  limit 1;
  if v_bad is not null then
    raise exception 'field % is read-only', v_bad using errcode = '42501';
  end if;
end;
$$;

create or replace function public.core_get_row(p_table text, p_id uuid)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  v_row jsonb;
begin
  execute format('select to_jsonb(t) from public.%I t where t.id = $1', p_table) into v_row using p_id;
  return v_row;
end;
$$;

create or replace function public.core_update_row(p_table text, p_id uuid, p_values jsonb)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  v_columns text;
  v_row jsonb;
begin
  perform public.core_check_columns(p_table, p_values, 'UPDATE');
  select string_agg(quote_ident(key), ', ') into v_columns from jsonb_object_keys(p_values) key;
  execute format(
    'update public.%1$I t
     set (%2$s) = (select %2$s from jsonb_populate_record(null::public.%1$I, $1))
     where t.id = $2 returning to_jsonb(t)', p_table, v_columns)
  into v_row using p_values, p_id;
  return v_row;
end;
$$;

-- Автор нового запису завжди той, хто його створив, хоч би що надіслав клієнт.
create or replace function public.core_insert_row(
  p_table text, p_id uuid, p_values jsonb, p_author uuid
)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  v_values jsonb := p_values || jsonb_build_object('id', p_id);
  v_columns text;
  v_row jsonb;
begin
  if p_table = 'songs' then
    v_values := v_values || jsonb_build_object('owner_id', p_author);
  elsif p_table = 'media_items' then
    v_values := v_values || jsonb_build_object('uploaded_by', p_author);
  end if;
  perform public.core_check_columns(p_table, v_values, 'INSERT');
  select string_agg(quote_ident(key), ', ') into v_columns from jsonb_object_keys(v_values) key;
  execute format(
    'insert into public.%1$I as t (%2$s)
     select %2$s from jsonb_populate_record(null::public.%1$I, $1) returning to_jsonb(t)',
    p_table, v_columns)
  into v_row using v_values;
  return v_row;
end;
$$;

-- Що поточний користувач може зробити із записом: 'write', 'propose' або null.
-- group_id — група, чий лідер розглядає пропозицію.
create or replace function public.core_entity_access(
  p_entity text,
  p_row jsonb,
  p_create boolean,
  out access text,
  out group_id uuid
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_song public.songs;
  v_parent_type text;
  v_parent_id uuid;
begin
  if p_entity in ('song', 'song_version', 'media_item') then
    if p_entity = 'song' then
      v_song := jsonb_populate_record(null::public.songs, p_row);
      v_song.visibility := coalesce(v_song.visibility, 'private');
    else
      v_parent_type := 'song';
      v_parent_id := (p_row->>'song_id')::uuid;
      select s.* into v_song from public.songs s where s.id = v_parent_id;
    end if;

    if v_song.id is not null then
      group_id := case when v_song.visibility <> 'private' then v_song.group_id end;
      access := case
        when p_entity = 'song' and p_create then
          case
            when v_song.group_id is null or public.is_group_editor(v_song.group_id) then 'write'
            when group_id is not null and public.is_group_member(group_id) then 'propose'
          end
        when public.core_can_write_song(v_song.owner_id, v_song.group_id, v_song.visibility)
          then 'write'
        when group_id is not null and public.is_group_member(group_id) then 'propose'
      end;
      return;
    end if;
  else
    if p_entity = 'setlist' then
      group_id := (p_row->>'group_id')::uuid;
    else
      v_parent_type := 'setlist';
      v_parent_id := (p_row->>'setlist_id')::uuid;
      select l.group_id into group_id from public.core_setlists l where l.id = v_parent_id;
    end if;

    if group_id is not null then
      access := case
        when public.is_group_editor(group_id) then 'write'
        when public.is_group_member(group_id) then 'propose'
      end;
      return;
    end if;
  end if;

  -- Батьківський запис сам ще чекає на рішення лідера.
  if p_create and v_parent_id is not null then
    select 'propose', p.group_id into access, group_id
    from public.edit_proposals p
    where p.entity_type = v_parent_type and p.entity_id = v_parent_id
      and p.base_rev = 0 and p.status = 'pending' and p.author_id = auth.uid()
      and public.is_group_member(p.group_id)
    limit 1;
  end if;
end;
$$;

create or replace function public.core_apply_operation(p_op jsonb)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  v_entity text := p_op->>'entity';
  v_id uuid := (p_op->>'entity_id')::uuid;
  v_base_rev integer := (p_op->>'base_rev')::integer;
  v_table text := public.core_entity_table(p_op->>'entity');
  v_fields jsonb;
  v_values jsonb;
  v_current jsonb;
  v_access record;
  v_merge jsonb;
  v_proposal uuid;
  v_updated jsonb;
begin
  if v_table is null or v_id is null or v_base_rev is null then
    raise exception 'invalid operation' using errcode = '22023';
  end if;
  v_fields := public.core_normalize_fields(v_table, p_op->'fields');
  v_current := public.core_get_row(v_table, v_id);

  if v_current is null then
    if v_base_rev <> 0 then
      raise exception 'record not found' using errcode = 'P0002';
    end if;
    select jsonb_object_agg(key, value->'value') into v_values from jsonb_each(v_fields);

    -- Подальша правка запису, який сам ще є пропозицією цього ж автора.
    update public.edit_proposals p set patch = p.patch || v_fields
    where p.entity_type = v_entity and p.entity_id = v_id and p.base_rev = 0
      and p.status = 'pending' and p.author_id = auth.uid()
    returning p.id into v_proposal;
    if v_proposal is not null then
      return jsonb_build_object('status', 'proposed', 'proposal_id', v_proposal);
    end if;

    select * into v_access
    from public.core_entity_access(v_entity, v_values || jsonb_build_object('id', v_id), true);
    if v_access.access is null then
      raise exception 'forbidden' using errcode = '42501';
    elsif v_access.access = 'write' then
      perform public.core_insert_row(v_table, v_id, v_values, auth.uid());
      return jsonb_build_object('status', 'applied');
    end if;
    perform public.core_check_columns(v_table, v_values, 'INSERT');
    insert into public.edit_proposals
      (entity_type, entity_id, base_rev, patch, reason, author_id, group_id)
    values (v_entity, v_id, 0, v_fields, 'member_edit', auth.uid(), v_access.group_id)
    returning id into v_proposal;
    return jsonb_build_object('status', 'proposed', 'proposal_id', v_proposal);
  end if;

  select * into v_access from public.core_entity_access(v_entity, v_current, false);
  if v_access.access is null then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  v_merge := public.core_merge_operation(
    v_current,
    v_access.access = 'write',
    v_base_rev < (v_current->>'rev')::integer,
    v_fields);

  if v_merge->'apply' <> '{}' then
    v_updated := public.core_update_row(v_table, v_id, v_merge->'apply');
    if v_entity = 'song' and not public.core_can_write_song(
      (v_updated->>'owner_id')::uuid, (v_updated->>'group_id')::uuid, v_updated->>'visibility')
    then
      raise exception 'forbidden' using errcode = '42501';
    end if;
  end if;

  if v_merge->'propose' <> '{}' then
    perform public.core_check_columns(v_table, v_merge->'propose', 'UPDATE');
    insert into public.edit_proposals
      (entity_type, entity_id, base_rev, patch, reason, author_id, group_id)
    values (
      v_entity, v_id, v_base_rev, v_merge->'propose', v_merge->>'reason',
      -- Після видалення поверх чужої правки пропозиція належить автору тієї правки.
      case
        when coalesce(v_merge->'apply'->'deleted_at', 'null') <> 'null'
          and v_merge->'propose' ? 'deleted_at'
          then coalesce((v_current->>'updated_by')::uuid, auth.uid())
        else auth.uid()
      end,
      v_access.group_id)
    returning id into v_proposal;
  end if;

  return jsonb_strip_nulls(jsonb_build_object(
    'status', case
      when v_proposal is null then 'applied'
      when v_merge->'apply' = '{}' then 'proposed'
      else 'partial'
    end,
    'proposal_id', v_proposal));
end;
$$;

-- ============================================================
-- Публічні функції
-- ============================================================

-- Повертає масив результатів у порядку операцій:
--   { op_id, status: applied | partial | proposed | rejected, proposal_id?, error?, row? }
-- row — поточний рядок сервера, якщо користувач може його правити.
create or replace function public.sync_push(ops jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_op jsonb;
  v_op_id uuid;
  v_result jsonb;
  v_row jsonb;
  v_results jsonb := '[]';
begin
  if auth.uid() is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;
  if ops is null or jsonb_typeof(ops) <> 'array' then
    raise exception 'ops must be an array' using errcode = '22023';
  end if;

  -- Той самий замок, що й у core_lock_seq: операції виконуються по черзі.
  perform pg_catalog.pg_advisory_xact_lock(7205601, 1);

  for v_op in select value from jsonb_array_elements(ops) loop
    v_op_id := (v_op->>'op_id')::uuid;
    if v_op_id is null then
      raise exception 'op_id is required' using errcode = '22023';
    end if;

    select o.result into v_result from public.core_sync_ops o
    where o.user_id = auth.uid() and o.op_id = v_op_id;

    if not found then
      begin
        v_result := public.core_apply_operation(v_op);
      exception when others then
        -- Тимчасові збої сервера клієнт повторить; решта — помилка самої операції,
        -- і вона не має зупиняти чергу.
        if left(sqlstate, 2) in ('08', '40', '53', '54', '55', '57', '58', 'XX') then
          raise;
        end if;
        v_result := jsonb_build_object('status', 'rejected', 'error', sqlerrm);
      end;
      insert into public.core_sync_ops (user_id, op_id, result)
      values (auth.uid(), v_op_id, v_result);
    end if;

    if v_result->>'status' in ('applied', 'partial') then
      v_row := public.core_get_row(
        public.core_entity_table(v_op->>'entity'), (v_op->>'entity_id')::uuid);
      if v_row is not null
        and (public.core_entity_access(v_op->>'entity', v_row, false)).access is not null
      then
        v_result := v_result || jsonb_build_object('row', v_row);
      end if;
    end if;
    v_results := v_results || jsonb_build_array(v_result || jsonb_build_object('op_id', v_op_id));
  end loop;

  return v_results;
end;
$$;

-- Відбиток доступу користувача: групи, ролі й лічильники втрати доступу.
-- Якщо він змінився, клієнт починає з since_seq = 0 і прибирає те, чого більше не отримав.
create or replace function public.core_sync_scope()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select md5(
    coalesce((
      select string_agg(gm.group_id || ':' || gm.role, ',' order by gm.group_id)
      from public.group_members gm where gm.user_id = auth.uid()), '')
    || '|' ||
    coalesce((
      select string_agg(e.audience || ':' || e.epoch, ',' order by e.audience)
      from public.core_audience_epochs e
      where e.audience = '00000000-0000-0000-0000-000000000000'
        or public.is_group_member(e.audience)), ''));
$$;

-- Без security definer: які рядки видно, вирішує RLS.
-- { rows: [{ entity, row }], next_seq, has_more, scope }
create or replace function public.sync_pull(since_seq bigint, max_rows integer default 500)
returns jsonb
language sql
stable
set search_path = ''
as $$
  with lim as (select least(greatest(max_rows, 1), 1000) as n),
  found as (
    (select 'song' as entity, t.server_seq, to_jsonb(t) as data from public.songs t
      where t.server_seq > since_seq order by t.server_seq limit (select n + 1 from lim))
    union all
    (select 'song_version', t.server_seq, to_jsonb(t) from public.song_versions t
      where t.server_seq > since_seq order by t.server_seq limit (select n + 1 from lim))
    union all
    (select 'media_item', t.server_seq, to_jsonb(t) from public.media_items t
      where t.server_seq > since_seq order by t.server_seq limit (select n + 1 from lim))
    union all
    (select 'setlist', t.server_seq, to_jsonb(t) from public.core_setlists t
      where t.server_seq > since_seq order by t.server_seq limit (select n + 1 from lim))
    union all
    (select 'setlist_item', t.server_seq, to_jsonb(t) from public.core_setlist_items t
      where t.server_seq > since_seq order by t.server_seq limit (select n + 1 from lim))
    union all
    (select 'edit_proposal', t.server_seq, to_jsonb(t) from public.edit_proposals t
      where t.server_seq > since_seq order by t.server_seq limit (select n + 1 from lim))
  ),
  page as (select * from found order by server_seq limit (select n from lim))
  select jsonb_build_object(
    'rows', coalesce(
      (select jsonb_agg(jsonb_build_object('entity', entity, 'row', data) order by server_seq) from page),
      '[]'::jsonb),
    'next_seq', coalesce((select max(server_seq) from page), since_seq),
    'has_more', (select count(*) from found) > (select n from lim),
    'scope', public.core_sync_scope());
$$;

-- Лідер або власник приймає чи відхиляє пропозицію. Прийняття — звичайна правка: rev + 1.
create or replace function public.resolve_proposal(proposal_id uuid, accept boolean)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_proposal public.edit_proposals;
  v_table text;
  v_values jsonb;
  v_current jsonb;
  v_access record;
  v_row jsonb;
  v_status text := case when accept then 'accepted' else 'rejected' end;
begin
  perform pg_catalog.pg_advisory_xact_lock(7205601, 1);
  select * into v_proposal from public.edit_proposals p where p.id = proposal_id;

  if v_proposal.id is null or accept is null or not (
    public.core_proposal_access(v_proposal.entity_type, v_proposal.entity_id, true)
    or public.is_group_editor(v_proposal.group_id)
  ) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if v_proposal.status = v_status then
    return v_status; -- повторне натискання
  elsif v_proposal.status <> 'pending' then
    raise exception 'proposal is already %', v_proposal.status using errcode = '22023';
  end if;

  if accept then
    v_table := public.core_entity_table(v_proposal.entity_type);
    select jsonb_object_agg(key, value->'value') into v_values
    from jsonb_each(public.core_normalize_fields(v_table, v_proposal.patch));
    v_current := public.core_get_row(v_table, v_proposal.entity_id);

    if v_current is null then
      if v_proposal.base_rev <> 0 then
        raise exception 'record not found' using errcode = 'P0002';
      end if;
      select * into v_access from public.core_entity_access(
        v_proposal.entity_type, v_values || jsonb_build_object('id', v_proposal.entity_id), true);
      if v_access.access is distinct from 'write' then
        raise exception 'accept the parent record first' using errcode = '42501';
      end if;
      perform public.core_insert_row(
        v_table, v_proposal.entity_id, v_values, v_proposal.author_id);
    else
      select * into v_access
      from public.core_entity_access(v_proposal.entity_type, v_current, false);
      if v_access.access is distinct from 'write' then
        raise exception 'forbidden' using errcode = '42501';
      end if;
      if v_current->'deleted_at' <> 'null' and not v_values ? 'deleted_at' then
        raise exception 'record is deleted' using errcode = '22023';
      end if;
      v_row := public.core_update_row(v_table, v_proposal.entity_id, v_values);
      if v_proposal.entity_type = 'song' and not public.core_can_write_song(
        (v_row->>'owner_id')::uuid, (v_row->>'group_id')::uuid, v_row->>'visibility')
      then
        raise exception 'forbidden' using errcode = '42501';
      end if;
    end if;
  end if;

  update public.edit_proposals p
  set status = v_status, resolved_by = auth.uid(), resolved_at = now()
  where p.id = proposal_id;
  return v_status;
end;
$$;

-- ============================================================
-- Привілеї та Realtime
-- ============================================================

revoke execute on function
  public.core_bump_audience(uuid),
  public.core_song_audience_changed(),
  public.core_song_child_deleted(),
  public.core_merge_operation(jsonb, boolean, boolean, jsonb),
  public.core_entity_table(text),
  public.core_normalize_fields(text, jsonb),
  public.core_check_columns(text, jsonb, text),
  public.core_get_row(text, uuid),
  public.core_update_row(text, uuid, jsonb),
  public.core_insert_row(text, uuid, jsonb, uuid),
  public.core_entity_access(text, jsonb, boolean),
  public.core_apply_operation(jsonb),
  public.sync_push(jsonb),
  public.core_sync_scope(),
  public.sync_pull(bigint, integer),
  public.resolve_proposal(uuid, boolean)
from public, anon, authenticated;

grant execute on function
  public.sync_push(jsonb),
  public.core_sync_scope(),
  public.sync_pull(bigint, integer),
  public.resolve_proposal(uuid, boolean)
to authenticated;

alter publication supabase_realtime add table
  public.songs, public.song_versions, public.media_items,
  public.core_setlists, public.core_setlist_items, public.edit_proposals;

commit;
