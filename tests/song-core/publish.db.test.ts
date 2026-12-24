import { randomUUID } from 'node:crypto'
import type { PGlite } from '@electric-sql/pglite'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { deriveVersionFields } from '@/lib/song-core/chordpro'
import { validateForPublish, type Issue } from '@/lib/song-core/validate'
import type { EditProposal, Song, SongVersion } from '@/lib/song-core/model'
import { createTestDb, groupA, queryAs, users } from './db'

let db: PGlite
beforeAll(async () => {
  db = await createTestDb({ legacyData: true })
}, 60_000)
afterAll(() => db?.close())

type Result = { status: string; error?: string; issues?: Issue[]; row?: Song }

const complete = { original_key: 'D', tempo_bpm: 72, time_signature: '4/4' }
const text = '{c: Куплет 1}\n[D]Слова'

const op = (
  entity: string,
  entity_id: string,
  base_rev: number,
  values: Record<string, unknown>,
  base: Record<string, unknown> = {}
) => ({
  op_id: randomUUID() as string,
  entity,
  entity_id,
  base_rev,
  fields: Object.fromEntries(
    Object.entries(values).map(([name, value]) => [name, { base: base[name] ?? null, value }])
  ),
})
const push = async (user: string, ...ops: object[]) =>
  (await queryAs<{ r: Result[] }>(db, user, 'select sync_push($1) as r', [JSON.stringify(ops)]))
    .rows[0].r
const getSong = async (id: string) =>
  (await db.query<Song>('select * from songs where id = $1', [id])).rows[0]

async function createSong(song: object = complete, version: object | null = { chordpro: text }) {
  const id = randomUUID()
  await push(
    users.leaderA,
    op('song', id, 0, { title: 'Пісня', group_id: groupA, visibility: 'team', ...song }),
    ...(version
      ? [op('song_version', randomUUID(), 0, { song_id: id, language: 'uk', ...version })]
      : [])
  )
  return id
}
const publish = async (id: string, user = users.leaderA, extra: object = {}) =>
  (await push(user, op('song', id, 1, { status: 'published', ...extra }, { status: 'draft' })))[0]

describe('database constraint', () => {
  it('rejects a direct request to publish without tempo', async () => {
    const id = await createSong({ ...complete, tempo_bpm: null })
    await expect(
      queryAs(db, users.leaderA, `update songs set status = 'published' where id = $1`, [id])
    ).rejects.toThrow(/songs_published_has_required/)
  })

  it('moved incomplete imported songs to drafts and lost nothing', async () => {
    const { rows } = await db.query<{ title: string; status: string }>(
      'select title, status from songs where legacy_id is not null order by title'
    )
    expect(rows).toHaveLength(6)
    expect(
      rows
        .filter((r) => r.status === 'published')
        .map((r) => r.title)
        .sort()
    ).toEqual(['Holy', 'Кадош', 'Перша'])
  })

  it('keeps the repeated import working for incomplete songs', async () => {
    await db.query(`insert into songs_public (title) values ('Неповна')`)
    await db.query('select import_legacy_songs()')
    const { rows } = await db.query(`select status from songs where title = 'Неповна'`)
    expect(rows).toEqual([{ status: 'draft' }])
  })
})

describe('sync_push', () => {
  it('publishes a complete song', async () => {
    const id = await createSong()
    const result = await publish(id)
    expect(result).toMatchObject({ status: 'applied', row: { status: 'published' } })
    expect(result.issues).toBeUndefined()
  })

  it('keeps a song without tempo as a draft, says why and applies the other fields', async () => {
    const id = await createSong({ ...complete, tempo_bpm: null })
    const result = await publish(id, users.leaderA, { ccli: '123' })
    expect(result).toMatchObject({
      status: 'applied',
      issues: [{ code: 'missing_tempo', severity: 'error' }],
      row: { status: 'draft', ccli: '123' },
    })
  })

  it('does the same for a song created as published', async () => {
    const id = randomUUID()
    const [result] = await push(
      users.leaderA,
      op('song', id, 0, { title: 'Одразу', status: 'published', ...complete })
    )
    expect(result.issues).toEqual([{ code: 'empty_body', severity: 'error' }])
    expect(await getSong(id)).toMatchObject({ status: 'draft' })
  })

  it('returns the same answer when the operation is repeated', async () => {
    const id = await createSong({ ...complete, original_key: null })
    const operation = op('song', id, 1, { status: 'published' }, { status: 'draft' })
    const [first] = await push(users.leaderA, operation)
    const [again] = await push(users.leaderA, operation)
    expect(first.issues).toHaveLength(1)
    expect(again.issues).toEqual(first.issues)
  })

  it('unpublishes a song that loses a required field, but not because of other edits', async () => {
    const id = await createSong()
    await publish(id)
    await db.query(`update song_versions set chordpro = '' where song_id = $1`, [id])

    const [renamed, retimed] = await push(
      users.leaderA,
      op('song', id, 2, { title: 'Нова назва' }, { title: 'Пісня' }),
      op('song', id, 3, { tempo_bpm: 80 }, { tempo_bpm: 72 })
    )
    expect([renamed.row?.status, retimed.row?.status]).toEqual(['published', 'published'])

    const [cleared] = await push(
      users.leaderA,
      op('song', id, 4, { tempo_bpm: null }, { tempo_bpm: 80 })
    )
    expect(cleared).toMatchObject({
      issues: [{ code: 'missing_tempo' }],
      row: { status: 'draft', tempo_bpm: null },
    })
  })

  it('leaves the decision about a member edit to the leader and checks it on acceptance', async () => {
    const id = await createSong()
    await publish(id)
    const [result] = await push(
      users.memberA,
      op('song', id, 2, { original_key: null }, { original_key: 'D' })
    )
    expect(result).toMatchObject({ status: 'proposed' })
    expect(result.issues).toBeUndefined()
    expect(await getSong(id)).toMatchObject({ status: 'published' })

    const { rows } = await db.query<EditProposal>(
      'select * from edit_proposals where entity_id = $1',
      [id]
    )
    await queryAs(db, users.leaderA, 'select resolve_proposal($1, true)', [rows[0].id])
    expect(await getSong(id)).toMatchObject({ status: 'draft', original_key: null })
  })

  it('keeps the check private', async () => {
    await expect(
      queryAs(db, users.leaderA, `select core_publish_issues('{}', true)`)
    ).rejects.toThrow(/permission denied/)
  })
})

describe('the server finds the same errors as validateForPublish', () => {
  const songs = [
    complete,
    { original_key: 'F#m', tempo_bpm: 20, time_signature: '12/8' },
    { original_key: ' B♭ major ', tempo_bpm: 300, time_signature: '7/8' },
    { original_key: null, tempo_bpm: null, time_signature: null },
    { original_key: '', tempo_bpm: 19, time_signature: '' },
    { original_key: 'X', tempo_bpm: 301, time_signature: '4/5' },
    { original_key: 'Cis', tempo_bpm: 0, time_signature: ' 4/4' },
    { original_key: 'c', tempo_bpm: -72, time_signature: '100/4' },
  ]
  const bodies = [
    text,
    'просто текст',
    '',
    '  \n\t\n',
    '{title: Назва}\r\n# примітка\r\n{c: Приспів}\r\n{unknown thing}',
    '{не директива}',
    '{comment: a} текст',
    '[D]',
  ]

  it.each(songs)('song fields %o', async (fields) => {
    const { rows } = await db.query<{ r: Issue[] }>('select core_publish_issues($1, false) as r', [
      JSON.stringify(fields),
    ])
    const local = validateForPublish(fields, [
      { id: 'v', chordpro: text, arrangement: [], chord_overrides: {} },
    ])
    expect(rows[0].r).toEqual(local)
  })

  it.each(bodies)('text %j', async (chordpro) => {
    for (const arrangement of [[], ['V1', 'Z', 'C', 'Z']]) {
      const { sections } = deriveVersionFields(chordpro)
      const id = await createSong(complete, { chordpro, sections, arrangement })
      const versions = (
        await db.query<SongVersion>('select * from song_versions where song_id = $1', [id])
      ).rows
      const { rows } = await db.query<{ r: Issue[] }>('select core_publish_issues($1, true) as r', [
        JSON.stringify(await getSong(id)),
      ])
      const sort = (issues: Issue[]) =>
        issues
          .filter((issue) => issue.severity === 'error')
          .map((issue) => JSON.stringify(Object.entries(issue).sort()))
          .sort()
      expect(sort(rows[0].r)).toEqual(sort(validateForPublish(complete, versions)))
    }
  })
})
