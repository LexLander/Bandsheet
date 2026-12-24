'use client'

import { useState } from 'react'
import { useLanguage } from '@/components/i18n/LanguageProvider'
import { isValidKey } from '@/lib/song-core/chords'
import type { Song, SongVersion, SongVersionKind } from '@/lib/song-core/model'
import type { EntityChanges } from '@/lib/song-core/store/repository'
import type { VersionOptions } from '@/lib/song-core/versions'

export const box =
  'block w-full rounded border border-black/20 dark:border-white/20 bg-transparent px-2 py-1'
export const button = 'px-3 py-1.5 rounded border disabled:opacity-60'

const LANGUAGES: Record<string, string> = { uk: 'Українська', ru: 'Русский', en: 'English' }

export function useVersionName() {
  const text = useLanguage().t.songVersions
  return ({ label, kind, language }: Pick<SongVersion, 'label' | 'kind' | 'language'>) =>
    `${label || text[kind]} · ${language.toUpperCase()}`
}

function LanguageSelect({
  value,
  onChange,
}: {
  value: string
  onChange: (language: string) => void
}) {
  const text = useLanguage().t.songVersions
  const known = value in LANGUAGES ? LANGUAGES : { ...LANGUAGES, [value]: value }
  return (
    <label>
      {text.language}
      <select className={box} value={value} onChange={(event) => onChange(event.target.value)}>
        {Object.entries(known).map(([code, name]) => (
          <option key={code} value={code}>
            {name}
          </option>
        ))}
      </select>
    </label>
  )
}

/** Поле, що записується при виході з нього, якщо значення допустиме. */
export function BlurField({
  label,
  value,
  placeholder,
  isValid = () => true,
  onSave,
}: {
  label: string
  value: string
  placeholder?: string
  isValid?: (value: string) => boolean
  onSave: (value: string, seen: string) => void
}) {
  const [draft, setDraft] = useState<{ text: string; seen: string } | null>(null)
  const shown = draft?.text ?? value
  const invalid = shown.trim() !== '' && !isValid(shown.trim())
  return (
    <label>
      {label}
      <input
        className={`${box} ${invalid ? '!border-red-600' : ''}`}
        autoComplete="off"
        placeholder={placeholder}
        aria-invalid={invalid || undefined}
        value={shown}
        onChange={(event) => setDraft({ text: event.target.value, seen: draft?.seen ?? value })}
        onBlur={() => {
          if (!draft || invalid) return
          if (draft.text.trim() !== draft.seen) onSave(draft.text.trim(), draft.seen)
          setDraft(null)
        }}
      />
    </label>
  )
}

/** Мова, тип, назва й тональність вибраної версії. */
export function VersionFields({
  song,
  version,
  isOriginal,
  onSave,
}: {
  song: Song
  version: SongVersion
  isOriginal: boolean
  onSave: (
    changes: EntityChanges<'song_version'>,
    seen?: EntityChanges<'song_version'>
  ) => Promise<void>
}) {
  const text = useLanguage().t.songVersions
  const capoText = useLanguage().t.songEditor.capo
  return (
    <div className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-5">
      <LanguageSelect value={version.language} onChange={(language) => void onSave({ language })} />
      {isOriginal ? null : (
        <label>
          {text.kind}
          <select
            className={box}
            value={version.kind}
            onChange={(event) => void onSave({ kind: event.target.value as SongVersionKind })}
          >
            <option value="translation">{text.translation}</option>
            <option value="arrangement">{text.arrangement}</option>
          </select>
        </label>
      )}
      <BlurField
        label={text.label}
        value={version.label ?? ''}
        onSave={(label, seen) => void onSave({ label: label || null }, { label: seen || null })}
      />
      <BlurField
        label={text.key}
        value={version.key ?? ''}
        placeholder={song.original_key ?? undefined}
        isValid={isValidKey}
        onSave={(key, seen) => void onSave({ key: key || null }, { key: seen || null })}
      />
      {/* Каподастр оригіналу править шапка пісні. */}
      {isOriginal ? null : (
        <BlurField
          label={capoText}
          value={version.capo?.toString() ?? ''}
          isValid={(value) => /^(\d|1[01])$/.test(value)}
          onSave={(capo, seen) =>
            void onSave(
              { capo: capo === '' ? null : Number(capo) },
              { capo: seen === '' ? null : Number(seen) }
            )
          }
        />
      )}
    </div>
  )
}

/** «Створити версію з поточної». */
export function NewVersionForm({
  source,
  onCreate,
}: {
  source: SongVersion
  onCreate: (options: VersionOptions) => Promise<void>
}) {
  const text = useLanguage().t.songVersions
  const [kind, setKind] = useState<SongVersionKind>('translation')
  const [language, setLanguage] = useState(source.language === 'uk' ? 'ru' : 'uk')
  const [label, setLabel] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    setBusy(true)
    try {
      await onCreate({ kind, language, label })
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} className="grid items-end gap-3 pt-2 text-sm sm:grid-cols-4">
      <label>
        {text.kind}
        <select
          className={box}
          value={kind}
          onChange={(event) => {
            const next = event.target.value as SongVersionKind
            setKind(next)
            if (next === 'arrangement') setLanguage(source.language)
          }}
        >
          <option value="translation">{text.translation}</option>
          <option value="arrangement">{text.arrangement}</option>
        </select>
      </label>
      <LanguageSelect value={language} onChange={setLanguage} />
      <label>
        {text.label}
        <input
          className={box}
          placeholder={text.labelHint}
          value={label}
          onChange={(event) => setLabel(event.target.value)}
        />
      </label>
      <button className={button} disabled={busy}>
        {text.create}
      </button>
    </form>
  )
}

/** Приєднання пісні, яку колись завели окремо, а насправді це переклад. */
export function AttachSongForm({
  songs,
  onAttach,
}: {
  songs: Song[]
  onAttach: (song: Song) => Promise<void>
}) {
  const text = useLanguage().t.songVersions
  const [id, setId] = useState('')
  const [busy, setBusy] = useState(false)
  const chosen = songs.find((song) => song.id === id)

  async function attach() {
    if (!chosen) return
    setBusy(true)
    try {
      await onAttach(chosen)
      setId('')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-2 pt-2 text-sm">
      <p>{text.attachHint}</p>
      <div className="flex flex-wrap items-end gap-3">
        <label className="min-w-0 flex-1">
          {text.song}
          <select className={box} value={id} onChange={(event) => setId(event.target.value)}>
            <option value="">—</option>
            {songs.map((song) => (
              <option key={song.id} value={song.id}>
                {song.title}
              </option>
            ))}
          </select>
        </label>
        <button type="button" className={button} disabled={!chosen || busy} onClick={attach}>
          {text.attach}
        </button>
      </div>
    </div>
  )
}
