import type { Song } from './model'

/** 'all', 'personal', 'public', 'archived' або id групи. */
export type SongFilter = string

const matches = (song: Song, filter: SongFilter, userId: string) => {
  if (filter === 'archived') return song.status === 'archived'
  if (song.status === 'archived') return false
  if (filter === 'all') return true
  if (filter === 'personal') return song.group_id === null && song.owner_id === userId
  if (filter === 'public') return song.visibility === 'public'
  return song.group_id === filter
}

/** Чи є запит у назві, авторах або тегах. */
export const hasText = (song: Pick<Song, 'title' | 'authors' | 'tags'>, search: string) => {
  const query = search.trim().toLowerCase()
  return [song.title, ...song.authors, ...song.tags].some((value) =>
    value.toLowerCase().includes(query)
  )
}

/** Пісні для списку бібліотеки за абеткою. */
export const filterSongs = (songs: Song[], filter: SongFilter, search: string, userId: string) =>
  songs
    .filter((song) => matches(song, filter, userId) && hasText(song, search))
    .sort((a, b) => a.title.localeCompare(b.title, 'uk'))
