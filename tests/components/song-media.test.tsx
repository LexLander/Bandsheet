/** @vitest-environment jsdom */

import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import SongMedia from '@/components/song/SongMedia'
import { translations } from '@/lib/i18n/translations'
import type { MediaItem, Song } from '@/lib/song-core/model'

vi.mock('@/components/i18n/LanguageProvider', () => ({
  useLanguage: () => ({ t: translations.uk }),
}))
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

const song = { id: 's', rev: 1, original_key: 'D', tempo_bpm: 72 } as Song
const item = (id: string, data: Partial<MediaItem>) =>
  ({ id, version_id: null, key: null, tempo_bpm: null, stems: null, ...data }) as MediaItem
const audio = item('a', {
  kind: 'audio',
  title: 'Мінус',
  key: 'E',
  source: { type: 'upload', storageKey: 's/a.mp3', sizeBytes: 1024 * 1024 },
})
const folder = item('m', {
  kind: 'multitrack',
  title: 'Стеми',
  stems: ['бас', 'клік'],
  source: { type: 'link', url: 'D:\\Multitracks' },
})

function setup(props: Partial<Parameters<typeof SongMedia>[0]> = {}) {
  const calls: string[] = []
  const log = (name: string) => async () => void calls.push(name)
  const repository = {
    create: vi.fn().mockResolvedValue('new'),
    update: vi.fn().mockResolvedValue(undefined),
    remove: vi.fn(log('row')),
  }
  const storage = {
    upload: vi.fn().mockResolvedValue({ storageKey: 's/new.mp3', sizeBytes: 3 }),
    urls: vi.fn().mockResolvedValue({ 's/a.mp3': 'https://files.test/a.mp3' }),
    remove: vi.fn(log('file')),
  }
  render(
    <SongMedia
      repository={repository}
      storage={storage}
      sync={log('sync')}
      online
      items={[audio, folder]}
      song={song}
      versions={[]}
      canWrite
      {...props}
    />
  )
  return { ...repository, storage, calls, user: userEvent.setup() }
}
const button = (name: string) => screen.getByRole('button', { name })

describe('SongMedia', () => {
  it('plays files, shows folders as text and warns about another key', async () => {
    setup()
    await waitFor(() =>
      expect(screen.getByLabelText('Мінус')).toHaveAttribute('src', 'https://files.test/a.mp3')
    )
    expect(screen.getByText('Файл у тональності E, а пісня в D')).toBeVisible()
    expect(screen.getByText('D:\\Multitracks')).toBeVisible()
    expect(screen.queryByRole('link')).toBeNull()
    expect(screen.getByText('Стеми: бас, клік')).toBeVisible()
  })

  it('adds a link and refuses one that is not a web address', async () => {
    const { user, create } = setup()
    await user.type(screen.getByLabelText('Посилання'), 'javascript:alert(1)')
    await user.click(button('Додати медіа'))
    expect(screen.getByRole('alert')).toHaveTextContent('https://')
    expect(create).not.toHaveBeenCalled()

    await user.clear(screen.getByLabelText('Посилання'))
    await user.type(screen.getByLabelText('Посилання'), 'https://www.youtube.com/watch?v=1')
    await user.click(button('Додати медіа'))
    expect(create).toHaveBeenCalledWith(
      'media_item',
      expect.objectContaining({
        song_id: 's',
        kind: 'reference',
        title: 'youtube.com',
        source: { type: 'link', url: 'https://www.youtube.com/watch?v=1' },
      })
    )
  })

  it('uploads a file before saving its row; a failed upload saves nothing', async () => {
    const { user, create, storage } = setup()
    await user.selectOptions(screen.getByLabelText('Тип'), 'audio')
    storage.upload.mockRejectedValueOnce(new Error('немає місця'))
    await user.upload(screen.getByLabelText(/^Файл \(/), new File(['abc'], 'Партія.mp3'))
    await user.click(button('Додати медіа'))
    expect(await screen.findByRole('alert')).toHaveTextContent('немає місця')
    expect(create).not.toHaveBeenCalled()

    await user.click(button('Додати медіа'))
    expect(create).toHaveBeenCalledWith(
      'media_item',
      expect.objectContaining({
        title: 'Партія',
        source: { type: 'upload', storageKey: 's/new.mp3', sizeBytes: 3 },
      })
    )
  })

  it('removes the file only after the row is synced', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    const { user, calls, storage } = setup()
    await user.click(screen.getAllByRole('button', { name: 'Видалити' })[0])
    await waitFor(() => expect(calls).toEqual(['row', 'sync', 'file']))
    expect(storage.remove).toHaveBeenCalledWith('s/a.mp3')
  })

  it('lets a member only suggest links', async () => {
    const { user } = setup({ canWrite: false })
    expect(screen.queryByRole('button', { name: 'Видалити' })).toBeNull()
    await user.selectOptions(screen.getByLabelText('Тип'), 'audio')
    expect(screen.queryByLabelText(/^Файл \(/)).toBeNull()
    expect(button('Запропонувати')).toBeVisible()
  })

  it('says that files need a network', () => {
    const { storage } = setup({ online: false })
    expect(storage.urls).not.toHaveBeenCalled()
    expect(screen.getByText(/MP3, 1.0 МБ · потрібна мережа/)).toBeVisible()
  })
})
