// Сцена: пісні сетлиста по порядку, метроном, сигнали педалі.

import { isValidKey, transposeKey } from './chords'
import type { Setlist, SetlistItem, Song, SongVersion } from './model'
import { itemsOf, resolveItem } from './setlists'

/** Пісня, готова до показу: налаштування служіння вже враховано. */
export type StageSong = {
  itemId: string
  song: Song
  version: SongVersion
  key: string | null
  arrangement: string[]
  note: string | null
  segue: boolean
}

/** Поля, які отримує і учасник зі своєї копії, і гість за посиланням. */
export type StageLibrary = {
  items: SetlistItem[]
  songs: Song[]
  versions: SongVersion[]
}

export type SharedSetlist = StageLibrary & {
  channel: string
  expires_at: string
  setlist: Pick<Setlist, 'id' | 'title' | 'starts_at'>
}

/** Видалені й недоступні пісні пропускаються. */
export function stageSongs(library: StageLibrary, setlistId: string): StageSong[] {
  return itemsOf(library.items, setlistId).flatMap((item) => {
    const version = library.versions.find((candidate) => candidate.id === item.version_id)
    const song = library.songs.find((candidate) => candidate.id === version?.song_id)
    if (!song || !version) return []
    const { key, tempo, arrangement } = resolveItem(item, song, version)
    return [
      {
        itemId: item.id,
        song: { ...song, tempo_bpm: tempo },
        version,
        key,
        arrangement,
        note: item.note,
        segue: item.segue,
      },
    ]
  })
}

export const shiftedKey = (key: string | null, semitones: number) =>
  key && isValidKey(key) && semitones !== 0 ? transposeKey(key, semitones) : key

/** Кількість часток у такті: 4/4 → 4, 6/8 → 6. */
export function beatsPerBar(timeSignature: string | null): number {
  const beats = Number(/^\s*(\d+)\s*\/\s*\d+\s*$/.exec(timeSignature ?? '')?.[1])
  return beats >= 1 && beats <= 16 ? beats : 4
}

/** Номер частки в такті; рахується від початку, тому похибка не накопичується. */
export const beatAt = (elapsedMs: number, bpm: number, beats: number) =>
  Math.floor((elapsedMs * bpm) / 60_000) % beats

const NEXT_KEYS = new Set(['PageDown', 'ArrowRight', 'ArrowDown', ' ', 'Enter'])
const PREVIOUS_KEYS = new Set(['PageUp', 'ArrowLeft', 'ArrowUp'])

/** Bluetooth-педалі працюють як клавіатура: PageDown/PageUp, стрілки, пробіл. */
export function pedalStep(key: string): 1 | -1 | null {
  if (NEXT_KEYS.has(key)) return 1
  return PREVIOUS_KEYS.has(key) ? -1 : null
}

/** Натискання MIDI-педалі як рядок «тип:канал:номер»; null для відпускання та іншого. */
export function midiSignal(data: ArrayLike<number>): string | null {
  const [status, number, value] = [data[0], data[1], data[2]]
  const channel = (status & 0x0f) + 1
  switch (status & 0xf0) {
    case 0x90:
      return value > 0 ? `note:${channel}:${number}` : null
    case 0xb0:
      return value >= 64 ? `cc:${channel}:${number}` : null
    case 0xc0:
      return `pc:${channel}:${number}`
    default:
      return null
  }
}
