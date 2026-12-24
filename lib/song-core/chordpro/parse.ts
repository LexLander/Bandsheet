import { parseChord, type Palette } from '../chords'
import { assignLabels } from './labels'
import { isMeta, parseDirective, parseHeading, parseSectionStart } from './syntax'
import type { Line, ParsedSong, Section, SectionType, Segment } from './types'

export type DraftSection = Section & { number?: number }

function parseLyrics(line: string, palette: Palette): Line {
  const segments: Segment[] = []
  let position = 0
  for (const match of line.matchAll(/\[([^[\]]+)\]/g)) {
    const text = line.slice(position, match.index)
    const previous = segments.at(-1)
    if (previous) previous.text = text
    else if (text) segments.push({ text })
    segments.push({ chord: parseChord(match[1], palette), text: '' })
    position = match.index + match[0].length
  }
  const rest = line.slice(position)
  const last = segments.at(-1)
  if (last) last.text = rest
  else segments.push({ text: rest })
  return { kind: 'lyrics', segments }
}

const hasLyrics = (section: Section) => section.lines.some((line) => line.kind === 'lyrics')

class Parser {
  readonly meta: Record<string, string> = {}
  readonly header: string[] = []
  readonly sections: DraftSection[] = []
  private current: DraftSection | null = null
  /** Усередині {start_of_*}: секцію закриває лише {end_of_*} або нова директива. */
  private inEnvironment = false

  constructor(private readonly palette: Palette) {}

  line(raw: string) {
    const directive = parseDirective(raw)
    if (directive) {
      this.directive(raw, directive)
    } else if (raw.trim() === '') {
      this.passive(raw, { kind: 'empty' })
    } else if (raw.trimStart().startsWith('#')) {
      this.passive(raw, { kind: 'directive', raw })
    } else {
      this.content(parseLyrics(raw, this.palette))
    }
  }

  private directive(raw: string, directive: { name: string; value: string }) {
    const { name, value } = directive
    const start = parseSectionStart(directive)
    if (start) {
      const opened = this.current
      // «{comment: Приспів}» одразу перед {soc} — це назва тієї самої секції.
      if (
        opened &&
        !this.inEnvironment &&
        opened.name &&
        !opened.end &&
        !hasLyrics(opened) &&
        opened.type === start.type &&
        opened.lines.every((line) => line.kind === 'empty')
      ) {
        opened.start!.push(...opened.lines.map(() => ''), raw)
        opened.lines = []
        opened.name = start.name || opened.name
        opened.number ??= start.number
      } else {
        this.open(start.type, start.name, [raw], start.number)
      }
      this.inEnvironment = true
    } else if (name.startsWith('end_of_') && this.current && this.inEnvironment) {
      this.current.end = [raw]
      this.inEnvironment = false
    } else if (name === 'comment') {
      this.comment(raw, value)
    } else {
      if (isMeta(name) && value && !(name in this.meta)) this.meta[name] = value
      this.passive(raw, { kind: 'directive', raw })
    }
  }

  private comment(raw: string, text: string) {
    const heading = parseHeading(text)
    if (!heading) {
      this.content({ kind: 'comment', text, raw })
    } else if (!this.inEnvironment) {
      this.open(heading.type, text, [raw], heading.number)
    } else if (!this.current!.name && this.current!.lines.length === 0) {
      this.current!.name = text
      this.current!.number = heading.number
      this.current!.start!.push(raw)
    } else {
      this.current!.lines.push({ kind: 'comment', text, raw })
    }
  }

  private open(type: SectionType, name: string, start: string[], number?: number) {
    this.current = { label: '', type, name, lines: [], start, ...(number ? { number } : {}) }
    this.sections.push(this.current)
  }

  /** Рядок, що сам не починає секцію. */
  private passive(raw: string, line: Line) {
    if (!this.current) this.header.push(raw)
    else if (this.current.end) this.current.end.push(raw)
    else this.current.lines.push(line)
  }

  /** Текст поза секціями теж стає секцією. */
  private content(line: Line) {
    if (!this.current || this.current.end) this.open('other', '', [])
    this.current!.lines.push(line)
  }
}

export function parseChordPro(text: string, palette: Palette = {}): ParsedSong {
  const parser = new Parser(palette)
  for (const line of text.split(/\r\n|\r|\n/)) parser.line(line)

  const unknown = new Set<string>()
  for (const { lines } of parser.sections) {
    for (const line of lines) {
      if (line.kind !== 'lyrics') continue
      for (const { chord } of line.segments) if (chord && !chord.known) unknown.add(chord.raw)
    }
  }
  return {
    meta: parser.meta,
    header: parser.header,
    sections: assignLabels(parser.sections),
    unknownChords: [...unknown],
  }
}
