'use client'

import { useMemo, useState } from 'react'
import SongEditor from '@/components/song/SongEditor'
import SongProposals from '@/components/song/SongProposals'
import { useLive, useSongCore, type Membership } from '@/hooks/useSongCore'
import type { SongCore, SyncStatus } from '@/lib/song-core/sync/client'
import type { MediaItem, Song, SongVersion } from '@/lib/song-core/model'
import type { RejectedEntry } from '@/lib/song-core/store/db'

const box = 'w-full rounded border border-black/20 dark:border-white/20 bg-transparent px-2 py-1'
const button = 'px-3 py-1.5 rounded border disabled:opacity-60'

const statusText: Record<SyncStatus, string> = {
  syncing: 'синхронізація…',
  synced: 'синхронізовано',
  offline: 'немає мережі, правки зберігаються на пристрої',
  error: 'помилка, буде повтор',
}

const readAll = async ({ repository, db }: SongCore) => ({
  songs: await repository.listSongs(),
  proposals: await repository.listPendingProposals(),
  waiting: await db.outbox.count(),
  // Відмову в публікації показує шапка самої пісні.
  rejected: await db.rejected.filter((entry) => !entry.issues).toArray(),
})
type Snapshot = Awaited<ReturnType<typeof readAll>>
const empty: Snapshot = { songs: [], proposals: [], waiting: 0, rejected: [] }

export default function SongCoreDevClient() {
  const { core, userId, status, groups } = useSongCore()
  const [selected, setSelected] = useState<string | null>(null)

  const { songs, proposals, waiting, rejected } = useLive(core, readAll, empty)
  const song = songs.find((item) => item.id === selected)
  const editorOf = useMemo(
    () =>
      new Set(groups.filter((g) => ['leader', 'deputy'].includes(g.role)).map((g) => g.group_id)),
    [groups]
  )

  if (userId === null) return <p className="p-6">Спершу увійдіть у застосунок.</p>
  if (!core) return <p className="p-6">Завантаження…</p>

  // Пропозиції нових пісень і сетлистів не мають рядка у списку пісень.
  const known = new Set(songs.map((item) => item.id))
  const otherProposals = proposals.filter((p) => !p.song_id || !known.has(p.song_id))

  const canWrite =
    !!song && (song.owner_id === userId || (song.group_id !== null && editorOf.has(song.group_id)))

  return (
    <div className="max-w-3xl mx-auto p-6 space-y-6">
      <h1 className="text-xl font-bold">Ядро пісень: перевірка синхронізації</h1>
      <p role="status" className="text-sm">
        Стан: {statusText[status.value]} · у черзі: {waiting}
        {status.error ? ` · ${status.error}` : ''}
      </p>
      {rejected.map((item) => (
        <p key={item.op_id} role="alert" className="text-sm text-red-600">
          Сервер відхилив правку ({Object.keys(item.fields).join(', ')}): {item.error}{' '}
          <button className={button} onClick={() => core.db.rejected.delete(item.op_id)}>
            Сховати
          </button>
        </p>
      ))}

      <NewSong core={core} groups={groups} onCreated={setSelected} />

      <label className="block text-sm">
        Пісня
        <select
          className={box}
          value={selected ?? ''}
          onChange={(event) => setSelected(event.target.value || null)}
        >
          <option value="">— оберіть —</option>
          {songs.map((item) => (
            <option key={item.id} value={item.id}>
              {item.title}
            </option>
          ))}
        </select>
      </label>

      {song ? (
        <>
          <SongForm
            key={song.id}
            core={core}
            song={song}
            attachable={songs.filter(
              (item) =>
                item.id !== song.id &&
                item.status !== 'archived' &&
                item.group_id === song.group_id &&
                (item.group_id !== null || item.owner_id === userId)
            )}
            canWrite={canWrite}
            online={status.value !== 'offline'}
            onRemoved={() => setSelected(null)}
          />
          <SongProposals
            proposals={proposals.filter((p) => p.song_id === song.id)}
            canReview={canWrite}
            online={status.value !== 'offline'}
            onResolve={core.resolveProposal}
          />
        </>
      ) : null}

      {otherProposals.length > 0 ? (
        <div className="space-y-2">
          <p className="text-sm">Нові або видалені пісні та сетлисти:</p>
          <SongProposals
            proposals={otherProposals}
            canReview={otherProposals.every((p) =>
              p.group_id ? editorOf.has(p.group_id) : p.author_id === userId
            )}
            online={status.value !== 'offline'}
            onResolve={core.resolveProposal}
          />
        </div>
      ) : null}
    </div>
  )
}

function NewSong({
  core,
  groups,
  onCreated,
}: {
  core: SongCore
  groups: Membership[]
  onCreated: (id: string) => void
}) {
  const [title, setTitle] = useState('')
  const [groupId, setGroupId] = useState('')

  async function create(event: React.FormEvent) {
    event.preventDefault()
    const id = await core.repository.create('song', {
      title: title.trim(),
      group_id: groupId || null,
      visibility: groupId ? 'team' : 'private',
    })
    await core.repository.create('song_version', { song_id: id, language: 'uk' })
    setTitle('')
    onCreated(id)
  }

  return (
    <form onSubmit={create} className="flex flex-wrap items-end gap-2 text-sm">
      <label className="flex-1">
        Нова пісня
        <input
          className={box}
          required
          pattern=".*\S.*"
          value={title}
          onChange={(event) => setTitle(event.target.value)}
        />
      </label>
      <label>
        Група
        <select className={box} value={groupId} onChange={(e) => setGroupId(e.target.value)}>
          <option value="">особиста</option>
          {groups.map((group) => (
            <option key={group.group_id} value={group.group_id}>
              {group.groups?.name ?? group.group_id}
            </option>
          ))}
        </select>
      </label>
      <button className={button}>Створити</button>
    </form>
  )
}

/** Поле, що записується при виході з нього; поки в ньому не пишуть, показує свіже значення. */
function Field({
  label,
  value,
  onSave,
}: {
  label: string
  value: string
  onSave: (value: string, seen: string) => Promise<void>
}) {
  const [draft, setDraft] = useState<string | null>(null)
  const [seen, setSeen] = useState(value)
  const props = {
    className: box,
    value: draft ?? value,
    onFocus: () => {
      setSeen(value)
      setDraft(value)
    },
    onChange: (event: React.ChangeEvent<HTMLInputElement>) => setDraft(event.target.value),
    onBlur: async () => {
      if (draft !== null && draft !== seen) await onSave(draft, seen)
      setDraft(null)
    },
  }
  return (
    <label className="block text-sm">
      {label}
      <input {...props} />
    </label>
  )
}

type SongDetails = { versions: SongVersion[]; media: MediaItem[]; notPublished?: RejectedEntry }
const noDetails: SongDetails = { versions: [], media: [] }

function SongForm({
  core,
  song,
  attachable,
  canWrite,
  online,
  onRemoved,
}: {
  core: SongCore
  song: Song
  attachable: Song[]
  canWrite: boolean
  online: boolean
  onRemoved: () => void
}) {
  const query = useMemo(
    () =>
      async ({ repository }: SongCore): Promise<SongDetails> => ({
        versions: await repository.listVersions(song.id),
        media: await repository.listMedia(song.id),
        notPublished: await repository.getPublishRejection(song.id),
      }),
    [song.id]
  )
  const { versions, media, notPublished } = useLive(core, query, noDetails)

  return (
    <div className="space-y-3">
      <Field
        label="Назва"
        value={song.title}
        onSave={(title) => core.repository.update('song', song.id, { title })}
      />
      <SongEditor
        repository={core.repository}
        song={song}
        versions={versions}
        attachable={attachable}
        canWrite={canWrite}
        notPublished={notPublished}
        media={{ items: media, storage: core.media, sync: core.sync, online }}
      />
      <p className="text-xs">rev: {song.rev === 0 ? 'ще не на сервері' : song.rev}</p>
      <button
        type="button"
        className={button}
        onClick={async () => {
          await core.repository.remove('song', song.id)
          onRemoved()
        }}
      >
        Видалити пісню
      </button>
    </div>
  )
}
