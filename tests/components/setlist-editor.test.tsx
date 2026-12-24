/** @vitest-environment jsdom */

import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import SetlistEditor from '@/components/setlist/SetlistEditor'
import SetlistSheet from '@/components/setlist/SetlistSheet'
import { translations } from '@/lib/i18n/translations'
import type { MediaItem, Setlist, SetlistItem, Song, SongVersion } from '@/lib/song-core/model'
import type { SetlistLibrary } from '@/lib/song-core/setlists'

vi.mock('@/components/i18n/LanguageProvider', () => ({
  useLanguage: () => ({ t: translations.uk, locale: 'uk' }),
}))
afterEach(cleanup)

const song = (id: string, title: string, data: Partial<Song> = {}) =>
  ({
    id,
    title,
    authors: [],
    tags: [],
    original_key: 'D',
    tempo_bpm: 72,
    time_signature: '4/4',
    group_id: 'g',
    visibility: 'team',
    status: 'published',
    ...data,
  }) as unknown as Song
const version = (id: string, song_id: string) =>
  ({
    id,
    song_id,
    kind: 'original',
    language: 'uk',
    label: null,
    key: null,
    capo: 0,
    arrangement: [],
    chord_overrides: {},
    chordpro: '{c: Куплет 1}\n[D]Світанок\n{c: Приспів}\n[G]Радість',
  }) as unknown as SongVersion
const item = (id: string, version_id: string, position: number, data = {}) =>
  ({
    id,
    setlist_id: 'l',
    version_id,
    position,
    key_override: null,
    tempo_override: null,
    arrangement_override: null,
    media_ids: [],
    note: null,
    segue: false,
    ...data,
  }) as unknown as SetlistItem
const setlist = (id: string, data: Partial<Setlist> = {}) =>
  ({
    id,
    group_id: 'g',
    title: 'Неділя',
    status: 'draft',
    starts_at: null,
    leader_id: null,
    created_at: '2026-12-01T00:00:00Z',
    ...data,
  }) as Setlist

const library: SetlistLibrary = {
  setlists: [setlist('l'), setlist('old', { status: 'done', starts_at: '2026-12-06T10:00:00Z' })],
  items: [
    item('i1', 'v1', 1),
    item('i2', 'v2', 2),
    item('o', 'v1', 1, { setlist_id: 'old', key_override: 'E' }),
  ],
  songs: [song('s1', 'Світанок'), song('s2', 'Радість'), song('s3', 'Мир', { tags: ['тиха'] })],
  versions: [version('v1', 's1'), version('v2', 's2'), version('v3', 's3')],
}
const minus = {
  id: 'm',
  song_id: 's1',
  version_id: null,
  kind: 'audio',
  title: 'Мінус',
  key: 'E',
  tempo_bpm: null,
} as unknown as MediaItem

function setup(props: Partial<Parameters<typeof SetlistEditor>[0]> = {}) {
  const repository = {
    create: vi.fn().mockResolvedValue('new'),
    update: vi.fn().mockResolvedValue(undefined),
    remove: vi.fn().mockResolvedValue(undefined),
  }
  render(
    <SetlistEditor
      repository={repository}
      setlist={library.setlists[0]}
      library={library}
      media={[minus]}
      members={[{ id: 'u', name: 'Марко' }]}
      canWrite
      now={new Date('2026-12-24T12:00:00Z')}
      {...props}
    />
  )
  return { ...repository, user: userEvent.setup() }
}
const open = async (user: ReturnType<typeof userEvent.setup>) =>
  user.click(screen.getByRole('button', { name: 'Налаштування: Світанок' }))

describe('SetlistEditor', () => {
  it('finds a song by tag and adds its original to the end', async () => {
    const { create, user } = setup()
    await user.type(screen.getByLabelText('Додати пісню з бібліотеки'), 'тиха')
    await user.click(screen.getByRole('button', { name: '+ Мир (D)' }))
    expect(create).toHaveBeenCalledWith('setlist_item', {
      setlist_id: 'l',
      version_id: 'v3',
      position: 3,
    })
  })

  it('moves a song down', async () => {
    const { update, user } = setup()
    await user.click(screen.getByRole('button', { name: 'Нижче: Світанок' }))
    expect(update.mock.calls).toEqual([['setlist_item', 'i1', { position: 3 }]])
  })

  it('shows the key of the last performance', () => {
    setup()
    expect(screen.getByText(/Останній раз:.*2026.* · E/)).toBeTruthy()
  })

  it('saves the key, tempo, media and section order of the item', async () => {
    const { update, user } = setup()
    await open(user)
    const changes = () => update.mock.calls.at(-1)?.[2]
    await user.selectOptions(screen.getByLabelText('Тональність служіння'), 'E')
    expect(changes()).toEqual({ key_override: 'E' })
    await user.click(screen.getByLabelText(/Мінус · Аудіо · E.*не в D/))
    expect(changes()).toEqual({ media_ids: ['m'] })
    await user.click(screen.getByRole('button', { name: 'Додати секцію: Приспів' }))
    expect(changes()).toEqual({ arrangement_override: ['V1', 'C', 'C'] })

    const before = update.mock.calls.length
    await user.type(screen.getByLabelText('Темп служіння'), '5')
    await user.tab()
    expect(update).toHaveBeenCalledTimes(before)
    await user.type(screen.getByLabelText('Темп служіння'), '4')
    await user.tab()
    expect(changes()).toEqual({ tempo_override: 54 })
  })

  it('returns to the song order when the last section is removed', async () => {
    const items = [item('i1', 'v1', 1, { arrangement_override: ['C'] })]
    const { update, user } = setup({ library: { ...library, items } })
    await open(user)
    await user.click(screen.getByRole('button', { name: 'Прибрати: C, 1' }))
    expect(update.mock.calls.at(-1)?.[2]).toEqual({ arrangement_override: null })
  })

  it('freezes keys on finish for editors; a member proposes only the status', async () => {
    const leader = setup()
    await leader.user.selectOptions(screen.getByLabelText('Статус'), 'done')
    expect(leader.update).toHaveBeenCalledWith('setlist_item', 'i1', {
      key_override: 'D',
      tempo_override: 72,
    })
    expect(leader.update).toHaveBeenLastCalledWith('setlist', 'l', { status: 'done' })
    cleanup()
    const member = setup({ canWrite: false })
    await member.user.selectOptions(screen.getByLabelText('Статус'), 'done')
    expect(member.update.mock.calls).toEqual([['setlist', 'l', { status: 'done' }, undefined]])
  })
})

it('prints songs in the service key, tempo and section order', () => {
  const items = [
    item('i1', 'v1', 1, {
      key_override: 'E',
      tempo_override: 80,
      arrangement_override: ['C', 'V1'],
      media_ids: ['m'],
    }),
    item('i2', 'gone', 2),
  ]
  const { container } = render(
    <SetlistSheet
      setlist={library.setlists[0]}
      library={{ ...library, items }}
      media={[minus]}
      mode="print"
    />
  )
  const view = within(container)
  expect(view.getByText('80')).toBeTruthy()
  expect(view.getByText('Медіа: Мінус')).toBeTruthy()
  expect(view.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual([
    'Приспів',
    'Куплет 1',
  ])
  expect(container.textContent).toContain('A')
  expect(view.getByText(/2\. Пісню видалено/)).toBeTruthy()
})
