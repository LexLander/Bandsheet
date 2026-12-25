// Лише для сервера.

import { isSongSite } from './songSites'

export type PageError = 'unsupported_site' | 'not_found' | 'unavailable' | 'too_large'
export class PageLoadError extends Error {
  constructor(readonly code: PageError) {
    super(code)
  }
}

const MAX_BYTES = 2 * 1024 * 1024
const TIMEOUT_MS = 10_000
const MAX_REDIRECTS = 3

/** Завантажує одну сторінку дозволеного сайту. Перенаправлення на інші адреси не виконуються. */
export async function fetchSongPage(address: URL, request: typeof fetch = fetch): Promise<string> {
  const signal = AbortSignal.timeout(TIMEOUT_MS)
  let url = address
  try {
    for (let step = 0; step <= MAX_REDIRECTS; step += 1) {
      if (!isSongSite(url)) throw new PageLoadError('unsupported_site')
      const response = await request(url, {
        redirect: 'manual',
        signal,
        cache: 'no-store',
        headers: { accept: 'text/html', 'user-agent': 'Mozilla/5.0 (compatible; SongImport/1.0)' },
      })
      const location = response.headers.get('location')
      if (response.status >= 300 && response.status < 400 && location) {
        await response.body?.cancel()
        url = new URL(location, url)
        continue
      }
      if (response.status === 404 || response.status === 410) throw new PageLoadError('not_found')
      const type = response.headers.get('content-type') ?? ''
      if (!response.ok || !/^(?:text\/html|application\/xhtml\+xml)/i.test(type)) {
        throw new PageLoadError('unavailable')
      }
      return decode(await readLimited(response), type)
    }
  } catch (error) {
    if (error instanceof PageLoadError) throw error
  }
  throw new PageLoadError('unavailable')
}

async function readLimited(response: Response): Promise<Uint8Array> {
  const chunks: Uint8Array[] = []
  let size = 0
  const reader = response.body?.getReader()
  while (reader) {
    const { done, value } = await reader.read()
    if (done) break
    size += value.length
    if (size > MAX_BYTES) {
      await reader.cancel()
      throw new PageLoadError('too_large')
    }
    chunks.push(value)
  }
  return Buffer.concat(chunks)
}

/** Старі сайти бувають у windows-1251; кодування вказано в заголовку або в самій сторінці. */
function decode(bytes: Uint8Array, contentType: string): string {
  const head = new TextDecoder('latin1').decode(bytes.subarray(0, 2048))
  const charset = /charset\s*=\s*["']?([\w-]+)/i
  const name = charset.exec(contentType)?.[1] ?? charset.exec(head)?.[1] ?? 'utf-8'
  try {
    return new TextDecoder(name).decode(bytes)
  } catch {
    return new TextDecoder().decode(bytes)
  }
}
