/** @vitest-environment jsdom */

import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import SongEditor from '@/components/song/SongEditor'
import { translations } from '@/lib/i18n/translations'
import type { Song, SongVersion } from '@/lib/song-core/model'

vi.mock('@/components/i18n/LanguageProvider', () => ({
  useLanguage: () => ({ t: translations.uk }),
}))
afterEach(cleanup)

const song = {
  id: 's',
  title: 'Пісня',
  status: 'draft',
  original_key: 'D',
  tempo_bpm: 72,
  time_signature: '4/4',
  authors: [],
} as unknown as Song
const version = (id: string, data: Partial<SongVersion>) =>
  ({
    id,
    song_id: 's',
    label: null,
    key: null,
    capo: null,
    arrangement: [],
    chord_overrides: {},
    ...data,
  }) as SongVersion
const original = version('uk', {
  kind: 'original',
  language: 'uk',
  chordpro: '{c: Куплет 1}\n[D]Слово\n{c: Приспів}\n[G]Спів',
})
const translation = version('en', {
  kind: 'translation',
  language: 'en',
  chordpro: '{c: Verse 1}\n[D]Word [Gqux]more',
})

function setup() {
  const repository = {
    create: vi.fn().mockResolvedValue('new'),
    update: vi.fn().mockResolvedValue(undefined),
  }
  render(
    <SongEditor
      repository={repository as never}
      song={song}
      versions={[original, translation]}
      attachable={[]}
      canWrite
      media={{ items: [], storage: {} as never, sync: vi.fn(), online: true }}
    />
  )
  return { ...repository, user: userEvent.setup() }
}
const button = (name: string) => screen.getByRole('button', { name })
const text = () => screen.getByLabelText<HTMLTextAreaElement>('ChordPro')

describe('SongEditor', () => {
  it('switches versions and compares a translation with the original', async () => {
    const { user } = setup()
    expect(button('Оригінал · UK')).toHaveAttribute('aria-pressed', 'true')
    await user.click(button('Переклад · EN'))
    expect(text()).toHaveValue(translation.chordpro)
    expect(screen.getByText(/бракує секцій: Приспів/)).toBeVisible()

    await user.click(screen.getByLabelText('Показати оригінал поруч'))
    expect(screen.getByRole('region', { name: 'Оригінал · UK' })).toHaveTextContent('Спів')
  })

  it('opens the version a warning is about', async () => {
    const { user } = setup()
    await user.click(button('Невідомий акорд: Gqux'))
    expect(text()).toHaveValue(translation.chordpro)
    expect(text()).toHaveFocus()
  })

  it('previews unsaved text and saves it with the value seen before editing', async () => {
    const { user, update } = setup()
    await user.click(text())
    await user.keyboard('{Control>}{End}{/Control}')
    await user.paste('\nНове')
    expect(screen.getByText('Нове')).toBeVisible()
    await user.tab()
    expect(update).toHaveBeenCalledWith(
      'song_version',
      'uk',
      { chordpro: `${original.chordpro}\nНове` },
      { chordpro: original.chordpro }
    )
  })

  it('creates a translation from the current version', async () => {
    const { user, create } = setup()
    await user.click(button('+ Створити версію з поточної'))
    await user.selectOptions(screen.getAllByLabelText('Мова')[0], 'ru')
    await user.click(button('Створити'))
    expect(create).toHaveBeenCalledWith(
      'song_version',
      expect.objectContaining({
        song_id: 's',
        kind: 'translation',
        language: 'ru',
        chordpro: original.chordpro,
      })
    )
  })

  it('saves a transposed preview as a new version, not over the text', async () => {
    const { user, create, update } = setup()
    await user.click(button('На півтон вище'))
    await user.click(button('На півтон вище'))
    await user.click(button('Зберегти новою версією в E'))
    expect(create).toHaveBeenCalledWith(
      'song_version',
      expect.objectContaining({
        kind: 'arrangement',
        key: 'E',
        chordpro: '{c: Куплет 1}\n[E]Слово\n{c: Приспів}\n[A]Спів',
      })
    )
    expect(update).not.toHaveBeenCalled()
  })
})
