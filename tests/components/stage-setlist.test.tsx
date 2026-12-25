/** @vitest-environment jsdom */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import SetlistShare from '@/components/setlist/SetlistShare'
import StageSetlist from '@/components/setlist/StageSetlist'
import { translations } from '@/lib/i18n/translations'
import type { StageSong } from '@/lib/song-core/stage'

vi.mock('@/components/i18n/LanguageProvider', () => ({
  useLanguage: () => ({ t: translations.uk, locale: 'uk' }),
}))
beforeEach(() => localStorage.clear())
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  Reflect.deleteProperty(navigator, 'requestMIDIAccess')
})

const song = (id: string, title: string, data: Partial<StageSong> = {}): StageSong => ({
  itemId: id,
  song: {
    id,
    title,
    authors: [],
    original_key: 'D',
    tempo_bpm: 72,
    time_signature: '3/4',
  } as unknown as StageSong['song'],
  version: {
    id: `v-${id}`,
    key: null,
    capo: null,
    arrangement: [],
    chordpro: '{c: Куплет 1}\n[D]Перший\n{c: Приспів}\n[G]Другий',
  } as unknown as StageSong['version'],
  key: 'D',
  arrangement: [],
  note: null,
  segue: false,
  ...data,
})
const songs = [song('a', 'Світанок', { note: 'лише гітара' }), song('b', 'Радість')]
const title = () => screen.getByRole('heading', { level: 2 }).textContent
const place = () => screen.getByText(/^\d+ \/ \d+$/).textContent
const chord = () => document.querySelector('[data-chord]')?.getAttribute('data-chord')

describe('StageSetlist', () => {
  it('goes through sections and songs with a pedal and back', async () => {
    const user = userEvent.setup()
    render(<StageSetlist title="Неділя" songs={songs} />)
    expect([title(), place()]).toEqual(['Світанок', '1 / 2'])
    expect(screen.getByText('лише гітара')).toBeTruthy()
    await user.keyboard('{PageDown}')
    expect(place()).toBe('2 / 2')
    expect(screen.getByText('Наступна пісня: Радість')).toBeTruthy()
    await user.keyboard('{PageDown}')
    expect([title(), place()]).toEqual(['Радість', '1 / 2'])
    await user.keyboard('{PageUp}')
    expect([title(), place()]).toEqual(['Світанок', '2 / 2'])
    await user.keyboard('{PageDown}{PageDown}{PageDown}{PageDown}')
    expect([title(), place()]).toEqual(['Радість', '2 / 2'])
  })

  it('keeps the shift between songs and the capo for one song', async () => {
    const user = userEvent.setup()
    render(<StageSetlist title="Неділя" songs={songs} />)
    await user.click(screen.getByRole('button', { name: 'Налаштування' }))
    await user.click(screen.getByRole('button', { name: 'Транспонування +' }))
    await user.click(screen.getByRole('button', { name: 'Транспонування +' }))
    expect(chord()).toBe('E')
    await user.click(screen.getByRole('button', { name: 'Каподастр +' }))
    await user.click(screen.getByRole('button', { name: 'Каподастр +' }))
    expect(chord()).toBe('D')
    await user.selectOptions(screen.getByLabelText('Пісня'), 'b')
    expect(chord()).toBe('E')
  })

  it('stays on the same song when the leader reorders the list', async () => {
    const user = userEvent.setup()
    const { rerender } = render(<StageSetlist title="Неділя" songs={songs} />)
    await user.keyboard('{PageDown}')
    rerender(<StageSetlist title="Неділя" songs={[songs[1], { ...songs[0], key: 'E' }]} />)
    expect([title(), place(), chord()]).toEqual(['Світанок', '2 / 2', 'A'])
    rerender(<StageSetlist title="Неділя" songs={[songs[1]]} />)
    expect(title()).toBe('Радість')
    rerender(<StageSetlist title="Неділя" songs={[]} />)
    expect(screen.getByText('У сетлисті ще немає пісень')).toBeTruthy()
  })

  it('shows the beats of the time signature', async () => {
    const user = userEvent.setup()
    render(<StageSetlist title="Неділя" songs={songs} />)
    await user.click(screen.getByRole('button', { name: 'Налаштування' }))
    await user.click(screen.getByRole('button', { name: 'Увімкнути метроном' }))
    expect(screen.getByRole('img', { name: 'Метроном' }).children).toHaveLength(3)
  })

  it('learns the buttons of a MIDI pedal and remembers them', async () => {
    const input: { onmidimessage: ((event: { data: number[] }) => void) | null } = {
      onmidimessage: null,
    }
    Object.assign(navigator, {
      requestMIDIAccess: vi.fn().mockResolvedValue({ inputs: new Map([['1', input]]) }),
    })
    const press = (number: number) =>
      act(async () => input.onmidimessage?.({ data: [0xb0, number, 127] }))
    const user = userEvent.setup()
    render(<StageSetlist title="Неділя" songs={songs} />)
    await user.click(screen.getByRole('button', { name: 'Налаштування' }))
    await user.click(screen.getByRole('button', { name: 'Підключити MIDI-педаль' }))
    await screen.findByText('Натисніть педаль «вперед»')
    await press(20)
    await press(21)
    await press(20)
    expect(place()).toBe('2 / 2')
    await press(21)
    expect(place()).toBe('1 / 2')

    cleanup()
    render(<StageSetlist title="Неділя" songs={songs} />)
    await user.click(screen.getByRole('button', { name: 'Налаштування' }))
    await user.click(screen.getByRole('button', { name: 'Підключити MIDI-педаль' }))
    await screen.findByRole('button', { name: 'Змінити кнопки MIDI-педалі' })
    await press(20)
    expect(place()).toBe('2 / 2')
  })
})

describe('SetlistShare', () => {
  const link = (token: string, expires_at = '2027-01-01T10:00:00Z') => ({
    id: token,
    setlist_id: 'l',
    token,
    expires_at,
  })
  const now = new Date('2026-12-25T10:00:00Z')

  it('creates, replaces and revokes the link', async () => {
    const user = userEvent.setup()
    const links = {
      get: vi.fn().mockResolvedValue(null),
      create: vi.fn().mockResolvedValueOnce(link('one')).mockResolvedValueOnce(link('two')),
      revoke: vi.fn().mockResolvedValue(undefined),
    }
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true)
    render(<SetlistShare setlistId="l" links={links} online now={now} />)
    await user.click(screen.getByRole('button', { name: 'Перегляд за QR-кодом' }))
    const create = await screen.findByRole('button', { name: 'Створити посилання' })
    await waitFor(() => expect(create).toHaveProperty('disabled', false))
    await user.selectOptions(screen.getByLabelText('Діє, днів'), '30')
    await user.click(create)
    expect(links.create).toHaveBeenCalledWith('l', 30)
    expect(confirm).not.toHaveBeenCalled()
    expect((await screen.findByRole('link')).getAttribute('href')).toBe(
      `${window.location.origin}/s/one`
    )
    await user.click(screen.getByRole('button', { name: 'Замінити посилання' }))
    expect(screen.getByRole('link').getAttribute('href')).toContain('/s/two')
    await user.click(screen.getByRole('button', { name: 'Відкликати' }))
    expect(links.revoke).toHaveBeenCalledWith('l')
    expect(screen.queryByRole('link')).toBeNull()
  })

  it('does not show an expired link', async () => {
    const links = {
      get: vi.fn().mockResolvedValue(link('old', '2026-12-24T10:00:00Z')),
      create: vi.fn(),
      revoke: vi.fn(),
    }
    render(<SetlistShare setlistId="l" links={links} online now={now} />)
    await userEvent.click(screen.getByRole('button', { name: 'Перегляд за QR-кодом' }))
    expect(await screen.findByText('Строк посилання минув')).toBeTruthy()
    expect(screen.queryByRole('link')).toBeNull()
  })
})
