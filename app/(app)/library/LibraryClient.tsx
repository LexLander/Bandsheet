'use client'

import Link from 'next/link'
import { useMemo, useState } from 'react'
import { useLanguage } from '@/components/i18n/LanguageProvider'
import SongProposals from '@/components/song/SongProposals'
import { box, button } from '@/components/song/SongVersionPanel'
import SyncState from '@/components/song/SyncState'
import { useLive, useSongCore, type Membership } from '@/hooks/useSongCore'
import { useUrlParams } from '@/hooks/useUrlParams'
import type { Song } from '@/lib/song-core/model'
import { filterSongs, type SongFilter } from '@/lib/song-core/songList'
import type { PendingProposal } from '@/lib/song-core/store/repository'
import type { SongCore } from '@/lib/song-core/sync/client'
import SongPage from './SongPage'

const PAGE = 100

type Snapshot = { songs: Song[]; proposals: PendingProposal[] }
const readAll = async ({ repository }: SongCore): Promise<Snapshot> => ({
  songs: await repository.listSongs(),
  // Пропозиції до сетлистів показує розділ «Сетлисти».
  proposals: (await repository.listPendingProposals()).filter(
    (proposal) => !['setlist', 'setlist_item'].includes(proposal.entity_type)
  ),
})

export default function LibraryClient({ hasOldLibrary }: { hasOldLibrary: boolean }) {
  const { songCore, songLibrary: text } = useLanguage().t
  const { core, userId, status, groups } = useSongCore()
  const library = useLive<Snapshot | null>(core, readAll, null)
  const { params, go, linkTo } = useUrlParams()
  // Живуть тут, щоб після повернення з пісні список лишився таким самим.
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState<SongFilter>('all')
  const editorOf = useMemo(
    () =>
      new Set(groups.filter((g) => ['leader', 'deputy'].includes(g.role)).map((g) => g.group_id)),
    [groups]
  )

  if (userId === null) return <p className="p-6">{songCore.signIn}</p>
  if (!core || !userId || !library) return <p className="p-6">{songCore.loading}</p>

  const { songs, proposals } = library
  const online = status.value !== 'offline'
  const opened = params.get('song')

  if (opened) {
    const song = songs.find((item) => item.id === opened)
    return (
      <div className="mx-auto max-w-4xl space-y-4 px-4 pt-8 pb-6 print:max-w-none print:p-0">
        <div className="space-y-2 print:hidden">
          <a className="text-sm underline" {...linkTo({})}>
            ← {text.back}
          </a>
          <SyncState core={core} status={status} />
        </div>
        {song ? (
          <SongPage
            key={song.id}
            core={core}
            song={song}
            songs={songs}
            proposals={proposals.filter((p) => p.song_id === song.id)}
            userId={userId}
            canWrite={
              song.owner_id === userId || (song.group_id !== null && editorOf.has(song.group_id))
            }
            online={online}
            editing={params.has('edit')}
            onEdit={(edit) => go({ song: song.id, edit: edit ? '1' : null })}
            onRemoved={() => go({})}
          />
        ) : (
          <p>{status.value === 'syncing' ? songCore.loading : text.missing}</p>
        )}
      </div>
    )
  }

  // Пропозиції нових пісень не мають рядка у списку.
  const known = new Set(songs.map((song) => song.id))
  const otherProposals = proposals.filter((p) => !p.song_id || !known.has(p.song_id))

  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 pt-8 pb-6">
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-2xl font-bold">{text.title}</h1>
          <Link className={`${button} text-sm`} href="/library/import">
            {text.importSongs}
          </Link>
        </div>
        <SyncState core={core} status={status} />
      </div>

      <NewSong
        key={filter}
        core={core}
        groups={groups}
        initialGroup={groups.some((group) => group.group_id === filter) ? filter : ''}
        onCreated={(id) => go({ song: id, edit: '1' })}
      />

      {otherProposals.length > 0 ? (
        <div className="space-y-2">
          <p className="text-sm">{text.otherProposals}:</p>
          <SongProposals
            proposals={otherProposals}
            canReview={otherProposals.every((p) =>
              p.group_id ? editorOf.has(p.group_id) : p.author_id === userId
            )}
            online={online}
            onResolve={core.resolveProposal}
          />
        </div>
      ) : null}

      <div className="flex flex-wrap gap-3 text-sm">
        <label className="min-w-48 flex-1">
          {text.search}
          <input
            type="search"
            className={box}
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </label>
        <label>
          {text.show}
          <select
            className={box}
            value={filter}
            onChange={(event) => setFilter(event.target.value)}
          >
            <option value="all">{text.all}</option>
            <option value="personal">{text.personal}</option>
            {groups.map((group) => (
              <option key={group.group_id} value={group.group_id}>
                {group.groups?.name ?? group.group_id}
              </option>
            ))}
            <option value="public">{text.public}</option>
            <option value="archived">{text.archived}</option>
          </select>
        </label>
      </div>

      <SongList
        key={`${filter}:${search}`}
        songs={filterSongs(songs, filter, search, userId)}
        groups={groups}
        withProposals={new Set(proposals.map((p) => p.song_id))}
        emptyText={
          songs.length > 0
            ? text.notFound
            : status.value === 'syncing'
              ? songCore.loading
              : text.empty
        }
        linkTo={linkTo}
      />

      {hasOldLibrary ? (
        <Link className="block text-sm underline" href="/library/old">
          {text.oldLibrary}
        </Link>
      ) : null}
    </div>
  )
}

function SongList({
  songs,
  groups,
  withProposals,
  emptyText,
  linkTo,
}: {
  songs: Song[]
  groups: Membership[]
  withProposals: Set<string | null>
  emptyText: string
  linkTo: ReturnType<typeof useUrlParams>['linkTo']
}) {
  const { songEditor, songLibrary: text } = useLanguage().t
  const [limit, setLimit] = useState(PAGE)
  const groupName = new Map(groups.map((group) => [group.group_id, group.groups?.name]))
  if (songs.length === 0) return <p className="text-sm text-foreground/60">{emptyText}</p>
  return (
    <>
      <ul className="space-y-2">
        {songs.slice(0, limit).map((song) => {
          const details = [song.authors.join(', '), groupName.get(song.group_id ?? '')]
          const facts = [song.original_key, song.tempo_bpm, song.time_signature]
          return (
            <li key={song.id}>
              <a
                className="flex items-center justify-between gap-3 rounded-xl border border-black/10 p-3 transition hover:bg-black/5 dark:border-white/10 dark:hover:bg-white/5"
                {...linkTo({ song: song.id })}
              >
                <span className="min-w-0">
                  <span className="block font-medium">{song.title}</span>
                  <span className="block text-xs text-foreground/60">
                    {details.filter(Boolean).join(' · ')}
                  </span>
                </span>
                <span className="shrink-0 text-right text-xs text-foreground/60">
                  <span className="block">{facts.filter(Boolean).join(' · ')}</span>
                  {song.status === 'draft' ? (
                    <span className="block">{songEditor.statusDraft}</span>
                  ) : null}
                  {withProposals.has(song.id) ? (
                    <span className="block font-semibold">{text.proposals}</span>
                  ) : null}
                </span>
              </a>
            </li>
          )
        })}
      </ul>
      {songs.length > limit ? (
        <button
          type="button"
          className={`${button} text-sm`}
          onClick={() => setLimit(limit + PAGE)}
        >
          {text.more} ({songs.length - limit})
        </button>
      ) : null}
    </>
  )
}

function NewSong({
  core,
  groups,
  initialGroup,
  onCreated,
}: {
  core: SongCore
  groups: Membership[]
  initialGroup: string
  onCreated: (id: string) => void
}) {
  const { songImport, songLibrary: text } = useLanguage().t
  const [title, setTitle] = useState('')
  const [groupId, setGroupId] = useState(initialGroup)

  async function create(event: React.FormEvent) {
    event.preventDefault()
    const id = await core.repository.create('song', {
      title: title.trim(),
      group_id: groupId || null,
      visibility: groupId ? 'team' : 'private',
    })
    await core.repository.create('song_version', { song_id: id, language: 'uk' })
    onCreated(id)
  }

  return (
    <details className="rounded-2xl border border-black/10 p-4 text-sm dark:border-white/10">
      <summary className="cursor-pointer font-medium">{text.newSong}</summary>
      <form onSubmit={create} className="mt-3 flex flex-wrap items-end gap-3">
        <label className="min-w-48 flex-1">
          {text.name}
          <input
            className={box}
            required
            pattern=".*\S.*"
            value={title}
            onChange={(event) => setTitle(event.target.value)}
          />
        </label>
        <label>
          {text.saveTo}
          <select className={box} value={groupId} onChange={(e) => setGroupId(e.target.value)}>
            <option value="">{songImport.personal}</option>
            {groups.map((group) => (
              <option key={group.group_id} value={group.group_id}>
                {group.groups?.name ?? group.group_id}
              </option>
            ))}
          </select>
        </label>
        <button className={button}>{text.create}</button>
      </form>
    </details>
  )
}
