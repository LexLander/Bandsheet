// Читання файлів із піснями: .docx, .cho, .txt і .zip (так Google Drive віддає теку).

import { strFromU8, unzipSync } from 'fflate'

export type SongFile = { name: string; text: string }
export type UnreadableFile = {
  name: string
  error: 'unsupported' | 'damaged' | 'too_large' | 'empty'
}

const MAX_FILE = 10 * 1024 * 1024
const MAX_ARCHIVE = 100 * 1024 * 1024
const MAX_FILES = 500

const TEXT = /\.(cho|chordpro|chopro|crd|pro|txt)$/i
const extensionOf = (name: string) => /\.[^./]+$/.exec(name)?.[0].toLowerCase() ?? ''

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }
const decodeXml = (text: string) =>
  text.replace(/&(?:#x([\da-f]+)|#(\d+)|(\w+));/gi, (match, hex, decimal, name) => {
    if (name) return ENTITIES[name] ?? match
    const code = hex ? Number.parseInt(hex, 16) : Number(decimal)
    return code <= 0x10ffff ? String.fromCodePoint(code) : ''
  })

/** Текст документа Word: абзац = рядок. Табуляції в налаштуваннях абзацу (поза w:r) не враховуються. */
export function docxText(xml: string): string {
  let result = ''
  let run = 0
  let inText = false
  const tokens = xml
    .replace(/<mc:Fallback>[\s\S]*?<\/mc:Fallback>/g, '')
    .matchAll(/<(\/?)([\w:]+)[^>]*?(\/?)>|([^<]+)/g)
  for (const [, close, tag, selfClosing, text] of tokens) {
    if (text !== undefined) {
      if (inText) result += decodeXml(text)
    } else if (tag === 'w:r' && !selfClosing) run += close ? -1 : 1
    else if (tag === 'w:t') inText = !close && !selfClosing
    else if (tag === 'w:p' && (close || selfClosing)) result += '\n'
    else if (run > 0 && !close) {
      if (tag === 'w:tab') result += '\t'
      else if (tag === 'w:br' || tag === 'w:cr') result += '\n'
      else if (tag === 'w:noBreakHyphen') result += '-'
    }
  }
  return result
}

function readDocx(bytes: Uint8Array): string {
  const files = unzipSync(bytes, {
    filter: (file) => file.name === 'word/document.xml' && file.originalSize <= MAX_ARCHIVE,
  })
  const xml = files['word/document.xml']
  if (!xml) throw new Error('word/document.xml is missing')
  return docxText(strFromU8(xml))
}

/** Старі текстові файли часто у Windows-1251. */
function decodeText(bytes: Uint8Array): string {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder('utf-16le').decode(bytes)
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder('utf-16be').decode(bytes)
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    return new TextDecoder('windows-1251').decode(bytes)
  }
}

function readZip(name: string, bytes: Uint8Array): (SongFile | UnreadableFile)[] {
  const tooLarge: UnreadableFile[] = []
  let total = 0
  let count = 0
  const files = unzipSync(bytes, {
    filter: (file) => {
      const base = file.name.split('/').at(-1)!
      // Теки, службові файли macOS і тимчасові файли Word.
      if (!base || file.name.startsWith('__MACOSX/') || /^(\.|~\$)/.test(base)) return false
      if (extensionOf(base) !== '.docx' && !TEXT.test(base)) return false
      total += file.originalSize
      count += 1
      if (file.originalSize <= MAX_FILE && total <= MAX_ARCHIVE && count <= MAX_FILES) return true
      tooLarge.push({ name: file.name, error: 'too_large' })
      return false
    },
  })
  const found = Object.entries(files).flatMap(([file, content]) => readSongFile(file, content))
  if (found.length + tooLarge.length === 0) return [{ name, error: 'empty' }]
  return [...found, ...tooLarge]
}

export function readSongFile(name: string, bytes: Uint8Array): (SongFile | UnreadableFile)[] {
  const extension = extensionOf(name)
  const isZip = extension === '.zip'
  if (!isZip && extension !== '.docx' && !TEXT.test(name)) return [{ name, error: 'unsupported' }]
  if (bytes.length > (isZip ? MAX_ARCHIVE : MAX_FILE)) return [{ name, error: 'too_large' }]
  try {
    if (isZip) return readZip(name, bytes)
    const text = extension === '.docx' ? readDocx(bytes) : decodeText(bytes)
    return text.trim() ? [{ name, text }] : [{ name, error: 'empty' }]
  } catch {
    return [{ name, error: 'damaged' }]
  }
}
