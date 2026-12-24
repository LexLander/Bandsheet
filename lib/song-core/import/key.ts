// Припущення про тональність і німецький запис. Це лише підказка: вирішує користувач.

import { Note } from 'tonal'
import { parseChord, transposeKey } from '../chords'

type Quality = 'major' | 'minor' | 'dim'

const DEGREES: Record<'major' | 'minor', Record<number, Quality[]>> = {
  major: {
    0: ['major'],
    2: ['minor'],
    4: ['minor'],
    5: ['major'],
    7: ['major'],
    9: ['minor'],
    11: ['dim'],
  },
  minor: {
    0: ['minor'],
    2: ['dim'],
    3: ['major'],
    5: ['minor'],
    7: ['minor', 'major'],
    8: ['major'],
    10: ['major'],
  },
}

function quality(suffix: string): Quality {
  if (/^(dim|°|ø|m7b5)/.test(suffix)) return 'dim'
  return /^(m(?!aj)|min)/.test(suffix) ? 'minor' : 'major'
}

/** Найкраща тональність за сумою збігів; перший і останній акорди важать більше. */
export function scoreKeys(chords: string[]): { key: string; score: number } | null {
  const parsed = chords
    .map((raw) => parseChord(raw))
    .filter((chord) => chord.root)
    .map((chord) => ({ pitch: Note.chroma(chord.root)!, quality: quality(chord.suffix) }))
  if (parsed.length === 0) return null

  let best: { key: string; score: number } | null = null
  for (let tonic = 0; tonic < 12; tonic += 1) {
    for (const mode of ['major', 'minor'] as const) {
      const fits = (chord: (typeof parsed)[number]) =>
        DEGREES[mode][(chord.pitch - tonic + 12) % 12]?.includes(chord.quality) ?? false
      const isTonic = (chord: (typeof parsed)[number] | undefined) =>
        chord?.pitch === tonic && chord.quality === mode
      let score = parsed.filter(fits).length
      if (parsed.some(isTonic)) score += 2
      if (isTonic(parsed[0])) score += 1.5
      if (isTonic(parsed.at(-1))) score += 2
      if (!best || score > best.score) {
        best = { key: transposeKey(mode === 'major' ? 'C' : 'Cm', tonic), score }
      }
    }
  }
  return best
}

const isB = (note: string) => /^B(?!b)/.test(note)
const notesOf = (chord: string) => chord.split('/')

export const hasPlainB = (chords: string[]) => chords.some((chord) => notesOf(chord).some(isB))

/** H → B, а якщо B у цьому файлі означає сі-бемоль, то B → Bb. */
export function respell(chord: string, flatB: boolean): string {
  return notesOf(chord)
    .map((note) => {
      if (/^H/.test(note)) return `B${note.slice(1)}`
      return flatB && isB(note) ? `Bb${note.slice(1)}` : note
    })
    .join('/')
}

/** У німецькому записі H — це сі, а B — сі-бемоль. Чи схоже, що файл саме такий? */
export function guessFlatB(chords: string[]): boolean {
  if (!hasPlainB(chords)) return false
  const notes = chords.flatMap(notesOf)
  if (notes.some((note) => /^Bb/.test(note))) return false
  if (notes.some((note) => /^H/.test(note))) return true
  const score = (flatB: boolean) => scoreKeys(chords.map((c) => respell(c, flatB)))?.score ?? 0
  return score(true) > score(false)
}
