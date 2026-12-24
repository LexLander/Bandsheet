import { describe, expect, it } from 'vitest'
import {
  formatChord,
  keyPrefersFlats,
  parseChord,
  semitonesBetween,
  shapeKeyForCapo,
  transposeChord,
  transposeKey,
} from '@/lib/song-core/chords'

describe('parseChord', () => {
  it.each([
    ['Bm7/A', { root: 'B', suffix: 'm7', bass: 'A' }],
    ['F#m', { root: 'F#', suffix: 'm' }],
    ['Bb', { root: 'Bb', suffix: '' }],
    ['Csus4', { root: 'C', suffix: 'sus4' }],
    ['Dadd9', { root: 'D', suffix: 'add9' }],
    ['H7', { root: 'B', suffix: '7' }],
    ['Hm/F♯', { root: 'B', suffix: 'm', bass: 'F#' }],
    ['E/H', { root: 'E', suffix: '', bass: 'B' }],
    ['C6/9', { root: 'C', suffix: '6/9' }],
    ['E♭maj7', { root: 'Eb', suffix: 'maj7' }],
  ])('splits %s', (raw, parts) => {
    expect(parseChord(raw)).toEqual({ ...parts, raw, known: true })
  })

  it('marks chords outside the palette and accepts personal suffixes and song overrides', () => {
    expect(parseChord('Fqux')).toMatchObject({ root: 'F', suffix: 'qux', known: false })
    expect(parseChord('Приспів')).toMatchObject({ root: '', known: false })
    expect(parseChord('Fqux', { suffixes: ['qux'] }).known).toBe(true)
    expect(parseChord('Fqux', { overrides: { Fqux: '133211' } }).known).toBe(true)
    expect(parseChord('Hqux', { overrides: { Bqux: '224442' } }).known).toBe(true)
    expect(parseChord('Fconstructor', { overrides: {} }).known).toBe(false)
  })

  it('formats with H normalized to B and leaves unparsed text alone', () => {
    expect(formatChord(parseChord('H7/F#'))).toBe('B7/F#')
    expect(formatChord(parseChord('N.C.'))).toBe('N.C.')
  })
})

describe('transposition', () => {
  const move = (raw: string, semitones: number, preferFlats?: boolean) =>
    formatChord(transposeChord(parseChord(raw), semitones, { preferFlats }))

  it('moves only the root and the bass', () => {
    expect(move('Bm7/A', 2)).toBe('C#m7/B')
    expect(move('C6/9', -1)).toBe('B6/9')
    expect(move('Fqux', 2)).toBe('Gqux')
    expect(move('N.C.', 2)).toBe('N.C.')
  })

  it('uses the requested accidentals, otherwise those of the chord', () => {
    expect(move('G', 3, true)).toBe('Bb')
    expect(move('G', 3, false)).toBe('A#')
    expect(move('Bb', 3)).toBe('Db')
    expect(move('F#m', 4)).toBe('A#m')
    expect(transposeChord(parseChord('H7'), 0).raw).toBe('B7')
  })

  it('knows which keys are written with flats', () => {
    expect(['F', 'Bb', 'Eb', 'Dm', 'Gm', 'Gb'].filter(keyPrefersFlats)).toHaveLength(6)
    expect(['C', 'D', 'Am', 'Em', 'F#', 'H', '???'].filter(keyPrefersFlats)).toEqual([])
  })

  it('measures the shortest distance between keys', () => {
    expect(semitonesBetween('D', 'E')).toBe(2)
    expect(semitonesBetween('E', 'D')).toBe(-2)
    expect(semitonesBetween('C', 'F#')).toBe(6)
    expect(semitonesBetween('H minor', 'Am')).toBe(-2)
    expect(() => semitonesBetween('D', 'X')).toThrow('Invalid key: X')
  })

  it('finds the capo shape', () => {
    expect(shapeKeyForCapo('E', 2)).toBe('D')
    expect(shapeKeyForCapo('Bb', 3)).toBe('G')
    expect(shapeKeyForCapo('F#m', 2)).toBe('Em')
    expect(shapeKeyForCapo('Gb', 0)).toBe('Gb')
    expect(transposeKey('A', 1)).toBe('Bb')
  })
})
