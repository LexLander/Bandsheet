'use client'

import Link from 'next/link'
import SongImport from '@/components/song/SongImport'
import { useLive, useSongCore } from '@/hooks/useSongCore'
import type { SongCore } from '@/lib/song-core/sync/client'
import type { Song, SongVersion } from '@/lib/song-core/model'

const readLibrary = async ({ repository, db }: SongCore) => ({
  songs: await repository.listSongs(),
  versions: (await db.song_versions
    .filter((version) => !version.deleted_at)
    .sortBy('created_at')) as SongVersion[],
})
const empty = { songs: [] as Song[], versions: [] as SongVersion[] }

export default function SongImportDevClient() {
  const { core, userId, groups } = useSongCore()
  const { songs, versions } = useLive(core, readLibrary, empty)

  if (userId === null) return <p className="p-6">Спершу увійдіть у застосунок.</p>
  if (!core || !userId) return <p className="p-6">Завантаження…</p>
  return (
    <div className="mx-auto max-w-4xl space-y-4 p-4">
      <h1 className="text-xl font-bold">Імпорт пісень</h1>
      <SongImport
        repository={core.repository}
        userId={userId}
        songs={songs}
        versions={versions}
        groups={groups}
      />
      <Link className="text-sm underline" href="/dev/song-core">
        До списку пісень
      </Link>
    </div>
  )
}
