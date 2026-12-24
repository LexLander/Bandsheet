-- 030_song_core_media_storage.sql
-- Файли пісень у Supabase Storage: приватне сховище song-media і права на нього.
--
-- Шлях файлу: <id пісні>/<випадковий uuid>.<розширення>. Права визначає пісня зі шляху:
--   завантажити й видалити може той, хто може її правити (лідер, заступник, власник);
--   відкрити — той, хто бачить запис про файл у media_items.
-- Мультитреки сюди не завантажуються (обмеження media_items_multitrack_is_link з 025).
-- Наявні файли й таблиці не змінюються.

begin;

-- 50 МБ — найбільший розмір файлу на безкоштовному тарифі Supabase.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'song-media', 'song-media', false, 52428800,
  array[
    'audio/mpeg', 'audio/mp4', 'audio/wav', 'audio/midi',
    'video/mp4', 'application/pdf', 'image/png', 'image/jpeg'
  ]
)
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- Запис не може посилатися на файл чужої пісні: інакше він відкривав би до нього доступ.
alter table public.media_items add constraint media_items_upload_in_song_folder check (
  source->>'type' <> 'upload'
  or source->>'storageKey' ~ ('^' || song_id::text || '/[0-9a-f-]{36}\.[a-z0-9]{2,4}$')
);

-- Посилання відкривають у браузері, тому лише http(s). Для мультитреків це може бути і шлях до теки.
alter table public.media_items add constraint media_items_link_is_web check (
  source->>'type' <> 'link'
  or kind = 'multitrack'
  or source->>'url' ~* '^https?://'
);

-- id пісні зі шляху файлу; null, якщо шлях не такий.
create or replace function public.core_media_song(p_name text)
returns uuid
language sql
immutable
set search_path = ''
as $$
  select case
    when p_name ~ '^[0-9a-f]{8}-([0-9a-f]{4}-){3}[0-9a-f]{12}/[0-9a-f-]{36}\.[a-z0-9]{2,4}$'
      then split_part(p_name, '/', 1)::uuid
  end;
$$;

revoke execute on function public.core_media_song(text) from public;
grant execute on function public.core_media_song(text) to anon, authenticated, service_role;

-- Підзапити до songs і media_items проходять через їхню RLS.
create policy song_media_select on storage.objects for select
  to anon, authenticated
  using (
    bucket_id = 'song-media'
    and exists (
      select 1 from public.media_items m
      where m.song_id = public.core_media_song(objects.name)
        and m.source->>'storageKey' = objects.name
        and m.deleted_at is null
    )
  );

-- Щойно завантажений файл ще не має запису, а після видалення запису файл треба знайти, щоб прибрати.
create policy song_media_select_editor on storage.objects for select
  to authenticated
  using (
    bucket_id = 'song-media'
    and exists (
      select 1 from public.songs s
      where s.id = public.core_media_song(objects.name)
        and public.core_can_write_song(s.owner_id, s.group_id, s.visibility)
    )
  );

create policy song_media_insert on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'song-media'
    and exists (
      select 1 from public.songs s
      where s.id = public.core_media_song(objects.name)
        and s.deleted_at is null
        and public.core_can_write_song(s.owner_id, s.group_id, s.visibility)
    )
  );

-- Файл, на який ще посилається запис, видалити не можна.
create policy song_media_delete on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'song-media'
    and exists (
      select 1 from public.songs s
      where s.id = public.core_media_song(objects.name)
        and public.core_can_write_song(s.owner_id, s.group_id, s.visibility)
    )
    and not exists (
      select 1 from public.media_items m
      where m.song_id = public.core_media_song(objects.name)
        and m.source->>'storageKey' = objects.name
        and m.deleted_at is null
    )
  );

commit;
