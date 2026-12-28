// HTML сторінки пісні → «акорди над текстом» для спільного конвеєра (importSong).
// Розмітки конкретного сайту не припускаємо: шукаємо блок, де найбільше рядків з акордами.
// Працює на сервері: у браузері сторонні сторінки прочитати не можна.

import { isTag, isText, type AnyNode, type Element, type ParentNode } from 'domhandler'
import { findAll, findOne, getAttributeValue, textContent } from 'domutils'
import { parseDocument } from 'htmlparser2'
import { chordsOf, parseChordLine } from './chordTokens'
import { readHeading, toLines } from './convert'

export type WebSong = { title: string | null; text: string }

/** Тут бувають алфавітні покажчики «A B C D», схожі на акорди. */
const SKIPPED = new Set(
  'script style noscript template nav header footer aside form select button svg iframe'.split(' ')
)
const BLOCKS = new Set(
  'address article blockquote div dd dl dt figure h1 h2 h3 h4 h5 h6 hr li main ol p pre section table tr ul'.split(
    ' '
  )
)
const CHORD_CLASS = /(?:^|[\s_-])(?:chord|accord|akkord|akord)s?(?:$|[\s_-])/i
// Межі акорду, позначеного на сторінці тегом: символи, яких немає в тексті пісень.
const OPEN = '\u0001'
const CLOSE = '\u0002'
const MARKED = /\u0001([^\u0001\u0002]*)\u0002/g

const isChordTag = (node: Element) =>
  CHORD_CLASS.test(getAttributeValue(node, 'class') ?? '') &&
  !!chordsOf(textContent(node).trim()) &&
  !textContent(node).includes('\n')

const isBreak = (node: AnyNode) => isTag(node) && node.name === 'br'

/** Видимий текст. Пробіли зберігаються в <pre> або якщо їх зберігає сам сайт (keepSpaces). */
function render(root: ParentNode, keepSpaces: boolean): string {
  let output = ''
  const newLine = () => {
    if (output && !output.endsWith('\n')) output += '\n'
  }
  const visit = (node: AnyNode, keep: boolean) => {
    if (isText(node)) {
      const data = node.data.replace(/\r\n?/g, '\n')
      // У коді після <br> часто є ще й перенос рядка; двічі його не рахуємо.
      if (keep) output += node.prev && isBreak(node.prev) ? data.replace(/^\n/, '') : data
      else {
        const text = data.replace(/[ \t\n\f]+/g, ' ')
        output += /(?:^|[\s])$/.test(output) ? text.replace(/^ /, '') : text
      }
      return
    }
    if (!isTag(node) || SKIPPED.has(node.name)) return
    if (isBreak(node)) {
      output += '\n'
      return
    }
    const block = BLOCKS.has(node.name)
    if (block) newLine()
    if (isChordTag(node)) output += OPEN + textContent(node).trim() + CLOSE
    else for (const child of node.children) visit(child, keep || node.name === 'pre')
    if (block) newLine()
    // Абзац — це куплет: між ними потрібен порожній рядок.
    if (node.name === 'p') output += '\n'
  }
  const inPre = isTag(root as AnyNode) && (root as Element).name === 'pre'
  for (const child of root.children) visit(child, keepSpaces || inPre)
  return toLines(output).map(unmark).join('\n')
}

/** Акорд у тегу посеред слів стає [Am]; рядок із самих акордів лишається рядком акордів. */
function unmark(line: string): string {
  if (!line.includes(OPEN)) return line
  const plain = line.replace(MARKED, '$1')
  if (parseChordLine(plain) || readHeading(plain, '')) return plain
  return line.replace(MARKED, '[$1]')
}

const hasLetters = (line: string | undefined) => /\p{L}{2}/u.test(line ?? '')

/** Рядки, де акорди справді стоять при тексті. */
function countChordLines(text: string): number {
  const lines = text.split('\n')
  return lines.filter((line, i) => {
    if (parseChordLine(line)) {
      const next = lines[i + 1]
      return hasLetters(next) && !parseChordLine(next)
    }
    const inline = [...line.matchAll(/\[([^[\]]+)\]/g)]
    return inline.some((match) => chordsOf(match[1])) && hasLetters(line.replace(/\[.*?\]/g, ''))
  }).length
}

const tidy = (text: string) => text.replace(/\n{3,}/g, '\n\n').replace(/^\n+|\s+$/g, '')

/** «Назва | Сайт» → «Назва»; тире не чіпаємо, бо воно буває між виконавцем і назвою. */
const cleanTitle = (title: string | undefined) =>
  title
    ?.replace(/\s+/g, ' ')
    .replace(/\s*[|•»].*$/, '')
    .replace(
      /(?:^|\s)(?:акорди|аккорды|chords|(?:текст|слова) (?:і|и|та) (?:акорди|аккорды))(?=\s|$)/giu,
      ' '
    )
    .replace(/\s+/g, ' ')
    .trim() || null

function findTitle(page: ParentNode): string | null {
  const heading = findOne((node) => node.name === 'h1', page.children)
  const meta = findOne(
    (node) => node.name === 'meta' && getAttributeValue(node, 'property') === 'og:title',
    page.children
  )
  const title = findOne((node) => node.name === 'title', page.children)
  return (
    cleanTitle(heading ? textContent(heading) : undefined) ??
    cleanTitle(meta ? getAttributeValue(meta, 'content') : undefined) ??
    cleanTitle(title ? textContent(title) : undefined)
  )
}

/** Сайт сам позначає текст пісні. Блоків буває кілька (друга тональність), потрібен перший. */
const isSongText = (node: Element) =>
  getAttributeValue(node, 'id') === 'music_text' || getAttributeValue(node, 'itemprop') === 'lyrics'

/** null, якщо на сторінці немає тексту з акордами. */
export function readWebSong(html: string): WebSong | null {
  const page = parseDocument(html, { decodeEntities: true })
  const marked = findOne(isSongText, page.children)
  if (marked) {
    const text = render(marked, true)
    if (countChordLines(text) > 0) return { title: findTitle(page), text: tidy(text) }
  }

  let best: { text: string; count: number } | null = null
  // Від зовнішніх елементів до внутрішніх: за рівної кількості виграє найменший блок.
  for (const node of findAll((element) => !SKIPPED.has(element.name), page.children)) {
    if (isInsideSkipped(node)) continue
    for (const keepSpaces of [false, true]) {
      const text = render(node, keepSpaces)
      const count = countChordLines(text)
      if (count > 0 && (!best || count >= best.count)) best = { text, count }
    }
  }
  return best && { title: findTitle(page), text: tidy(best.text) }
}

function isInsideSkipped(node: Element): boolean {
  for (let parent = node.parent; parent && isTag(parent); parent = parent.parent) {
    if (SKIPPED.has(parent.name)) return true
  }
  return false
}
