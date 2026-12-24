import type { DraftSection } from './parse'
import type { Line, Section, SectionType } from './types'

const PREFIX: Record<SectionType, string> = {
  verse: 'V',
  chorus: 'C',
  bridge: 'B',
  intro: 'I',
  interlude: 'Inst',
  outro: 'O',
  other: 'X',
}

/** Текст з акордами без різниці в пробілах; порожній рядок, якщо секція без змісту. */
export function sectionContent(lines: Line[]): string {
  return lines
    .flatMap((line) =>
      line.kind === 'lyrics'
        ? [line.segments.map(({ chord, text }) => (chord ? `[${chord.raw}]` : '') + text).join('')]
        : []
    )
    .join('\n')
    .replace(/[^\S\n]+/g, ' ')
    .replace(/ ?\n ?/g, '\n')
    .trim()
}

/**
 * V1, V2… для куплетів, C, C2… для решти. Однаковий зміст отримує однакову мітку.
 * Заголовок без тексту («Приспів») — повтор уже наведеної секції.
 */
export function assignLabels(sections: DraftSection[]): Section[] {
  const contentByLabel = new Map<string, string>()
  const labelOf = (type: SectionType, number: number) =>
    number === 1 && type !== 'verse' ? PREFIX[type] : `${PREFIX[type]}${number}`

  return sections.map(({ number, ...section }) => {
    const { type } = section
    const content = sectionContent(section.lines)
    const known = [...contentByLabel].filter(([label]) => labelPrefix(label) === PREFIX[type])

    let label: string | undefined
    if (content) {
      label = known.find(([, other]) => other === content)?.[0]
    } else if (number) {
      label = known.find(([other]) => other === labelOf(type, number))?.[0]
    } else if (type !== 'verse') {
      label = known[0]?.[0]
    }

    if (!label) {
      let next = number ?? 1
      while (contentByLabel.has(labelOf(type, next))) next += 1
      label = labelOf(type, next)
      contentByLabel.set(label, content)
    }
    return { ...section, label }
  })
}

const labelPrefix = (label: string) => label.replace(/\d+$/, '')
