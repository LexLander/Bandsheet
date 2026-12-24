-- 029_song_core_publish_check.sql
-- Опублікувати пісню можна лише з тональністю, темпом, розміром і текстом.
--
-- Подивитися заздалегідь, які пісні стануть чернетками (нічого не змінює):
--   select id, title, visibility, original_key, tempo_bpm, time_signature from public.songs
--   where status = 'published'
--     and (original_key is null or tempo_bpm is null or time_signature is null);
--
-- Міграція переводить їх у draft (нічого не видаляє) і наприкінці показує звіт.
-- Чернетку бачать лише власник і група, тому публічні пісні з цього списку зникнуть із загальної
-- бібліотеки ядра, доки поля не заповнять. Старі таблиці songs_public / songs_private не змінюються.

begin;

-- ============================================================
-- Наявні пісні та обмеження
-- ============================================================

create temporary table core_unpublished on commit drop as
select id, title, visibility, owner_id, original_key, tempo_bpm, time_signature
from public.songs
where status = 'published'
  and (original_key is null or tempo_bpm is null or time_signature is null);

update public.songs s set status = 'draft'
from core_unpublished u where u.id = s.id;

alter table public.songs add constraint songs_published_has_required check (
  status <> 'published'
  or (original_key is not null and tempo_bpm is not null and time_signature is not null)
);

-- ============================================================
-- Перевірка перед публікацією
-- ============================================================

-- Копія помилок validateForPublish з lib/song-core/validate.ts (попереджень тут немає).
-- p_song      рядок пісні після правки
-- p_full      false = лише тональність, темп і розмір
create or replace function public.core_publish_issues(p_song jsonb, p_full boolean)
returns jsonb
language sql
stable
set search_path = ''
as $$
  with required (n, code, value, pattern) as (
    values
      (1, 'missing_key', p_song->>'original_key', '^\s*[A-H][#♯b♭]?\s*(m|min|minor|maj|major)?\s*$'),
      (2, 'missing_tempo', p_song->>'tempo_bpm', '^([2-9]\d|[12]\d\d|300)$'),
      (3, 'missing_time_signature', p_song->>'time_signature', '^[1-9]\d?/(1|2|4|8|16|32)$')
  ),
  versions as (
    select v.id, v.created_at, v.sections, v.arrangement,
      -- Є рядок, який не порожній, не коментар # і не директива.
      exists (
        select 1 from regexp_split_to_table(v.chordpro, '\r\n|\r|\n') line
        where line !~ '^\s*$' and line !~ '^\s*#'
          and line !~ '^\s*\{\s*[A-Za-z_]+\s*:?.*\}\s*$'
      ) as has_body
    from public.song_versions v
    where p_full and v.song_id = (p_song->>'id')::uuid and v.deleted_at is null
  ),
  issues as (
    select r.n, null::timestamptz as at, r.code, null::uuid as version_id, nullif(r.value, '') as detail
    from required r
    where coalesce(r.value, '') = '' or r.value !~ r.pattern
    union all
    select 4, null, 'empty_body', null, null
    where p_full and not exists (select 1 from versions)
    union all
    select 5, v.created_at, 'empty_body', v.id, null from versions v where not v.has_body
    union all
    -- Порожні sections при наявному тексті = клієнт їх іще не порахував: перевіряти нічим.
    select distinct 6, v.created_at, 'arrangement_missing_section', v.id, label
    from versions v cross join unnest(v.arrangement) label
    where v.has_body and v.sections <> '[]'
      and not exists (
        select 1 from jsonb_array_elements(v.sections) s where s->>'label' = label)
  )
  select coalesce(jsonb_agg(
    jsonb_strip_nulls(jsonb_build_object(
      'code', code, 'severity', 'error', 'versionId', version_id, 'detail', detail))
    order by n, at, version_id, detail), '[]'::jsonb)
  from issues;
$$;

-- Помилки, через які пісня після правки p_values не може бути опублікованою; '[]', якщо все гаразд.
-- Повна перевірка — під час публікації. Правка вже опублікованої пісні перевіряється,
-- лише якщо чіпає обов'язкові поля.
create or replace function public.core_publish_check(p_current jsonb, p_values jsonb)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select case
    when coalesce(p_values->>'status', p_current->>'status', 'draft') <> 'published' then '[]'
    when p_current->>'status' = 'published'
      and not p_values ?| array['original_key', 'tempo_bpm', 'time_signature'] then '[]'
    else public.core_publish_issues(
      coalesce(p_current, '{}') || p_values,
      p_current->>'status' is distinct from 'published')
  end;
$$;

create or replace function public.core_issues_result(p_issues jsonb)
returns jsonb
language sql
immutable
set search_path = ''
as $$
  select case when p_issues = '[]' then '{}' else jsonb_build_object('issues', p_issues) end;
$$;

-- ============================================================
-- Функції запису з 028, доповнені перевіркою
-- ============================================================

-- Через ці дві функції проходять і sync_push, і resolve_proposal:
-- пісня, що не пройшла перевірку, зберігається чернеткою, а решта правки застосовується.
create or replace function public.core_update_row(p_table text, p_id uuid, p_values jsonb)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  v_columns text;
  v_row jsonb;
begin
  if p_table = 'songs'
    and public.core_publish_check(public.core_get_row(p_table, p_id), p_values) <> '[]'
  then
    p_values := p_values || '{"status": "draft"}';
  end if;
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
    if public.core_publish_check(null, v_values) <> '[]' then
      v_values := v_values || '{"status": "draft"}';
    end if;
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

-- Результат операції, після якої пісня стала чернеткою, містить issues: причини для користувача.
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
  v_issues jsonb := '[]';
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
      if v_entity = 'song' then
        v_issues := public.core_publish_check(null, v_values || jsonb_build_object('id', v_id));
      end if;
      perform public.core_insert_row(v_table, v_id, v_values, auth.uid());
      return jsonb_build_object('status', 'applied') || public.core_issues_result(v_issues);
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
    if v_entity = 'song' then
      v_issues := public.core_publish_check(v_current, v_merge->'apply');
    end if;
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
    'proposal_id', v_proposal)) || public.core_issues_result(v_issues);
end;
$$;

revoke execute on function
  public.core_publish_issues(jsonb, boolean),
  public.core_publish_check(jsonb, jsonb),
  public.core_issues_result(jsonb)
from public, anon, authenticated;

-- Повторне перенесення: неповні пісні одразу стають чернетками, решта як у 027.
create or replace function public.import_legacy_songs()
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  v_songs integer;
  v_setlists integer;
  v_items integer;
  v_report jsonb;
begin
  -- Два одночасні запуски виконуються по черзі.
  perform pg_catalog.pg_advisory_xact_lock(7205601, 1);

  with legacy as (
    select
      'public:' || p.id as legacy_id, null::uuid as group_id, p.created_by, p.title, p.artist,
      p.key, p.bpm, p.time_signature, p.genre, p.language, p.text_chords, p.created_at,
      'public' as visibility
    from public.songs_public p
    union all
    select
      'private:' || p.id, p.group_id, p.created_by, p.title, p.artist,
      p.key, p.bpm, p.time_signature, null, null, p.text_chords, p.created_at,
      'team'
    from public.songs_private p
  ), new_songs as (
    insert into public.songs (
      group_id, owner_id, title, authors, original_key, tempo_bpm, time_signature,
      tags, status, visibility, legacy_id, created_at
    )
    select
      l.group_id, l.created_by, l.title,
      array_remove(array[nullif(btrim(l.artist), '')], null),
      nullif(btrim(l.key), ''), l.bpm, nullif(btrim(l.time_signature), ''),
      array_remove(array[nullif(btrim(l.genre), '')], null),
      case
        when nullif(btrim(l.key), '') is not null and l.bpm is not null
          and nullif(btrim(l.time_signature), '') is not null
        then 'published' else 'draft'
      end,
      l.visibility, l.legacy_id, l.created_at
    from legacy l
    on conflict (legacy_id) do nothing
    returning id, legacy_id
  ), new_versions as (
    -- Версія створюється тільки разом з піснею, тому оригінал завжди рівно один.
    insert into public.song_versions (song_id, language, kind, key, chordpro, created_at)
    select
      n.id,
      case
        when lower(btrim(l.language)) in ('uk', 'ru', 'en') then lower(btrim(l.language))
        when l.title || ' ' || coalesce(l.text_chords, '') ~ '[іїєґІЇЄҐ]' then 'uk'
        when l.title || ' ' || coalesce(l.text_chords, '') ~ '[ыэъёЫЭЪЁ]' then 'ru'
        else 'uk'
      end,
      'original', nullif(btrim(l.key), ''), coalesce(l.text_chords, ''), l.created_at
    from new_songs n
    join legacy l using (legacy_id)
    returning 1
  )
  select count(*) into v_songs from new_versions;

  insert into public.core_setlists (
    group_id, title, starts_at, leader_id, status, legacy_id, created_at
  )
  select
    e.group_id, e.name, e.date, e.created_by,
    case e.status when 'active' then 'ready' when 'archived' then 'done' else 'draft' end,
    sl.id::text, e.created_at
  from public.setlists sl
  join public.events e on e.id = sl.event_id
  on conflict (legacy_id) do nothing;
  get diagnostics v_setlists = row_count;

  insert into public.core_setlist_items (
    setlist_id, version_id, position, key_override, note, legacy_id
  )
  select
    cs.id, v.id, i.position, nullif(btrim(i.transposed_key), ''), i.notes, i.id::text
  from public.setlist_items i
  join public.core_setlists cs on cs.legacy_id = i.setlist_id::text
  join public.songs s on s.legacy_id = i.song_source || ':' || i.song_id
  join lateral (
    select sv.id from public.song_versions sv
    where sv.song_id = s.id and sv.kind = 'original'
    order by sv.created_at, sv.id
    limit 1
  ) v on true
  on conflict (legacy_id) do nothing;
  get diagnostics v_items = row_count;

  select jsonb_build_object(
    'added', jsonb_build_object(
      'songs', v_songs, 'setlists', v_setlists, 'setlist_items', v_items),
    'legacy', jsonb_build_object(
      'songs_public', (select count(*) from public.songs_public),
      'songs_private', (select count(*) from public.songs_private),
      'setlists', (select count(*) from public.setlists),
      'setlist_items', (select count(*) from public.setlist_items)),
    'imported', jsonb_build_object(
      'songs', (select count(*) from public.songs where legacy_id is not null),
      'setlists', (select count(*) from public.core_setlists where legacy_id is not null),
      'setlist_items', (select count(*) from public.core_setlist_items where legacy_id is not null)),
    'songs_without_owner',
      (select count(*) from public.songs where legacy_id is not null and owner_id is null),
    'songs_missing_required',
      (select count(*) from public.songs
       where legacy_id is not null
         and (original_key is null or tempo_bpm is null or time_signature is null)),
    -- Мову не видно з літер і не вказано у старій таблиці: поставлено uk, треба перевірити.
    'language_defaulted', coalesce((
      select jsonb_agg(jsonb_build_object('id', s.id, 'title', s.title) order by s.title, s.id)
      from public.songs s
      join public.song_versions v on v.song_id = s.id and v.kind = 'original'
      left join public.songs_public p on s.legacy_id = 'public:' || p.id
      where s.legacy_id is not null
        and v.language = 'uk'
        and lower(btrim(coalesce(p.language, ''))) not in ('uk', 'ru', 'en')
        and s.title || ' ' || v.chordpro !~ '[іїєґІЇЄҐыэъёЫЭЪЁ]'
    ), '[]'::jsonb),
    -- Пункти старих сетлистів, пісні яких уже не існує (там не було зовнішнього ключа).
    'setlist_items_skipped', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', i.id, 'setlist_id', i.setlist_id, 'song', i.song_source || ':' || i.song_id)
        order by i.setlist_id, i.position)
      from public.setlist_items i
      where not exists (
        select 1 from public.core_setlist_items c where c.legacy_id = i.id::text)
    ), '[]'::jsonb)
  ) into v_report;

  return v_report;
end;
$$;

select jsonb_pretty(jsonb_build_object(
  'moved_to_draft', (select count(*) from core_unpublished),
  'public_without_owner',
    (select count(*) from core_unpublished where visibility = 'public' and owner_id is null),
  'songs', coalesce(
    (select jsonb_agg(to_jsonb(u) order by u.title, u.id) from core_unpublished u), '[]'::jsonb)
)) as unpublished_report;

commit;
