'use client'

import { useEffect, useState } from 'react'
import SetlistEditor, { type Member } from '@/components/setlist/SetlistEditor'
import { useDate } from '@/components/setlist/SetlistItemCard'
import SetlistShare from '@/components/setlist/SetlistShare'
import SetlistSheet from '@/components/setlist/SetlistSheet'
import SongProposals from '@/components/song/SongProposals'
import { useLanguage } from '@/components/i18n/LanguageProvider'
import { useGroupMembers, useLive, useSongCore } from '@/hooks/useSongCore'
import { copySetlist, splitByTime, type SetlistLibrary } from '@/lib/song-core/setlists'
import type { MediaItem, Setlist } from '@/lib/song-core/model'
import type { PendingProposal } from '@/lib/song-core/store/repository'
import type { SongCore } from '@/lib/song-core/sync/client'

const box =
  'block w-full rounded border border-black/20 dark:border-white/20 bg-transparent px-2 py-1'
const button = 'px-3 py-1.5 rounded border disabled:opacity-60'

type Snapshot = { library: SetlistLibrary; media: MediaItem[]; proposals: PendingProposal[] }
const alive = <T extends { deleted_at: string | null }>(rows: T[]) =>
  rows.filter((row) => !row.deleted_at)
const readAll = async ({ repository, db }: SongCore): Promise<Snapshot> => ({
  library: {
    setlists: alive(await db.setlists.toArray()),
    items: alive(await db.setlist_items.toArray()),
    songs: await repository.listSongs(),
    versions: alive(await db.song_versions.toCollection().sortBy('created_at')),
  },
  media: alive(await db.media_items.toCollection().sortBy('created_at')),
  proposals: (await repository.listPendingProposals()).filter((proposal) =>
    ['setlist', 'setlist_item'].includes(proposal.entity_type)
  ),
})
const empty: Snapshot = {
  library: { setlists: [], items: [], songs: [], versions: [] },
  media: [],
  proposals: [],
}

/** Поточний час, що оновлюється щохвилини: від нього залежить, які сетлисти вже минули. */
function useNow() {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 60_000)
    return () => clearInterval(timer)
  }, [])
  return now
}

export default function SetlistsDevClient() {
  const { core, userId, status, groups } = useSongCore()
  const { library, media, proposals } = useLive(core, readAll, empty)
  const [chosenGroup, setGroupId] = useState('')
  const [selected, setSelected] = useState<string | null>(null)
  const now = useNow()
  const groupId = chosenGroup || groups[0]?.group_id || ''
  const online = status.value !== 'offline'
  const members = useGroupMembers(groupId, online)

  if (userId === null) return <p className="p-6">Спершу увійдіть у застосунок.</p>
  if (!core) return <p className="p-6">Завантаження…</p>

  const role = groups.find((group) => group.group_id === groupId)?.role
  const canWrite = role === 'leader' || role === 'deputy'
  const own = library.setlists.filter((setlist) => setlist.group_id === groupId)
  const { upcoming, past } = splitByTime(own, now)
  const setlist = own.find((item) => item.id === selected)

  // Замість id показуємо назви пісень і файлів.
  const describe = (field: string, value: unknown) => {
    if (field === 'version_id') {
      const version = library.versions.find((item) => item.id === value)
      return library.songs.find((song) => song.id === version?.song_id)?.title
    }
    if (field === 'setlist_id') return own.find((item) => item.id === value)?.title
    if (field === 'leader_id') return members.find((item) => item.id === value)?.name
    if (field === 'media_ids' && Array.isArray(value)) {
      return value.map((id) => media.find((item) => item.id === id)?.title ?? id).join(', ')
    }
    return undefined
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6 p-4 print:max-w-none print:p-0">
      <div className="space-y-4 print:hidden">
        <h1 className="text-xl font-bold">Сетлисти</h1>
        <p role="status" className="text-sm">
          {online ? 'У мережі' : 'Без мережі, зміни зберігаються на пристрої'}
        </p>
        <label className="block text-sm">
          Група
          <select
            className={box}
            value={groupId}
            onChange={(event) => {
              setGroupId(event.target.value)
              setSelected(null)
            }}
          >
            {groups.map((group) => (
              <option key={group.group_id} value={group.group_id}>
                {group.groups?.name ?? group.group_id}
              </option>
            ))}
          </select>
        </label>
        {groupId ? <NewSetlist core={core} groupId={groupId} onCreated={setSelected} /> : null}
        <SetlistLinks
          title="Майбутні"
          setlists={upcoming}
          selected={selected}
          onOpen={setSelected}
        />
        <SetlistLinks title="Історія" setlists={past} selected={selected} onOpen={setSelected} />
      </div>
      {setlist ? (
        <OpenSetlist
          key={setlist.id}
          core={core}
          setlist={setlist}
          library={library}
          media={media}
          members={members}
          canWrite={canWrite}
          online={online}
          now={now}
          onOpen={setSelected}
        />
      ) : null}
      <div className="print:hidden">
        <SongProposals
          proposals={proposals.filter((proposal) => proposal.group_id === groupId)}
          canReview={canWrite}
          online={online}
          describe={describe}
          onResolve={core.resolveProposal}
        />
      </div>
    </div>
  )
}

function NewSetlist({
  core,
  groupId,
  onCreated,
}: {
  core: SongCore
  groupId: string
  onCreated: (id: string) => void
}) {
  const [title, setTitle] = useState('')
  return (
    <form
      className="flex items-end gap-2 text-sm"
      onSubmit={async (event) => {
        event.preventDefault()
        const id = await core.repository.create('setlist', {
          group_id: groupId,
          title: title.trim(),
        })
        setTitle('')
        onCreated(id)
      }}
    >
      <label className="flex-1">
        Новий сетлист
        <input
          className={box}
          required
          pattern=".*\S.*"
          placeholder="Служіння або репетиція"
          value={title}
          onChange={(event) => setTitle(event.target.value)}
        />
      </label>
      <button className={button}>Створити</button>
    </form>
  )
}

function SetlistLinks({
  title,
  setlists,
  selected,
  onOpen,
}: {
  title: string
  setlists: Setlist[]
  selected: string | null
  onOpen: (id: string) => void
}) {
  const formatDate = useDate()
  if (setlists.length === 0) return null
  return (
    <section aria-label={title} className="space-y-2 text-sm">
      <h2 className="font-semibold">{title}</h2>
      <ul className="flex flex-wrap gap-2">
        {setlists.map((setlist) => (
          <li key={setlist.id}>
            <button
              type="button"
              className={`${button} ${setlist.id === selected ? 'border-blue-600 font-bold' : ''}`}
              aria-pressed={setlist.id === selected}
              onClick={() => onOpen(setlist.id)}
            >
              {setlist.title}
              {setlist.starts_at ? ` · ${formatDate(setlist.starts_at)}` : ''}
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}

function OpenSetlist({
  core,
  setlist,
  library,
  media,
  members,
  canWrite,
  online,
  now,
  onOpen,
}: {
  core: SongCore
  setlist: Setlist
  library: SetlistLibrary
  media: MediaItem[]
  members: Member[]
  canWrite: boolean
  online: boolean
  now: Date
  onOpen: (id: string | null) => void
}) {
  const text = useLanguage().t.setlistEditor
  const [view, setView] = useState<'edit' | 'rehearsal' | 'print'>('edit')
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2 text-sm print:hidden">
        {(['edit', 'rehearsal', 'print'] as const).map((value) => (
          <button
            key={value}
            type="button"
            className={`${button} ${view === value ? 'border-blue-600 font-bold' : ''}`}
            aria-pressed={view === value}
            onClick={() => setView(value)}
          >
            {text[`view_${value}`]}
          </button>
        ))}
        {/* Звичайне посилання: лише повне відкриття дає сторінці працювати без мережі. */}
        <a className={button} href={`/dev/stage?setlist=${setlist.id}`}>
          {text.stage}
        </a>
        {view === 'print' ? (
          <button type="button" className={button} onClick={() => window.print()}>
            {text.print}
          </button>
        ) : null}
        <button
          type="button"
          className={button}
          onClick={async () => onOpen(await copySetlist(core.repository, setlist, library.items))}
        >
          {text.copy}
        </button>
        {canWrite ? (
          <button
            type="button"
            className={button}
            onClick={async () => {
              if (!window.confirm(text.removeConfirm)) return
              await core.repository.remove('setlist', setlist.id)
              onOpen(null)
            }}
          >
            {text.removeSetlist}
          </button>
        ) : null}
      </div>
      {canWrite ? (
        <SetlistShare setlistId={setlist.id} links={core.links} online={online} now={now} />
      ) : null}
      {view === 'edit' ? (
        <SetlistEditor
          repository={core.repository}
          setlist={setlist}
          library={library}
          media={media}
          members={members}
          canWrite={canWrite}
          now={now}
        />
      ) : (
        <SetlistSheet setlist={setlist} library={library} media={media} mode={view} />
      )}
    </div>
  )
}
