import { describe, expect, it } from 'vitest'
import { checkFile, isValidLink, MAX_FILE_SIZE, mediaMismatch, webUrl } from '@/lib/song-core/media'

it('accepts only files that fit the kind and the size limit', () => {
  expect(checkFile('audio', { name: 'Мінус.MP3', size: 10 })).toBeNull()
  expect(checkFile('audio', { name: 'ноти.pdf', size: 10 })).toBe('type')
  expect(checkFile('multitrack', { name: 'stems.wav', size: 10 })).toBe('type')
  expect(checkFile('sheet', { name: 'a.pdf', size: 0 })).toBe('empty')
  expect(checkFile('audio', { name: 'a.wav', size: MAX_FILE_SIZE + 1 })).toBe('size')
})

it('opens only web links; a multitrack may be a local folder', () => {
  expect(webUrl(' https://youtu.be/x ')).toBe('https://youtu.be/x')
  expect(webUrl('javascript:alert(1)')).toBeNull()
  expect(webUrl('D:\\Multitracks')).toBeNull()
  expect(isValidLink('reference', 'D:\\Multitracks')).toBe(false)
  expect(isValidLink('multitrack', 'D:\\Multitracks')).toBe(true)
  expect(isValidLink('multitrack', ' ')).toBe(false)
})

describe('mediaMismatch', () => {
  const song = { original_key: 'D', tempo_bpm: 72 }

  it('compares the file with the version that is played', () => {
    expect(mediaMismatch(song, { key: null }, { key: 'E', tempo_bpm: 80 })).toEqual({
      key: 'D',
      tempo: 72,
    })
    expect(mediaMismatch(song, { key: 'E' }, { key: 'E', tempo_bpm: 72 })).toEqual({})
    expect(mediaMismatch(song, undefined, { key: null, tempo_bpm: null })).toEqual({})
  })

  it('knows enharmonic names and the mode', () => {
    const sharp = { original_key: 'C#', tempo_bpm: null }
    expect(mediaMismatch(sharp, undefined, { key: 'Db', tempo_bpm: 90 })).toEqual({})
    expect(mediaMismatch(sharp, undefined, { key: 'C#m', tempo_bpm: null })).toEqual({ key: 'C#' })
  })
})
