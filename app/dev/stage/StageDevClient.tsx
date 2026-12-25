'use client'

import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { useLanguage } from '@/components/i18n/LanguageProvider'
import { useDate } from '@/components/setlist/SetlistItemCard'
import StageSetlist from '@/components/setlist/StageSetlist'
import { useLive, useSongCore } from '@/hooks/useSongCore'
import { keepPageOffline } from '@/lib/offlinePage'
import { splitByTime, type SetlistLibrary } from '@/lib/song-core/setlists'
import { stageSongs } from '@/lib/song-core/stage'
import type { SongCore } from '@/lib/song-core/sync/client'

const alive = <T extends { deleted_at: string | null }>(rows: T[]) =>
  rows.filter((row) => !row.deleted_at)
const readLibrary = async ({ repository, db }: SongCore): Promise<SetlistLibrary> => ({
  setlists: alive(await db.setlists.toArray()),
  items: alive(await db.setlist_items.toArray()),
  songs: await repository.listSongs(),
  versions: alive(await db.song_versions.toArray()),
})

export default function StageDevClient() {
  const text = useLanguage().t.stage
  const formatDate = useDate()
  const { core, userId, status } = useSongCore()
  const library = useLive<SetlistLibrary | null>(core, readLibrary, null)
  const chosen = useSearchParams().get('setlist')
  const [now] = useState(() => new Date())
  const setlist = library?.setlists.find((item) => item.id === chosen)
  const songs = useMemo(
    () => (library && setlist ? stageSongs(library, setlist.id) : []),
    [library, setlist]
  )
  useEffect(() => {
    void keepPageOffline('/dev/stage')
  }, [])

  if (userId === null) return <p className="p-6">Спершу увійдіть у застосунок.</p>
  if (!library) return <p className="p-6">{text.loading}</p>

  if (!setlist) {
    return (
      <div className="mx-auto max-w-2xl space-y-4 p-4">
        <h1 className="text-xl font-bold">Сцена</h1>
        {splitByTime(library.setlists, now).upcoming.map((item) => (
          <a
            key={item.id}
            className="block rounded border px-3 py-3"
            href={`/dev/stage?setlist=${item.id}`}
          >
            {item.title}
            {item.starts_at ? ` · ${formatDate(item.starts_at)}` : ''}
          </a>
        ))}
      </div>
    )
  }

  return (
    <StageSetlist title={setlist.title} songs={songs}>
      <a
        className="flex min-h-11 min-w-11 items-center justify-center rounded border border-white/40"
        href={`/dev/setlists`}
        aria-label={text.exit}
      >
        ×
      </a>
      {status.value === 'offline' ? <span role="status">{text.offline}</span> : null}
    </StageSetlist>
  )
}
