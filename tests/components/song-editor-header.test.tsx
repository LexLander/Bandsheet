/** @vitest-environment jsdom */

import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import SongEditorHeader from '@/components/song/SongEditorHeader'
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
  tempo_bpm: null,
  time_signature: '4/4',
} as Song
const version = {
  id: 'v',
  kind: 'original',
  chordpro: '[D]Слова [Gqux]далі',
  arrangement: [],
  chord_overrides: {},
  capo: null,
} as unknown as SongVersion

function setup(props: Partial<Parameters<typeof SongEditorHeader>[0]> = {}) {
  const onSave = vi.fn().mockResolvedValue(undefined)
  render(<SongEditorHeader song={song} versions={[version]} canWrite onSave={onSave} {...props} />)
  return { onSave, user: userEvent.setup() }
}
const button = (name: string) => screen.getByRole('button', { name })

describe('SongEditorHeader', () => {
  it('blocks publishing without tempo, but not saving a draft', async () => {
    const { onSave, user } = setup()
    expect(button('Опублікувати')).toBeDisabled()
    expect(screen.getByLabelText('Темп')).toHaveAccessibleDescription(/обов'язково/)

    await user.click(button('Вкажіть темп від 20 до 300'))
    expect(screen.getByLabelText('Темп')).toHaveFocus()

    await user.click(button('Зберегти чернетку'))
    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ song: {} }), 'draft')
  })

  it('publishes with only the changed fields; warnings do not block', async () => {
    const { onSave, user } = setup()
    await user.type(screen.getByLabelText('Темп'), '72')
    await user.type(screen.getByLabelText('Каподастр'), '2')
    expect(button('Невідомий акорд: Gqux')).toBeVisible()
    await user.click(button('Опублікувати'))
    expect(onSave).toHaveBeenCalledWith(
      {
        song: { tempo_bpm: 72 },
        seenSong: { tempo_bpm: null },
        version: { capo: 2 },
        seenVersion: { capo: null },
      },
      'publish'
    )
  })

  it('leads to the text when the problem is there', async () => {
    const onShowVersion = vi.fn()
    const { user } = setup({ versions: [{ ...version, chordpro: '' }], onShowVersion })
    await user.click(button('Додайте текст пісні'))
    expect(onShowVersion).toHaveBeenCalledWith('v')
  })

  it('gives a member only the way to suggest an edit', async () => {
    const { onSave, user } = setup({ canWrite: false })
    expect(screen.queryByRole('button', { name: 'Опублікувати' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Зберегти чернетку' })).toBeNull()
    await user.type(screen.getByLabelText('Темп'), '80')
    await user.click(button('Запропонувати правку'))
    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({ song: { tempo_bpm: 80 } }),
      'suggest'
    )
  })

  it('shows why the server did not publish the song', () => {
    setup({ rejectedIssues: [{ code: 'missing_tempo', severity: 'error' }] })
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Сервер залишив пісню чернеткою: Вкажіть темп від 20 до 300'
    )
  })
})
