'use client'

import Link from 'next/link'
import { useMemo, useState } from 'react'
import SongView, { type SongViewProps } from '@/components/song/SongView'
import { useLive, useSongCore } from '@/hooks/useSongCore'
import { isValidKey, transposeKey } from '@/lib/song-core/chords'
import type { SongCore } from '@/lib/song-core/sync/client'
import type { Song, SongVersion } from '@/lib/song-core/model'

const box = 'block rounded border border-black/20 dark:border-white/20 bg-transparent px-2 py-1'
const button = 'px-3 py-1.5 rounded border'

const modes: Record<SongViewProps['mode'], string> = {
  rehearsal: 'Репетиція',
  stage: 'Сцена',
  print: 'Друк',
}

const listSongs = ({ repository }: SongCore) => repository.listSongs()
const noSongs: Song[] = []
const noVersions: SongVersion[] = []

export default function SongViewDevClient() {
  const { core, userId, status } = useSongCore()
  const songs = useLive(core, listSongs, noSongs)
  const [songId, setSongId] = useState('')
  const [versionId, setVersionId] = useState('')
  const [mode, setMode] = useState<SongViewProps['mode']>('rehearsal')
  const [capo, setCapo] = useState('')
  const [displayKey, setDisplayKey] = useState('')
  const [showChords, setShowChords] = useState(true)

  const listVersions = useMemo(
    () =>
      ({ repository }: SongCore) =>
        songId ? repository.listVersions(songId) : Promise.resolve(noVersions),
    [songId]
  )
  const versions = useLive(core, listVersions, noVersions)
  const song = songs.find((item) => item.id === songId)
  const own = versions.filter((version) => version.song_id === songId)
  const version = own.find((item) => item.id === versionId) ?? own[0]

  const storedKey = version?.key ?? song?.original_key
  const keys =
    storedKey && isValidKey(storedKey)
      ? Array.from({ length: 12 }, (_, shift) => transposeKey(storedKey, shift))
      : []

  if (userId === null) return <p className="p-6">Спершу увійдіть у застосунок.</p>
  if (!core) return <p className="p-6">Завантаження…</p>

  const view = (viewMode: SongViewProps['mode']) =>
    song && version ? (
      <SongView
        song={song}
        version={version}
        mode={viewMode}
        displayKey={keys.includes(displayKey) ? displayKey : undefined}
        capo={capo === '' ? undefined : Number(capo)}
        showChords={showChords}
      />
    ) : null

  if (mode === 'stage' && song && version) {
    return (
      <div className="fixed inset-0">
        {view('stage')}
        <button
          type="button"
          className="absolute right-3 top-2 min-h-11 rounded border border-white/40 bg-black px-3 text-white"
          onClick={() => setMode('rehearsal')}
        >
          Вийти
        </button>
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6 p-4 print:max-w-none print:p-0">
      <div className="space-y-3 text-sm print:hidden">
        <h1 className="text-xl font-bold">Показ пісні: перевірка режимів</h1>
        <p role="status">{status.value === 'offline' ? 'Без мережі' : 'У мережі'}</p>
        <div className="flex flex-wrap items-end gap-3">
          <label>
            Пісня
            <select className={box} value={songId} onChange={(e) => setSongId(e.target.value)}>
              <option value="">— оберіть —</option>
              {songs.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.title}
                </option>
              ))}
            </select>
          </label>
          {own.length > 1 ? (
            <label>
              Версія
              <select
                className={box}
                value={version?.id}
                onChange={(e) => setVersionId(e.target.value)}
              >
                {own.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.label ?? `${item.language}, ${item.kind}`}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
          <label>
            Режим
            <select
              className={box}
              value={mode}
              onChange={(e) => setMode(e.target.value as SongViewProps['mode'])}
            >
              {Object.entries(modes).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <label>
            Тональність показу
            <select
              className={box}
              value={displayKey}
              onChange={(e) => setDisplayKey(e.target.value)}
            >
              <option value="">як у версії</option>
              {keys.map((key) => (
                <option key={key}>{key}</option>
              ))}
            </select>
          </label>
          <label>
            Каподастр
            <select className={box} value={capo} onChange={(e) => setCapo(e.target.value)}>
              <option value="">як у версії</option>
              {Array.from({ length: 10 }, (_, fret) => (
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
              onChange={(e) => setShowChords(e.target.checked)}
            />
            Акорди
          </label>
          {mode === 'print' ? (
            <button type="button" className={button} onClick={() => window.print()}>
              Друкувати
            </button>
          ) : null}
        </div>
        <Link className="underline" href="/dev/song-core">
          Створити або виправити пісню
        </Link>
      </div>
      {view(mode)}
    </div>
  )
}
