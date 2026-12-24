// Версії однієї пісні: оригінал, переклади, аранжування.

import { deriveVersionFields, transposeChordPro } from './chordpro'
import { isValidKey } from './chords'
import type { Song, SongVersion, SongVersionKind } from './model'
import type { NewEntity, SongCoreRepository } from './store/repository'

type KeySource = Pick<SongVersion, 'key'>

/** Оригінал пісні; якщо його не позначено — найдавніша версія. */
export function originalOf(versions: SongVersion[]): SongVersion | undefined {
  return versions.find((version) => version.kind === 'original') ?? versions[0]
}

/** Тональність, у якій записано текст версії; null, якщо її ще не вказано. */
export function versionKey(song: Pick<Song, 'original_key'>, version: KeySource): string | null {
  const key = version.key ?? song.original_key
  return key && isValidKey(key) ? key : null
}

export type VersionOptions = {
  kind: SongVersionKind
  language: string
  label?: string | null
  /** Нова тональність: акорди транспонуються, слова не змінюються. */
  toKey?: string
}

/** Копія версії, яку далі правлять окремо. */
export function copyVersion(
  song: Pick<Song, 'original_key'>,
  source: SongVersion,
  { kind, language, label, toKey }: VersionOptions
): NewEntity<'song_version'> {
  const fromKey = versionKey(song, source)
  const transposed = !!toKey && !!fromKey && toKey !== fromKey
  const chordpro = transposed ? transposeChordPro(source.chordpro, fromKey, toKey) : source.chordpro
  return {
    song_id: source.song_id,
    kind,
    language,
    label: label?.trim() || null,
    key: transposed ? toKey : source.key,
    // Каподастр і свої акорди підібрано під стару тональність.
    capo: transposed ? null : source.capo,
    chord_overrides: transposed ? {} : source.chord_overrides,
    chordpro,
    sections: deriveVersionFields(chordpro).sections,
    arrangement: source.arrangement,
  }
}

/** Назви секцій, які є в оригіналі, але не в перекладі. */
export function missingSections(
  original: Pick<SongVersion, 'chordpro'>,
  version: Pick<SongVersion, 'chordpro'>
): string[] {
  const labels = new Set(deriveVersionFields(version.chordpro).sections.map((s) => s.label))
  return deriveVersionFields(original.chordpro)
    .sections.filter((section) => section.type !== 'other' && !labels.has(section.label))
    .map((section) => section.name || section.label)
}

/**
 * Приєднує іншу пісню: її версії копіюються сюди, а сама вона переходить в архів.
 * Нічого не видаляється, тому сетлисти з приєднаною піснею працюють далі.
 */
export async function attachSong(
  repository: Pick<SongCoreRepository, 'create' | 'update' | 'listVersions'>,
  target: Song,
  source: Song
): Promise<string | undefined> {
  const original = originalOf(await repository.listVersions(target.id))
  let first: string | undefined
  for (const version of await repository.listVersions(source.id)) {
    const translated = !!original && original.language !== version.language
    const copy = copyVersion(source, version, {
      kind: translated ? 'translation' : 'arrangement',
      language: version.language,
      // Назва приєднаної пісні часто є перекладом назви.
      label: version.label ?? source.title,
    })
    const id = await repository.create('song_version', {
      ...copy,
      song_id: target.id,
      key: version.key ?? source.original_key,
    })
    first ??= id
  }
  if (first) await repository.update('song', source.id, { status: 'archived' })
  return first
}
