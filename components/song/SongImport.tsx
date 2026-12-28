'use client'

import { useMemo, useState } from 'react'
import SongLines from '@/components/song/SongLines'
import SongUrlImport from '@/components/song/SongUrlImport'
import { useLanguage } from '@/components/i18n/LanguageProvider'
import type { Membership } from '@/hooks/useSongCore'
import { deriveVersionFields, parseChordPro } from '@/lib/song-core/chordpro'
import { isValidKey } from '@/lib/song-core/chords'
import {
  findDuplicate,
  importSong,
  readSongFile,
  type ImportOptions,
  type ImportedSong,
  type UnreadableFile,
} from '@/lib/song-core/import'
import type { Song, SongVersion } from '@/lib/song-core/model'
import type { SongCoreRepository } from '@/lib/song-core/store/repository'

type Edits = Partial<
  Pick<ImportedSong, 'title' | 'authors' | 'language' | 'key' | 'time' | 'chordpro'>
>
type Draft = {
  id: string
  source: string
  options: ImportOptions
  edits: Edits
  /** Рішення щодо конкретного дубліката; для іншого збігу потрібне нове. */
  decision?: { songId: string; action: 'version' | 'song' }
}
type Match = { songId: string; title: string; reason: 'title' | 'first_line'; identical: boolean }
type Item = { draft: Draft; song: ImportedSong; match: Match | null; ready: boolean }

type Props = {
  repository: Pick<SongCoreRepository, 'create'>
  userId: string
  songs: Song[]
  versions: SongVersion[]
  groups: Membership[]
}

const box = 'w-full rounded border border-black/20 dark:border-white/20 bg-transparent px-2 py-1'
const button = 'px-3 py-1.5 rounded border disabled:opacity-60'
const languages = { uk: 'Українська', ru: 'Русский', en: 'English' }

const fill = (text: string, values: Record<string, string | number>) =>
  text.replace(/\{(\w+)\}/g, (_, name: string) => String(values[name]))

const newDraft = (source: string, fileName?: string): Draft => ({
  id: crypto.randomUUID(),
  source,
  options: { fileName },
  edits: {},
})

/** Розбирає чернетки й шукає для кожної схожу пісню серед збережених і попередніх у списку. */
function prepare(drafts: Draft[], songs: Song[], versions: SongVersion[]): Item[] {
  const knownSongs: Pick<Song, 'id' | 'title'>[] = [...songs]
  const knownVersions: Pick<SongVersion, 'song_id' | 'chordpro'>[] = [...versions]
  return drafts.map((draft) => {
    const song = { ...importSong(draft.source, draft.options), ...draft.edits }
    const found = findDuplicate(song, knownSongs, knownVersions)
    const match = found && {
      ...found,
      title: knownSongs.find((item) => item.id === found.songId)!.title,
      identical: knownVersions.some(
        (item) => item.song_id === found.songId && item.chordpro.trim() === song.chordpro.trim()
      ),
    }
    knownSongs.push({ id: draft.id, title: song.title })
    knownVersions.push({ song_id: draft.id, chordpro: song.chordpro })
    const decided = !match || draft.decision?.songId === match.songId
    const validKey = !song.key || isValidKey(song.key)
    return { draft, song, match, ready: decided && validKey && song.title.trim() !== '' }
  })
}

/** Імпорт пісень: вставлений текст або файли → перевірка → чернетки. */
export default function SongImport({ repository, userId, songs, versions, groups }: Props) {
  const { t } = useLanguage()
  const labels = t.songImport
  const [text, setText] = useState('')
  const [groupId, setGroupId] = useState('')
  const [drafts, setDrafts] = useState<Draft[]>([])
  const [unreadable, setUnreadable] = useState<UnreadableFile[]>([])
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<{ saved: number; failed: boolean } | null>(null)

  const items = useMemo(() => {
    const own = songs.filter((song) =>
      groupId ? song.group_id === groupId : song.group_id === null && song.owner_id === userId
    )
    return prepare(drafts, own, versions)
  }, [drafts, songs, versions, groupId, userId])
  const ready = items.filter((item) => item.ready)
  const undecided = items.filter(
    ({ match, draft }) => match && draft.decision?.songId !== match.songId
  )

  const change = (id: string, changes: Partial<Draft>) =>
    setDrafts((all) => all.map((draft) => (draft.id === id ? { ...draft, ...changes } : draft)))
  const drop = (id: string) => setDrafts((all) => all.filter((draft) => draft.id !== id))

  async function addFiles(files: File[]) {
    setBusy(true)
    setMessage(null)
    const results: ReturnType<typeof readSongFile> = []
    for (const file of files) {
      try {
        results.push(...readSongFile(file.name, new Uint8Array(await file.arrayBuffer())))
      } catch {
        results.push({ name: file.name, error: 'damaged' as const })
      }
    }
    setDrafts((all) => [
      ...all,
      ...results.flatMap((file) => ('text' in file ? [newDraft(file.text, file.name)] : [])),
    ])
    setUnreadable(results.filter((file) => 'error' in file))
    setBusy(false)
  }

  async function save() {
    setBusy(true)
    let saved = 0
    let failed = false
    // Чернетка зі списку може стати версією іншої, щойно збереженої.
    const savedAs = new Map<string, string>()
    try {
      for (const { draft, song, match } of ready) {
        const target =
          match && draft.decision?.action === 'version'
            ? (savedAs.get(match.songId) ?? songs.find((item) => item.id === match.songId)?.id)
            : undefined
        const language = song.language
        const version = {
          language,
          capo: song.capo,
          chordpro: song.chordpro,
          sections: deriveVersionFields(song.chordpro).sections,
        }
        if (target) {
          const original = versions.find((item) => item.song_id === target)
          const translated = original && original.language !== language
          await repository.create('song_version', {
            ...version,
            song_id: target,
            kind: translated ? 'translation' : 'arrangement',
            key: song.key || null,
          })
          savedAs.set(draft.id, target)
        } else {
          const songId = await repository.create('song', {
            title: song.title.trim(),
            authors: song.authors,
            group_id: groupId || null,
            visibility: groupId ? 'team' : 'private',
            original_key: song.key || null,
            tempo_bpm: song.tempo,
            time_signature: song.time,
          })
          savedAs.set(draft.id, songId)
          await repository.create('song_version', { ...version, song_id: songId })
        }
        drop(draft.id)
        saved += 1
      }
    } catch (error) {
      console.error(error)
      failed = true
    }
    setMessage({ saved, failed })
    setBusy(false)
  }

  return (
    <div className="space-y-4 text-sm">
      <label className="block">
        {labels.group}
        <select className={box} value={groupId} onChange={(e) => setGroupId(e.target.value)}>
          <option value="">{labels.personal}</option>
          {groups.map((group) => (
            <option key={group.group_id} value={group.group_id}>
              {group.groups?.name ?? group.group_id}
            </option>
          ))}
        </select>
      </label>
      <label className="block">
        {labels.paste}
        <textarea
          className={`${box} font-mono`}
          rows={8}
          placeholder={labels.pasteHint}
          value={text}
          onChange={(event) => setText(event.target.value)}
        />
      </label>
      <button
        type="button"
        className={button}
        disabled={!text.trim()}
        onClick={() => {
          setDrafts((all) => [...all, newDraft(text)])
          setText('')
          setMessage(null)
        }}
      >
        {labels.addText}
      </button>
      <SongUrlImport
        onSong={({ title, authors, text: source }) => {
          const edits = { authors, ...(title ? { title } : {}) }
          setDrafts((all) => [...all, { ...newDraft(source), edits }])
          setMessage(null)
        }}
      />
      <label className="block">
        {labels.files}
        <input
          className={box}
          type="file"
          multiple
          accept=".docx,.cho,.chordpro,.chopro,.crd,.pro,.txt,.zip"
          disabled={busy}
          onChange={(event) => {
            const files = [...(event.target.files ?? [])]
            event.target.value = ''
            void addFiles(files)
          }}
        />
      </label>

      {unreadable.length > 0 ? (
        <ul role="alert" className="text-red-600">
          {unreadable.map((file, index) => (
            <li key={index}>
              {file.name}: {labels[file.error]}
            </li>
          ))}
        </ul>
      ) : null}

      {items.map((item) => (
        <DraftCard
          key={item.draft.id}
          item={item}
          disabled={busy}
          onChange={change}
          onDrop={drop}
        />
      ))}

      {undecided.length > 0 ? <p>{fill(labels.undecided, { count: undecided.length })}</p> : null}
      {items.length > 0 ? (
        <button
          type="button"
          className={button}
          disabled={busy || ready.length === 0}
          onClick={() => void save()}
        >
          {fill(labels.save, { count: ready.length })}
        </button>
      ) : null}
      {message ? (
        <p role="status">
          {fill(labels.saved, { count: message.saved })}
          {message.failed ? ` · ${labels.failed}` : ''}
        </p>
      ) : null}
    </div>
  )
}

function DraftCard({
  item: { draft, song, match },
  disabled,
  onChange,
  onDrop,
}: {
  item: Item
  disabled: boolean
  onChange: (id: string, changes: Partial<Draft>) => void
  onDrop: (id: string) => void
}) {
  const { t } = useLanguage()
  const labels = t.songImport
  const { sections, unknownChords } = parseChordPro(song.chordpro)
  const edit = (edits: Edits) => onChange(draft.id, { edits: { ...draft.edits, ...edits } })
  // Повторний розбір замінив би виправлений вручну текст.
  const reparse = (options: ImportOptions) =>
    onChange(draft.id, {
      options: { ...draft.options, ...options },
      edits: { ...draft.edits, key: undefined },
    })
  const textEdited = draft.edits.chordpro !== undefined
  const action = match && draft.decision?.songId === match.songId ? draft.decision.action : null

  return (
    <fieldset
      disabled={disabled}
      className="min-w-0 space-y-3 rounded border border-black/20 p-3 dark:border-white/20"
    >
      <legend className="px-1 font-bold">{song.title || draft.options.fileName || '…'}</legend>
      <div className="grid gap-3 sm:grid-cols-3">
        <label>
          {labels.title}
          <input
            className={box}
            value={song.title}
            aria-invalid={!song.title.trim()}
            onChange={(event) => edit({ title: event.target.value })}
          />
          {song.title.trim() ? null : <span className="text-red-600">{labels.needTitle}</span>}
        </label>
        <label>
          {labels.language}
          <select
            className={box}
            value={song.language}
            onChange={(event) => edit({ language: event.target.value as Edits['language'] })}
          >
            {Object.entries(languages).map(([code, name]) => (
              <option key={code} value={code}>
                {name}
              </option>
            ))}
          </select>
        </label>
        <label>
          {labels.key}
          <input
            className={box}
            value={song.key ?? ''}
            aria-invalid={!!song.key && !isValidKey(song.key)}
            onChange={(event) => edit({ key: event.target.value.trim() })}
          />
          {song.key && !isValidKey(song.key) ? (
            <span className="text-red-600">{t.songEditor.missing_key}</span>
          ) : null}
        </label>
      </div>

      {song.authors.length > 0 ? (
        <p>
          {labels.authors}: {song.authors.join(', ')}
        </p>
      ) : null}
      {song.tempo || song.time ? (
        <p>{[song.tempo && `${song.tempo} BPM`, song.time].filter(Boolean).join(' · ')}</p>
      ) : null}
      <TimeChoice draft={draft} onChoose={(time) => edit({ time })} />
      {song.key ? null : (
        <p>
          {song.suggestedKey ? (
            <button
              type="button"
              className={button}
              onClick={() => edit({ key: song.suggestedKey })}
            >
              {fill(labels.confirmKey, { key: song.suggestedKey })}
            </button>
          ) : null}{' '}
          {action === 'version' ? labels.versionKey : labels.keyUnconfirmed}
        </p>
      )}
      {song.hasPlainB ? (
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={song.flatB}
            disabled={textEdited}
            onChange={(event) => reparse({ flatB: event.target.checked })}
          />
          {labels.flatB}
        </label>
      ) : null}
      {song.capo ? (
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={song.capoShapes}
            disabled={textEdited}
            onChange={(event) => reparse({ capoShapes: event.target.checked })}
          />
          {fill(labels.capoShapes, { capo: song.capo })}
        </label>
      ) : null}
      {unknownChords.length > 0 ? (
        <p className="text-red-600">
          {labels.unknown}: {unknownChords.join(', ')}
        </p>
      ) : null}

      {match ? (
        <fieldset className="space-y-1">
          <legend className="font-bold">
            {fill(match.reason === 'title' ? labels.duplicateTitle : labels.duplicateLine, {
              title: match.title,
            })}
            {match.identical ? `. ${labels.identical}` : ''}
          </legend>
          {(['version', 'song'] as const).map((value) => (
            <label key={value} className="flex items-center gap-2">
              <input
                type="radio"
                name={`duplicate-${draft.id}`}
                checked={action === value}
                onChange={() =>
                  onChange(draft.id, { decision: { songId: match.songId, action: value } })
                }
              />
              {value === 'version' ? labels.asVersion : labels.asSong}
            </label>
          ))}
        </fieldset>
      ) : null}

      <div className="grid gap-3 md:grid-cols-2">
        <div className="max-h-96 space-y-3 overflow-auto [--chord:#b45309] dark:[--chord:#fbbf24]">
          {sections.map((section, index) => (
            <section key={index}>
              {section.label ? <h3 className="font-bold">{section.label}</h3> : null}
              <SongLines lines={section.lines} showChords markUnknown />
            </section>
          ))}
        </div>
        <label>
          {labels.text}
          <textarea
            className={`${box} font-mono`}
            rows={14}
            value={song.chordpro}
            onChange={(event) => edit({ chordpro: event.target.value })}
          />
        </label>
      </div>
      <button type="button" className={button} onClick={() => onDrop(draft.id)}>
        {labels.remove}
      </button>
    </fieldset>
  )
}

/** У тексті вказано два розміри: показуємо обидва. */
function TimeChoice({ draft, onChoose }: { draft: Draft; onChoose: (time: string) => void }) {
  const labels = useLanguage().t.songImport
  const { time, otherTime } = useMemo(() => importSong(draft.source), [draft.source])
  if (!time || !otherTime) return null
  return (
    <fieldset className="flex flex-wrap gap-3">
      <legend>{labels.timeConflict}</legend>
      {[time, otherTime].map((value) => (
        <label key={value} className="flex items-center gap-2">
          <input
            type="radio"
            name={`time-${draft.id}`}
            checked={(draft.edits.time ?? time) === value}
            onChange={() => onChoose(value)}
          />
          {value}
        </label>
      ))}
    </fieldset>
  )
}
