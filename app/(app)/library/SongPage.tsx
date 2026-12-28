'use client'

import { useMemo, useState } from 'react'
import { useLanguage } from '@/components/i18n/LanguageProvider'
import SongEditor from '@/components/song/SongEditor'
import SongProposals from '@/components/song/SongProposals'
import { BlurField, box, button, useVersionName } from '@/components/song/SongVersionPanel'
import SongView, { type SongViewProps } from '@/components/song/SongView'
import { useLive } from '@/hooks/useSongCore'
import type { MediaItem, Song, SongVersion } from '@/lib/song-core/model'
import type { RejectedEntry } from '@/lib/song-core/store/db'
import type { PendingProposal } from '@/lib/song-core/store/repository'
import type { SongCore } from '@/lib/song-core/sync/client'
import { originalOf } from '@/lib/song-core/versions'

type Details = { versions: SongVersion[]; media: MediaItem[]; notPublished?: RejectedEntry }

type Props = {
  core: SongCore
  song: Song
  songs: Song[]
  proposals: PendingProposal[]
  userId: string
  canWrite: boolean
  online: boolean
  editing: boolean
  onEdit: (edit: boolean) => void
  onRemoved: () => void
}

/** Сторінка пісні: показ (репетиція, сцена, друк) і редактор. */
export default function SongPage({
  core,
  song,
  songs,
  proposals,
  userId,
  canWrite,
  online,
  editing,
  onEdit,
  onRemoved,
}: Props) {
  const { songCore, songLibrary: text } = useLanguage().t
  const query = useMemo(
    () =>
      async ({ repository }: SongCore): Promise<Details> => ({
        versions: await repository.listVersions(song.id),
        media: await repository.listMedia(song.id),
        notPublished: await repository.getPublishRejection(song.id),
      }),
    [song.id]
  )
  const details = useLive<Details | null>(core, query, null)
  if (!details) return <p>{songCore.loading}</p>
  const { versions, media, notPublished } = details

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2 text-sm print:hidden">
        {[false, true].map((edit) => (
          <button
            key={String(edit)}
            type="button"
            className={`${button} ${edit === editing ? 'border-blue-600 font-bold' : ''}`}
            aria-pressed={edit === editing}
            onClick={() => onEdit(edit)}
          >
            {edit ? text.edit : text.view}
          </button>
        ))}
      </div>
      {editing ? (
        <div className="space-y-3">
          <div className="text-sm">
            <BlurField
              label={text.name}
              value={song.title}
              onSave={(title, seen) => {
                if (title) void core.repository.update('song', song.id, { title }, { title: seen })
              }}
            />
          </div>
          <SongEditor
            repository={core.repository}
            song={song}
            versions={versions}
            attachable={songs.filter(
              (item) =>
                item.id !== song.id &&
                item.status !== 'archived' &&
                item.group_id === song.group_id &&
                (item.group_id !== null || item.owner_id === userId)
            )}
            canWrite={canWrite}
            notPublished={notPublished}
            media={{ items: media, storage: core.media, sync: core.sync, online }}
          />
          {canWrite ? (
            <button
              type="button"
              className={`${button} text-sm`}
              onClick={async () => {
                if (!window.confirm(text.removeConfirm.replace('{title}', () => song.title))) return
                await core.repository.remove('song', song.id)
                onRemoved()
              }}
            >
              {text.remove}
            </button>
          ) : null}
        </div>
      ) : (
        <SongReader song={song} versions={versions} />
      )}
      {proposals.length > 0 ? (
        <div className="print:hidden">
          <SongProposals
            proposals={proposals}
            canReview={canWrite}
            online={online}
            onResolve={core.resolveProposal}
          />
        </div>
      ) : null}
    </div>
  )
}

/** Показ пісні: версія, каподастр, акорди та режим. Нічого не зберігає. */
function SongReader({ song, versions }: { song: Song; versions: SongVersion[] }) {
  const text = useLanguage().t.songLibrary
  const nameOf = useVersionName()
  const [versionId, setVersionId] = useState('')
  const [mode, setMode] = useState<SongViewProps['mode']>('rehearsal')
  const [capo, setCapo] = useState('')
  const [displayKey, setDisplayKey] = useState<string>()
  const [showChords, setShowChords] = useState(true)
  const version = versions.find((item) => item.id === versionId) ?? originalOf(versions)
  if (!version) return null

  const view = (
    <SongView
      song={song}
      version={version}
      mode={mode}
      displayKey={displayKey}
      onDisplayKeyChange={setDisplayKey}
      capo={capo === '' ? undefined : Number(capo)}
      showChords={showChords}
    />
  )

  if (mode === 'stage') {
    return (
      <div className="fixed inset-0 z-50">
        {view}
        <button
          type="button"
          className="absolute right-3 top-2 min-h-11 rounded border border-white/40 bg-black px-3 text-white"
          onClick={() => setMode('rehearsal')}
        >
          {text.exitStage}
        </button>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-3 text-sm print:hidden">
        {versions.length > 1 ? (
          <label>
            {text.version}
            <select
              className={box}
              value={version.id}
              onChange={(event) => {
                setVersionId(event.target.value)
                setDisplayKey(undefined)
              }}
            >
              {versions.map((item) => (
                <option key={item.id} value={item.id}>
                  {nameOf(item)}
                </option>
              ))}
            </select>
          </label>
        ) : null}
        <label>
          {text.capo}
          <select className={box} value={capo} onChange={(event) => setCapo(event.target.value)}>
            <option value="">{text.asVersion}</option>
            {Array.from({ length: 12 }, (_, fret) => (
              <option key={fret} value={fret}>
                {fret}
              </option>
            ))}
          </select>
        </label>
        <label className="flex items-center gap-2 py-1.5">
          <input
            type="checkbox"
            checked={showChords}
            onChange={(event) => setShowChords(event.target.checked)}
          />
          {text.chords}
        </label>
        <button type="button" className={button} onClick={() => setMode('stage')}>
          {text.stage}
        </button>
        <button
          type="button"
          className={`${button} ${mode === 'print' ? 'border-blue-600 font-bold' : ''}`}
          aria-pressed={mode === 'print'}
          onClick={() => setMode(mode === 'print' ? 'rehearsal' : 'print')}
        >
          {text.print}
        </button>
        {mode === 'print' ? (
          <button type="button" className={button} onClick={() => window.print()}>
            {text.printNow}
          </button>
        ) : null}
      </div>
      {view}
    </div>
  )
}
