import 'fake-indexeddb/auto'
import { randomUUID } from 'node:crypto'
import { afterEach, describe, expect, it } from 'vitest'
import type { Setlist, SetlistItem, Song, SongVersion } from '@/lib/song-core/model'
import {
  copySetlist,
  finishSetlist,
  moveItem,
  resolveItem,
  songHistory,
  songsForGroup,
  splitByTime,
  type SetlistLibrary,
} from '@/lib/song-core/setlists'
import { SongCoreDb } from '@/lib/song-core/store/db'
import { SongCoreRepository } from '@/lib/song-core/store/repository'

const now = new Date('2026-12-24T12:00:00Z')
const song = { id: 's', original_key: 'D', tempo_bpm: 72 } as Song
const version = { id: 'v', song_id: 's', key: null, arrangement: ['V1', 'C'] } as SongVersion
const setlist = (id: string, data: Partial<Setlist> = {}) =>
  ({
    id,
    group_id: 'g',
    status: 'ready',
    starts_at: null,
    created_at: '2026-12-01T00:00:00Z',
    ...data,
  }) as Setlist
const item = (id: string, setlist_id: string, position: number, data: Partial<SetlistItem> = {}) =>
  ({
    id,
    setlist_id,
    version_id: 'v',
    position,
    key_override: null,
    tempo_override: null,
    arrangement_override: null,
    ...data,
  }) as SetlistItem

describe('resolveItem', () => {
  it('falls back to the version and the song', () => {
    expect(resolveItem(item('i', 'l', 1), song, version)).toEqual({
      key: 'D',
      tempo: 72,
      arrangement: ['V1', 'C'],
    })
  })
  it('prefers valid overrides', () => {
    const own = item('i', 'l', 1, {
      key_override: 'E',
      tempo_override: 74,
      arrangement_override: ['C'],
    })
    expect(resolveItem(own, song, version)).toEqual({ key: 'E', tempo: 74, arrangement: ['C'] })
    expect(resolveItem({ ...own, key_override: '???' }, song, version).key).toBe('D')
  })
})

describe('moveItem', () => {
  const list = [item('a', 'l', 1), item('b', 'l', 2), item('c', 'l', 3)]
  const after = (items: SetlistItem[], id: string, index: number) => {
    const changes = new Map(moveItem(items, id, index).map((c) => [c.id, c.position]))
    return items
      .map((i) => ({ ...i, position: changes.get(i.id) ?? i.position }))
      .sort((x, y) => x.position - y.position)
      .map((i) => i.id)
      .join('')
  }
  it('changes only the moved item', () => {
    for (const [id, index, order] of [
      ['a', 1, 'bac'],
      ['a', 2, 'bca'],
      ['c', 0, 'cab'],
      ['c', 1, 'acb'],
    ] as const) {
      expect(moveItem(list, id, index)).toHaveLength(1)
      expect(after(list, id, index)).toBe(order)
    }
  })
  it('does nothing outside the list or in place', () => {
    expect(moveItem(list, 'a', -1)).toEqual([])
    expect(moveItem(list, 'c', 3)).toEqual([])
    expect(moveItem(list, 'b', 1)).toEqual([])
    expect(moveItem(list, 'x', 1)).toEqual([])
  })
  it('renumbers when neighbours share a position', () => {
    const same = [item('a', 'l', 1), item('b', 'l', 1), item('c', 'l', 5)]
    expect(after(same, 'c', 1)).toBe('acb')
  })
})

it('splits setlists into upcoming and past', () => {
  const { upcoming, past } = splitByTime(
    [
      setlist('later', { starts_at: '2027-01-10T10:00:00Z' }),
      setlist('soon', { starts_at: '2026-12-27T10:00:00Z' }),
      setlist('old', { starts_at: '2026-12-06T10:00:00Z' }),
      setlist('recent', { starts_at: '2026-12-20T10:00:00Z' }),
      setlist('draft', { starts_at: '2026-12-20T10:00:00Z', status: 'draft' }),
    ],
    now
  )
  expect(upcoming.map((s) => s.id)).toEqual(['draft', 'soon', 'later'])
  expect(past.map((s) => s.id)).toEqual(['recent', 'old'])
})

it('shows when and in what key the group sang the song', () => {
  const library: SetlistLibrary = {
    songs: [song],
    versions: [version],
    setlists: [
      setlist('old', { starts_at: '2026-12-06T10:00:00Z' }),
      setlist('recent', { starts_at: '2026-12-20T10:00:00Z', status: 'done' }),
      setlist('next', { starts_at: '2026-12-27T10:00:00Z' }),
      setlist('other', { starts_at: '2026-12-21T10:00:00Z', group_id: 'other' }),
    ],
    items: [
      item('1', 'old', 1),
      item('2', 'recent', 1, { key_override: 'E' }),
      item('3', 'next', 1),
      item('4', 'other', 1),
    ],
  }
  expect(songHistory(library, 's', 'g', now).map((p) => [p.setlist.id, p.key])).toEqual([
    ['recent', 'E'],
    ['old', 'D'],
  ])
})

it('offers only songs the whole group can see', () => {
  const make = (id: string, data: Partial<Song>) =>
    ({ id, group_id: 'g', visibility: 'team', status: 'draft', ...data }) as Song
  const songs = [
    make('own', {}),
    make('private', { visibility: 'private' }),
    make('archived', { status: 'archived' }),
    make('foreign', { group_id: 'x' }),
    make('public', { group_id: null, visibility: 'public', status: 'published' }),
    make('public-draft', { group_id: null, visibility: 'public' }),
  ]
  expect(songsForGroup(songs, 'g').map((s) => s.id)).toEqual(['own', 'public'])
})

describe('local store', () => {
  let db: SongCoreDb
  afterEach(() => db.delete())

  async function setup() {
    db = new SongCoreDb(randomUUID())
    const repository = new SongCoreRepository(db, 'u')
    const groupId = randomUUID()
    const songId = await repository.create('song', {
      title: 'Пісня',
      original_key: 'D',
      tempo_bpm: 72,
      group_id: groupId,
    })
    const versionId = await repository.create('song_version', {
      song_id: songId,
      language: 'uk',
      kind: 'original',
      chordpro: '[D]Текст',
    })
    const id = await repository.create('setlist', { group_id: groupId, title: 'Неділя' })
    for (const [position, key_override] of [
      [2, null],
      [1, 'E'],
    ] as const) {
      await repository.create('setlist_item', {
        setlist_id: id,
        version_id: versionId,
        position,
        key_override,
        note: key_override ?? 'друга',
      })
    }
    const read = async (): Promise<SetlistLibrary> => ({
      setlists: await db.setlists.toArray(),
      items: await db.setlist_items.toArray(),
      songs: await db.songs.toArray(),
      versions: await db.song_versions.toArray(),
    })
    return { repository, songId, groupId, id, read }
  }

  it('keeps the sung key and tempo when the song changes later', async () => {
    const { repository, songId, groupId, id, read } = await setup()
    const library = await read()
    await finishSetlist(repository, library.setlists[0], library)
    await repository.update('song', songId, { original_key: 'G', tempo_bpm: 90 })

    const done = await read()
    expect(done.setlists[0].status).toBe('done')
    expect(songHistory(done, songId, groupId, now).map((p) => p.key)).toEqual(['E', 'D'])
    const items = await repository.listSetlistItems(id)
    expect(items.map((i) => i.tempo_override)).toEqual([72, 72])
  })

  it('copies a setlist with its settings as a new draft without a date', async () => {
    const { repository, id, read } = await setup()
    await repository.update('setlist', id, { starts_at: now.toISOString(), status: 'ready' })
    const library = await read()
    const copyId = await copySetlist(repository, library.setlists[0], library.items)

    const copy = (await read()).setlists.find((s) => s.id === copyId)
    expect(copy).toMatchObject({ title: 'Неділя', status: 'draft', starts_at: null })
    const items = await repository.listSetlistItems(copyId)
    expect(items.map((i) => [i.position, i.key_override, i.note])).toEqual([
      [1, 'E', 'E'],
      [2, null, 'друга'],
    ])
    expect(await repository.listSetlistItems(id)).toHaveLength(2)
  })
})
