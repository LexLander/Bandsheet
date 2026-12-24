// Підготовка версії до показу: тональність, каподастр, порядок секцій. Збережені дані не змінює.

import { isValidKey, shapeKeyForCapo } from '../chords'
import type { Song, SongVersion } from '../model'
import { expandArrangement } from './arrangement'
import { parseChordPro } from './parse'
import { transposeChordPro } from './transpose'
import type { Section } from './types'

export type SongDisplay = {
  /** Як звучить; null, якщо тональність ніде не вказано: тоді акорди показуються як записані. */
  concertKey: string | null
  /** Як грати з каподастром; збігається з concertKey, якщо каподастра немає. */
  shapeKey: string | null
  capo: number
  sections: Section[]
}

type Options = { displayKey?: string; arrangement?: string[]; capo?: number }

export function prepareSongDisplay(
  song: Pick<Song, 'original_key'>,
  version: Pick<SongVersion, 'key' | 'capo' | 'chordpro' | 'arrangement'>,
  options: Options = {}
): SongDisplay {
  const original = parseChordPro(version.chordpro)
  // Текст записано в тональності версії, а якщо її немає — у тональності пісні.
  const storedKey =
    [version.key, song.original_key, original.meta.key].find((key) => key && isValidKey(key)) ??
    null
  const capo = Math.max(0, options.capo ?? version.capo ?? 0)
  const arrangement = options.arrangement ?? version.arrangement
  if (!storedKey) {
    const sections = expandArrangement(original.sections, arrangement)
    return { concertKey: null, shapeKey: null, capo, sections }
  }

  const { displayKey } = options
  const concertKey = displayKey && isValidKey(displayKey) ? displayKey : storedKey
  const shapeKey = shapeKeyForCapo(concertKey, capo)
  const shown = parseChordPro(transposeChordPro(version.chordpro, storedKey, shapeKey))
  // Мітки беремо з оригіналу: після транспонування A# і Bb стають однаковими,
  // і різні секції могли б отримати одну мітку.
  const sections = shown.sections.map((section, index) => ({
    ...section,
    label: original.sections[index].label,
  }))
  return { concertKey, shapeKey, capo, sections: expandArrangement(sections, arrangement) }
}
