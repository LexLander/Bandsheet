'use client'

import { useState } from 'react'
import { useLanguage } from '@/components/i18n/LanguageProvider'
import ArrangementEditor from '@/components/song/ArrangementEditor'
import { BlurField, box, button, useVersionName } from '@/components/song/SongVersionPanel'
import { deriveVersionFields } from '@/lib/song-core/chordpro'
import { transposeKey } from '@/lib/song-core/chords'
import { mediaMismatch } from '@/lib/song-core/media'
import type { MediaItem, SetlistItem, Song, SongVersion } from '@/lib/song-core/model'
import { resolveItem, type Performance } from '@/lib/song-core/setlists'
import type { EntityChanges } from '@/lib/song-core/store/repository'
import { TEMPO_MAX, TEMPO_MIN } from '@/lib/song-core/validate'
import { versionKey } from '@/lib/song-core/versions'

type Props = {
  item: SetlistItem
  number: number
  isLast: boolean
  /** undefined, якщо пісню видалили або її ще не отримано. */
  song?: Song
  versions: SongVersion[]
  media: MediaItem[]
  /** Останнє виконання в минулих сетлистах. */
  last?: Performance
  onChange: (
    changes: EntityChanges<'setlist_item'>,
    seen?: EntityChanges<'setlist_item'>
  ) => Promise<void>
  onMove: (by: number) => void
  onRemove: () => void
}

const isTempo = (value: string) =>
  /^\d+$/.test(value) && Number(value) >= TEMPO_MIN && Number(value) <= TEMPO_MAX

export function useDate() {
  const { locale } = useLanguage()
  return (value: string, withTime = false) =>
    new Intl.DateTimeFormat(locale, {
      dateStyle: 'medium',
      ...(withTime ? { timeStyle: 'short' } : {}),
    }).format(new Date(value))
}

/** Пісня в сетлисті та її налаштування для цього служіння. */
export default function SetlistItemCard({
  item,
  number,
  isLast,
  song,
  versions,
  media,
  last,
  onChange,
  onMove,
  onRemove,
}: Props) {
  const text = useLanguage().t.setlistEditor
  const formatDate = useDate()
  const [open, setOpen] = useState(false)
  const version = versions.find((candidate) => candidate.id === item.version_id)
  const resolved = song && version ? resolveItem(item, song, version) : null

  return (
    <li className="space-y-3 rounded border border-black/15 p-3 text-sm dark:border-white/15">
      <div className="flex flex-wrap items-center gap-2">
        <span className="w-full sm:w-auto sm:flex-1">
          <strong>
            {number}. {song && version ? song.title : text.songMissing}
          </strong>
          {resolved
            ? [resolved.key, resolved.tempo && `${resolved.tempo} BPM`]
                .filter(Boolean)
                .map((fact) => ` · ${fact}`)
                .join('')
            : ''}
        </span>
        <button
          type="button"
          className={button}
          aria-label={`${text.moveUp}: ${song?.title ?? number}`}
          disabled={number === 1}
          onClick={() => onMove(-1)}
        >
          ↑
        </button>
        <button
          type="button"
          className={button}
          aria-label={`${text.moveDown}: ${song?.title ?? number}`}
          disabled={isLast}
          onClick={() => onMove(1)}
        >
          ↓
        </button>
        {resolved ? (
          <button
            type="button"
            className={button}
            aria-expanded={open}
            aria-label={`${text.settings}: ${song?.title}`}
            onClick={() => setOpen(!open)}
          >
            {text.settings}
          </button>
        ) : null}
        <button
          type="button"
          className={button}
          aria-label={`${text.remove}: ${song?.title ?? number}`}
          onClick={onRemove}
        >
          ×
        </button>
      </div>
      {item.note ? <p className="italic">{item.note}</p> : null}
      {last ? (
        <p>
          {text.lastTime}: {formatDate(last.setlist.starts_at ?? last.setlist.created_at)}
          {last.key ? ` · ${last.key}` : ''}
        </p>
      ) : null}
      {open && song && version ? (
        <ItemSettings
          item={item}
          song={song}
          version={version}
          versions={versions}
          media={media}
          onChange={onChange}
        />
      ) : null}
      {item.segue && !isLast ? <p>↓ {text.segue}</p> : null}
    </li>
  )
}

function ItemSettings({
  item,
  song,
  version,
  versions,
  media,
  onChange,
}: Pick<Props, 'item' | 'versions' | 'media' | 'onChange'> & { song: Song; version: SongVersion }) {
  const { setlistEditor: text, songMedia: mediaText } = useLanguage().t
  const nameOf = useVersionName()
  const stored = versionKey(song, version)
  const { key } = resolveItem(item, song, version)
  const keys = stored ? Array.from({ length: 12 }, (_, shift) => transposeKey(stored, shift)) : []
  const own = item.key_override
  const { sections, arrangement } = deriveVersionFields(version.chordpro, version.arrangement)

  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-3">
        <label>
          {text.version}
          <select
            className={box}
            value={version.id}
            onChange={(event) => void onChange({ version_id: event.target.value })}
          >
            {versions.map((candidate) => (
              <option key={candidate.id} value={candidate.id}>
                {nameOf(candidate)}
              </option>
            ))}
          </select>
        </label>
        <label>
          {text.key}
          <select
            className={box}
            value={own ?? ''}
            disabled={!stored}
            onChange={(event) => void onChange({ key_override: event.target.value || null })}
          >
            <option value="">{stored ? `${text.asSong} (${stored})` : text.noKey}</option>
            {own && !keys.includes(own) ? <option value={own}>{own}</option> : null}
            {keys.map((candidate) => (
              <option key={candidate} value={candidate}>
                {candidate}
              </option>
            ))}
          </select>
        </label>
        <BlurField
          label={text.tempo}
          value={item.tempo_override?.toString() ?? ''}
          placeholder={song.tempo_bpm?.toString()}
          isValid={isTempo}
          onSave={(tempo, seen) =>
            void onChange(
              { tempo_override: tempo ? Number(tempo) : null },
              { tempo_override: seen ? Number(seen) : null }
            )
          }
        />
      </div>
      <BlurField
        label={text.note}
        value={item.note ?? ''}
        placeholder={text.noteHint}
        onSave={(note, seen) => void onChange({ note: note || null }, { note: seen || null })}
      />
      <label className="flex items-center gap-2">
        <input
          type="checkbox"
          checked={item.segue}
          onChange={(event) => void onChange({ segue: event.target.checked })}
        />
        {text.segue}
      </label>
      <ArrangementEditor
        title={text.order}
        sections={sections}
        value={item.arrangement_override}
        inherited={arrangement}
        resetLabel={text.asSong}
        onChange={(value) => void onChange({ arrangement_override: value })}
      />
      {media.length > 0 ? (
        <fieldset className="space-y-1">
          <legend>{text.media}</legend>
          {media.map((file) => {
            const mismatch = mediaMismatch(song, { key }, file)
            return (
              <label key={file.id} className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={item.media_ids.includes(file.id)}
                  onChange={(event) =>
                    void onChange({
                      media_ids: event.target.checked
                        ? [...item.media_ids, file.id]
                        : item.media_ids.filter((id) => id !== file.id),
                    })
                  }
                />
                <span>
                  {file.title} · {mediaText[file.kind]}
                  {file.key ? ` · ${file.key}` : ''}
                  {mismatch.key ? (
                    <span className="text-red-600">
                      {' '}
                      ({text.otherKey.replace('{key}', mismatch.key)})
                    </span>
                  ) : null}
                </span>
              </label>
            )
          })}
        </fieldset>
      ) : null}
    </div>
  )
}
