import type { Palette } from '../chords'
import { sectionContent } from './labels'
import { parseChordPro } from './parse'
import type { Section } from './types'

/** Те, що зберігається в song_versions.sections: без рядків, потрібних лише для збирання. */
export type StoredSection = Pick<Section, 'label' | 'type' | 'name' | 'lines'>

function byLabel<T extends StoredSection>(sections: T[]): Map<string, T> {
  const result = new Map<string, T>()
  for (const section of sections) {
    const known = result.get(section.label)
    if (!known || (!sectionContent(known.lines) && sectionContent(section.lines))) {
      result.set(section.label, section)
    }
  }
  return result
}

/** Секції в порядку виконання; порожній порядок = як у тексті. Невідомі мітки пропускаються. */
export function expandArrangement<T extends StoredSection>(
  sections: T[],
  arrangement: string[]
): T[] {
  const known = byLabel(sections)
  const order = arrangement.length > 0 ? arrangement : sections.map((section) => section.label)
  return order.flatMap((label) => known.get(label) ?? [])
}

/** Мітки порядку, для яких немає секції, без повторів. */
export function validateArrangement(sections: StoredSection[], arrangement: string[]): string[] {
  const known = new Set(sections.map((section) => section.label))
  return [...new Set(arrangement)].filter((label) => !known.has(label))
}

/** Поля версії, які виводяться з ChordPro. Уже заданий порядок виконання не змінюється. */
export function deriveVersionFields(
  chordpro: string,
  arrangement: string[] = [],
  palette: Palette = {}
): { sections: StoredSection[]; arrangement: string[]; unknownChords: string[] } {
  const parsed = parseChordPro(chordpro, palette)
  return {
    sections: [...byLabel(parsed.sections).values()].map(({ label, type, name, lines }) => ({
      label,
      type,
      name,
      lines,
    })),
    arrangement:
      arrangement.length > 0 ? arrangement : parsed.sections.map((section) => section.label),
    unknownChords: parsed.unknownChords,
  }
}
