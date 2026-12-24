import 'fake-indexeddb/auto'
import { randomUUID } from 'node:crypto'
import { afterEach, describe, expect, it } from 'vitest'
import type { Song, SongVersion } from '@/lib/song-core/model'
import { SongCoreDb } from '@/lib/song-core/store/db'
import { SongCoreRepository } from '@/lib/song-core/store/repository'
import { attachSong, copyVersion, missingSections, versionKey } from '@/lib/song-core/versions'

const source = {
  id: 'v',
  song_id: 's',
  language: 'uk',
  kind: 'original',
  key: null,
  capo: 2,
  chordpro: '{comment: Приспів}\n[D]Слова [A/C#]далі',
  arrangement: ['C', 'C'],
  chord_overrides: { D: 'xx0232' },
} as unknown as SongVersion

describe('copyVersion', () => {
  it('copies the text for a translation and keeps the song key', () => {
    const copy = copyVersion({ original_key: 'D' }, source, {
      kind: 'translation',
      language: 'en',
      label: '  ',
    })
    expect(copy).toMatchObject({
      song_id: 's',
      kind: 'translation',
      language: 'en',
      label: null,
      key: null,
      capo: 2,
      chordpro: source.chordpro,
      arrangement: ['C', 'C'],
      chord_overrides: source.chord_overrides,
    })
    expect(copy.sections).toEqual([expect.objectContaining({ label: 'C' })])
  })

  it('transposes chords into a new key and drops what fits only the old one', () => {
    const options = { kind: 'arrangement' as const, language: 'uk', toKey: 'F' }
    expect(copyVersion({ original_key: 'D' }, source, options)).toMatchObject({
      key: 'F',
      capo: null,
      chordpro: '{comment: Приспів}\n[F]Слова [C/E]далі',
      chord_overrides: {},
    })
    // Без відомої тональності транспонувати нема від чого.
    expect(copyVersion({ original_key: null }, source, options)).toMatchObject({
      key: null,
      chordpro: source.chordpro,
    })
  })
})

it('uses the key of the version, then of the song', () => {
  expect(versionKey({ original_key: 'D' }, { key: 'E' })).toBe('E')
  expect(versionKey({ original_key: 'D' }, { key: null })).toBe('D')
  expect(versionKey({ original_key: null }, { key: null })).toBeNull()
})

it('lists sections the translation does not have', () => {
  const original = { chordpro: '{c: Куплет 1}\nА\n{c: Приспів}\nБ\n{c: Бридж}\nВ' }
  expect(missingSections(original, { chordpro: '{c: Verse 1}\nA\n{c: Chorus}\nB' })).toEqual([
    'Бридж',
  ])
  expect(missingSections(original, original)).toEqual([])
})

describe('attachSong', () => {
  let db: SongCoreDb
  afterEach(() => db.delete())

  it('copies versions with their own key and archives the attached song', async () => {
    db = new SongCoreDb(randomUUID())
    const repository = new SongCoreRepository(db, 'me')
    const add = async (title: string, original_key: string, language: string) => {
      const id = await repository.create('song', { title, original_key })
      await repository.create('song_version', { song_id: id, language, chordpro: '[C]Слово' })
      return (await repository.get('song', id)) as Song
    }
    const target = await add('Світло', 'D', 'uk')
    const other = await add('Light', 'C', 'en')

    const [version] = await repository.listVersions(other.id)
    const media = { song_id: other.id, kind: 'reference' as const, title: 'Запис' }
    await repository.create('media_item', {
      ...media,
      version_id: version.id,
      source: { type: 'link', url: 'https://youtu.be/x' },
    })
    await repository.create('media_item', {
      ...media,
      source: { type: 'upload', storageKey: `${other.id}/x.mp3`, sizeBytes: 1 },
    })

    const id = await attachSong(repository, target, other)
    expect(await repository.listMedia(target.id)).toEqual([
      expect.objectContaining({ title: 'Запис', version_id: id, key: 'C' }),
    ])
    const versions = await repository.listVersions(target.id)
    expect(versions).toHaveLength(2)
    expect(versions.find((version) => version.id === id)).toMatchObject({
      kind: 'translation',
      language: 'en',
      label: 'Light',
      key: 'C',
    })
    // Сама пісня та її версія лишаються для старих сетлистів.
    expect(await repository.get('song', other.id)).toMatchObject({ status: 'archived' })
    expect(await repository.listVersions(other.id)).toHaveLength(1)
  })

  it('does not archive a song without versions', async () => {
    db = new SongCoreDb(randomUUID())
    const repository = new SongCoreRepository(db, 'me')
    const [a, b] = await Promise.all(
      ['А', 'Б'].map((title) => repository.create('song', { title }))
    )
    const [target, empty] = await Promise.all([a, b].map((id) => repository.get('song', id)))
    expect(await attachSong(repository, target!, empty!)).toBeUndefined()
    expect(await repository.get('song', b)).toMatchObject({ status: 'draft' })
  })
})
