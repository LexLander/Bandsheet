// Розпізнавання акордів у звичайному тексті, де вони не позначені дужками.

// Кириличні літери, які виглядають як латинські в назвах акордів («С», «А», «Н»).
const LOOKALIKES: Record<string, string> = {
  А: 'A',
  В: 'B',
  С: 'C',
  Е: 'E',
  Н: 'H',
  а: 'a',
  с: 'c',
  е: 'e',
  м: 'm',
  т: 'm',
}

const UNIT =
  '[A-H][#b]?(?:maj|min|dim|aug|sus|add|no|m|M|[2-79]|1[13]|[#b+°ø]|-(?=\\d)|\\(\\S*?\\))*(?:\\/[A-H][#b]?)?'
const CHORD = new RegExp(`^${UNIT}$`)
const TILES = new RegExp(UNIT, 'gy')

export type Token = { text: string; index: number }

export function tokenize(line: string): Token[] {
  return [...line.matchAll(/\S+/g)].map((match) => ({ text: match[0], index: match.index }))
}

const latin = (text: string) =>
  [...text]
    .map((letter) => LOOKALIKES[letter] ?? letter)
    .join('')
    .replaceAll('♯', '#')
    .replaceAll('♭', 'b')

/** Акорди одного слова: «Am», «[Dm]», «(A)», «D-A», «DH»; null, якщо це не акорди. */
export function chordsOf(word: string): string[] | null {
  const text = latin(word).replace(/^[[(](.*)[\])]$/, '$1')
  if (CHORD.test(text)) return [text]
  const parts = text.split('-').filter(Boolean)
  if (parts.length > 1 && parts.every((part) => CHORD.test(part))) return parts

  // Два акорди без пробілу між ними.
  const tiles: string[] = []
  TILES.lastIndex = 0
  while (TILES.lastIndex < text.length) {
    const match = TILES.exec(text)
    if (!match) return null
    tiles.push(match[0])
  }
  return tiles.length > 0 ? tiles : null
}

/** Риски, крапки й тире між акордами стають пробілами; позиції акордів не зсуваються. */
const blankSeparators = (line: string) =>
  line.replace(
    /:?\|+:?|\\+|\.{2,}|…|[-–—_]{2,}|\/{2,}|(?<=\s)[-–—/.](?=\s|$)|\.(?=\s|$)/g,
    (match) => ' '.repeat(match.length)
  )

export type ChordLine = {
  chords: { chord: string; index: number }[]
  /** Останнє слово, що не є акордом: «Bass:(C-H-A-G)», «x2». */
  note?: string
}

export function parseChordLine(line: string): ChordLine | null {
  const chords: ChordLine['chords'] = []
  const other: string[] = []
  const tokens = tokenize(blankSeparators(line))
  for (const { text, index } of tokens) {
    const found = chordsOf(text)
    if (found) chords.push(...found.map((chord) => ({ chord, index })))
    else other.push(text)
  }
  if (chords.length === 0) return null
  if (other.length === 0) return { chords }
  if (other.length > 1 || other[0] !== tokens.at(-1)?.text) return null
  const isRepeat = /^\(?[xх×]?\d+[xх×]?\)?$/i.test(other[0])
  return isRepeat || chords.length >= 3 ? { chords, note: other[0] } : null
}
