import type { SongVersion } from '../model'
import { deriveVersionFields } from './arrangement'

type VersionRow = Pick<
  SongVersion,
  'id' | 'chordpro' | 'sections' | 'arrangement' | 'chord_overrides'
>

/** Що змінити у версії, щоб її секції відповідали тексту; null, якщо вже відповідають. */
export function planVersionBackfill(version: VersionRow) {
  const { unknownChords, ...derived } = deriveVersionFields(version.chordpro, version.arrangement, {
    overrides: version.chord_overrides,
  })
  const stored = { sections: version.sections, arrangement: version.arrangement }
  const changed = canonical(derived) !== canonical(stored)
  return { update: changed ? derived : null, unknownChords }
}

/** jsonb не зберігає порядок ключів, тому порівнюємо з відсортованими. */
function canonical(value: unknown): string {
  return JSON.stringify(value, (_key, item) =>
    item && typeof item === 'object' && !Array.isArray(item)
      ? Object.fromEntries(Object.entries(item).sort(([a], [b]) => (a < b ? -1 : 1)))
      : item
  )
}
