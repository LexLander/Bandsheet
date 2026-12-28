// Дрібний синтаксис ChordPro: директиви та назви секцій.

import type { SectionType } from './types'

export type Directive = { name: string; value: string }

const DIRECTIVE = /^\s*\{\s*([A-Za-z_]+)\s*:?\s*(.*?)\s*\}\s*$/

const ALIASES: Record<string, string> = {
  t: 'title',
  st: 'subtitle',
  c: 'comment',
  ci: 'comment',
  cb: 'comment',
  comment_italic: 'comment',
  comment_box: 'comment',
  highlight: 'comment',
  soc: 'start_of_chorus',
  eoc: 'end_of_chorus',
  sov: 'start_of_verse',
  eov: 'end_of_verse',
  sob: 'start_of_bridge',
  eob: 'end_of_bridge',
}

const META = new Set([
  'title',
  'subtitle',
  'artist',
  'composer',
  'lyricist',
  'key',
  'tempo',
  'time',
  'capo',
  'ccli',
  'copyright',
  'album',
  'year',
])

export function parseDirective(line: string): Directive | null {
  const match = DIRECTIVE.exec(line)
  if (!match) return null
  const name = match[1].toLowerCase()
  return { name: ALIASES[name] ?? name, value: match[2] }
}

export function isMeta(name: string): boolean {
  return META.has(name)
}

const SECTION_NAMES: [SectionType, string[]][] = [
  ['verse', ['куплет', 'verse']],
  ['chorus', ['приспів', 'припев', 'chorus']],
  ['bridge', ['бридж', 'брідж', 'bridge']],
  ['intro', ['вступление', 'вступ', 'интро', 'інтро', 'intro']],
  ['interlude', ['проигрыш', 'програш', 'interlude', 'instrumental']],
  ['outro', ['концовка', 'кінцівка', 'outro', 'ending']],
  ['other', ['передприспів', 'предприпев', 'pre-chorus', 'prechorus', 'тег', 'tag']],
]
const TYPE_BY_NAME = new Map(
  SECTION_NAMES.flatMap(([type, names]) => names.map((name) => [name, type] as const))
)
const NAMES = [...TYPE_BY_NAME.keys()].join('|')
// «Приспів», «Куплет 2:», «2 куплет», «Припев (2 раза)», «Chorus x2»
const HEADING = new RegExp(
  `^(?:(\\d+)(?:-?[йи])?\\s+)?(${NAMES})(?:\\s*(\\d+))?(?:\\s*(?:\\(.*\\)|[xх×]\\s*\\d+))?\\s*[:.]?$`,
  'iu'
)

export function parseHeading(text: string): { type: SectionType; number?: number } | null {
  const match = HEADING.exec(text.trim())
  if (!match) return null
  const number = match[1] ?? match[3]
  return {
    type: TYPE_BY_NAME.get(match[2].toLowerCase())!,
    ...(number ? { number: Number(number) } : {}),
  }
}

/** {start_of_verse: Куплет 1} або {start_of_verse: label="Куплет 1"} */
export function parseSectionStart(
  directive: Directive
): { type: SectionType; name: string; number?: number } | null {
  const match = /^start_of_(\w+)$/.exec(directive.name)
  if (!match) return null
  const name = /^label\s*=\s*"(.*)"$/.exec(directive.value)?.[1] ?? directive.value
  const type = TYPE_BY_NAME.get(match[1]) ?? 'other'
  const number = parseHeading(name)?.number
  return { type, name, ...(number ? { number } : {}) }
}
