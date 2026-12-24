'use client'

import { useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { useLanguage } from '@/components/i18n/LanguageProvider'
import ArrangementEditor from '@/components/song/ArrangementEditor'
import SongEditorHeader, { type HeaderChanges } from '@/components/song/SongEditorHeader'
import {
  AttachSongForm,
  box,
  button,
  NewVersionForm,
  useVersionName,
  VersionFields,
} from '@/components/song/SongVersionPanel'
import SongMedia, { type SongMediaProps } from '@/components/song/SongMedia'
import SongView from '@/components/song/SongView'
import { deriveVersionFields } from '@/lib/song-core/chordpro'
import type { Song, SongVersion } from '@/lib/song-core/model'
import type { RejectedEntry } from '@/lib/song-core/store/db'
import type { SongCoreRepository } from '@/lib/song-core/store/repository'
import {
  attachSong,
  copyVersion,
  missingSections,
  originalOf,
  versionKey,
  type VersionOptions,
} from '@/lib/song-core/versions'

type Props = {
  repository: SongCoreRepository
  song: Song
  versions: SongVersion[]
  /** Пісні, які можна приєднати як версії цієї. */
  attachable: Song[]
  canWrite: boolean
  notPublished?: RejectedEntry
  media: Omit<SongMediaProps, 'repository'>
}

/** Редактор пісні: шапка, вкладки версій, текст і живий перегляд. */
export default function SongEditor({
  repository,
  song,
  versions,
  attachable,
  canWrite,
  notPublished,
  media,
}: Props) {
  const { songVersions: text, songMedia: mediaText } = useLanguage().t
  const nameOf = useVersionName()
  const editor = useRef<HTMLDivElement>(null)
  const [selected, setSelected] = useState<string | null>(null)
  const [panel, setPanel] = useState<'new' | 'attach' | 'media' | null>(null)

  const original = originalOf(versions)
  const current = versions.find((version) => version.id === selected) ?? original

  function open(id: string) {
    setSelected(id)
    setPanel(null)
  }

  async function saveHeader(changes: HeaderChanges, action: 'publish' | 'draft' | 'suggest') {
    if (original) {
      await repository.update('song_version', original.id, changes.version, changes.seenVersion)
    }
    if (action === 'publish') await repository.publish(song.id, changes.song, changes.seenSong)
    else {
      const status = action === 'draft' ? { status: 'draft' as const } : {}
      await repository.update('song', song.id, { ...changes.song, ...status }, changes.seenSong)
    }
  }

  async function create(source: SongVersion, options: VersionOptions) {
    open(await repository.create('song_version', copyVersion(song, source, options)))
  }

  return (
    <div className="space-y-4">
      <SongEditorHeader
        song={song}
        versions={versions}
        canWrite={canWrite}
        rejectedIssues={notPublished?.issues}
        onDismissRejected={() => repository.dismissPublishRejection(song.id)}
        onSave={saveHeader}
        onShowVersion={(id) => {
          flushSync(() => open(id))
          editor.current?.querySelector('textarea')?.focus()
        }}
      />

      <div role="group" aria-label={text.versions} className="flex flex-wrap gap-2 text-sm">
        {versions.map((version) => (
          <button
            key={version.id}
            type="button"
            className={`${button} ${version === current ? 'border-blue-600 font-bold' : ''}`}
            aria-pressed={version === current}
            onClick={() => open(version.id)}
          >
            {nameOf(version)}
          </button>
        ))}
        {current ? (
          <button
            type="button"
            className={button}
            aria-expanded={panel === 'new'}
            onClick={() => setPanel(panel === 'new' ? null : 'new')}
          >
            + {text.createFromCurrent}
          </button>
        ) : null}
        {canWrite && attachable.length > 0 ? (
          <button
            type="button"
            className={button}
            aria-expanded={panel === 'attach'}
            onClick={() => setPanel(panel === 'attach' ? null : 'attach')}
          >
            {text.attachSong}
          </button>
        ) : null}
        <button
          type="button"
          className={button}
          aria-expanded={panel === 'media'}
          onClick={() => setPanel(panel === 'media' ? null : 'media')}
        >
          {mediaText.title} ({media.items.length})
        </button>
      </div>
      {panel === 'media' ? (
        <SongMedia
          {...media}
          repository={repository}
          song={song}
          versions={versions}
          version={current}
          canWrite={canWrite}
        />
      ) : null}
      {panel === 'new' && current ? (
        <NewVersionForm
          key={current.id}
          source={current}
          onCreate={(options) => create(current, options)}
        />
      ) : null}
      {panel === 'attach' ? (
        <AttachSongForm
          songs={attachable}
          onAttach={async (source) => {
            const id = await attachSong(repository, song, source)
            if (id) open(id)
          }}
        />
      ) : null}

      <div ref={editor}>
        {current ? (
          <VersionEditor
            key={current.id}
            repository={repository}
            song={song}
            version={current}
            original={original!}
            onCopy={(options) => create(current, options)}
          />
        ) : null}
      </div>
    </div>
  )
}

function VersionEditor({
  repository,
  song,
  version,
  original,
  onCopy,
}: {
  repository: SongCoreRepository
  song: Song
  version: SongVersion
  original: SongVersion
  onCopy: (options: VersionOptions) => Promise<void>
}) {
  const { songVersions: text, arrangement: orderText } = useLanguage().t
  const nameOf = useVersionName()
  const [draft, setDraft] = useState<{ text: string; seen: string } | null>(null)
  const [shownKey, setShownKey] = useState<string>()
  const [beside, setBeside] = useState(false)
  const [busy, setBusy] = useState(false)

  const isOriginal = version.id === original.id
  const live = draft ? { ...version, chordpro: draft.text } : version
  const { sections, arrangement } = deriveVersionFields(live.chordpro)
  const storedKey = versionKey(song, version)
  const toKey = storedKey && shownKey && shownKey !== storedKey ? shownKey : null
  const missing = version.kind === 'translation' ? missingSections(original, live) : []

  async function saveText() {
    if (draft && draft.text !== draft.seen) {
      await repository.update(
        'song_version',
        version.id,
        { chordpro: draft.text },
        { chordpro: draft.seen }
      )
    }
    setDraft(null)
  }

  return (
    <div className="space-y-3">
      <VersionFields
        song={song}
        version={version}
        isOriginal={isOriginal}
        onSave={(changes, seen) => repository.update('song_version', version.id, changes, seen)}
      />
      {isOriginal ? null : (
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={beside}
            onChange={(event) => setBeside(event.target.checked)}
          />
          {text.showOriginal}
        </label>
      )}
      {missing.length > 0 ? (
        <p className="text-sm">
          {text.missingSections}: {missing.join(', ')}
        </p>
      ) : null}

      <ArrangementEditor
        title={orderText.title}
        sections={sections}
        value={version.arrangement.length > 0 ? version.arrangement : null}
        inherited={arrangement}
        resetLabel={orderText.asText}
        onChange={(order) =>
          void repository.update('song_version', version.id, { arrangement: order ?? [] })
        }
      />

      <div className="grid gap-4 md:grid-cols-2">
        <label className="text-sm">
          ChordPro
          <textarea
            className={`${box} font-mono`}
            rows={18}
            value={live.chordpro}
            onChange={(event) =>
              setDraft({ text: event.target.value, seen: draft?.seen ?? version.chordpro })
            }
            onBlur={() => void saveText()}
          />
        </label>
        {beside ? (
          <section aria-label={nameOf(original)}>
            <SongView song={song} version={original} mode="rehearsal" />
          </section>
        ) : (
          <div className="space-y-3">
            <SongView
              song={song}
              version={live}
              mode="rehearsal"
              displayKey={shownKey}
              onDisplayKeyChange={setShownKey}
            />
            {toKey ? (
              <button
                type="button"
                className={`${button} text-sm`}
                disabled={busy}
                onClick={async () => {
                  setBusy(true)
                  await onCopy({
                    kind: 'arrangement',
                    language: version.language,
                    label: toKey,
                    toKey,
                  }).finally(() => setBusy(false))
                }}
              >
                {text.saveInKey.replace('{key}', toKey)}
              </button>
            ) : null}
          </div>
        )}
      </div>

      {isOriginal ? null : (
        <button
          type="button"
          className={`${button} text-sm`}
          onClick={() => {
            if (window.confirm(text.removeConfirm)) {
              void repository.remove('song_version', version.id)
            }
          }}
        >
          {text.remove}
        </button>
      )}
    </div>
  )
}
