import { isMeta, parseDirective } from './syntax'
import type { Line, ParsedSong, Section } from './types'

/** Збирає текст назад. Нерозібране лишається як було; змінені meta потрапляють у свої директиви. */
export function buildChordPro(parsed: ParsedSong): string {
  const written = new Set<string>()
  const raw = (line: string) => {
    const directive = parseDirective(line)
    if (!directive || !isMeta(directive.name) || written.has(directive.name)) return line
    const { name, value } = directive
    const wanted = parsed.meta[name]
    if (!value || wanted === undefined) return line
    written.add(name)
    return wanted === value ? line : `{${name}: ${wanted}}`
  }

  const body = [
    ...(parsed.header ?? []).map(raw),
    ...parsed.sections.flatMap((section) => [
      ...(section.start ?? defaultStart(section)).map(raw),
      ...section.lines.map((line) => buildLine(line, raw)),
      ...(section.end ?? (section.start ? [] : defaultEnd(section))).map(raw),
    ]),
  ]
  const missing = Object.entries(parsed.meta)
    .filter(([name]) => !written.has(name))
    .map(([name, value]) => `{${name}: ${value}}`)
  return [...missing, ...body].join('\n')
}

function buildLine(line: Line, raw: (line: string) => string): string {
  switch (line.kind) {
    case 'empty':
      return ''
    case 'directive':
      return raw(line.raw)
    case 'comment':
      return line.raw !== undefined && parseDirective(line.raw)?.value === line.text
        ? line.raw
        : `{comment: ${line.text}}`
    case 'lyrics':
      return line.segments.map(({ chord, text }) => (chord ? `[${chord.raw}]` : '') + text).join('')
  }
}

// Для секцій, створених у коді, а не розібраних із тексту.
function defaultStart({ type, name }: Section): string[] {
  if (type === 'other' && !name) return []
  return [`{start_of_${type}${name ? `: ${name}` : ''}}`]
}

function defaultEnd({ type, name }: Section): string[] {
  return type === 'other' && !name ? [] : [`{end_of_${type}}`]
}
