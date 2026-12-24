import { parseChordPro } from '../chordpro'
import type { Song, SongVersion } from '../model'

export type Duplicate = { songId: string; reason: 'title' | 'first_line' }

const normalize = (text: string) =>
  text
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()

/** Перший рядок зі словами, без акордів. */
export function firstLine(chordpro: string): string {
  for (const section of parseChordPro(chordpro).sections) {
    for (const line of section.lines) {
      if (line.kind !== 'lyrics') continue
      const text = normalize(line.segments.map((segment) => segment.text).join(''))
      if (/\p{L}{2}/u.test(text)) return text
    }
  }
  return ''
}

/** Схожа пісня: така сама назва, а якщо немає — такий самий перший рядок. */
export function findDuplicate(
  imported: { title: string; chordpro: string },
  songs: Pick<Song, 'id' | 'title'>[],
  versions: Pick<SongVersion, 'song_id' | 'chordpro'>[]
): Duplicate | null {
  const title = normalize(imported.title)
  const sameTitle = title && songs.find((song) => normalize(song.title) === title)
  if (sameTitle) return { songId: sameTitle.id, reason: 'title' }

  const line = firstLine(imported.chordpro)
  // Дуже короткий рядок («Алілуя») збігається в різних піснях.
  if (line.split(' ').length < 3) return null
  const known = new Set(songs.map((song) => song.id))
  const version = versions.find((v) => known.has(v.song_id) && firstLine(v.chordpro) === line)
  return version ? { songId: version.song_id, reason: 'first_line' } : null
}
