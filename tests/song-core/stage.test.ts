import { createChunks, stringToBase64URL } from '@supabase/ssr'
import { describe, expect, it } from 'vitest'
import type { SetlistItem, Song, SongVersion } from '@/lib/song-core/model'
import { storedUserId } from '@/lib/song-core/offlineSession'
import {
  beatAt,
  beatsPerBar,
  midiSignal,
  pedalStep,
  shiftedKey,
  stageSongs,
} from '@/lib/song-core/stage'

it('prepares songs in order with the service settings', () => {
  const item = (id: string, position: number, data: Partial<SetlistItem> = {}) =>
    ({
      id,
      setlist_id: 'l',
      version_id: 'v',
      position,
      key_override: null,
      tempo_override: null,
      arrangement_override: null,
      ...data,
    }) as SetlistItem
  const songs = stageSongs(
    {
      items: [
        item('b', 2),
        item('a', 1, { key_override: 'E', tempo_override: 90 }),
        item('gone', 3, { version_id: 'x' }),
      ],
      songs: [{ id: 's', original_key: 'D', tempo_bpm: 72 } as Song],
      versions: [
        { id: 'v', song_id: 's', key: null, arrangement: ['C'] } as unknown as SongVersion,
      ],
    },
    'l'
  )
  expect(songs.map((s) => [s.itemId, s.key, s.song.tempo_bpm, s.arrangement])).toEqual([
    ['a', 'E', 90, ['C']],
    ['b', 'D', 72, ['C']],
  ])
})

it('shifts the key for the instrument', () => {
  expect(shiftedKey('D', 2)).toBe('E')
  expect(shiftedKey('F#', 0)).toBe('F#')
  expect(shiftedKey(null, 2)).toBeNull()
})

it('counts beats without drift', () => {
  expect(['4/4', '3/4', '6/8', null, 'x', '0/4'].map(beatsPerBar)).toEqual([4, 3, 6, 4, 4, 4])
  expect([0, 499, 500, 1999, 2000, 3_600_500].map((ms) => beatAt(ms, 120, 4))).toEqual([
    0, 0, 1, 3, 0, 1,
  ])
})

it('understands pedals', () => {
  expect(['PageDown', ' ', 'PageUp', 'ArrowLeft', 'a'].map(pedalStep)).toEqual([1, 1, -1, -1, null])
  expect(midiSignal([0xb0, 64, 127])).toBe('cc:1:64')
  expect(midiSignal([0xb0, 64, 0])).toBeNull()
  expect(midiSignal([0x91, 60, 100])).toBe('note:2:60')
  expect(midiSignal([0x91, 60, 0])).toBeNull()
  expect(midiSignal([0xc0, 5])).toBe('pc:1:5')
  expect(midiSignal([0xf8])).toBeNull()
})

describe('storedUserId', () => {
  const url = 'https://abc.supabase.co'
  const session = JSON.stringify({ user: { id: 'user-1', name: 'Ім’я'.repeat(1500) } })
  const cookies = (value: string) =>
    ['theme=dark', ...createChunks('sb-abc-auth-token', value).map((c) => `${c.name}=${c.value}`)]
      .reverse()
      .join('; ')
  it('reads the saved sign-in, also when it is split into parts', async () => {
    expect(await storedUserId(url, cookies(`base64-${stringToBase64URL(session)}`))).toBe('user-1')
  })
  it('returns null without a sign-in or for damaged data', async () => {
    expect(await storedUserId(url, '')).toBeNull()
    expect(await storedUserId(url, cookies('base64-%%%'))).toBeNull()
    expect(await storedUserId('https://other.supabase.co', cookies(session))).toBeNull()
  })
})
