'use client'

import { useState } from 'react'
import { useLanguage } from '@/components/i18n/LanguageProvider'
import { box, button, useVersionName } from '@/components/song/SongVersionPanel'
import { isValidKey } from '@/lib/song-core/chords'
import { checkFile, EXTENSIONS, isValidLink, MEDIA_KINDS, webUrl } from '@/lib/song-core/media'
import type { MediaItem, MediaKind, SongVersion } from '@/lib/song-core/model'
import { TEMPO_MAX, TEMPO_MIN } from '@/lib/song-core/validate'

export type MediaValues = Pick<
  MediaItem,
  'kind' | 'title' | 'version_id' | 'key' | 'tempo_bpm' | 'stems'
> & { file: File | null; link: string }

type Props = {
  /** Наявний запис; його тип і файл не змінюються. */
  item?: MediaItem
  versions: SongVersion[]
  /** Завантажувати файли може лише той, хто править пісню. */
  canUpload: boolean
  online?: boolean
  submitLabel: string
  onSubmit: (values: MediaValues) => Promise<void>
  onCancel?: () => void
}

const initial = (item?: MediaItem) => ({
  kind: item?.kind ?? ('reference' as MediaKind),
  title: item?.title ?? '',
  link: item?.source.type === 'link' ? item.source.url : '',
  version: item?.version_id ?? '',
  key: item?.key ?? '',
  tempo: item?.tempo_bpm?.toString() ?? '',
  stems: item?.stems?.join(', ') ?? '',
})

/** «https://www.youtube.com/…» → «youtube.com»: назва, якщо її не вказали. */
const hostOf = (link: string) => {
  const url = webUrl(link)
  return url ? new URL(url).hostname.replace(/^www\./, '') : ''
}

export default function SongMediaForm({
  item,
  versions,
  canUpload,
  online = true,
  submitLabel,
  onSubmit,
  onCancel,
}: Props) {
  const text = useLanguage().t.songMedia
  const nameOf = useVersionName()
  const [form, setForm] = useState(() => initial(item))
  const [file, setFile] = useState<File | null>(null)
  // Нове значення очищає поле вибору файлу.
  const [formId, setFormId] = useState(0)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const set = (changes: Partial<typeof form>) => setForm((current) => ({ ...current, ...changes }))

  const extensions = EXTENSIONS[form.kind]
  const showFile = !item && canUpload && extensions.length > 0
  const showLink = item ? item.source.type === 'link' : true

  function problem(): string | null {
    if (file) {
      if (!online) return text.needsNetwork
      const issue = checkFile(form.kind, file)
      if (issue) return `${text[`file_${issue}`]}: ${file.name}`
    } else if (showLink && !isValidLink(form.kind, form.link)) {
      return showFile ? text.needSource : text.badLink
    }
    if (form.key.trim() && !isValidKey(form.key)) return text.badKey
    const tempo = Number(form.tempo)
    if (form.tempo && !(Number.isInteger(tempo) && tempo >= TEMPO_MIN && tempo <= TEMPO_MAX)) {
      return text.badTempo
    }
    return null
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    const found = problem()
    setError(found)
    if (found) return
    const stems = form.stems
      .split(',')
      .map((stem) => stem.trim())
      .filter(Boolean)
    const fallback = file ? file.name.replace(/\.[^.]+$/, '') : hostOf(form.link)
    setBusy(true)
    try {
      await onSubmit({
        kind: form.kind,
        title: form.title.trim() || fallback || text[form.kind],
        version_id: form.version || null,
        key: form.key.trim() || null,
        tempo_bpm: form.tempo ? Number(form.tempo) : null,
        stems: form.kind === 'multitrack' && stems.length > 0 ? stems : null,
        file,
        link: form.link.trim(),
      })
      if (!item) {
        setForm({ ...initial(), kind: form.kind })
        setFile(null)
        setFormId((id) => id + 1)
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause))
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        {item ? null : (
          <label>
            {text.kind}
            <select
              className={box}
              value={form.kind}
              onChange={(event) => {
                set({ kind: event.target.value as MediaKind })
                setFile(null)
                setFormId((id) => id + 1)
              }}
            >
              {MEDIA_KINDS.map((kind) => (
                <option key={kind} value={kind}>
                  {text[kind]}
                </option>
              ))}
            </select>
          </label>
        )}
        <label>
          {text.name}
          <input
            className={box}
            value={form.title}
            onChange={(event) => set({ title: event.target.value })}
          />
        </label>
        {showFile ? (
          <label>
            {text.file} ({extensions.join(', ')})
            <input
              key={formId}
              type="file"
              className={box}
              disabled={!online}
              accept={extensions.map((extension) => `.${extension}`).join(',')}
              onChange={(event) => setFile(event.target.files?.[0] ?? null)}
            />
            {online ? null : <span>{text.needsNetwork}</span>}
          </label>
        ) : null}
        {showLink && !file ? (
          <label>
            {form.kind === 'multitrack' ? text.folder : text.link}
            <input
              className={box}
              placeholder="https://"
              value={form.link}
              onChange={(event) => set({ link: event.target.value })}
            />
          </label>
        ) : null}
        {versions.length > 1 ? (
          <label>
            {text.version}
            <select
              className={box}
              value={form.version}
              onChange={(event) => set({ version: event.target.value })}
            >
              <option value="">{text.allVersions}</option>
              {versions.map((version) => (
                <option key={version.id} value={version.id}>
                  {nameOf(version)}
                </option>
              ))}
            </select>
          </label>
        ) : null}
        <label>
          {text.key}
          <input
            className={box}
            placeholder={text.asSong}
            value={form.key}
            onChange={(event) => set({ key: event.target.value })}
          />
        </label>
        <label>
          {text.tempo}
          <input
            className={box}
            inputMode="numeric"
            placeholder={text.asSong}
            value={form.tempo}
            onChange={(event) => set({ tempo: event.target.value.replace(/\D/g, '').slice(0, 3) })}
          />
        </label>
        {form.kind === 'multitrack' ? (
          <label>
            {text.stems}
            <input
              className={box}
              placeholder={text.stemsHint}
              value={form.stems}
              onChange={(event) => set({ stems: event.target.value })}
            />
          </label>
        ) : null}
      </div>
      {error ? (
        <p role="alert" className="text-red-600">
          {error}
        </p>
      ) : null}
      <div className="flex gap-2">
        <button className={button} disabled={busy}>
          {busy && file ? text.uploading : submitLabel}
        </button>
        {onCancel ? (
          <button type="button" className={button} onClick={onCancel}>
            {text.cancel}
          </button>
        ) : null}
      </div>
    </form>
  )
}
