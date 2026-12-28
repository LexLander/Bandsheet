'use client'

import { useLanguage } from '@/components/i18n/LanguageProvider'
import { button } from '@/components/song/SongVersionPanel'
import { useLive } from '@/hooks/useSongCore'
import type { SongCore, SyncStatus } from '@/lib/song-core/sync/client'

const read = async ({ db }: SongCore) => ({
  waiting: await db.outbox.count(),
  // Відмову в публікації показує шапка самої пісні.
  rejected: await db.rejected.filter((entry) => !entry.issues).toArray(),
})
const empty: Awaited<ReturnType<typeof read>> = { waiting: 0, rejected: [] }

/** Стан синхронізації та правки, які сервер не прийняв. */
export default function SyncState({
  core,
  status,
}: {
  core: SongCore
  status: { value: SyncStatus; error?: string }
}) {
  const text = useLanguage().t.songCore
  const { waiting, rejected } = useLive(core, read, empty)
  return (
    <div className="space-y-2">
      <p role="status" className="text-xs text-foreground/60">
        {text[status.value]}
        {waiting > 0 ? ` · ${text.waiting}: ${waiting}` : ''}
        {status.error ? ` · ${status.error}` : ''}
      </p>
      {rejected.map((item) => (
        <p key={item.op_id} role="alert" className="text-sm text-red-600">
          {text.rejected} ({Object.keys(item.fields).join(', ')}): {item.error}{' '}
          <button
            type="button"
            className={button}
            onClick={() => core.db.rejected.delete(item.op_id)}
          >
            {text.hide}
          </button>
        </p>
      ))}
    </div>
  )
}
