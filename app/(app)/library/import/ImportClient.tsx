'use client'

import Link from 'next/link'
import { useLanguage } from '@/components/i18n/LanguageProvider'
import SongImport from '@/components/song/SongImport'
import SyncState from '@/components/song/SyncState'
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

export default function ImportClient() {
  const { songCore, songLibrary: text } = useLanguage().t
  const { core, userId, groups, status } = useSongCore()
  const { songs, versions } = useLive(core, readLibrary, empty)

  if (userId === null) return <p className="p-6">{songCore.signIn}</p>
  if (!core || !userId) return <p className="p-6">{songCore.loading}</p>
  return (
    <div className="mx-auto max-w-4xl space-y-4 px-4 pt-8 pb-6">
      <Link className="text-sm underline" href="/library">
        ← {text.back}
      </Link>
      <h1 className="text-2xl font-bold">{text.importSongs}</h1>
      <SyncState core={core} status={status} />
      <SongImport
        repository={core.repository}
        userId={userId}
        songs={songs}
        versions={versions}
        groups={groups}
      />
    </div>
  )
}
