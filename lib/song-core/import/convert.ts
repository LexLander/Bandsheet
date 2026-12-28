// «Акорди над текстом» → ChordPro. В основі логіка chordpro-converter.html.

import { parseHeading } from '../chordpro/syntax'
import { isValidKey } from '../chords'
import { chordsOf, parseChordLine, tokenize, type ChordLine } from './chordTokens'

export type ImportMeta = {
  title?: string
  authors?: string[]
  key?: string
  tempo?: number
  time?: string
  /** Інший розмір, указаний у тому самому тексті. */
  otherTime?: string
  capo?: number
}

const META_LINES: [keyof ImportMeta, RegExp][] = [
  ['key', /^(?:key|тональн\p{L}*|тон)\s*[:=–-]?\s*([A-HАВСЕН]\S*)$/iu],
  ['tempo', /^(?:tempo|темп|bpm)\s*[:=–-]?\s*(\d{2,3})(?:\s*bpm)?$/iu],
  ['tempo', /^(\d{2,3})\s*bpm$/iu],
  ['time', /^(?:time|розмір|размер)\s*[:=–-]?\s*(\d{1,2}\/\d{1,2})$/iu],
  ['capo', /^(?:capo|каподастр|капо)\s*[:=–-]?\s*(\d{1,2})(?:\s*(?:лад|fret))?$/iu],
]

function readMeta(line: string, meta: ImportMeta): boolean {
  for (const [name, pattern] of META_LINES) {
    const value = pattern.exec(line.trim())?.[1]
    if (!value) continue
    if (name === 'key') {
      const key = chordsOf(value)?.[0]
      if (!key || !isValidKey(key)) return false
      meta.key ??= key
    } else if (name === 'time') {
      meta.time ??= value
      if (value !== meta.time) meta.otherTime ??= value
    } else if (name === 'tempo') meta.tempo ??= Number(value)
    else if (name === 'capo') meta.capo ??= Number(value)
    return true
  }
  return false
}

const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI']

/** «Приспів:», «[Припев:]», «3 куплет», «[II.]», а також «Intro: C Am», де далі йдуть акорди. */
export function readHeading(line: string, verse: string): { name: string; rest: string } | null {
  const text = line
    .trim()
    .replace(/^\[([^\]]*)\]$/, '$1')
    .trim()
  const bare = text.replace(/\s*[:.]$/, '')
  if (parseHeading(bare)) return { name: bare, rest: '' }
  const roman = ROMAN.indexOf(bare)
  if (roman >= 0 && bare !== text) return { name: `${verse} ${roman + 1}`, rest: '' }

  const words = /^((?:\d+\s+)?\p{L}+(?:\s+\d+)?)(\s*:|\s)\s*(.+)$/u.exec(text)
  if (!words || !parseHeading(words[1])) return null
  // Без двокрапки це заголовок, лише якщо далі самі акорди: «Куплет Gm C | Dm».
  return words[2].includes(':') || parseChordLine(words[3])
    ? { name: words[1], rest: words[3] }
    : null
}

/** Уточнення після назви: «Intro: (bpm 140, 3/4)» — темп і розмір, «Приспів: (2Х)» — частина назви. */
function readNote(name: string, rest: string, meta: ImportMeta): string | null {
  const note = /^\((.*)\)$/.exec(rest.trim())?.[1]
  if (note === undefined || parseChordLine(rest)) return null
  const left = note
    .split(',')
    .map((part) => part.replace(/\s+/g, ' ').trim())
    .filter((part) => part && !readMeta(part, meta) && !readMeta(`time ${part}`, meta))
  const full = left.length > 0 ? `${name} (${left.join(', ')})` : name
  return parseHeading(full) ? full : null
}

/** «1. Текст» або «2)Текст»: номер куплета на початку рядка. */
const VERSE_NUMBER = /^(\s*)(\d{1,2})\s*[.)]\s*(?=\p{L})/u

const wordStarts = (lyric: string) => tokenize(lyric).map((token) => token.index)

const indentOf = (line: string) => line.length - line.trimStart().length

/** Чи втратив рядок акордів свої відступи: усі розділено одним пробілом, а текст довший. */
function isCollapsed({ chords }: ChordLine, line: string, lyric: string) {
  const text = line.trim()
  return chords.length > 1 && !/\s{2,}/.test(text) && lyric.trim().length > text.length * 1.3
}

const isVowel = (letter: string | undefined) => !!letter && /[аеєиіїоуюяёыэaeiouy]/i.test(letter)
const isLetter = (letter: string | undefined) => !!letter && /\p{L}/u.test(letter)

/** Початок складу, у який потрапив акорд: «Свят|ой» → «Свя|той». */
function syllableStart(index: number, lyric: string, wordStart: number): number {
  let vowel = index
  while (isLetter(lyric[vowel]) && !isVowel(lyric[vowel])) vowel += 1
  if (!isVowel(lyric[vowel])) {
    // Голосної далі немає: це кінець попереднього складу.
    vowel = index
    while (vowel > wordStart && !isVowel(lyric[vowel])) vowel -= 1
    if (!isVowel(lyric[vowel])) return index
  }
  const hasConsonant = isLetter(lyric[vowel - 1]) && !isVowel(lyric[vowel - 1])
  const start = hasConsonant && !/[ьъ]/i.test(lyric[vowel - 1]) ? vowel - 1 : vowel
  // Перший склад починається разом зі словом.
  return [...lyric.slice(wordStart, start)].some(isVowel) ? start : wordStart
}

function placeByColumn(index: number, lyric: string, starts: number[]): number {
  if (index >= lyric.trimEnd().length) return lyric.length
  const near = starts.find((start) => Math.abs(start - index) <= 1)
  if (near !== undefined) return near
  // Над пробілом: акорд належить наступному слову. Усередині слова — складу.
  if (/\s/.test(lyric[index])) return starts.find((start) => start > index) ?? lyric.length
  return syllableStart(index, lyric, starts.findLast((start) => start < index) ?? 0)
}

/** Відступи втрачено: розподіляємо акорди за словами пропорційно до їхнього місця в рядку. */
function placeByRatio(chords: ChordLine['chords'], line: string, lyric: string, starts: number[]) {
  const offset = indentOf(line)
  const length = line.trim().length
  let used = -1
  return chords.map(({ index }) => {
    const target = ((index - offset) / length) * lyric.length
    let word = 0
    starts.forEach((start, i) => {
      if (Math.abs(start - target) < Math.abs(starts[word] - target)) word = i
    })
    word = Math.max(word, used + 1)
    used = word
    return starts[word] ?? lyric.length
  })
}

function mergeLines(chordLine: ChordLine, line: string, lyric: string): string {
  const starts = wordStarts(lyric)
  const places = isCollapsed(chordLine, line, lyric)
    ? placeByRatio(chordLine.chords, line, lyric, starts)
    : chordLine.chords.map(({ index }) => placeByColumn(index, lyric, starts))

  let result = ''
  let position = 0
  chordLine.chords.forEach(({ chord }, i) => {
    const place = Math.max(position, places[i])
    result += lyric.slice(position, place)
    if (place >= lyric.length && result.trim() && !/[\s\]]$/.test(result)) result += ' '
    result += `[${chord}]`
    position = place
  })
  return (result + lyric.slice(position)).trim()
}

const chordsOnly = ({ chords }: ChordLine) => chords.map(({ chord }) => `[${chord}]`).join(' ')

const expandTabs = (line: string) => {
  let result = ''
  for (const letter of line) {
    result += letter === '\t' ? ' '.repeat(8 - (result.length % 8)) : letter
  }
  return result
}

export function toLines(text: string): string[] {
  return text
    .replace(/\u00a0/g, ' ')
    .split(/\r\n|\r|\n|\u2028|\v/)
    .map((line) => expandTabs(line).trimEnd())
}

const hasInlineChords = (line: string) =>
  [...line.matchAll(/\[([^[\]]+)\]/g)].some((match) => chordsOf(match[1])) &&
  line.replace(/\[[^[\]]*\]/g, '').trim() !== ''

export function convertChordsOverText(text: string): { chordpro: string; meta: ImportMeta } {
  const lines = toLines(text)
  const verse = /[а-яіїєґ]/i.test(text) ? 'Куплет' : 'Verse'
  const meta: ImportMeta = {}
  const output: string[] = []
  const heading = (name: string) => output.push(`{comment: ${name}}`)

  /** Текст рядка без номера куплета; номер стає заголовком, а стовпці не зсуваються. */
  const lyricOf = (line: string) => {
    const match = VERSE_NUMBER.exec(line)
    if (!match) return line
    heading(`${verse} ${match[2]}`)
    return line.replace(VERSE_NUMBER, (prefix) => ' '.repeat(prefix.length))
  }
  const isLyric = (line: string | undefined): line is string =>
    !!line?.trim() &&
    !hasInlineChords(line) &&
    !/^[\s\-–—_=*]+$/.test(line) &&
    !parseChordLine(line) &&
    !readHeading(line, verse)

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i]
    if (!line.trim() || /^[\s\-–—_=*]+$/.test(line)) {
      if (output.length > 0 && output.at(-1) !== '') output.push('')
      continue
    }
    if (hasInlineChords(line)) {
      output.push(line.trim())
      continue
    }
    const chordLine = parseChordLine(line)
    if (chordLine) {
      const next = lines[i + 1]
      if (isLyric(next)) {
        const lyric = lyricOf(next)
        if (chordLine.note) output.push(`{comment: ${chordLine.note}}`)
        output.push(mergeLines(chordLine, line, lyric))
        i += 1
      } else {
        output.push(chordsOnly(chordLine) + (chordLine.note ? ` ${chordLine.note}` : ''))
      }
      continue
    }
    if (readMeta(line, meta)) continue

    const found = readHeading(line, verse)
    if (found) {
      const noted = readNote(found.name, found.rest, meta)
      heading(noted ?? found.name)
      if (found.rest && !noted) {
        const rest = parseChordLine(found.rest)
        output.push(rest ? chordsOnly(rest) + (rest.note ? ` ${rest.note}` : '') : found.rest)
      }
      continue
    }
    // «1:Am7 | Em7 | D»: акорди куплета, записані окремо від тексту.
    const labelled = /^\s*(\d{1,2})\s*:\s*(.+)$/.exec(line)
    const labelledChords = labelled && parseChordLine(labelled[2])
    if (labelledChords) output.push(`${labelled[1]}: ${chordsOnly(labelledChords)}`)
    else output.push(lyricOf(line).trim())
  }
  while (output.at(-1) === '') output.pop()
  return { chordpro: output.join('\n'), meta }
}
