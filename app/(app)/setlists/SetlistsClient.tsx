'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import SetlistEditor, { type Member } from '@/components/setlist/SetlistEditor'
import { useDate } from '@/components/setlist/SetlistItemCard'
import SetlistShare from '@/components/setlist/SetlistShare'
import SetlistSheet from '@/components/setlist/SetlistSheet'
import SongProposals from '@/components/song/SongProposals'
import { box, button } from '@/components/song/SongVersionPanel'
import SyncState from '@/components/song/SyncState'
import { useLanguage } from '@/components/i18n/LanguageProvider'
import { useGroupMembers, useLive, useSongCore } from '@/hooks/useSongCore'
import { useUrlParams } from '@/hooks/useUrlParams'
import { copySetlist, splitByTime, type SetlistLibrary } from '@/lib/song-core/setlists'
import type { MediaItem, Setlist } from '@/lib/song-core/model'
import type { PendingProposal } from '@/lib/song-core/store/repository'
import type { SongCore } from '@/lib/song-core/sync/client'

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
/** Поточний час, що оновлюється щохвилини: від нього залежить, які сетлисти вже минули. */
function useNow() {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 60_000)
    return () => clearInterval(timer)
  }, [])
  return now
}

export default function SetlistsClient({ hasOldEvents }: { hasOldEvents: boolean }) {
  const { songCore, setlistsPage: text, dashboard } = useLanguage().t
  const { core, userId, status, groups } = useSongCore()
  const snapshot = useLive<Snapshot | null>(core, readAll, null)
  const { params, go, linkTo } = useUrlParams()
  const [chosenGroup, setGroupId] = useState('')
  const now = useNow()
  const opened = params.get('setlist')
  const setlist = snapshot?.library.setlists.find((item) => item.id === opened)
  const groupId = setlist?.group_id ?? (chosenGroup || groups[0]?.group_id || '')
  const online = status.value !== 'offline'
  const members = useGroupMembers(groupId, online)

  if (userId === null) return <p className="p-6">{songCore.signIn}</p>
  if (!core || !snapshot) return <p className="p-6">{songCore.loading}</p>

  const { library, media, proposals } = snapshot
  const role = groups.find((group) => group.group_id === groupId)?.role
  const canWrite = role === 'leader' || role === 'deputy'
  const own = library.setlists.filter((item) => item.group_id === groupId)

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
  const groupProposals = proposals.filter((proposal) => proposal.group_id === groupId)
  const review =
    groupProposals.length > 0 ? (
      <div className="print:hidden">
        <SongProposals
          proposals={groupProposals}
          canReview={canWrite}
          online={online}
          describe={describe}
          onResolve={core.resolveProposal}
        />
      </div>
    ) : null

  if (opened) {
    return (
      <div className="mx-auto max-w-4xl space-y-6 px-4 pt-8 pb-6 print:max-w-none print:p-0">
        <div className="space-y-2 print:hidden">
          <a className="text-sm underline" {...linkTo({})}>
            ← {text.back}
          </a>
          <SyncState core={core} status={status} />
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
            onOpen={(id) => {
              // Після видалення чи копіювання лишаємося у тій самій групі.
              setGroupId(groupId)
              go({ setlist: id })
            }}
          />
        ) : (
          <p>{status.value === 'syncing' ? songCore.loading : text.missing}</p>
        )}
        {setlist ? review : null}
      </div>
    )
  }

  const { upcoming, past } = splitByTime(own, now)
  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 pt-8 pb-6">
      <div className="space-y-2">
        <h1 className="text-2xl font-bold">{text.title}</h1>
        <SyncState core={core} status={status} />
      </div>
      {groups.length > 1 ? (
        <label className="block text-sm">
          {text.group}
          <select
            className={box}
            value={groupId}
            onChange={(event) => setGroupId(event.target.value)}
          >
            {groups.map((group) => (
              <option key={group.group_id} value={group.group_id}>
                {group.groups?.name ?? group.group_id}
              </option>
            ))}
          </select>
        </label>
      ) : null}
      {groupId ? (
        <>
          <NewSetlist core={core} groupId={groupId} onCreated={(id) => go({ setlist: id })} />
          {review}
          <SetlistLinks title={text.upcoming} setlists={upcoming} linkTo={linkTo} />
          {upcoming.length === 0 ? (
            <p className="text-sm text-foreground/60">
              {status.value === 'syncing' ? songCore.loading : text.empty}
            </p>
          ) : null}
          <SetlistLinks title={text.past} setlists={past} linkTo={linkTo} />
        </>
      ) : status.value === 'syncing' ? (
        <p className="text-sm">{songCore.loading}</p>
      ) : (
        <div className="space-y-2 text-sm">
          <p>{text.noGroups}</p>
          <Link className="underline" href="/groups">
            {dashboard.myGroups}
          </Link>
        </div>
      )}
      {hasOldEvents ? (
        <Link className="block text-sm underline" href="/events">
          {text.oldEvents}
        </Link>
      ) : null}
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
  const text = useLanguage().t.setlistsPage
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
        onCreated(id)
      }}
    >
      <label className="flex-1">
        {text.newSetlist}
        <input
          className={box}
          required
          pattern=".*\S.*"
          placeholder={text.placeholder}
          value={title}
          onChange={(event) => setTitle(event.target.value)}
        />
      </label>
      <button className={button}>{text.create}</button>
    </form>
  )
}

function SetlistLinks({
  title,
  setlists,
  linkTo,
}: {
  title: string
  setlists: Setlist[]
  linkTo: ReturnType<typeof useUrlParams>['linkTo']
}) {
  const text = useLanguage().t.setlistEditor
  const formatDate = useDate()
  if (setlists.length === 0) return null
  return (
    <section aria-label={title} className="space-y-2">
      <h2 className="text-sm font-semibold">{title}</h2>
      <ul className="space-y-2">
        {setlists.map((setlist) => (
          <li key={setlist.id}>
            <a
              className="flex items-center justify-between gap-3 rounded-xl border border-black/10 p-3 transition hover:bg-black/5 dark:border-white/10 dark:hover:bg-white/5"
              {...linkTo({ setlist: setlist.id })}
            >
              <span className="min-w-0 font-medium">{setlist.title}</span>
              <span className="shrink-0 text-right text-xs text-foreground/60">
                {setlist.starts_at ? (
                  <span className="block">{formatDate(setlist.starts_at, true)}</span>
                ) : null}
                <span className="block">{text[setlist.status]}</span>
              </span>
            </a>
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
        <a className={button} href={`/stage?setlist=${setlist.id}`}>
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
