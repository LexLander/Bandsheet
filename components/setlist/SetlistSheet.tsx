'use client'

import { useLanguage } from '@/components/i18n/LanguageProvider'
import { useDate } from '@/components/setlist/SetlistItemCard'
import SongView from '@/components/song/SongView'
import type { MediaItem, Setlist } from '@/lib/song-core/model'
import { itemsOf, resolveItem, type SetlistLibrary } from '@/lib/song-core/setlists'

/** Увесь сетлист одним аркушем: для репетиції або друку. */
export default function SetlistSheet({
  setlist,
  library,
  media,
  mode,
}: {
  setlist: Setlist
  library: SetlistLibrary
  media: MediaItem[]
  mode: 'rehearsal' | 'print'
}) {
  const text = useLanguage().t.setlistEditor
  const formatDate = useDate()
  return (
    <article className="space-y-8">
      <header>
        <h2 className="text-xl font-bold">{setlist.title}</h2>
        {setlist.starts_at ? <p>{formatDate(setlist.starts_at, true)}</p> : null}
      </header>
      {itemsOf(library.items, setlist.id).map((item, index) => {
        const version = library.versions.find((candidate) => candidate.id === item.version_id)
        const song = library.songs.find((candidate) => candidate.id === version?.song_id)
        if (!song || !version) {
          return (
            <p key={item.id}>
              {index + 1}. {text.songMissing}
            </p>
          )
        }
        const { key, tempo, arrangement } = resolveItem(item, song, version)
        const files = media.filter((file) => item.media_ids.includes(file.id))
        return (
          <section
            key={item.id}
            className={mode === 'print' && index > 0 ? 'print:break-before-page' : undefined}
          >
            <p>
              {index + 1}
              {item.note ? ` · ${item.note}` : ''}
              {item.segue ? ` · ${text.segue}` : ''}
            </p>
            {files.length > 0 ? (
              <p>
                {text.media}: {files.map((file) => file.title).join(', ')}
              </p>
            ) : null}
            <SongView
              song={{ ...song, tempo_bpm: tempo }}
              version={version}
              mode={mode}
              displayKey={key ?? undefined}
              arrangement={arrangement}
            />
          </section>
        )
      })}
    </article>
  )
}
