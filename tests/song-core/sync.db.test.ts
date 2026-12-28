import { randomUUID } from 'node:crypto'
import type { PGlite } from '@electric-sql/pglite'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import type { EditProposal, Song, SongVersion } from '@/lib/song-core/model'
import { createTestDb, groupA, queryAs, users } from './db'

type Fields = Record<string, { base: unknown; value: unknown }>
type Result = {
  op_id: string
  status: string
  proposal_id?: string
  error?: string
  row?: Record<string, unknown>
}
type Pulled = {
  rows: { entity: string; row: Record<string, unknown> & { id: string } }[]
  next_seq: number
  has_more: boolean
  scope: string
}

let db: PGlite

beforeAll(async () => {
  db = await createTestDb({ legacyData: true })
}, 60_000)
afterAll(() => db?.close())

const op = (entity: string, entity_id: string, base_rev: number, fields: Fields) => ({
  op_id: randomUUID() as string,
  entity,
  entity_id,
  base_rev,
  fields,
})
const push = async (user: string, ...ops: object[]) =>
  (await queryAs<{ r: Result[] }>(db, user, 'select sync_push($1) as r', [JSON.stringify(ops)]))
    .rows[0].r
const pull = async (user: string, since = 0, max = 500) =>
  (await queryAs<{ r: Pulled }>(db, user, 'select sync_pull($1, $2) as r', [since, max])).rows[0].r
const resolve = (user: string, id: string, accept: boolean) =>
  queryAs(db, user, 'select resolve_proposal($1, $2)', [id, accept])
const getSong = async (id: string) =>
  (await db.query<Song>('select * from songs where id = $1', [id])).rows[0]
const proposalsFor = async (id: string) =>
  (await db.query<EditProposal>('select * from edit_proposals where entity_id = $1', [id])).rows

describe('core_merge_operation (pure function)', () => {
  const current = { title: 'T', original_key: 'D', tempo_bpm: 72, deleted_at: null }
  const merge = async (row: object, canWrite: boolean, foreign: boolean, fields: Fields) =>
    (
      await db.query<{ r: { apply: object; propose: object; reason: string } }>(
        'select core_merge_operation($1, $2, $3, $4) as r',
        [JSON.stringify(row), canWrite, foreign, JSON.stringify(fields)]
      )
    ).rows[0].r

  it('merges different fields', async () => {
    const r = await merge({ ...current, tempo_bpm: 80 }, true, true, {
      original_key: { base: 'D', value: 'E' },
    })
    expect(r).toMatchObject({ apply: { original_key: 'E' }, propose: {} })
  })

  it('proposes only the field changed on both sides', async () => {
    const r = await merge({ ...current, original_key: 'F' }, true, true, {
      original_key: { base: 'D', value: 'E' },
      tempo_bpm: { base: 72, value: 90 },
    })
    expect(r).toEqual({
      apply: { tempo_bpm: 90 },
      propose: { original_key: { base: 'D', value: 'E' } },
      reason: 'offline_conflict',
    })
  })

  it('has nothing to do when both sides made the same change', async () => {
    const r = await merge({ ...current, original_key: 'E' }, true, true, {
      original_key: { base: 'D', value: 'E' },
    })
    expect(r).toMatchObject({ apply: {}, propose: {} })
  })

  it('always proposes an edit by a member', async () => {
    const fields = { original_key: { base: 'D', value: 'E' }, tempo_bpm: { base: 72, value: 90 } }
    expect(await merge(current, false, false, fields)).toEqual({
      apply: {},
      propose: fields,
      reason: 'member_edit',
    })
  })

  it('turns an edit of a deleted record into "restore and apply"', async () => {
    const deleted = { ...current, deleted_at: 'x' }
    const r = await merge(deleted, true, true, { original_key: { base: 'D', value: 'E' } })
    expect(r).toMatchObject({
      apply: {},
      propose: {
        original_key: { base: 'D', value: 'E' },
        deleted_at: { base: 'x', value: null },
      },
    })
  })

  it('proposes a restore when the deleted record had been edited elsewhere', async () => {
    const fields = { deleted_at: { base: null, value: 'x' } }
    expect(await merge(current, true, false, fields)).toMatchObject({ propose: {} })
    expect(await merge(current, true, true, fields)).toMatchObject({
      apply: { deleted_at: 'x' },
      propose: { deleted_at: { base: 'x', value: null } },
    })
  })
})

describe('sync_push', () => {
  let songId: string
  let version: SongVersion

  beforeEach(async () => {
    songId = randomUUID()
    const versionId = randomUUID()
    const results = await push(
      users.leaderA,
      op('song', songId, 0, {
        title: { base: null, value: 'Спільна' },
        group_id: { base: null, value: groupA },
        visibility: { base: null, value: 'team' },
        original_key: { base: null, value: 'D' },
        tempo_bpm: { base: null, value: 72 },
      }),
      op('song_version', versionId, 0, {
        song_id: { base: null, value: songId },
        language: { base: null, value: 'uk' },
        chordpro: { base: null, value: '[D]a' },
      })
    )
    expect(results.map((r) => r.status)).toEqual(['applied', 'applied'])
    version = results[1].row as unknown as SongVersion
  })

  it('keeps both edits of different fields made from the same revision', async () => {
    await push(users.leaderA, op('song', songId, 1, { original_key: { base: 'D', value: 'E' } }))
    const [result] = await push(
      users.deputyA,
      op('song', songId, 1, { tempo_bpm: { base: 72, value: 80 } })
    )
    expect(result).toMatchObject({ status: 'applied', row: { original_key: 'E', tempo_bpm: 80 } })
    expect(await getSong(songId)).toMatchObject({ rev: 3, updated_by: users.deputyA })
    expect(await proposalsFor(songId)).toEqual([])
  })

  it('turns the second edit of one chordpro text into one proposal, which can be accepted', async () => {
    const edit = (value: string) =>
      op('song_version', version.id, 1, { chordpro: { base: '[D]a', value } })
    await push(users.leaderA, edit('[D]перший'))
    const [second] = await push(users.leaderA, edit('[D]другий'))
    expect(second.status).toBe('proposed')

    const [proposal, ...rest] = await proposalsFor(version.id)
    expect(rest).toEqual([])
    expect(proposal).toMatchObject({ reason: 'offline_conflict', status: 'pending', base_rev: 1 })

    await resolve(users.leaderA, proposal.id, true)
    await resolve(users.leaderA, proposal.id, true)
    const { rows } = await db.query('select chordpro, rev from song_versions where id = $1', [
      version.id,
    ])
    expect(rows).toEqual([{ chordpro: '[D]другий', rev: 3 }])
  })

  it('does not apply the same operation twice', async () => {
    const edit = op('song', songId, 1, { tempo_bpm: { base: 72, value: 80 } })
    const [first] = await push(users.leaderA, edit)
    await push(users.leaderA, op('song', songId, 2, { tempo_bpm: { base: 80, value: 72 } }))
    const [again] = await push(users.leaderA, edit)
    expect([first.status, again.status]).toEqual(['applied', 'applied'])
    expect(await getSong(songId)).toMatchObject({ tempo_bpm: 72, rev: 3 })

    const member = op('song', songId, 3, { title: { base: 'Спільна', value: 'Інша' } })
    await push(users.memberA, member)
    await push(users.memberA, member)
    expect(await proposalsFor(songId)).toHaveLength(1)
  })

  it('stores a member edit as a proposal without touching the data', async () => {
    const [result] = await push(
      users.memberA,
      op('song', songId, 1, { original_key: { base: 'D', value: 'G' } })
    )
    expect(result.status).toBe('proposed')
    expect(result.row).toBeUndefined()
    expect(await getSong(songId)).toMatchObject({ original_key: 'D', rev: 1 })

    const [proposal] = await proposalsFor(songId)
    expect(proposal).toMatchObject({ reason: 'member_edit', author_id: users.memberA })
    await expect(resolve(users.memberA, proposal.id, true)).rejects.toThrow(/forbidden/)
    await expect(resolve(users.leaderB, proposal.id, true)).rejects.toThrow(/forbidden/)
    await resolve(users.leaderA, proposal.id, false)
    expect(await getSong(songId)).toMatchObject({ original_key: 'D', rev: 1 })
    await expect(resolve(users.leaderA, proposal.id, true)).rejects.toThrow(/already rejected/)
  })

  it('lets the leader accept a whole song created by a member, parent first', async () => {
    const newSong = randomUUID()
    const newVersion = randomUUID()
    const results = await push(
      users.memberA,
      op('song', newSong, 0, {
        title: { base: null, value: 'Від учасника' },
        group_id: { base: null, value: groupA },
        visibility: { base: null, value: 'team' },
      }),
      op('song_version', newVersion, 0, {
        song_id: { base: null, value: newSong },
        language: { base: null, value: 'uk' },
      }),
      op('song', newSong, 0, { title: { base: 'Від учасника', value: 'Краща назва' } })
    )
    expect(results.map((r) => r.status)).toEqual(['proposed', 'proposed', 'proposed'])

    const leaderSees = (await pull(users.leaderA)).rows.map((r) => r.row.entity_id)
    expect(leaderSees).toEqual(expect.arrayContaining([newSong, newVersion]))

    const [songProposal, ...extra] = await proposalsFor(newSong)
    expect(extra).toEqual([])
    const [versionProposal] = await proposalsFor(newVersion)
    await expect(resolve(users.leaderA, versionProposal.id, true)).rejects.toThrow(/parent/)
    await resolve(users.leaderA, songProposal.id, true)
    await resolve(users.leaderA, versionProposal.id, true)
    expect(await getSong(newSong)).toMatchObject({
      title: 'Краща назва',
      owner_id: users.memberA,
    })
  })

  it('offers to restore when a deletion meets an edit, in either order', async () => {
    const at = '2026-12-24T10:00:00.000Z'
    const remove = (id: string) => op('song', id, 1, { deleted_at: { base: null, value: at } })
    const edit = (id: string) => op('song', id, 1, { original_key: { base: 'D', value: 'E' } })

    await push(users.leaderA, remove(songId))
    const [late] = await push(users.deputyA, edit(songId))
    expect(late.status).toBe('proposed')
    const [proposal] = await proposalsFor(songId)
    await resolve(users.leaderA, proposal.id, true)
    expect(await getSong(songId)).toMatchObject({ original_key: 'E', deleted_at: null })

    const other = randomUUID()
    await push(
      users.leaderA,
      op('song', other, 0, {
        title: { base: null, value: 'x' },
        original_key: { base: null, value: 'D' },
        group_id: { base: null, value: groupA },
        visibility: { base: null, value: 'team' },
      })
    )
    await push(users.deputyA, edit(other))
    expect((await push(users.leaderA, remove(other)))[0].status).toBe('partial')
    const [restore] = await proposalsFor(other)
    expect(restore).toMatchObject({ author_id: users.deputyA, reason: 'offline_conflict' })
    await resolve(users.leaderA, restore.id, true)
    expect(await getSong(other)).toMatchObject({ original_key: 'E', deleted_at: null })
  })

  it('compares timestamps by value, not by spelling', async () => {
    const at = '2026-12-24T10:00:00.000Z'
    await push(users.leaderA, op('song', songId, 1, { deleted_at: { base: null, value: at } }))
    const [restored] = await push(
      users.leaderA,
      op('song', songId, 2, { deleted_at: { base: at, value: null } })
    )
    expect(restored).toMatchObject({ status: 'applied', row: { deleted_at: null } })
  })

  it('rejects a bad operation without blocking the next one', async () => {
    const results = await push(
      users.leaderA,
      op('song', songId, 1, { status: { base: 'draft', value: 'nonsense' } }),
      op('song', songId, 1, { rev: { base: 1, value: 50 } }),
      op('song', songId, 1, { owner_id: { base: users.leaderA, value: users.memberA } }),
      op('song', songId, 1, { nope: { base: null, value: 1 } }),
      op('song', randomUUID(), 4, { title: { base: 'a', value: 'b' } }),
      op('song', songId, 1, { title: { base: 'Спільна', value: 'Добра' } })
    )
    expect(results.map((r) => r.status)).toEqual([...Array(5).fill('rejected'), 'applied'])
    expect(await getSong(songId)).toMatchObject({ title: 'Добра', owner_id: users.leaderA })
  })

  it('gives strangers nothing and ignores a forged owner', async () => {
    const [foreign] = await push(
      users.leaderB,
      op('song', songId, 1, { title: { base: 'Спільна', value: 'x' } })
    )
    expect(foreign).toMatchObject({ status: 'rejected', error: 'forbidden' })
    expect(foreign.row).toBeUndefined()

    const mine = randomUUID()
    const [created] = await push(
      users.outsider,
      op('song', mine, 0, {
        title: { base: null, value: 'моя' },
        owner_id: { base: null, value: users.leaderA },
      })
    )
    expect(created.row).toMatchObject({ owner_id: users.outsider })
    const [smuggled] = await push(
      users.outsider,
      op('song', mine, 1, {
        group_id: { base: null, value: groupA },
        visibility: { base: 'private', value: 'team' },
      })
    )
    expect(smuggled.status).toBe('rejected')
  })

  it('is closed to visitors and keeps helpers private', async () => {
    await expect(queryAs(db, null, `select sync_push('[]')`)).rejects.toThrow(/permission denied/)
    await expect(queryAs(db, null, `select sync_pull(0)`)).rejects.toThrow(/permission denied/)
    await expect(
      queryAs(db, users.outsider, `select core_get_row('songs', $1)`, [songId])
    ).rejects.toThrow(/permission denied/)
  })
})

describe('sync_pull', () => {
  const ids = (page: Pulled) => page.rows.map((r) => r.row.id)

  it('pages through everything exactly once and then returns only changes', async () => {
    const all = await pull(users.leaderA)
    expect(all.has_more).toBe(false)

    const seen: string[] = []
    let since = 0
    for (let more = true; more; ) {
      const page = await pull(users.leaderA, since, 2)
      seen.push(...ids(page))
      since = page.next_seq
      more = page.has_more
    }
    expect(seen).toEqual(ids(all))
    expect((await pull(users.leaderA, since)).rows).toEqual([])
  })

  it('returns soft-deleted rows and respects RLS', async () => {
    const id = randomUUID()
    await push(
      users.leaderA,
      op('song', id, 0, {
        title: { base: null, value: 'x' },
        group_id: { base: null, value: groupA },
        visibility: { base: null, value: 'team' },
      })
    )
    const since = (await pull(users.memberA)).next_seq
    await push(
      users.leaderA,
      op('song', id, 1, { deleted_at: { base: null, value: '2026-12-24T10:00:00Z' } })
    )
    const page = await pull(users.memberA, since)
    expect(page.rows).toMatchObject([{ entity: 'song', row: { id } }])
    expect(page.rows[0].row.deleted_at).not.toBeNull()
    expect(ids(await pull(users.leaderB))).not.toContain(id)
  })

  it('delivers versions of a song that has just been shared and signals lost access', async () => {
    const id = randomUUID()
    const versionId = randomUUID()
    await push(
      users.leaderA,
      op('song', id, 0, {
        title: { base: null, value: 'x' },
        group_id: { base: null, value: groupA },
      }),
      op('song_version', versionId, 0, {
        song_id: { base: null, value: id },
        language: { base: null, value: 'uk' },
      })
    )
    const before = await pull(users.memberA)
    expect(ids(before)).not.toContain(id)

    await push(users.leaderA, op('song', id, 1, { visibility: { base: 'private', value: 'team' } }))
    const shared = await pull(users.memberA, before.next_seq)
    expect(ids(shared)).toEqual([id, versionId])
    expect(shared.rows[1].row.rev).toBe(1)
    expect(shared.scope).toBe(before.scope)

    const stranger = (await pull(users.leaderB)).scope
    await push(users.leaderA, op('song', id, 2, { visibility: { base: 'team', value: 'private' } }))
    expect((await pull(users.memberA)).scope).not.toBe(before.scope)
    expect((await pull(users.leaderB)).scope).toBe(stranger)
  })

  it('changes the scope when the user joins a group', async () => {
    const before = (await pull(users.outsider)).scope
    await db.query(`insert into group_members (group_id, user_id) values ($1, $2)`, [
      groupA,
      users.outsider,
    ])
    expect((await pull(users.outsider)).scope).not.toBe(before)
  })
})

it('stores the authors of an imported song', async () => {
  const id = randomUUID()
  const create = op('song', id, 0, {
    title: { base: null, value: 'Тиша' },
    authors: { base: null, value: ['Гурт', 'Олена'] },
    visibility: { base: null, value: 'private' },
  })
  expect(await push(users.leaderA, create)).toMatchObject([{ status: 'applied' }])
  expect((await getSong(id)).authors).toEqual(['Гурт', 'Олена'])
})
