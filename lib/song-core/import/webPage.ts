// HTML сторінки пісні → «акорди над текстом» для спільного конвеєра (importSong).
// Розмітки конкретного сайту не припускаємо: шукаємо блок, де найбільше рядків з акордами.
// Працює на сервері: у браузері сторонні сторінки прочитати не можна.

import { isTag, isText, type AnyNode, type Element, type ParentNode } from 'domhandler'
import { findAll, findOne, getAttributeValue, textContent } from 'domutils'
import { parseDocument } from 'htmlparser2'
import { chordsOf, parseChordLine } from './chordTokens'
import { readHeading, toLines } from './convert'

export type WebSong = { title: string | null; authors: string[]; text: string }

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

const hasClass = (node: Element, name: string) =>
  (getAttributeValue(node, 'class') ?? '').split(/\s+/).includes(name)

/** Кнопки holychords усередині тексту пісні. */
const isControl = (node: Element) => hasClass(node, 'autoScroll') || hasClass(node, 'copy-block')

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
    if (!isTag(node) || SKIPPED.has(node.name) || isControl(node)) return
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

function findTitle(page: ParentNode, useHeading = true): string | null {
  const heading = useHeading ? findOne((node) => node.name === 'h1', page.children) : null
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

// holychords: сайт сам позначає текст пісні, назву, тональність і метроном.

const byClass = (page: ParentNode, name: string) =>
  findOne((node) => hasClass(node, name), page.children)

/** Текст без прихованих підписів усередині. */
const visibleText = (node: AnyNode): string => {
  if (isText(node)) return node.data
  if (!isTag(node) || hasClass(node, 'd-none')) return ''
  return node.children.map(visibleText).join('')
}
const oneLine = (text: string) => text.replace(/\s+/g, ' ').trim()

/** У .info_song записано «Назва Виконавець»; саму назву видно в заголовку. */
function findTitleAndAuthors(page: ParentNode): Pick<WebSong, 'title' | 'authors'> {
  const headline = byClass(page, 't-worship-leader__marquee__headline')
  const title = headline && oneLine(visibleText(headline))
  // h1 на цьому сайті — логотип.
  if (!title) return { title: findTitle(page, false), authors: [] }
  const info = byClass(page, 'info_song')
  const both = info ? oneLine(textContent(info)) : ''
  const author = both.startsWith(`${title} `) ? both.slice(title.length + 1) : ''
  return { title, authors: author ? [author] : [] }
}

function findKey(page: ParentNode): string | undefined {
  const box = byClass(page, 'tonality')
  const option =
    box && findOne((node) => node.name === 'option' && 'selected' in node.attribs, box.children)
  return option ? getAttributeValue(option, 'value') : undefined
}

function readHolychords(page: ParentNode): WebSong | null {
  const block = findOne((node) => getAttributeValue(node, 'id') === 'music_text', page.children)
  if (!block) return null
  const song = tidy(render(block, true))
  if (countChordLines(song) === 0) return null

  const metronome = findOne((node) => getAttributeValue(node, 'id') === 'metronom', page.children)
  const bpm = metronome && getAttributeValue(metronome, 'data-bpm')
  const time = metronome && getAttributeValue(metronome, 'data-ts')
  const key = findKey(page)
  // Метроном іде після тексту: точнішим вважаємо те, що автор написав біля секції.
  const text = [key && `Key: ${key}`, song, bpm && `Tempo: ${bpm}`, time && `Time: ${time}`]
  return { ...findTitleAndAuthors(page), text: text.filter(Boolean).join('\n') }
}

/** null, якщо на сторінці немає тексту з акордами. */
export function readWebSong(html: string): WebSong | null {
  const page = parseDocument(html, { decodeEntities: true })
  const known = readHolychords(page)
  if (known) return known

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
  return best && { title: findTitle(page), authors: [], text: tidy(best.text) }
}

function isInsideSkipped(node: Element): boolean {
  for (let parent = node.parent; parent && isTag(parent); parent = parent.parent) {
    if (SKIPPED.has(parent.name)) return true
  }
  return false
}
