import 'fake-indexeddb/auto'
import { randomUUID } from 'node:crypto'
import type { PGlite } from '@electric-sql/pglite'
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'
import { SongCoreDb } from '@/lib/song-core/store/db'
import { SongCoreRepository } from '@/lib/song-core/store/repository'
import { SyncEngine, type PullPage, type SyncTransport } from '@/lib/song-core/sync/engine'
import {
  combineFields,
  selectBatch,
  type Operation,
  type PushResult,
} from '@/lib/song-core/sync/operations'
import { createTestDb, groupA, queryAs, users } from './db'

// Справжній клієнт проти справжніх функцій Postgres: підмінено лише мережу між ними.
let server: PGlite
const opened: SongCoreDb[] = []

beforeAll(async () => {
  server = await createTestDb({ legacyData: true })
}, 60_000)
afterAll(() => server?.close())
afterEach(async () => {
  for (const db of opened.splice(0)) await db.delete()
})

function device(userId: string) {
  // На справжніх пристроях бази окремі; у тесті їх розрізняє назва.
  const db = new SongCoreDb(`${userId}-${randomUUID()}`)
  opened.push(db)
  const network = { online: true, loseNextReply: false, pageSize: 500 }
  const rpc = async <T>(sql: string, params: unknown[]) => {
    if (!network.online) throw new Error('offline')
    return (await queryAs<{ r: T }>(server, userId, sql, params)).rows[0].r
  }
  const transport: SyncTransport = {
    async push(ops) {
      const result = await rpc<PushResult[]>('select sync_push($1) as r', [JSON.stringify(ops)])
      if (network.loseNextReply) {
        network.loseNextReply = false
        throw new Error('connection lost')
      }
      return result
    },
    pull: (since) => rpc<PullPage>('select sync_pull($1, $2) as r', [since, network.pageSize]),
  }
  const engine = new SyncEngine(db, transport)
  return { db, network, repo: new SongCoreRepository(db, userId), sync: () => engine.sync() }
}

async function sharedSong(leader: ReturnType<typeof device>) {
  const songId = await leader.repo.create('song', {
    title: 'Спільна',
    group_id: groupA,
    visibility: 'team',
    original_key: 'D',
    tempo_bpm: 72,
  })
  const versionId = await leader.repo.create('song_version', {
    song_id: songId,
    language: 'uk',
    chordpro: '[D]a',
  })
  await leader.sync()
  return { songId, versionId }
}

describe('two devices', () => {
  it('merges the key changed offline with the tempo changed elsewhere', async () => {
    const [a, b] = [device(users.leaderA), device(users.leaderA)]
    const { songId } = await sharedSong(a)
    await b.sync()

    a.network.online = false
    await a.repo.update('song', songId, { original_key: 'E' })
    await expect(a.sync()).rejects.toThrow('offline')
    expect(await a.repo.get('song', songId)).toMatchObject({ original_key: 'E' })
    await b.repo.update('song', songId, { tempo_bpm: 80 })
    await b.sync()

    a.network.online = true
    await a.sync()
    await b.sync()
    for (const { repo } of [a, b]) {
      expect(await repo.get('song', songId)).toMatchObject({ original_key: 'E', tempo_bpm: 80 })
      expect((await repo.listPendingProposals()).filter((p) => p.song_id === songId)).toEqual([])
    }
  })

  it('gives the leader exactly one proposal when both changed the text', async () => {
    const [a, b] = [device(users.leaderA), device(users.leaderA)]
    const { songId, versionId } = await sharedSong(a)
    await b.sync()

    await a.repo.update('song_version', versionId, { chordpro: '[D]перша' })
    await a.repo.update('song_version', versionId, { chordpro: '[D]перша правка' })
    await b.repo.update('song_version', versionId, { chordpro: '[D]друга правка' })
    await b.sync()
    await a.sync()
    await b.sync()

    for (const { repo } of [a, b]) {
      expect(await repo.get('song_version', versionId)).toMatchObject({
        chordpro: '[D]друга правка',
      })
      expect((await repo.listPendingProposals()).filter((p) => p.song_id === songId)).toMatchObject(
        [{ reason: 'offline_conflict', patch: { chordpro: { value: '[D]перша правка' } } }]
      )
    }
  })

  it('makes a conflict, not an overwrite, when the text changed while it was being typed', async () => {
    const [a, b] = [device(users.leaderA), device(users.leaderA)]
    const { songId, versionId } = await sharedSong(a)
    await b.sync()
    await b.repo.update('song_version', versionId, { chordpro: '[D]чуже' })
    await b.sync()
    await a.sync()

    await a.repo.update('song_version', versionId, { chordpro: '[D]моє' }, { chordpro: '[D]a' })
    await a.sync()
    expect(await a.repo.get('song_version', versionId)).toMatchObject({ chordpro: '[D]чуже' })
    expect((await a.repo.listPendingProposals()).filter((p) => p.song_id === songId)).toHaveLength(
      1
    )
  })

  it('delivers a song created offline to the server and the other device', async () => {
    const [a, b] = [device(users.leaderA), device(users.memberA)]
    await b.sync()
    a.network.online = false
    const { songId, versionId } = await sharedSong(a).catch(async () => {
      const [song] = await a.db.songs.toArray()
      const [version] = await a.db.song_versions.toArray()
      return { songId: song.id, versionId: version.id }
    })
    expect(await a.repo.listSongs()).toHaveLength(1)

    a.network.online = true
    await a.sync()
    await b.sync()
    expect(await b.repo.get('song', songId)).toMatchObject({ title: 'Спільна', rev: 1 })
    expect(await b.repo.listVersions(songId)).toMatchObject([{ id: versionId }])
  })
})

describe('sync engine', () => {
  it('survives a lost reply and an edit made meanwhile without duplicates or false conflicts', async () => {
    const a = device(users.leaderA)
    const { songId } = await sharedSong(a)
    await a.repo.update('song', songId, { tempo_bpm: 80 })
    a.network.loseNextReply = true
    await expect(a.sync()).rejects.toThrow('connection lost')

    await a.repo.update('song', songId, { tempo_bpm: 90 })
    await a.repo.remove('song', songId)
    expect(await a.db.outbox.count()).toBe(2)
    await a.sync()

    expect(await a.db.outbox.count()).toBe(0)
    const { rows } = await server.query(
      'select tempo_bpm, rev, deleted_at is not null as deleted from songs where id = $1',
      [songId]
    )
    expect(rows).toEqual([{ tempo_bpm: 90, rev: 3, deleted: true }])
    expect((await a.repo.listPendingProposals()).filter((p) => p.song_id === songId)).toEqual([])
  })

  it('returns a member to the server value once the edit became a proposal', async () => {
    const [leader, member] = [device(users.leaderA), device(users.memberA)]
    const { songId } = await sharedSong(leader)
    await member.sync()
    await member.repo.update('song', songId, { original_key: 'G' })
    expect(await member.repo.get('song', songId)).toMatchObject({ original_key: 'G' })
    await member.sync()
    expect(await member.repo.get('song', songId)).toMatchObject({ original_key: 'D' })
    expect(await member.repo.listPendingProposals()).toContainEqual(
      expect.objectContaining({ song_id: songId, reason: 'member_edit' })
    )
  })

  it('keeps a rejected edit for the user to see and carries on', async () => {
    const a = device(users.leaderA)
    const { songId } = await sharedSong(a)
    await a.repo.update('song', songId, { status: 'nonsense' as 'draft' })
    await a.repo.create('song', { title: 'Наступна' })
    await a.sync()
    expect(await a.db.rejected.toArray()).toMatchObject([{ entity_id: songId }])
    expect(await a.repo.get('song', songId)).toMatchObject({ status: 'draft' })
    expect(await a.db.outbox.count()).toBe(0)
  })

  it('publishes a song made offline only after its text has arrived', async () => {
    const a = device(users.leaderA)
    a.network.online = false
    const id = await a.repo.create('song', { title: 'Офлайн', original_key: 'D', tempo_bpm: 72 })
    await a.repo.create('song_version', { song_id: id, language: 'uk', chordpro: '[D]Слова' })
    await a.repo.publish(id, { time_signature: '4/4' })
    expect(await a.repo.get('song', id)).toMatchObject({ status: 'published' })

    a.network.online = true
    await a.sync()
    expect(await a.repo.get('song', id)).toMatchObject({ status: 'published', rev: 2 })
    expect(await a.repo.getPublishRejection(id)).toBeUndefined()
    const [version] = await a.repo.listVersions(id)
    expect(version.sections).toHaveLength(1)
    expect(await a.db.outbox.count()).toBe(0)
  })

  it('returns a song published offline to drafts with the reason from the server', async () => {
    const a = device(users.leaderA)
    const b = device(users.deputyA)
    const { songId } = await sharedSong(a)
    await a.repo.update('song', songId, { time_signature: '4/4' })
    await a.sync()
    await b.sync()

    a.network.online = false
    await a.repo.publish(songId)
    await b.repo.update('song', songId, { tempo_bpm: null })
    await b.sync()
    a.network.online = true
    await a.sync()

    expect(await a.repo.get('song', songId)).toMatchObject({ status: 'draft', tempo_bpm: null })
    expect(await a.repo.getPublishRejection(songId)).toMatchObject({
      error: 'not_published',
      issues: [{ code: 'missing_tempo' }],
    })

    await a.repo.publish(songId, { tempo_bpm: 80 })
    await a.sync()
    expect(await a.repo.get('song', songId)).toMatchObject({ status: 'published', tempo_bpm: 80 })
    expect(await a.repo.getPublishRejection(songId)).toBeUndefined()
  })

  it('forgets songs that stopped being visible, but not unsent local work', async () => {
    const [leader, member] = [device(users.leaderA), device(users.memberA)]
    member.network.pageSize = 3
    const { songId, versionId } = await sharedSong(leader)
    await member.sync()
    expect(await member.repo.get('song', songId)).toBeDefined()

    await leader.repo.update('song', songId, { visibility: 'private' })
    await leader.sync()
    member.network.online = false
    const mine = await member.repo.create('song', { title: 'Моя' })
    member.network.online = true
    await member.sync()

    expect(await member.db.songs.get(songId)).toBeUndefined()
    expect(await member.db.song_versions.get(versionId)).toBeUndefined()
    expect(await member.repo.get('song', mine)).toMatchObject({ title: 'Моя', rev: 1 })
    expect(await member.repo.get('song', songId)).toBeUndefined()
  })
})

describe('operations', () => {
  const op = (entity: Operation['entity'], entity_id: string, op_id: string): Operation => ({
    op_id,
    entity,
    entity_id,
    base_rev: 0,
    fields: {},
    author_id: 'u',
    created_at: '',
  })

  it('combines unsent edits and drops a field that went back to its old value', () => {
    const first = { a: { base: 1, value: 2 }, b: { base: 1, value: 2 } }
    expect(
      combineFields(first, { a: { base: 2, value: 3 }, b: { base: 2, value: 1 } }, false)
    ).toEqual({
      a: { base: 1, value: 3 },
    })
  })

  it('sends one operation per record, parents first', () => {
    const queue = [
      op('setlist_item', 'i', '1'),
      op('song_version', 'v', '2'),
      op('song', 's', '3'),
      op('song', 's', '4'),
    ]
    expect(selectBatch(queue).map((o) => o.op_id)).toEqual(['3', '2', '1'])
  })
})
