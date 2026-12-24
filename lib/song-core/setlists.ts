// Сетлисти: налаштування пісні для одного служіння, порядок, історія.

import { isValidKey } from './chords'
import type { Setlist, SetlistItem, Song, SongVersion } from './model'
import type { SongCoreRepository } from './store/repository'
import { versionKey } from './versions'

/** Усе, з чого складаються сетлисти групи, у локальній копії. */
export type SetlistLibrary = {
  setlists: Setlist[]
  items: SetlistItem[]
  songs: Song[]
  versions: SongVersion[]
}

/** Що грають на цьому служінні: налаштування пункту, а де їх немає — версії й пісні. */
export function resolveItem(
  item: Pick<SetlistItem, 'key_override' | 'tempo_override' | 'arrangement_override'>,
  song: Song,
  version: SongVersion
) {
  const stored = versionKey(song, version)
  const override = item.key_override
  return {
    key: override && isValidKey(override) ? override : stored,
    tempo: item.tempo_override ?? song.tempo_bpm,
    arrangement: item.arrangement_override ?? version.arrangement,
  }
}

const byPosition = (a: SetlistItem, b: SetlistItem) =>
  a.position - b.position || a.id.localeCompare(b.id)

export const itemsOf = (items: SetlistItem[], setlistId: string) =>
  items.filter((item) => item.setlist_id === setlistId).sort(byPosition)

/**
 * Нові position після перенесення пункту на місце index. Зазвичай змінюється лише він сам,
 * тому перестановки з двох пристроїв зливаються.
 */
export function moveItem(
  items: Pick<SetlistItem, 'id' | 'position'>[],
  id: string,
  index: number
): { id: string; position: number }[] {
  const moved = items.find((item) => item.id === id)
  if (!moved || index < 0 || index >= items.length || items[index] === moved) return []
  const others = items.filter((item) => item !== moved)
  const before = others[index - 1]?.position
  const after = others[index]?.position
  if (before === undefined) return [{ id, position: after - 1 }]
  if (after === undefined) return [{ id, position: before + 1 }]
  const position = (before + after) / 2
  if (before < position && position < after) return [{ id, position }]
  // Між сусідами немає місця: нумеруємо список заново.
  const order = [...others.slice(0, index), moved, ...others.slice(index)]
  return order.flatMap((item, i) =>
    item.position === i + 1 ? [] : [{ id: item.id, position: i + 1 }]
  )
}

/** Служіння минуло: його позначили так або готовий список уже відслужив свій час. */
export const isPast = (setlist: Pick<Setlist, 'status' | 'starts_at'>, now: Date) =>
  setlist.status === 'done' ||
  (setlist.status === 'ready' && !!setlist.starts_at && new Date(setlist.starts_at) < now)

const timeOf = (setlist: Setlist) => setlist.starts_at ?? setlist.created_at

/** Минулі сетлисти, найновіші першими; майбутні — найближчі першими. */
export function splitByTime(setlists: Setlist[], now: Date) {
  const compare = (a: Setlist, b: Setlist) => Date.parse(timeOf(a)) - Date.parse(timeOf(b))
  return {
    upcoming: setlists.filter((setlist) => !isPast(setlist, now)).sort(compare),
    past: setlists.filter((setlist) => isPast(setlist, now)).sort((a, b) => compare(b, a)),
  }
}

export type Performance = { setlist: Setlist; key: string | null }

/** Коли і в якій тональності співали пісню в цій групі; останній раз — перший. */
export function songHistory(
  library: SetlistLibrary,
  songId: string,
  groupId: string,
  now: Date
): Performance[] {
  const song = library.songs.find((item) => item.id === songId)
  if (!song) return []
  const versions = new Map(
    library.versions.filter((v) => v.song_id === songId).map((version) => [version.id, version])
  )
  const own = library.setlists.filter((setlist) => setlist.group_id === groupId)
  return splitByTime(own, now).past.flatMap((setlist) =>
    itemsOf(library.items, setlist.id).flatMap((item) => {
      const version = versions.get(item.version_id)
      return version ? [{ setlist, key: resolveItem(item, song, version).key }] : []
    })
  )
}

/** Пісні, які бачитиме вся група: її власні та спільна бібліотека. */
export const songsForGroup = (songs: Song[], groupId: string) =>
  songs.filter(
    (song) =>
      song.status !== 'archived' &&
      ((song.group_id === groupId && song.visibility !== 'private') ||
        (song.visibility === 'public' && song.status === 'published'))
  )

type Writer = Pick<SongCoreRepository, 'create' | 'update'>

/**
 * Позначає служіння минулим і закріплює в пунктах тональність і темп: якщо пісню потім змінять,
 * історія все одно покаже, як її співали.
 */
export async function finishSetlist(repository: Writer, setlist: Setlist, library: SetlistLibrary) {
  for (const item of itemsOf(library.items, setlist.id)) {
    const version = library.versions.find((v) => v.id === item.version_id)
    const song = library.songs.find((s) => s.id === version?.song_id)
    if (!song || !version) continue
    const { key, tempo } = resolveItem(item, song, version)
    await repository.update('setlist_item', item.id, { key_override: key, tempo_override: tempo })
  }
  await repository.update('setlist', setlist.id, { status: 'done' })
}

/** Новий сетлист із тими самими піснями й налаштуваннями; дату призначають окремо. */
export async function copySetlist(
  repository: Writer,
  setlist: Setlist,
  items: SetlistItem[]
): Promise<string> {
  const id = await repository.create('setlist', {
    group_id: setlist.group_id,
    title: setlist.title,
    leader_id: setlist.leader_id,
  })
  for (const [index, item] of itemsOf(items, setlist.id).entries()) {
    await repository.create('setlist_item', {
      setlist_id: id,
      version_id: item.version_id,
      position: index + 1,
      key_override: item.key_override,
      arrangement_override: item.arrangement_override,
      tempo_override: item.tempo_override,
      media_ids: item.media_ids,
      note: item.note,
      segue: item.segue,
    })
  }
  return id
}
