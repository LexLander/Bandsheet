'use client'

import { useState } from 'react'
import { useLanguage } from '@/components/i18n/LanguageProvider'
import { parseSongUrl, SONG_SITES } from '@/lib/song-core/import/songSites'
import type { WebSong } from '@/lib/song-core/import/webPage'

const ERRORS = [
  'unauthorized',
  'plan',
  'unsupported_site',
  'not_found',
  'unavailable',
  'too_large',
  'no_song',
] as const
type ErrorCode = (typeof ERRORS)[number]

/** Імпорт за посиланням. Сторінку читає сервер; право на це дає тариф. */
export default function SongUrlImport({ onSong }: { onSong: (song: WebSong) => void }) {
  const labels = useLanguage().t.songUrlImport
  const [address, setAddress] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<ErrorCode | null>(null)

  async function load() {
    const url = parseSongUrl(address)
    if (!url) return setError('unsupported_site')
    setBusy(true)
    setError(null)
    try {
      const response = await fetch('/api/song-import', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ url: url.href }),
      })
      const data = (await response.json()) as WebSong & { error?: string }
      if (response.ok) {
        onSong(data)
        setAddress('')
      } else setError(ERRORS.find((code) => code === data.error) ?? 'unavailable')
    } catch {
      setError('unavailable')
    } finally {
      setBusy(false)
    }
  }

  return (
    <form
      className="space-y-1"
      noValidate
      onSubmit={(event) => {
        event.preventDefault()
        void load()
      }}
    >
      <div className="flex items-end gap-2">
        <label className="min-w-0 flex-1">
          {labels.link}
          <input
            className="w-full rounded border border-black/20 bg-transparent px-2 py-1 dark:border-white/20"
            type="url"
            inputMode="url"
            autoComplete="off"
            placeholder={`https://${SONG_SITES[0]}/…`}
            value={address}
            onChange={(event) => setAddress(event.target.value)}
          />
        </label>
        <button
          className="rounded border px-3 py-1.5 disabled:opacity-60"
          disabled={busy || !address.trim()}
        >
          {busy ? labels.loading : labels.load}
        </button>
      </div>
      {error ? (
        <p role="alert" className="text-red-600">
          {labels[error].replace('{sites}', SONG_SITES.join(', '))}
        </p>
      ) : null}
    </form>
  )
}
