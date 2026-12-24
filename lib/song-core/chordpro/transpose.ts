import { keyPrefersFlats, semitonesBetween, transposeChord, transposeKey } from '../chords'
import { buildChordPro } from './build'
import { parseChordPro } from './parse'
import { parseDirective } from './syntax'
import type { Line } from './types'

/** Новий текст у тональності toKey. Збережені дані не змінює: що з ним робити, вирішує той, хто викликав. */
export function transposeChordPro(text: string, fromKey: string, toKey: string): string {
  const semitones = semitonesBetween(fromKey, toKey)
  if (fromKey === toKey) return text
  const preferFlats = keyPrefersFlats(toKey)
  const parsed = parseChordPro(text)

  // Перша {key} стає новою тональністю, наступні (модуляції) зсуваються разом із піснею.
  let first = true
  const raw = (line: string) => {
    const directive = parseDirective(line)
    if (directive?.name !== 'key' || !directive.value) return line
    if (first) {
      first = false
      return `{key: ${toKey}}`
    }
    try {
      return `{key: ${transposeKey(directive.value, semitones)}}`
    } catch {
      return line
    }
  }
  const transposeLine = (line: Line): Line => {
    if (line.kind === 'directive') return { ...line, raw: raw(line.raw) }
    if (line.kind !== 'lyrics') return line
    return {
      ...line,
      segments: line.segments.map((segment) =>
        segment.chord
          ? { ...segment, chord: transposeChord(segment.chord, semitones, { preferFlats }) }
          : segment
      ),
    }
  }

  const header = parsed.header?.map(raw)
  const sections = parsed.sections.map((section) => ({
    ...section,
    start: section.start?.map(raw),
    lines: section.lines.map(transposeLine),
    end: section.end?.map(raw),
  }))
  const meta = 'key' in parsed.meta ? { ...parsed.meta, key: toKey } : parsed.meta
  return buildChordPro({ ...parsed, meta, header, sections })
}
