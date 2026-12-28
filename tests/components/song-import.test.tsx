/** @vitest-environment jsdom */

import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import SongImport from '@/components/song/SongImport'
import { translations } from '@/lib/i18n/translations'
import type { Song, SongVersion } from '@/lib/song-core/model'

vi.mock('@/components/i18n/LanguageProvider', () => ({
  useLanguage: () => ({ t: translations.uk }),
}))
afterEach(cleanup)

const text = 'Тихий вечір\n\nC    G    C\nСонце сіло за горою'
const saved = { id: 'old', title: 'Тихий вечір', group_id: null, owner_id: 'me' } as Song
const savedVersion = { id: 'v', song_id: 'old', language: 'uk', chordpro: 'Інше' } as SongVersion

function setup(songs: Song[] = [], versions: SongVersion[] = []) {
  let next = 0
  const create = vi.fn(async (entity: string) => `${entity}-${++next}`)
  render(
    <SongImport
      repository={{ create: create as never }}
      userId="me"
      songs={songs}
      versions={versions}
      groups={[{ group_id: 'g', role: 'leader', groups: { name: 'Гурт' } }]}
    />
  )
  const user = userEvent.setup()
  const add = async (source: string) => {
    await user.click(screen.getByLabelText('Вставте текст пісні'))
    await user.paste(source)
    await user.click(screen.getByRole('button', { name: 'Розібрати текст' }))
  }
  return { create, user, add }
}
const save = (count: number) => screen.getByRole('button', { name: `Зберегти чернетки (${count})` })

describe('SongImport', () => {
  it('saves a draft; the guessed key is stored only after confirmation', async () => {
    const { create, user, add } = setup()
    await add(text)
    await add(text.replace('Тихий вечір', 'Друга').replace('Сонце', 'Місяць'))
    await user.click(screen.getAllByRole('button', { name: 'Підтвердити тональність C' })[0])
    await user.click(save(2))

    const songs = create.mock.calls.filter(([entity]) => entity === 'song') as unknown[][]
    expect(songs.map(([, data]) => data)).toEqual([
      expect.objectContaining({ title: 'Тихий вечір', original_key: 'C', tempo_bpm: null }),
      expect.objectContaining({ title: 'Друга', original_key: null }),
    ])
    expect(create).toHaveBeenCalledWith(
      'song_version',
      expect.objectContaining({ song_id: 'song-1', chordpro: '[C]Сонце [G]сіло [C]за горою' })
    )
    expect(screen.getByRole('status')).toHaveTextContent('Збережено: 2')
    expect(screen.queryByLabelText('Назва')).toBeNull()
  })

  it('does not save a duplicate until the user decides', async () => {
    const { create, user, add } = setup([saved], [savedVersion])
    await add(text)
    expect(save(0)).toBeDisabled()
    await user.click(screen.getByRole('radio', { name: 'Додати як нову версію' }))
    await user.click(save(1))
    expect(create).toHaveBeenCalledTimes(1)
    expect(create).toHaveBeenCalledWith(
      'song_version',
      expect.objectContaining({ song_id: 'old', kind: 'arrangement', key: null })
    )
  })

  it('shows and saves the author from the file', async () => {
    const { create, user, add } = setup()
    await add('{title: Тиша}\n{author: Гурт}\n{key: C}\n[C]Слова')
    expect(screen.getByText('Автори: Гурт')).toBeVisible()
    await user.click(save(1))
    expect(create).toHaveBeenCalledWith(
      'song',
      expect.objectContaining({ title: 'Тиша', authors: ['Гурт'], original_key: 'C' })
    )
  })

  it('asks which of two time signatures is right', async () => {
    const { create, user, add } = setup()
    await add('Intro: (bpm 140, 3/4)\nC G\n\nTime: 4/4')
    await user.type(screen.getByLabelText(/^Назва/), 'Ранок')
    expect(screen.getByRole('radio', { name: '3/4' })).toBeChecked()
    await user.click(screen.getByRole('radio', { name: '4/4' }))
    expect(screen.getByText('140 BPM · 4/4')).toBeVisible()
    await user.click(save(1))
    expect(create).toHaveBeenCalledWith(
      'song',
      expect.objectContaining({ tempo_bpm: 140, time_signature: '4/4' })
    )
  })

  it('attaches a copy to a song from the same batch', async () => {
    const { create, user, add } = setup()
    await add(text)
    await add(text)
    expect(screen.getByText(/Текст повністю збігається/)).toBeVisible()
    await user.click(screen.getByRole('radio', { name: 'Додати як нову версію' }))
    await user.click(save(2))
    expect(create.mock.calls.map(([entity]) => entity)).toEqual([
      'song',
      'song_version',
      'song_version',
    ])
    expect(create).toHaveBeenLastCalledWith(
      'song_version',
      expect.objectContaining({ song_id: 'song-1' })
    )
  })

  it('looks for duplicates only where the song will be saved', async () => {
    const { user, add } = setup([saved], [savedVersion])
    await user.selectOptions(screen.getByLabelText('Куди зберегти'), 'Гурт')
    await add(text)
    expect(save(1)).toBeEnabled()
  })

  it('reads files and names the ones it cannot read', async () => {
    const { user } = setup()
    await user.upload(screen.getByLabelText(/Файли/), [
      new File([text], 'вечір.txt'),
      new File([' '], 'порожній.txt'),
    ])
    expect(await screen.findByLabelText('Назва')).toHaveValue('Тихий вечір')
    expect(screen.getByRole('alert')).toHaveTextContent('порожній.txt: немає тексту пісні')
  })
})

describe('import by link', () => {
  afterEach(() => vi.unstubAllGlobals())
  const link = 'Посилання на сторінку пісні'

  it('adds the page as a draft to check, without saving', async () => {
    const request = vi
      .fn()
      .mockResolvedValue(Response.json({ title: 'Вечір', authors: ['Гурт'], text }))
    vi.stubGlobal('fetch', request)
    const { user, create } = setup()
    await user.type(screen.getByLabelText(link), 'holychords.pro/1{Enter}')
    expect(await screen.findByDisplayValue('Вечір')).toBeTruthy()
    expect(request.mock.calls[0][1].body).toBe('{"url":"https://holychords.pro/1"}')
    expect(create).not.toHaveBeenCalled()
    await user.click(save(1))
    expect(create.mock.calls[0]).toEqual([
      'song',
      expect.objectContaining({ title: 'Вечір', authors: ['Гурт'] }),
    ])
  })

  it('explains an unsupported site and a free plan', async () => {
    const request = vi.fn().mockResolvedValue(Response.json({ error: 'plan' }, { status: 403 }))
    vi.stubGlobal('fetch', request)
    const { user } = setup()
    await user.type(screen.getByLabelText(link), 'example.com/1{Enter}')
    expect(screen.getByRole('alert').textContent).toContain('holychords.pro')
    expect(request).not.toHaveBeenCalled()
    await user.clear(screen.getByLabelText(link))
    await user.type(screen.getByLabelText(link), 'holychords.pro/1{Enter}')
    expect(await screen.findByText(/платних тарифах/)).toBeTruthy()
  })
})
