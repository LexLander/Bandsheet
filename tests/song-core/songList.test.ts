import { describe, expect, it } from 'vitest'
import type { Song } from '@/lib/song-core/model'
import { filterSongs } from '@/lib/song-core/songList'

const song = (title: string, data: Partial<Song> = {}) =>
  ({
    title,
    authors: [],
    tags: [],
    group_id: null,
    owner_id: 'me',
    status: 'published',
    visibility: 'private',
    ...data,
  }) as unknown as Song

const songs = [
  song('Ягода', { authors: ['Оля Тест'] }),
  song('Її пісня', { group_id: 'g', visibility: 'team', tags: ['Різдво'] }),
  song('Весна', { owner_id: 'other', visibility: 'public' }),
  song('Архівна', { status: 'archived' }),
  song('Чернетка', { group_id: 'g', status: 'draft', visibility: 'team' }),
]
const titles = (filter: string, search = '') =>
  filterSongs(songs, filter, search, 'me').map((item) => item.title)

describe('filterSongs', () => {
  it('показує всі пісні, крім архівних, за українською абеткою', () => {
    expect(titles('all')).toEqual(['Весна', 'Її пісня', 'Чернетка', 'Ягода'])
  })
  it('відбирає особисті, групові, спільні та архівні', () => {
    expect(titles('personal')).toEqual(['Ягода'])
    expect(titles('g')).toEqual(['Її пісня', 'Чернетка'])
    expect(titles('public')).toEqual(['Весна'])
    expect(titles('archived')).toEqual(['Архівна'])
  })
  it('шукає в назві, авторах і тегах без огляду на регістр', () => {
    expect(titles('all', ' оля ')).toEqual(['Ягода'])
    expect(titles('all', 'РІЗДВО')).toEqual(['Її пісня'])
    expect(titles('all', 'немає')).toEqual([])
  })
})
