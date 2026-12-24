// Акорд = корінь + суфікс + бас. Транспонування змінює лише корінь і бас.

import { ChordType, Key, Midi, Note } from 'tonal'

export type Chord = {
  /** Порожній, якщо запис не вдалося розібрати. */
  root: string
  suffix: string
  bass?: string
  /** Як було записано в тексті. */
  raw: string
  /** false: запис не розібрано або суфікса немає в палітрі. */
  known: boolean
}

/** Другий і третій рівні палітри; перший — tonal.js. */
export type Palette = {
  /** Особисті суфікси користувача. */
  suffixes?: readonly string[]
  /** chord_overrides версії: акорди саме цієї пісні. */
  overrides?: Readonly<Record<string, string>>
}

const SYSTEM_SUFFIXES = new Set(ChordType.all().flatMap((type) => type.aliases))

const CHORD = /^([A-H])([#♯b♭]?)(.*?)(?:\/([A-H])([#♯b♭]?))?$/
const KEY = /^([A-H])([#♯b♭]?)\s*(m|min|minor|maj|major)?$/

/** H — німецький запис B; ♯ і ♭ приводимо до # і b. */
function note(letter: string, accidental = ''): string {
  return (letter === 'H' ? 'B' : letter) + accidental.replace('♯', '#').replace('♭', 'b')
}

export function parseChord(raw: string, palette: Palette = {}): Chord {
  const match = CHORD.exec(raw.trim())
  if (!match) return { root: '', suffix: raw.trim(), raw, known: false }

  const [, letter, accidental, suffix, bassLetter, bassAccidental] = match
  const chord: Chord = { root: note(letter, accidental), suffix, raw, known: false }
  if (bassLetter) chord.bass = note(bassLetter, bassAccidental)
  chord.known =
    SYSTEM_SUFFIXES.has(suffix) ||
    (palette.suffixes?.includes(suffix) ?? false) ||
    Object.hasOwn(palette.overrides ?? {}, raw.trim()) ||
    Object.hasOwn(palette.overrides ?? {}, formatChord(chord))
  return chord
}

/** Єдине місце, де акорд перетворюється на текст для показу. */
export function formatChord(chord: Chord): string {
  return chord.root + chord.suffix + (chord.bass ? `/${chord.bass}` : '')
}

function transposeNote(name: string, semitones: number, preferFlats: boolean): string {
  return Midi.midiToNoteName(60 + mod12(Note.chroma(name)! + semitones), {
    sharps: !preferFlats,
    pitchClass: true,
  })
}

export function transposeChord(
  chord: Chord,
  semitones: number,
  opts: { preferFlats?: boolean } = {}
): Chord {
  if (!chord.root) return chord
  const preferFlats = opts.preferFlats ?? `${chord.root}${chord.bass ?? ''}`.includes('b')
  const result: Chord = { ...chord, root: transposeNote(chord.root, semitones, preferFlats) }
  if (chord.bass) result.bass = transposeNote(chord.bass, semitones, preferFlats)
  result.raw = formatChord(result)
  return result
}

function parseKey(key: string): { tonic: string; minor: boolean } | null {
  const match = KEY.exec(key.trim())
  if (!match) return null
  return {
    tonic: note(match[1], match[2]),
    minor: match[3] === 'm' || !!match[3]?.startsWith('min'),
  }
}

/** Допустимий запис тональності: C, F#, Bb, Am, F#m… */
export function isValidKey(key: string): boolean {
  return parseKey(key) !== null
}

function requireKey(key: string) {
  const parsed = parseKey(key)
  if (!parsed) throw new Error(`Invalid key: ${key}`)
  return parsed
}

/** Чи пишуться акорди цієї тональності з бемолями: F, Bb, Eb, Dm, Gm… */
export function keyPrefersFlats(key: string): boolean {
  const parsed = parseKey(key)
  if (!parsed) return false
  const { tonic, minor } = parsed
  return (minor ? Key.minorKey(tonic) : Key.majorKey(tonic)).alteration < 0
}

/** Найкоротший зсув між тоніками: від -5 до 6. Лад не враховується. */
export function semitonesBetween(fromKey: string, toKey: string): number {
  const up = mod12(Note.chroma(requireKey(toKey).tonic)! - Note.chroma(requireKey(fromKey).tonic)!)
  return up > 6 ? up - 12 : up
}

// Для кожної висоти — та назва тональності, у якій менше знаків.
const MAJOR_KEYS = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B']
const MINOR_KEYS = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'G#', 'A', 'Bb', 'B']

export function transposeKey(key: string, semitones: number): string {
  const { tonic, minor } = requireKey(key)
  const index = mod12(Note.chroma(tonic)! + semitones)
  return minor ? `${MINOR_KEYS[index]}m` : MAJOR_KEYS[index]
}

/** Тональність аплікатури: E з каподастром на 2 ладу грають як D. */
export function shapeKeyForCapo(concertKey: string, capo: number): string {
  return capo === 0 ? concertKey : transposeKey(concertKey, -capo)
}

function mod12(value: number): number {
  return ((value % 12) + 12) % 12
}
