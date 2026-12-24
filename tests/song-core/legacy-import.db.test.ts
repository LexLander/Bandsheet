import type { PGlite } from '@electric-sql/pglite'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { planVersionBackfill } from '@/lib/song-core/chordpro/backfill'
import type { SongVersion } from '@/lib/song-core/model'
import { createTestDb, groupA, users } from './db'

type Report = {
  added: Record<string, number>
  legacy: Record<string, number>
  imported: Record<string, number>
  songs_without_owner: number
  songs_missing_required: number
  language_defaulted: { title: string }[]
  setlist_items_skipped: { id: string }[]
}

describe('legacy import', () => {
  let db: PGlite

  const runImport = async () =>
    (await db.query<{ r: Report }>('select import_legacy_songs() as r')).rows[0].r
  const count = async (sql: string) =>
    (await db.query<{ n: number }>(`select count(*)::int as n from ${sql}`)).rows[0].n
  const legacySnapshot = async () =>
    (
      await db.query(`select
        (select jsonb_agg(t order by t.id) from songs_public t) as a,
        (select jsonb_agg(t order by t.id) from songs_private t) as b,
        (select jsonb_agg(t order by t.id) from setlists t) as c,
        (select jsonb_agg(t order by t.id) from setlist_items t) as d`)
    ).rows[0]

  beforeAll(async () => {
    db = await createTestDb({ legacyData: true })
  }, 60_000)
  afterAll(() => db?.close())

  it('creates one song with exactly one original version per old song', async () => {
    expect(await count('songs')).toBe(
      (await count('songs_public')) + (await count('songs_private'))
    )
    expect(
      await count(`(select s.id from songs s
        left join song_versions v on v.song_id = s.id and v.kind = 'original'
        group by s.id having count(v.id) <> 1) bad`)
    ).toBe(0)
  })

  it('maps fields and guesses the language', async () => {
    const { rows } = await db.query(
      `select s.legacy_id, s.title, s.authors, s.tags, s.original_key, s.tempo_bpm, s.group_id,
              s.owner_id, s.status, s.visibility, v.language, v.chordpro, v.sections
       from songs s join song_versions v on v.song_id = s.id order by s.legacy_id`
    )
    expect(rows).toHaveLength(6)
    expect(rows).toContainEqual({
      legacy_id: 'public:10000000-0000-0000-0000-000000000001',
      title: 'Перша',
      authors: ['Автор'],
      tags: ['worship'],
      original_key: 'D',
      tempo_bpm: 72,
      group_id: null,
      owner_id: users.outsider,
      status: 'published',
      visibility: 'public',
      language: 'uk',
      chordpro: '[D]Її слова',
      sections: [],
    })
    expect(rows).toContainEqual(
      expect.objectContaining({
        legacy_id: 'private:10000000-0000-0000-0000-000000000001',
        title: 'Пісня групи A',
        group_id: groupA,
        owner_id: users.leaderA,
        visibility: 'team',
      })
    )
    expect(rows).toContainEqual(expect.objectContaining({ title: 'Вторая', language: 'ru' }))
    expect(rows).toContainEqual(expect.objectContaining({ title: 'Holy', language: 'en' }))
    expect(rows).toContainEqual(
      expect.objectContaining({ title: 'Кадош', language: 'uk', chordpro: '' })
    )
  })

  it('moves setlists and points items at the right version', async () => {
    const { rows: setlists } = await db.query(
      'select group_id, title, status, leader_id from core_setlists'
    )
    expect(setlists).toEqual([
      { group_id: groupA, title: 'Служіння', status: 'ready', leader_id: users.leaderA },
    ])
    const { rows: items } = await db.query(
      `select s.title, i.key_override, i.note from core_setlist_items i
       join song_versions v on v.id = i.version_id join songs s on s.id = v.song_id
       order by i.position`
    )
    expect(items).toEqual([
      { title: 'Перша', key_override: 'E', note: 'тихо' },
      { title: 'Пісня групи A', key_override: null, note: null },
    ])
  })

  it('adds nothing on a repeated run, reports leftovers and leaves old tables alone', async () => {
    const before = await legacySnapshot()
    const report = await runImport()

    expect(report.added).toEqual({ songs: 0, setlists: 0, setlist_items: 0 })
    expect(report.legacy).toEqual({
      songs_public: 4,
      songs_private: 2,
      setlists: 1,
      setlist_items: 3,
    })
    expect(report.imported).toEqual({ songs: 6, setlists: 1, setlist_items: 2 })
    expect(report.songs_without_owner).toBe(3)
    expect(report.songs_missing_required).toBe(3)
    expect(report.language_defaulted.map((song) => song.title)).toEqual(['Кадош'])
    expect(report.setlist_items_skipped.map((item) => item.id)).toEqual([
      '50000000-0000-0000-0000-000000000003',
    ])
    expect(await legacySnapshot()).toEqual(before)
  })

  it('fills sections of imported songs once', async () => {
    const plan = async () => {
      const { rows } = await db.query<SongVersion>('select * from song_versions order by id')
      return rows.map((row) => ({ id: row.id, ...planVersionBackfill(row) }))
    }
    // Версія без тексту вже відповідає своїм порожнім секціям.
    const updates = (await plan()).filter((item) => item.update)
    expect(updates).toHaveLength(5)
    for (const { id, update } of updates) {
      await db.query('update song_versions set sections = $1, arrangement = $2 where id = $3', [
        JSON.stringify(update!.sections),
        update!.arrangement,
        id,
      ])
    }
    expect((await plan()).filter((item) => item.update)).toEqual([])
  })

  it('picks up only songs added later and keeps edits of imported ones', async () => {
    await db.query(`update songs set title = 'Виправлена' where title = 'Перша'`)
    await db.query(`insert into songs_public (title) values ('Нова')`)

    expect((await runImport()).added.songs).toBe(1)
    expect(await count('songs')).toBe(7)
    expect(await count(`songs where title = 'Виправлена'`)).toBe(1)
  })
})
