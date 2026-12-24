'use client'

import { useEffect, useState } from 'react'
import { useLanguage } from '@/components/i18n/LanguageProvider'
import SongMediaForm, { type MediaValues } from '@/components/song/SongMediaForm'
import { button, useVersionName } from '@/components/song/SongVersionPanel'
import {
  extensionOf,
  MEDIA_KINDS,
  mediaMismatch,
  URL_LIFETIME_S,
  webUrl,
  type MediaStorage,
} from '@/lib/song-core/media'
import type { MediaItem, Song, SongVersion } from '@/lib/song-core/model'
import type { SongCoreRepository } from '@/lib/song-core/store/repository'

export type SongMediaProps = {
  repository: Pick<SongCoreRepository, 'create' | 'update' | 'remove'>
  storage: MediaStorage
  sync: () => Promise<void>
  online: boolean
  items: MediaItem[]
}

type Props = SongMediaProps & {
  song: Song
  versions: SongVersion[]
  /** З нею звіряються тональність і темп файлів. */
  version?: SongVersion
  canWrite: boolean
}

const megabytes = (bytes: number) => (bytes / 1024 / 1024).toFixed(1)

/** Тимчасові адреси завантажених файлів; оновлюються, поки не минув їхній строк. */
function useFileUrls(storage: MediaStorage, items: MediaItem[], online: boolean) {
  const [urls, setUrls] = useState<Record<string, string>>({})
  const keys = items
    .flatMap(({ source }) => (source.type === 'upload' ? [source.storageKey] : []))
    .sort()
    .join('\n')
  useEffect(() => {
    if (!online || !keys) return
    let active = true
    const load = () =>
      storage.urls(keys.split('\n')).then(
        (next) => active && setUrls(next),
        (error) => console.error(error)
      )
    void load()
    const timer = setInterval(load, (URL_LIFETIME_S * 1000 * 3) / 4)
    return () => {
      active = false
      clearInterval(timer)
    }
  }, [storage, keys, online])
  return urls
}

function MediaSourceView({
  item,
  url,
  online,
}: {
  item: MediaItem
  url?: string
  online: boolean
}) {
  const text = useLanguage().t.songMedia
  if (item.source.type === 'link') {
    const href = webUrl(item.source.url)
    return href ? (
      <a className="underline break-all" href={href} target="_blank" rel="noopener noreferrer">
        {text.open}: {new URL(href).hostname}
      </a>
    ) : (
      <code className="break-all">{item.source.url}</code>
    )
  }
  const extension = extensionOf(item.source.storageKey)
  const size = `${extension.toUpperCase()}, ${megabytes(item.source.sizeBytes)} ${text.megabytes}`
  if (!online) {
    return (
      <p>
        {size} · {text.needsNetwork}
      </p>
    )
  }
  if (!url) return <p>{size}</p>
  if (['mp3', 'm4a', 'wav'].includes(extension)) {
    return <audio className="w-full" controls preload="none" src={url} aria-label={item.title} />
  }
  if (extension === 'mp4') {
    return <video className="w-full" controls preload="none" src={url} aria-label={item.title} />
  }
  return (
    <a className="underline" href={url} target="_blank" rel="noopener noreferrer">
      {text.open} ({size})
    </a>
  )
}

/** Медіа пісні: референси, аудіо, ноти, мультитреки. */
export default function SongMedia({
  repository,
  storage,
  sync,
  online,
  items,
  song,
  versions,
  version,
  canWrite,
}: Props) {
  const text = useLanguage().t.songMedia
  const nameOf = useVersionName()
  const urls = useFileUrls(storage, items, online)
  // Запис, яким він був, коли його почали правити.
  const [editing, setEditing] = useState<MediaItem | null>(null)

  async function add({ file, link, ...values }: MediaValues) {
    if (!file) {
      await repository.create('media_item', {
        ...values,
        song_id: song.id,
        source: { type: 'link', url: link },
      })
      return
    }
    // Сервер дозволяє файл лише для пісні, про яку він уже знає.
    if (song.rev === 0) await sync()
    const uploaded = await storage.upload(song.id, file)
    await repository.create('media_item', {
      ...values,
      song_id: song.id,
      source: { type: 'upload', ...uploaded },
    })
  }

  async function change(before: MediaItem, values: MediaValues) {
    const { title, version_id, key, tempo_bpm, stems, link } = values
    const source =
      before.source.type === 'link' ? { type: 'link' as const, url: link } : before.source
    await repository.update(
      'media_item',
      before.id,
      { title, version_id, key, tempo_bpm, stems, source },
      {
        title: before.title,
        version_id: before.version_id,
        key: before.key,
        tempo_bpm: before.tempo_bpm,
        stems: before.stems,
        source: before.source,
      }
    )
    setEditing(null)
  }

  async function remove(item: MediaItem) {
    if (!window.confirm(text.removeConfirm.replace('{title}', item.title))) return
    await repository.remove('media_item', item.id)
    if (item.source.type !== 'upload' || !online) return
    // Файл можна прибрати лише після того, як сервер видалив запис. Якщо не вдасться,
    // він залишиться у сховищі, але ніхто, крім редакторів пісні, його не відкриє.
    await sync()
    await storage.remove(item.source.storageKey).catch((error) => console.error(error))
  }

  const sorted = MEDIA_KINDS.flatMap((kind) => items.filter((item) => item.kind === kind))

  return (
    <section aria-label={text.title} className="space-y-4 text-sm">
      {sorted.length === 0 ? <p>{text.empty}</p> : null}
      <ul className="space-y-3">
        {sorted.map((item) => {
          const own = versions.find((candidate) => candidate.id === item.version_id)
          const mismatch = mediaMismatch(song, own ?? version, item)
          const facts = [
            text[item.kind],
            own && nameOf(own),
            item.key,
            item.tempo_bpm && `${item.tempo_bpm} BPM`,
          ].filter(Boolean)
          return (
            <li
              key={item.id}
              className="space-y-2 rounded border border-black/15 p-3 dark:border-white/15"
            >
              {editing?.id === item.id ? (
                <SongMediaForm
                  item={editing}
                  versions={versions}
                  canUpload={false}
                  submitLabel={canWrite ? text.save : text.suggest}
                  onSubmit={(values) => change(editing, values)}
                  onCancel={() => setEditing(null)}
                />
              ) : (
                <>
                  <p>
                    <strong>{item.title}</strong> · {facts.join(' · ')}
                  </p>
                  {mismatch.key ? (
                    <p className="text-red-600">
                      {text.otherKey.replace('{file}', item.key!).replace('{song}', mismatch.key)}
                    </p>
                  ) : null}
                  {mismatch.tempo ? (
                    <p className="text-red-600">
                      {text.otherTempo
                        .replace('{file}', String(item.tempo_bpm))
                        .replace('{song}', String(mismatch.tempo))}
                    </p>
                  ) : null}
                  {item.stems?.length ? (
                    <p>
                      {text.stems}: {item.stems.join(', ')}
                    </p>
                  ) : null}
                  <MediaSourceView
                    item={item}
                    online={online}
                    url={item.source.type === 'upload' ? urls[item.source.storageKey] : undefined}
                  />
                  <div className="flex gap-2">
                    <button type="button" className={button} onClick={() => setEditing(item)}>
                      {text.edit}
                    </button>
                    {canWrite ? (
                      <button type="button" className={button} onClick={() => void remove(item)}>
                        {text.remove}
                      </button>
                    ) : null}
                  </div>
                </>
              )}
            </li>
          )
        })}
      </ul>
      <h3 className="font-semibold">{text.add}</h3>
      <SongMediaForm
        versions={versions}
        canUpload={canWrite}
        online={online}
        submitLabel={canWrite ? text.add : text.suggest}
        onSubmit={add}
      />
    </section>
  )
}
