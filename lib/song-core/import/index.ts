// Спільний конвеєр імпорту: текст із будь-якого джерела → чернетка пісні.

import { parseChordPro, transposeChordPro } from '../chordpro'
import { parseDirective } from '../chordpro/syntax'
import { isValidKey, transposeKey } from '../chords'
import { chordsOf, parseChordLine } from './chordTokens'
import { convertChordsOverText, readHeading, toLines, type ImportMeta } from './convert'
import { guessFlatB, hasPlainB, respell, scoreKeys } from './key'

export { findDuplicate, type Duplicate } from './duplicates'
export { readSongFile, type SongFile, type UnreadableFile } from './files'

export type ImportLanguage = 'uk' | 'ru' | 'en'

export type ImportedSong = {
  title: string
  authors: string[]
  chordpro: string
  language: ImportLanguage
  /** Лише те, що прямо написано у файлі. */
  key: string | null
  tempo: number | null
  time: string | null
  /** У тексті вказано два різні розміри: який правильний, вирішує людина. */
  otherTime: string | null
  capo: number | null
  /** Акорди у файлі — аплікатура з каподастром; тут їх уже перераховано у звучання. */
  capoShapes: boolean
  /** Припущення за акордами, потребує підтвердження. */
  suggestedKey: string | null
  unknownChords: string[]
  /** У файлі є B: це може бути сі або, у німецькому записі, сі-бемоль. */
  hasPlainB: boolean
  flatB: boolean
}

function isChordPro(lines: string[]): boolean {
  if (lines.some((line) => parseDirective(line))) return true
  const inline = lines.filter((line) =>
    [...line.matchAll(/\[([^[\]]+)\]/g)].some((match) => chordsOf(match[1]))
  )
  // «Куплет 1:» без директиви перетворює на заголовок конвертер, готові [акорди] він не чіпає.
  const plain = lines.filter((line) => !line.includes('['))
  return inline.length > 0 && !plain.some((line) => parseChordLine(line) || readHeading(line, ''))
}

/** Як у перенесенні старих пісень (міграція 027), але переважно латиниця — англійська. */
function guessLanguage(chordpro: string): ImportLanguage {
  const text = chordpro.replace(/\[[^\]]*\]|\{[^}]*\}/g, '')
  const count = (letters: RegExp) => text.match(letters)?.length ?? 0
  if (count(/[a-z]/gi) > count(/[а-яіїєґё]/gi)) return 'en'
  if (/[іїєґ]/i.test(text)) return 'uk'
  if (/[ыэъё]/i.test(text)) return 'ru'
  return 'uk'
}

const NOISE = /(?:^|\s)(?:акорди|аккорды|chords|текст и аккорды|аккорды и текст песни)(?=\s|$)/giu

/** «Кадош аккорды.docx» → «Кадош» */
export function titleFromFileName(name: string): string {
  const base = name
    .split('/')
    .at(-1)!
    .replace(/\.[^.]+$/, '')
  const title = base.replace(/_/g, ' ').replace(NOISE, ' ').replace(/\s+/g, ' ').trim()
  return title || base
}

const comparable = (text: string) =>
  text
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()

/** Перший рядок — назва, якщо за ним порожній рядок або він повторює назву файлу. */
function splitTitle(
  text: string,
  fileTitle: string | null
): { title: string | null; body: string } {
  const lines = toLines(text)
  const first = lines.findIndex((line) => line.trim() !== '')
  const line = lines[first]?.trim()
  if (
    !line ||
    line.length > 80 ||
    parseChordLine(line) ||
    readHeading(line, '') ||
    /^[[\d]|:$/.test(line)
  ) {
    return { title: null, body: text }
  }
  const standsAlone = lines[first + 1]?.trim() === '' && lines.slice(first + 2).some(Boolean)
  const repeatsFile = fileTitle !== null && comparable(fileTitle) === comparable(line)
  return standsAlone || repeatsFile
    ? { title: line.replace(NOISE, ' ').trim() || line, body: lines.slice(first + 1).join('\n') }
    : { title: null, body: text }
}

const positive = (value: string | undefined) => {
  const number = Number.parseInt(value ?? '', 10)
  return Number.isNaN(number) ? undefined : number
}

const AUTHOR = new Set(['author', 'artist', 'composer', 'lyricist'])

/** {author: …} пише WorshipTools, решта — стандартні директиви ChordPro. */
function readAuthors(lines: string[]): string[] {
  const names = lines.flatMap((line) => {
    const directive = parseDirective(line)
    return directive && AUTHOR.has(directive.name) ? directive.value.split(/[,;]/) : []
  })
  return [...new Set(names.map((name) => name.trim()).filter(Boolean))]
}

function readChordPro(text: string): { chordpro: string; meta: ImportMeta } {
  const chordpro = text.replace(/\r\n?/g, '\n').trimEnd()
  const { title, key, tempo, time, capo } = parseChordPro(chordpro).meta
  return {
    chordpro,
    meta: {
      title,
      authors: readAuthors(toLines(chordpro)),
      key,
      time,
      tempo: positive(tempo),
      capo: positive(capo),
    },
  }
}

export type ImportOptions = {
  fileName?: string
  flatB?: boolean
  /** За замовчуванням так: із каподастром зазвичай пишуть те, що грають, а не те, що звучить. */
  capoShapes?: boolean
}

export function importSong(source: string, options: ImportOptions = {}): ImportedSong {
  const text = source.replace(/^\uFEFF/, '')
  const fileTitle = options.fileName ? titleFromFileName(options.fileName) : null
  const ready = isChordPro(toLines(text))
  const { title, body } = ready ? { title: null, body: text } : splitTitle(text, fileTitle)
  const { chordpro, meta } = ready ? readChordPro(body) : convertChordsOverText(body)

  const chords = [...chordpro.matchAll(/\[([^[\]]+)\]/g)].flatMap(
    (match) => chordsOf(match[1]) ?? []
  )
  const flatB = options.flatB ?? guessFlatB(chords)
  const spelled = chordpro
    .replace(/\[([^[\]]+)\]/g, (match, chord: string) => {
      const found = chordsOf(chord)
      return found ? found.map((item) => `[${respell(item, flatB)}]`).join('') : match
    })
    .replace(
      /^(\s*\{\s*key\s*:\s*)([^}\s]+)/gim,
      (_, start: string, key: string) => start + respell(key, flatB)
    )

  const capo = meta.capo ?? null
  const capoShapes = !!capo && (options.capoShapes ?? true)
  const guessed = scoreKeys(chords.map((chord) => respell(chord, flatB)))?.key ?? null
  const suggestedKey = guessed && capoShapes ? transposeKey(guessed, capo) : guessed
  const key = meta.key ? respell(meta.key, flatB) : null
  return {
    title: meta.title ?? title ?? fileTitle ?? '',
    authors: meta.authors ?? [],
    chordpro:
      capoShapes && guessed && suggestedKey
        ? transposeChordPro(spelled, guessed, suggestedKey)
        : spelled,
    language: guessLanguage(chordpro),
    // Із каподастром неясно, чи вказано тональність звучання, чи аплікатури.
    key: key && !capo && isValidKey(key) ? key : null,
    tempo: meta.tempo ?? null,
    time: meta.time ?? null,
    otherTime: meta.otherTime ?? null,
    capo,
    capoShapes,
    suggestedKey,
    unknownChords: parseChordPro(spelled).unknownChords,
    hasPlainB: hasPlainB(chords),
    flatB,
  }
}
