import { randomUUID } from 'node:crypto'
import type { PGlite } from '@electric-sql/pglite'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { FILE_TYPES, MAX_FILE_SIZE, storageKeyFor } from '@/lib/song-core/media'
import { createTestDb, groupA, queryAs, users } from './db'

describe('media storage', () => {
  let db: PGlite
  let songA: string
  let publicSong: string

  const upload = (user: string | null, name: string) =>
    queryAs(db, user, `insert into storage.objects (bucket_id, name) values ('song-media', $1)`, [
      name,
    ])
  const sees = async (user: string | null, name: string) =>
    (await queryAs(db, user, 'select 1 from storage.objects where name = $1', [name])).rows
      .length === 1
  const remove = async (user: string, name: string) =>
    (await queryAs(db, user, 'delete from storage.objects where name = $1 returning 1', [name]))
      .rows.length === 1
  const addRow = (user: string, songId: string, source: object, kind = 'audio') =>
    queryAs<{ id: string }>(
      db,
      user,
      `insert into media_items (id, song_id, kind, title, source, uploaded_by)
       values ($1, $2, $3, 'Файл', $4, $5) returning id`,
      [randomUUID(), songId, kind, JSON.stringify(source), user]
    )
  const uploaded = (storageKey: string) => ({ type: 'upload', storageKey, sizeBytes: 1 })

  beforeAll(async () => {
    db = await createTestDb({ legacyData: true })
    const one = async (sql: string) => (await db.query<{ id: string }>(sql)).rows[0].id
    songA = await one(`select id from songs where title = 'Пісня групи A'`)
    publicSong = await one(
      `insert into songs (title, owner_id, group_id, visibility, status, original_key, tempo_bpm,
                          time_signature)
       values ('Спільна', '${users.leaderA}', '${groupA}', 'public', 'published', 'D', 70, '4/4')
       returning id`
    )
  }, 60_000)
  afterAll(() => db?.close())

  it('keeps the bucket private with the same limits as the client', async () => {
    const { rows } = await db.query(`select * from storage.buckets where id = 'song-media'`)
    expect(rows[0]).toMatchObject({ public: false, file_size_limit: MAX_FILE_SIZE })
    const types = (rows[0] as { allowed_mime_types: string[] }).allowed_mime_types
    expect(new Set(types)).toEqual(new Set(Object.values(FILE_TYPES)))
  })

  it('lets only editors upload, and only into the folder of a song', async () => {
    await upload(users.leaderA, storageKeyFor(songA, 'mp3'))
    await upload(users.deputyA, storageKeyFor(songA, 'pdf'))
    for (const user of [users.memberA, users.leaderB, users.outsider, null]) {
      await expect(upload(user, storageKeyFor(songA, 'mp3'))).rejects.toThrow(/row-level security/)
    }
    for (const name of ['a.mp3', `${songA}/a.mp3`, `${songA}/../${randomUUID()}.mp3`]) {
      await expect(upload(users.leaderA, name)).rejects.toThrow(/row-level security/)
    }
  })

  it('opens a file to the group once it is attached to the song', async () => {
    const key = storageKeyFor(songA, 'mp3')
    await upload(users.leaderA, key)
    expect(await sees(users.leaderA, key)).toBe(true)
    expect(await sees(users.memberA, key)).toBe(false)
    await addRow(users.leaderA, songA, uploaded(key))
    expect(await sees(users.memberA, key)).toBe(true)
    expect(await sees(users.leaderB, key)).toBe(false)
    expect(await sees(null, key)).toBe(false)
  })

  it('shows files of a published public song to everyone', async () => {
    const key = storageKeyFor(publicSong, 'pdf')
    await upload(users.leaderA, key)
    await addRow(users.leaderA, publicSong, uploaded(key), 'sheet')
    expect(await sees(null, key)).toBe(true)
    expect(await sees(users.leaderB, key)).toBe(true)
  })

  it('does not let a row point to a file of another song', async () => {
    const key = storageKeyFor(songA, 'mp3')
    const own = await queryAs<{ id: string }>(
      db,
      users.outsider,
      `insert into songs (id, title, owner_id) values ($1, 'Моя', $2) returning id`,
      [randomUUID(), users.outsider]
    )
    await expect(addRow(users.outsider, own.rows[0].id, uploaded(key))).rejects.toThrow(
      /media_items_upload_in_song_folder/
    )
  })

  it('removes a file only after its row is removed', async () => {
    const key = storageKeyFor(songA, 'mp3')
    await upload(users.leaderA, key)
    const { rows } = await addRow(users.leaderA, songA, uploaded(key))
    expect(await remove(users.leaderA, key)).toBe(false)
    await queryAs(db, users.leaderA, 'update media_items set deleted_at = now() where id = $1', [
      rows[0].id,
    ])
    expect(await sees(users.memberA, key)).toBe(false)
    expect(await remove(users.memberA, key)).toBe(false)
    expect(await remove(users.leaderA, key)).toBe(true)
  })

  it('accepts only web links, except folders of multitracks', async () => {
    const link = (url: string) => ({ type: 'link', url })
    await expect(addRow(users.leaderA, songA, link('javascript:alert(1)'))).rejects.toThrow(
      /media_items_link_is_web/
    )
    await addRow(users.leaderA, songA, link('https://youtu.be/x'), 'reference')
    await addRow(users.leaderA, songA, link('D:\\Multitracks\\Song'), 'multitrack')
  })
})
