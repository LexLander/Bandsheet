'use client'

import { useId, useRef, useState } from 'react'
import { useLanguage } from '@/components/i18n/LanguageProvider'
import type { Song, SongVersion } from '@/lib/song-core/model'
import {
  canPublish,
  validateForPublish,
  type Issue,
  type IssueCode,
} from '@/lib/song-core/validate'

type SongFields = Pick<Song, 'original_key' | 'tempo_bpm' | 'time_signature'>
type VersionFields = Pick<SongVersion, 'capo'>
type FieldName = keyof SongFields | keyof VersionFields

/** Зміни разом зі значеннями, які користувач бачив, коли почав правити. */
export type HeaderChanges = {
  song: Partial<SongFields>
  seenSong: Partial<SongFields>
  version: Partial<VersionFields>
  seenVersion: Partial<VersionFields>
}

type Props = {
  song: Song
  versions: SongVersion[]
  /** Лідер групи або власник пісні. Інші лише пропонують правки. */
  canWrite: boolean
  /** Чому сервер не опублікував пісню минулого разу. */
  rejectedIssues?: Issue[]
  onDismissRejected?: () => void
  onSave: (changes: HeaderChanges, action: 'publish' | 'draft' | 'suggest') => Promise<void>
  /** Перехід до тексту версії, якої стосується проблема. */
  onShowVersion?: (versionId: string) => void
}

const KEYS = ['C', 'D', 'E', 'F', 'G', 'A', 'B', 'Bb', 'Eb', 'Am', 'Bm', 'C#m', 'Dm', 'Em', 'F#m']
const TIMES = ['4/4', '3/4', '6/8', '2/4', '12/8']

const FIELD_OF: Partial<Record<IssueCode, FieldName>> = {
  missing_key: 'original_key',
  missing_tempo: 'tempo_bpm',
  missing_time_signature: 'time_signature',
}

const toText = (value: string | number | null | undefined) => value?.toString() ?? ''
const toNumber = (text: string) => (text === '' ? null : Number(text))
const digits = (text: string) => text.replace(/\D/g, '').slice(0, 3)

const button = 'px-3 py-1.5 rounded border disabled:opacity-60'

function Field({
  label,
  hint,
  value,
  invalid,
  numeric,
  suggestions,
  disabled,
  inputRef,
  onChange,
}: {
  label: string
  /** Показується, доки поле порожнє. */
  hint: string
  value: string
  invalid: boolean
  numeric?: boolean
  suggestions?: string[]
  disabled?: boolean
  inputRef: (element: HTMLInputElement | null) => void
  onChange: (value: string) => void
}) {
  const id = useId()
  const empty = value.trim() === ''
  return (
    <div className="text-sm">
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        ref={inputRef}
        className={`block w-full rounded border bg-transparent px-2 py-1 ${
          empty || invalid ? 'border-red-600' : 'border-black/20 dark:border-white/20'
        }`}
        autoComplete="off"
        inputMode={numeric ? 'numeric' : undefined}
        list={suggestions ? `${id}-list` : undefined}
        aria-describedby={empty ? `${id}-hint` : undefined}
        aria-invalid={invalid || undefined}
        disabled={disabled}
        value={value}
        onChange={(event) => onChange(numeric ? digits(event.target.value) : event.target.value)}
      />
      {suggestions ? (
        <datalist id={`${id}-list`}>
          {suggestions.map((item) => (
            <option key={item} value={item} />
          ))}
        </datalist>
      ) : null}
      {empty ? (
        <span id={`${id}-hint`} className="text-xs text-red-600">
          * {hint}
        </span>
      ) : null}
    </div>
  )
}

function IssueList({
  title,
  issues,
  label,
  onShow,
}: {
  title: string
  issues: Issue[]
  label: (issue: Issue) => string
  onShow: (issue: Issue) => void
}) {
  if (issues.length === 0) return null
  return (
    <div className="text-sm">
      <p>{title}:</p>
      <ul className="list-disc pl-5">
        {issues.map((issue) => (
          <li key={`${issue.code}-${issue.versionId ?? ''}-${issue.detail ?? ''}`}>
            <button type="button" className="underline text-left" onClick={() => onShow(issue)}>
              {label(issue)}
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}

/** Шапка редактора пісні: обов'язкові поля та публікація. */
export default function SongEditorHeader({
  song,
  versions,
  canWrite,
  rejectedIssues = [],
  onDismissRejected,
  onSave,
  onShowVersion,
}: Props) {
  const { t } = useLanguage()
  const text = t.songEditor
  const inputs = useRef<Partial<Record<FieldName, HTMLInputElement | null>>>({})
  // Лише поля, які користувач змінив: решта показує свіже значення з локальної копії.
  const [drafts, setDrafts] = useState<Partial<Record<FieldName, { text: string; seen: string }>>>(
    {}
  )
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const original = versions.find((version) => version.kind === 'original') ?? versions[0]
  const stored: Record<FieldName, string> = {
    original_key: toText(song.original_key),
    tempo_bpm: toText(song.tempo_bpm),
    time_signature: toText(song.time_signature),
    capo: toText(original?.capo),
  }
  const shown = (name: FieldName) => drafts[name]?.text ?? stored[name]
  const songFields = (read: (name: FieldName) => string): SongFields => ({
    original_key: read('original_key').trim() || null,
    tempo_bpm: toNumber(read('tempo_bpm')),
    time_signature: read('time_signature').trim() || null,
  })

  const issues = validateForPublish(songFields(shown), versions)
  const errors = issues.filter((issue) => issue.severity === 'error')
  const warnings = issues.filter((issue) => issue.severity === 'warning')
  const published = song.status === 'published'

  function edit(name: FieldName, value: string) {
    setDrafts((current) => ({
      ...current,
      [name]: { text: value, seen: current[name]?.seen ?? stored[name] },
    }))
  }

  async function save(action: 'publish' | 'draft' | 'suggest') {
    const values = songFields(shown)
    const seen = songFields((name) => drafts[name]?.seen ?? stored[name])
    const changed = <T extends object>(fields: T) =>
      Object.fromEntries(Object.entries(fields).filter(([name]) => name in drafts)) as Partial<T>
    setBusy(true)
    setError(null)
    try {
      await onSave(
        {
          song: changed(values),
          seenSong: changed(seen),
          version: changed({ capo: toNumber(shown('capo')) }),
          seenVersion: changed({ capo: toNumber(drafts.capo?.seen ?? stored.capo) }),
        },
        action
      )
      // Те, що дописали під час збереження, лишається незбереженим.
      setDrafts((current) =>
        Object.fromEntries(
          Object.entries(current).filter(
            ([name, draft]) => draft.text !== drafts[name as FieldName]?.text
          )
        )
      )
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause))
    } finally {
      setBusy(false)
    }
  }

  function show(issue: Issue) {
    const name = FIELD_OF[issue.code]
    if (name) inputs.current[name]?.focus()
    else if (issue.versionId) onShowVersion?.(issue.versionId)
  }

  const field = (name: FieldName, label: string, hint: string) => ({
    label,
    hint,
    inputRef: (element: HTMLInputElement | null) => {
      inputs.current[name] = element
    },
    value: shown(name),
    invalid: errors.some((issue) => FIELD_OF[issue.code] === name),
    onChange: (value: string) => edit(name, value),
  })

  const issueText = (issue: Issue) => text[issue.code] + (issue.detail ? `: ${issue.detail}` : '')
  const statusLabel = {
    draft: text.statusDraft,
    published: text.statusPublished,
    archived: text.statusArchived,
  }[song.status]

  return (
    <header className="space-y-3">
      <div className="flex flex-wrap items-baseline gap-x-3">
        <h2 className="text-lg font-semibold">{song.title}</h2>
        <span className="text-sm">{statusLabel}</span>
      </div>

      {rejectedIssues.length > 0 && !published ? (
        <div role="alert" className="rounded border border-red-600 p-3 text-sm space-y-2">
          <p>
            {text.notPublished}: {rejectedIssues.map(issueText).join('; ')}
          </p>
          <button type="button" className={button} onClick={onDismissRejected}>
            {text.dismiss}
          </button>
        </div>
      ) : null}

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <Field {...field('original_key', text.key, text.required)} suggestions={KEYS} />
        <Field {...field('tempo_bpm', text.tempo, text.required)} numeric />
        <Field
          {...field('time_signature', text.timeSignature, text.required)}
          suggestions={TIMES}
        />
        <Field {...field('capo', text.capo, text.capoHint)} numeric disabled={!original} />
      </div>

      {canWrite ? (
        <IssueList title={text.errors} issues={errors} label={issueText} onShow={show} />
      ) : null}
      <IssueList title={text.warnings} issues={warnings} label={issueText} onShow={show} />
      {error ? (
        <p role="alert" className="text-sm text-red-600">
          {error}
        </p>
      ) : null}

      <div className="flex flex-wrap gap-2">
        {canWrite ? (
          <>
            <button
              type="button"
              className={button}
              disabled={busy || !canPublish(issues)}
              onClick={() => save('publish')}
            >
              {published ? text.saveChanges : text.publish}
            </button>
            <button type="button" className={button} disabled={busy} onClick={() => save('draft')}>
              {text.saveDraft}
            </button>
          </>
        ) : (
          <button
            type="button"
            className={button}
            disabled={busy || Object.keys(drafts).length === 0}
            onClick={() => save('suggest')}
          >
            {text.suggest}
          </button>
        )}
      </div>
    </header>
  )
}
