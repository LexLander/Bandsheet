-- 027_song_core_legacy_import.sql
-- Перенесення старих пісень і сетлистів у ядро. Старі таблиці лише читаються.
--
-- Міграція запускає перенесення один раз. Повторно (підхопить тільки нове, без дублів):
--   select jsonb_pretty(public.import_legacy_songs());
-- Уже перенесені записи повторний запуск не оновлює.

begin;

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
      'published', l.visibility, l.legacy_id, l.created_at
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

revoke execute on function public.import_legacy_songs() from public, anon, authenticated;
grant execute on function public.import_legacy_songs() to service_role;

select jsonb_pretty(public.import_legacy_songs()) as legacy_import_report;

commit;
