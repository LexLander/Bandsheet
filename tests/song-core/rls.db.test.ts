import type { PGlite } from '@electric-sql/pglite'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createTestDb, groupA, groupB, queryAs, users } from './db'

describe('song core RLS', () => {
  let db: PGlite
  let songA: string
  let versionA: string
  let setlistA: string
  let itemA: string

  const as = <T = Record<string, unknown>>(user: string | null, sql: string, params?: unknown[]) =>
    queryAs<T>(db, user, sql, params)
  const titles = async (user: string | null) =>
    (await as<{ title: string }>(user, 'select title from songs order by title')).rows.map(
      (row) => row.title
    )
  const propose = (user: string, type = 'song', id = songA, extra = `'member_edit'`) =>
    as(
      user,
      `insert into edit_proposals (entity_type, entity_id, base_rev, patch, reason, author_id)
       values ($1, $2, 1, '{"original_key":{"base":"G","value":"A"}}', ${extra}, $3)
       returning id, status`,
      [type, id, user]
    )

  beforeAll(async () => {
    db = await createTestDb({ legacyData: true })
    const one = async (sql: string) => (await db.query<{ id: string }>(sql)).rows[0].id
    songA = await one(`select id from songs where title = 'Пісня групи A'`)
    versionA = await one(`select id from song_versions where song_id = '${songA}'`)
    setlistA = await one('select id from core_setlists')
    itemA = await one('select id from core_setlist_items order by position limit 1')
  }, 60_000)
  afterAll(() => db?.close())

  describe('reading', () => {
    // «Вторая» без тональності й темпу: міграція 029 зробила її чернеткою.
    const published = ['Holy', 'Кадош', 'Перша']

    it('shows published public songs to everyone, group songs only to the group', async () => {
      expect((await titles(null)).sort()).toEqual(published)
      expect((await titles(users.outsider)).sort()).toEqual(published)
      expect(await titles(users.memberA)).toContain('Пісня групи A')
      expect(await titles(users.memberA)).not.toContain('Пісня групи B')
      expect(await titles(users.leaderB)).not.toContain('Пісня групи A')
    })

    it('hides versions, setlists and items of another group', async () => {
      const visible = async (user: string) =>
        (
          await as<{ v: number; l: number; i: number }>(
            user,
            `select (select count(*)::int from song_versions where id = $1) as v,
                    (select count(*)::int from core_setlists) as l,
                    (select count(*)::int from core_setlist_items) as i`,
            [versionA]
          )
        ).rows[0]
      expect(await visible(users.memberA)).toEqual({ v: 1, l: 1, i: 2 })
      expect(await visible(users.leaderB)).toEqual({ v: 0, l: 0, i: 0 })
    })

    it('hides setlists and proposals from visitors who are not signed in', async () => {
      await expect(as(null, 'select * from core_setlists')).rejects.toThrow(/permission denied/)
      await expect(as(null, 'select * from edit_proposals')).rejects.toThrow(/permission denied/)
    })

    it('shows drafts and deleted public songs to the owner only', async () => {
      await as(
        users.outsider,
        `insert into songs
           (owner_id, title, visibility, status, deleted_at, original_key, tempo_bpm, time_signature)
         values ($1, 'Чернетка', 'public', 'draft', null, null, null, null),
                ($1, 'Видалена', 'public', 'published', now(), 'D', 72, '4/4')`,
        [users.outsider]
      )
      expect(await titles(users.outsider)).toEqual(expect.arrayContaining(['Чернетка', 'Видалена']))
      for (const other of [null, users.leaderA]) {
        expect(await titles(other)).not.toContain('Чернетка')
        expect(await titles(other)).not.toContain('Видалена')
      }
    })
  })

  describe('direct writes', () => {
    it('ignores every update by an ordinary member or another group', async () => {
      const statements: [string, string][] = [
        [`update songs set title = 'зламано' where id = $1`, songA],
        [`update song_versions set chordpro = 'зламано' where id = $1`, versionA],
        [`update core_setlists set title = 'зламано' where id = $1`, setlistA],
        [`update core_setlist_items set note = 'зламано' where id = $1`, itemA],
      ]
      for (const [sql, id] of statements) {
        expect((await as(users.memberA, sql, [id])).affectedRows).toBe(0)
        expect((await as(users.leaderB, sql, [id])).affectedRows).toBe(0)
      }
    })

    it('rejects inserts by an ordinary member into the group', async () => {
      const statements: [string, unknown[]][] = [
        [
          `insert into songs (owner_id, group_id, title, visibility) values ($1, $2, 'x', 'team')`,
          [users.memberA, groupA],
        ],
        [`insert into song_versions (song_id, language) values ($1, 'uk')`, [songA]],
        [`insert into core_setlists (group_id, title) values ($1, 'x')`, [groupA]],
        [
          `insert into core_setlist_items (setlist_id, version_id, position) values ($1, $2, 9)`,
          [setlistA, versionA],
        ],
      ]
      for (const [sql, params] of statements) {
        await expect(as(users.memberA, sql, params)).rejects.toThrow(/row-level security/)
      }
    })

    it('lets the leader and the deputy edit and records who did it', async () => {
      for (const [user, tempo] of [
        [users.leaderA, 80],
        [users.deputyA, 81],
      ] as const) {
        const { rows } = await as<{ updated_by: string }>(
          user,
          `update songs set tempo_bpm = $2 where id = $1 returning updated_by`,
          [songA, tempo]
        )
        expect(rows).toEqual([{ updated_by: user }])
      }
      const { rows } = await as(
        users.leaderA,
        `update song_versions set key = 'A' where id = $1 returning key`,
        [versionA]
      )
      expect(rows).toEqual([{ key: 'A' }])
    })

    it('lets anyone keep personal songs, but not slip them into a group', async () => {
      const { rows } = await as<{ id: string }>(
        users.memberA,
        `insert into songs (owner_id, title) values ($1, 'Моя') returning id`,
        [users.memberA]
      )
      expect(await titles(users.leaderA)).not.toContain('Моя')
      for (const group of [groupA, groupB]) {
        await expect(
          as(users.memberA, `update songs set group_id = $2, visibility = 'team' where id = $1`, [
            rows[0].id,
            group,
          ])
        ).rejects.toThrow(/only a group leader/)
      }
      await expect(
        as(users.memberA, `insert into songs (owner_id, title) values ($1, 'чужа')`, [
          users.leaderA,
        ])
      ).rejects.toThrow(/row-level security/)
    })

    it('takes away the owner rights to a group song when the owner leaves the group', async () => {
      await db.query(`update songs set owner_id = $1 where id = $2`, [users.outsider, songA])
      const { affectedRows } = await as(
        users.outsider,
        `update songs set title = 'x' where id = $1`,
        [songA]
      )
      expect(affectedRows).toBe(0)
      await db.query(`update songs set owner_id = $1 where id = $2`, [users.leaderA, songA])
    })

    it('does not let even the leader delete rows or write service columns', async () => {
      for (const sql of [
        `delete from songs where id = $1`,
        `update songs set rev = 100 where id = $1`,
        `update songs set legacy_id = 'x' where id = $1`,
        `update songs set owner_id = auth.uid() where id = $1`,
      ]) {
        await expect(as(users.leaderA, sql, [songA])).rejects.toThrow(/permission denied/)
      }
      await expect(as(users.leaderA, 'select import_legacy_songs()')).rejects.toThrow(
        /permission denied/
      )
    })
  })

  describe('edit proposals', () => {
    it('lets a member propose; the author and the leader see it, others do not', async () => {
      const { rows } = await propose(users.memberA)
      expect(rows).toEqual([expect.objectContaining({ status: 'pending' })])

      const seen = async (user: string) =>
        (await as(user, 'select id from edit_proposals')).rows.length
      expect(await seen(users.memberA)).toBe(1)
      expect(await seen(users.leaderA)).toBe(1)
      expect(await seen(users.leaderB)).toBe(0)
      expect(await seen(users.outsider)).toBe(0)
    })

    it.each(['song_version', 'setlist', 'setlist_item'])(
      'accepts a proposal for %s',
      async (type) => {
        const id = { song_version: versionA, setlist: setlistA, setlist_item: itemA }[type]
        await expect(propose(users.memberA, type, id)).resolves.toBeDefined()
        await expect(propose(users.leaderB, type, id)).rejects.toThrow(/row-level security/)
      }
    )

    it('rejects proposals from another group, forged reasons and self-approval', async () => {
      await expect(propose(users.leaderB)).rejects.toThrow(/row-level security/)
      await expect(propose(users.memberA, 'song', songA, `'offline_conflict'`)).rejects.toThrow(
        /row-level security/
      )
      await expect(
        as(users.memberA, `update edit_proposals set status = 'accepted'`)
      ).rejects.toThrow(/permission denied/)
    })
  })
})
