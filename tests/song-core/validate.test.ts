import { describe, expect, it } from 'vitest'
import { canPublish, validateForPublish, type Issue } from '@/lib/song-core/validate'

const song = { original_key: 'D', tempo_bpm: 72, time_signature: '4/4' }
const version = {
  id: 'v1',
  chordpro: '{c: Куплет 1}\n[D]Слова\n{c: Приспів}\n[G]Ще слова',
  arrangement: [] as string[],
  chord_overrides: {},
}
const check = (
  s: Partial<typeof song> | Record<string, unknown> = {},
  v: object = {},
  palette = {}
) => validateForPublish({ ...song, ...s }, [{ ...version, ...v }], palette)
const error = (code: string, rest: object = {}) => ({ code, severity: 'error', ...rest }) as Issue
const warning = (code: string, rest: object = {}) =>
  ({ code, severity: 'warning', ...rest }) as Issue

describe('validateForPublish', () => {
  it('has nothing to say about a complete song', () => {
    expect(check()).toEqual([])
    expect(canPublish([])).toBe(true)
  })

  it('missing_key: empty or not a key', () => {
    expect(check({ original_key: null })).toEqual([error('missing_key')])
    expect(check({ original_key: 'X' })).toEqual([error('missing_key', { detail: 'X' })])
    for (const key of ['C', 'F#', 'Bb', 'Am', 'F#m', 'H']) {
      expect(check({ original_key: key })).toEqual([])
    }
  })

  it('missing_tempo: empty, not whole or outside 20–300', () => {
    expect(check({ tempo_bpm: null })).toEqual([error('missing_tempo')])
    for (const tempo of [0, 19, 301, 72.5]) {
      expect(check({ tempo_bpm: tempo })).toEqual([
        error('missing_tempo', { detail: String(tempo) }),
      ])
    }
    for (const tempo of [20, 300]) expect(check({ tempo_bpm: tempo })).toEqual([])
  })

  it('missing_time_signature: empty or not N/M', () => {
    expect(check({ time_signature: null })).toEqual([error('missing_time_signature')])
    for (const time of ['4', '4/5', '0/4', 'C']) {
      expect(check({ time_signature: time })).toEqual([
        error('missing_time_signature', { detail: time }),
      ])
    }
    for (const time of ['2/4', '3/4', '6/8', '12/8', '7/8']) {
      expect(check({ time_signature: time })).toEqual([])
    }
  })

  it('empty_body: no version, no text or only directives', () => {
    expect(validateForPublish(song, [])).toEqual([error('empty_body')])
    for (const chordpro of ['', ' \n', '{title: x}\n# note\n{c: Приспів}']) {
      expect(check({}, { chordpro })).toEqual([error('empty_body', { versionId: 'v1' })])
    }
  })

  it('arrangement_missing_section', () => {
    expect(check({}, { arrangement: ['V1', 'C', 'B', 'B'] })).toEqual([
      error('arrangement_missing_section', { versionId: 'v1', detail: 'B' }),
    ])
  })

  it('unknown_chord is a warning and respects all levels of the palette', () => {
    const odd = { chordpro: '[Dqux]Слова' }
    const issues = check({}, odd)
    expect(issues).toEqual([warning('unknown_chord', { versionId: 'v1', detail: 'Dqux' })])
    expect(canPublish(issues)).toBe(true)
    expect(check({}, odd, { suffixes: ['qux'] })).toEqual([])
    expect(check({}, { ...odd, chord_overrides: { Dqux: 'xx0232' } })).toEqual([])
  })

  it('empty_section is a warning, a repeated heading is not', () => {
    const chordpro = '{c: Приспів}\n[D]a\n{c: Приспів}\n{c: Бридж}\n'
    expect(check({}, { chordpro })).toEqual([
      warning('empty_section', { versionId: 'v1', detail: 'Бридж' }),
    ])
  })

  it('takes key, tempo and time from the song for every translation', () => {
    const versions = [version, { ...version, id: 'v2' }]
    expect(validateForPublish({ ...song, tempo_bpm: null }, versions)).toEqual([
      error('missing_tempo'),
    ])
  })
})
