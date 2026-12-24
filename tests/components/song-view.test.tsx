/** @vitest-environment jsdom */

import { readFileSync } from 'node:fs'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import SongView, { type SongViewProps } from '@/components/song/SongView'
import { translations } from '@/lib/i18n/translations'
import type { Song, SongVersion } from '@/lib/song-core/model'

vi.mock('@/components/i18n/LanguageProvider', () => ({
  useLanguage: () => ({ t: translations.uk }),
}))
afterEach(cleanup)

const fixture = (name: string) => readFileSync(`lib/song-core/__fixtures__/${name}.cho`, 'utf8')

function view(
  name: string,
  props: Partial<SongViewProps> = {},
  version: Partial<SongVersion> = {}
) {
  const song = {
    id: 's',
    title: 'Назва пісні',
    authors: ['Автор'],
    original_key: 'D',
    tempo_bpm: 72,
    time_signature: '4/4',
    ccli: null,
  } as Song
  const full = {
    id: 'v',
    key: null,
    capo: null,
    chordpro: fixture(name),
    arrangement: [],
    ...version,
  } as unknown as SongVersion
  return render(<SongView song={song} version={full} mode="rehearsal" {...props} />)
}
const chords = () =>
  [...document.querySelectorAll('[data-chord]')].map((node) => node.getAttribute('data-chord'))
const headings = () => screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)
const fact = (name: string) => screen.getByText(`${name}:`).nextElementSibling?.textContent

const order = ['Вступ', 'Куплет 1', 'Приспів', 'Куплет 2', 'Приспів', 'Бридж', 'Кінцівка']

describe.each(['rehearsal', 'print'] as const)('%s', (mode) => {
  it('shows the header and sections in the order of the text', () => {
    view('01-rankove-svitlo', { mode })
    expect(headings()).toEqual(order)
    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent('Назва пісні')
    expect([fact('Тональність'), fact('Темп'), fact('Розмір')]).toEqual(['D', '72', '4/4'])
    // Повторний заголовок без тексту показує повний приспів.
    for (const chorus of screen.getAllByRole('region', { name: 'Приспів' })) {
      expect(chorus).toHaveTextContent('веде')
    }
  })

  it('follows the arrangement of the version, then the one passed in', () => {
    view('01-rankove-svitlo', { mode }, { arrangement: ['C', 'V1', 'C'] })
    expect(headings()).toEqual(['Приспів', 'Куплет 1', 'Приспів'])
    cleanup()
    view('01-rankove-svitlo', { mode, arrangement: ['B'] }, { arrangement: ['C'] })
    expect(headings()).toEqual(['Бридж'])
  })

  it('transposes to the display key and shows shapes for a capo', () => {
    view('01-rankove-svitlo', { mode, displayKey: 'F' })
    expect(fact('Тональність')).toBe('F')
    expect(chords().slice(0, 4)).toEqual(['F', 'Dm7/C', 'Bb', 'Csus4'])
    cleanup()

    view('01-rankove-svitlo', { mode, displayKey: 'E', capo: 2 })
    expect(fact('Тональність')).toBe('E')
    expect(fact('Каподастр')).toBe('2 (аплікатура D)')
    expect(chords().slice(0, 4)).toEqual(['D', 'Bm7/A', 'G', 'Asus4'])
  })
})

describe('stage', () => {
  it('shows the current and the next section and reports the move', async () => {
    const onSectionChange = vi.fn()
    view('01-rankove-svitlo', { mode: 'stage', onSectionChange, displayKey: 'E', capo: 2 })
    expect(headings()).toEqual(order.slice(0, 2))
    expect(fact('Каподастр')).toBe('2 (аплікатура D)')
    expect(screen.getByRole('button', { name: 'Попередня секція' })).toBeDisabled()

    await userEvent.click(screen.getByRole('button', { name: 'Наступна секція' }))
    expect(onSectionChange).toHaveBeenCalledWith(1)
    expect(headings()).toEqual(order.slice(1, 3))
  })

  it('stays where the parent says', async () => {
    const onSectionChange = vi.fn()
    view('01-rankove-svitlo', { mode: 'stage', currentSection: 6, onSectionChange })
    expect(headings()).toEqual(['Кінцівка'])
    expect(screen.getByRole('button', { name: 'Наступна секція' })).toBeDisabled()
    await userEvent.click(screen.getByRole('button', { name: 'Попередня секція' }))
    expect(onSectionChange).toHaveBeenCalledWith(5)
    expect(headings()).toEqual(['Кінцівка'])
  })
})

describe('rehearsal controls', () => {
  it('moves the key on the screen only', async () => {
    const user = userEvent.setup()
    view('01-rankove-svitlo')
    await user.click(screen.getByRole('button', { name: 'На півтон вище' }))
    await user.click(screen.getByRole('button', { name: 'На півтон вище' }))
    expect(fact('Тональність')).toBe('E')
    expect(chords()[1]).toBe('C#m7/B')
    await user.click(screen.getByRole('button', { name: 'На півтон нижче' }))
    expect(fact('Тональність')).toBe('Eb')
  })

  it('does not guess a key: without one chords stay as written', () => {
    view('01-rankove-svitlo', {
      song: { id: 's', title: 'x', authors: [], original_key: null } as unknown as Song,
      version: {
        id: 'v',
        key: null,
        capo: 2,
        chordpro: '[D]a',
        arrangement: [],
      } as unknown as SongVersion,
    })
    expect(chords()).toEqual(['D'])
    expect(screen.queryByText('Тональність:')).toBeNull()
    expect(screen.getByRole('button', { name: 'На півтон вище' })).toBeDisabled()
  })
})

describe('lines', () => {
  const one = (chordpro: string, props: Partial<SongViewProps> = {}) =>
    view('01-rankove-svitlo', props, { chordpro })
  const words = () =>
    [...document.querySelectorAll('[data-word]')].map((word) => word.textContent?.trim())

  it('keeps a chord with its syllable inside an unbreakable word', () => {
    one('Тиша співа[A]є в [G]кожнім')
    expect(words()).toEqual(['Тиша', 'співаAє', 'в', 'Gкожнім'])
  })

  it('shows H as B and hides chords on request, together with chord-only lines', () => {
    one('[H7]Слово\n[D] [G]')
    expect(chords()).toEqual(['B7', 'D', 'G'])
    cleanup()
    const { container } = one('[H7]Слово\n[D] [G]', { showChords: false })
    expect(chords()).toEqual([])
    expect(container.querySelectorAll('section p')).toHaveLength(1)
  })

  it('names sections marked only by directives', () => {
    view('04-doroha-dodomu', {}, { key: 'Bb' })
    expect(headings()).toEqual([
      'Куплет 1',
      'Приспів',
      'Куплет 2',
      'Приспів',
      'Бридж',
      'Приспів, останній',
    ])
    const last = screen.getByRole('region', { name: 'Приспів, останній' })
    expect(within(last).getByText('Fqux')).toBeInTheDocument()
  })

  it('does not lose a section whose chords become the same after transposing', () => {
    one('{c: Приспів}\n[A#]a\n{c: Приспів 2}\n[Bb]a', { displayKey: 'E', arrangement: ['C', 'C2'] })
    expect(headings()).toEqual(['Приспів', 'Приспів 2'])
  })
})
