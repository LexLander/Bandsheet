'use client'

import { useState } from 'react'
import { useLanguage } from '@/components/i18n/LanguageProvider'
import SetlistItemCard from '@/components/setlist/SetlistItemCard'
import { BlurField, box, button } from '@/components/song/SongVersionPanel'
import type { MediaItem, Setlist, SetlistStatus, Song } from '@/lib/song-core/model'
import {
  finishSetlist,
  isPast,
  itemsOf,
  moveItem,
  songHistory,
  songsForGroup,
  type SetlistLibrary,
} from '@/lib/song-core/setlists'
import type { SongCoreRepository } from '@/lib/song-core/store/repository'
import { originalOf } from '@/lib/song-core/versions'

export type Member = { id: string; name: string }

type Props = {
  repository: Pick<SongCoreRepository, 'create' | 'update' | 'remove'>
  setlist: Setlist
  library: SetlistLibrary
  media: MediaItem[]
  /** Без мережі список учасників може бути порожнім. */
  members: Member[]
  canWrite: boolean
  now: Date
}

const FOUND_LIMIT = 20

/** ISO ↔ значення поля datetime-local (місцевий час). */
export function toLocalInput(iso: string | null): string {
  if (!iso) return ''
  const date = new Date(iso)
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16)
}

export default function SetlistEditor({
  repository,
  setlist,
  library,
  media,
  members,
  canWrite,
  now,
}: Props) {
  const text = useLanguage().t.setlistEditor
  const [busy, setBusy] = useState(false)
  const items = itemsOf(library.items, setlist.id)
  const update = (changes: Partial<Setlist>, seen?: Partial<Setlist>) =>
    repository.update('setlist', setlist.id, changes, seen)

  async function setStatus(status: SetlistStatus) {
    setBusy(true)
    try {
      // Учасник лише пропонує статус: зайві пропозиції для кожної пісні лідеру не потрібні.
      if (status === 'done' && canWrite) await finishSetlist(repository, setlist, library)
      else await update({ status })
    } finally {
      setBusy(false)
    }
  }

  async function add(song: Song) {
    const version = originalOf(library.versions.filter((item) => item.song_id === song.id))
    if (!version) return
    await repository.create('setlist_item', {
      setlist_id: setlist.id,
      version_id: version.id,
      position: Math.floor(items.at(-1)?.position ?? 0) + 1,
    })
  }

  async function move(id: string, index: number) {
    for (const { id: itemId, position } of moveItem(items, id, index)) {
      await repository.update('setlist_item', itemId, { position })
    }
  }

  const knownLeader = !setlist.leader_id || members.some((m) => m.id === setlist.leader_id)

  return (
    <div className="space-y-4">
      {canWrite ? null : <p className="text-sm">{text.memberHint}</p>}
      <div className="grid gap-3 text-sm sm:grid-cols-2">
        <BlurField
          label={text.name}
          value={setlist.title}
          onSave={(title, seen) => {
            if (title) void update({ title }, { title: seen })
          }}
        />
        <label>
          {text.date}
          <input
            // Незавершену дату браузер не віддає, тому значення живе в самому полі.
            key={setlist.starts_at}
            type="datetime-local"
            className={box}
            defaultValue={toLocalInput(setlist.starts_at)}
            onBlur={(event) => {
              if (event.target.validity.badInput) return
              const { value } = event.target
              if (value !== toLocalInput(setlist.starts_at)) {
                void update({ starts_at: value ? new Date(value).toISOString() : null })
              }
            }}
          />
        </label>
        <label>
          {text.leader}
          <select
            className={box}
            value={setlist.leader_id ?? ''}
            onChange={(event) => void update({ leader_id: event.target.value || null })}
          >
            <option value="">—</option>
            {knownLeader ? null : <option value={setlist.leader_id!}>{text.needsNetwork}</option>}
            {members.map((member) => (
              <option key={member.id} value={member.id}>
                {member.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          {text.status}
          <select
            className={box}
            value={setlist.status}
            disabled={busy}
            onChange={(event) => void setStatus(event.target.value as SetlistStatus)}
          >
            <option value="draft">{text.draft}</option>
            <option value="ready">{text.ready}</option>
            <option value="done">{text.done}</option>
          </select>
        </label>
      </div>

      {items.length === 0 ? <p className="text-sm">{text.noSongs}</p> : null}
      <ol className="space-y-3">
        {items.map((item, index) => {
          const version = library.versions.find((v) => v.id === item.version_id)
          const song = library.songs.find((s) => s.id === version?.song_id)
          const history = song ? songHistory(library, song.id, setlist.group_id, now) : []
          return (
            <SetlistItemCard
              key={item.id}
              item={item}
              number={index + 1}
              isLast={index === items.length - 1}
              song={song}
              versions={library.versions.filter((v) => v.song_id === song?.id)}
              media={media.filter((file) => file.song_id === song?.id)}
              last={
                isPast(setlist, now)
                  ? undefined
                  : history.find((entry) => entry.setlist.id !== setlist.id)
              }
              onChange={(changes, seen) =>
                repository.update('setlist_item', item.id, changes, seen)
              }
              onMove={(by) => void move(item.id, index + by)}
              onRemove={() => void repository.remove('setlist_item', item.id)}
            />
          )
        })}
      </ol>
      <SongPicker songs={songsForGroup(library.songs, setlist.group_id)} onPick={add} />
    </div>
  )
}

function SongPicker({ songs, onPick }: { songs: Song[]; onPick: (song: Song) => Promise<void> }) {
  const text = useLanguage().t.setlistEditor
  const [search, setSearch] = useState('')
  const query = search.trim().toLowerCase()
  const found = query
    ? songs.filter((song) =>
        [song.title, ...song.authors, ...song.tags].some((value) =>
          value.toLowerCase().includes(query)
        )
      )
    : []
  return (
    <div className="space-y-2 text-sm">
      <label>
        {text.addSong}
        <input
          type="search"
          className={box}
          placeholder={text.searchHint}
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
      </label>
      {query && found.length === 0 ? <p>{text.notFound}</p> : null}
      <ul className="flex flex-wrap gap-2">
        {found.slice(0, FOUND_LIMIT).map((song) => (
          <li key={song.id}>
            <button
              type="button"
              className={button}
              onClick={() => {
                setSearch('')
                void onPick(song)
              }}
            >
              + {song.title}
              {song.original_key ? ` (${song.original_key})` : ''}
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}
