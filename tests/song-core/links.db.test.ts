import { randomUUID } from 'node:crypto'
import type { PGlite } from '@electric-sql/pglite'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import type { SetlistLink } from '@/lib/song-core/share'
import type { SharedSetlist } from '@/lib/song-core/stage'
import { createTestDb, groupA, groupB, queryAs, users } from './db'

describe('setlist links', () => {
  let db: PGlite
  let setlist: string
  let song: string
  let version: string

  const create = async (user: string | null, days = 7) =>
    (
      await queryAs<SetlistLink>(db, user, 'select * from setlist_link_create($1, $2)', [
        setlist,
        days,
      ])
    ).rows[0]
  const shared = async (token: string, user: string | null = null) =>
    (
      await queryAs<{ data: SharedSetlist | null }>(db, user, 'select shared_setlist($1) as data', [
        token,
      ])
    ).rows[0].data
  const addSong = async (title: string, group: string, visibility = 'team') => {
    const songId = randomUUID()
    const versionId = randomUUID()
    await db.query(
      `insert into songs (id, title, owner_id, group_id, visibility, original_key)
       values ($1, $2, $3, $4, $5, 'D')`,
      [songId, title, users.leaderA, group, visibility]
    )
    await db.query(
      `insert into song_versions (id, song_id, language, kind, chordpro)
       values ($1, $2, 'uk', 'original', '[D]Текст')`,
      [versionId, songId]
    )
    await db.query(
      `insert into core_setlist_items (setlist_id, version_id, position) values ($1, $2, 1)`,
      [setlist, versionId]
    )
    return { songId, versionId }
  }
  const signals = async () => {
    const { rows } = await db.query<{ topic: string; payload: object; private: boolean }>(
      'select topic, payload, private from realtime.messages'
    )
    await db.exec('delete from realtime.messages')
    return rows
  }

  beforeAll(async () => {
    db = await createTestDb({ legacyData: true })
  }, 60_000)
  afterAll(() => db?.close())
  beforeEach(async () => {
    setlist = randomUUID()
    await db.query(`insert into core_setlists (id, group_id, title) values ($1, $2, 'Неділя')`, [
      setlist,
      groupA,
    ])
    ;({ songId: song, versionId: version } = await addSong('Світанок', groupA))
    await db.exec('delete from realtime.messages')
  })

  it('opens the setlist to a guest without signing in', async () => {
    const link = await create(users.deputyA)
    expect(link.token).toMatch(/^[0-9a-f]{64}$/)
    for (const user of [null, users.outsider]) {
      const data = await shared(link.token, user)
      expect(data).toMatchObject({
        channel: `setlist:${link.id}`,
        setlist: { id: setlist, title: 'Неділя' },
        items: [{ version_id: version, position: 1 }],
        songs: [{ id: song, title: 'Світанок', original_key: 'D' }],
        versions: [{ id: version, chordpro: '[D]Текст' }],
      })
      expect(JSON.stringify(data)).not.toMatch(/owner_id|group_id|leader_id|updated_by|token/)
    }
    expect(await shared('0'.repeat(64))).toBeNull()
  })

  it('lets only editors manage and read the link', async () => {
    await create(users.leaderA)
    for (const user of [users.memberA, users.leaderB, users.outsider, null]) {
      await expect(create(user)).rejects.toThrow()
      await expect(queryAs(db, user, 'select setlist_link_revoke($1)', [setlist])).rejects.toThrow()
    }
    const visible = async (user: string) =>
      (await queryAs(db, user, 'select 1 from core_setlist_links where setlist_id = $1', [setlist]))
        .rows.length
    expect(await visible(users.deputyA)).toBe(1)
    expect(await visible(users.memberA)).toBe(0)
    await expect(queryAs(db, null, 'select 1 from core_setlist_links')).rejects.toThrow()
    await expect(
      queryAs(db, users.leaderA, `update core_setlist_links set expires_at = 'infinity'`)
    ).rejects.toThrow()
  })

  it('stops working when replaced, revoked, expired or the setlist is deleted', async () => {
    const first = await create(users.leaderA)
    const second = await create(users.leaderA)
    expect(await shared(first.token)).toBeNull()
    expect(await shared(second.token)).not.toBeNull()
    await queryAs(db, users.leaderA, 'select setlist_link_revoke($1)', [setlist])
    expect(await shared(second.token)).toBeNull()

    const third = await create(users.leaderA)
    await db.query(`update core_setlist_links set expires_at = now() where id = $1`, [third.id])
    expect(await shared(third.token)).toBeNull()

    const fourth = await create(users.leaderA)
    await db.query('update core_setlists set deleted_at = now() where id = $1', [setlist])
    expect(await shared(fourth.token)).toBeNull()
    await expect(create(users.leaderA)).rejects.toThrow(/deleted/)
  })

  it('rejects an invalid term', async () => {
    for (const days of [0, 91]) await expect(create(users.leaderA, days)).rejects.toThrow(/days/)
  })

  it('never opens private songs or songs of another group', async () => {
    await addSong('Приватна', groupA, 'private')
    await addSong('Чужа', groupB)
    const data = await shared((await create(users.leaderA)).token)
    expect(data?.songs.map((item) => item.title)).toEqual(['Світанок'])
    expect(data?.versions).toHaveLength(1)
  })

  it('signals guests about every visible change, without content', async () => {
    const link = await create(users.leaderA)
    await signals()
    for (const change of [
      `update core_setlist_items set key_override = 'E' where setlist_id = '${setlist}'`,
      `update core_setlists set title = 'Свято' where id = '${setlist}'`,
      `update songs set tempo_bpm = 80 where id = '${song}'`,
      `update song_versions set chordpro = '[G]Нове' where id = '${version}'`,
    ]) {
      await db.exec(change)
      expect(await signals()).toEqual([
        { topic: `setlist:${link.id}`, payload: {}, private: false },
      ])
    }
    await queryAs(db, users.leaderA, 'select setlist_link_revoke($1)', [setlist])
    expect(await signals()).toHaveLength(1)
    await db.exec(`update core_setlists set title = 'Тиша' where id = '${setlist}'`)
    expect(await signals()).toHaveLength(0)
  })

  it('saves the change even when Realtime fails', async () => {
    await create(users.leaderA)
    await db.exec('alter table realtime.messages rename to broken')
    try {
      await db.exec(`update core_setlists set title = 'Без Realtime' where id = '${setlist}'`)
      const { rows } = await db.query('select title from core_setlists where id = $1', [setlist])
      expect(rows).toEqual([{ title: 'Без Realtime' }])
    } finally {
      await db.exec('alter table realtime.broken rename to messages')
    }
  })
})
