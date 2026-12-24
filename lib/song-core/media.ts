// Медіа пісні: посилання та файли у сховищі song-media (міграція 030).

import type { SupabaseClient } from '@supabase/supabase-js'
import { isValidKey, semitonesBetween } from './chords'
import type { MediaItem, MediaKind, Song, SongVersion } from './model'
import { versionKey } from './versions'

export const MEDIA_KINDS: MediaKind[] = [
  'reference',
  'audio',
  'video',
  'multitrack',
  'sheet',
  'click',
]

/** Дозволені файли: розширення → тип, з яким файл зберігається. */
export const FILE_TYPES: Record<string, string> = {
  mp3: 'audio/mpeg',
  m4a: 'audio/mp4',
  wav: 'audio/wav',
  mid: 'audio/midi',
  midi: 'audio/midi',
  mp4: 'video/mp4',
  pdf: 'application/pdf',
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
}
export const MAX_FILE_SIZE = 50 * 1024 * 1024

/** Що можна завантажити для кожного типу; порожньо — лише посилання. */
export const EXTENSIONS: Record<MediaKind, string[]> = {
  reference: [],
  audio: ['mp3', 'm4a', 'wav'],
  video: ['mp4'],
  multitrack: [],
  sheet: ['pdf', 'png', 'jpg', 'jpeg'],
  click: ['mid', 'midi', 'wav', 'mp3'],
}

export type FileIssue = 'type' | 'size' | 'empty'

export const extensionOf = (name: string) => /\.([^./]+)$/.exec(name)?.[1].toLowerCase() ?? ''

export function checkFile(kind: MediaKind, file: { name: string; size: number }): FileIssue | null {
  if (!EXTENSIONS[kind].includes(extensionOf(file.name))) return 'type'
  if (file.size === 0) return 'empty'
  return file.size > MAX_FILE_SIZE ? 'size' : null
}

/** Адреса для браузера; null, якщо це не http(s) (наприклад, шлях до теки на комп'ютері). */
export function webUrl(text: string): string | null {
  try {
    const url = new URL(text.trim())
    return ['http:', 'https:'].includes(url.protocol) ? url.href : null
  } catch {
    return null
  }
}

/** Те саме правило, що й обмеження media_items_link_is_web. */
export const isValidLink = (kind: MediaKind, url: string) =>
  webUrl(url) !== null || (kind === 'multitrack' && url.trim() !== '')

export const storageKeyFor = (songId: string, extension: string) =>
  `${songId}/${crypto.randomUUID()}.${extension}`

const isMinor = (key: string) => /m(in(or)?)?\s*$/.test(key.replace(/maj(or)?\s*$/, ''))
const sameKey = (a: string, b: string) => semitonesBetween(a, b) === 0 && isMinor(a) === isMinor(b)

/** Чим файл відрізняється від версії, яку грають. Порожні поля файлу означають «як у пісні». */
export function mediaMismatch(
  song: Pick<Song, 'original_key' | 'tempo_bpm'>,
  version: Pick<SongVersion, 'key'> | undefined,
  item: Pick<MediaItem, 'key' | 'tempo_bpm'>
): { key?: string; tempo?: number } {
  const key = versionKey(song, version ?? { key: null })
  return {
    ...(item.key && key && isValidKey(item.key) && !sameKey(item.key, key) ? { key } : {}),
    ...(item.tempo_bpm && song.tempo_bpm && item.tempo_bpm !== song.tempo_bpm
      ? { tempo: song.tempo_bpm }
      : {}),
  }
}

const BUCKET = 'song-media'
/** Посилання на файл діє годину; екран оновлює його раніше. */
export const URL_LIFETIME_S = 3600

export type MediaStorage = {
  upload: (songId: string, file: File) => Promise<{ storageKey: string; sizeBytes: number }>
  /** Тимчасові адреси файлів; недоступні файли пропускаються. */
  urls: (storageKeys: string[]) => Promise<Record<string, string>>
  remove: (storageKey: string) => Promise<void>
}

export function mediaStorage(supabase: SupabaseClient): MediaStorage {
  const bucket = () => supabase.storage.from(BUCKET)
  return {
    async upload(songId, file) {
      const extension = extensionOf(file.name)
      const storageKey = storageKeyFor(songId, extension)
      // Тип із таблиці, а не від браузера: той для деяких файлів порожній або інший.
      const body = new Blob([file], { type: FILE_TYPES[extension] })
      const { error } = await bucket().upload(storageKey, body, {
        contentType: FILE_TYPES[extension],
        cacheControl: '31536000',
      })
      if (error) throw new Error(error.message)
      return { storageKey, sizeBytes: file.size }
    },
    async urls(storageKeys) {
      if (storageKeys.length === 0) return {}
      const { data, error } = await bucket().createSignedUrls(storageKeys, URL_LIFETIME_S)
      if (error) throw new Error(error.message)
      return Object.fromEntries(
        data.flatMap(({ path, signedUrl }) => (path && signedUrl ? [[path, signedUrl]] : []))
      )
    },
    async remove(storageKey) {
      const { error } = await bucket().remove([storageKey])
      if (error) throw new Error(error.message)
    },
  }
}
