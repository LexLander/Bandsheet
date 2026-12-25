// Збирає ядро для браузера: Supabase як транспорт, запуск при старті, поверненні мережі,
// після локального запису та на події Realtime.

import type { SupabaseClient } from '@supabase/supabase-js'
import { mediaStorage } from '../media'
import { setlistLinks } from '../share'
import { SongCoreDb } from '../store/db'
import { SongCoreRepository } from '../store/repository'
import { SyncEngine, type PullPage, type SyncTransport } from './engine'
import type { PushResult } from './operations'

const REALTIME_TABLES = [
  'songs',
  'song_versions',
  'media_items',
  'core_setlists',
  'core_setlist_items',
  'edit_proposals',
]
const REALTIME_DEBOUNCE_MS = 200
const RETRY_MS = 15_000

export type SyncStatus = 'syncing' | 'synced' | 'offline' | 'error'

export function supabaseTransport(supabase: SupabaseClient): SyncTransport {
  const call = async <T>(name: string, args: Record<string, unknown>): Promise<T> => {
    const { data, error } = await supabase.rpc(name, args)
    if (error) throw new Error(`${name}: ${error.message}`)
    return data as T
  }
  return {
    push: (ops) => call<PushResult[]>('sync_push', { ops }),
    pull: (since_seq) => call<PullPage>('sync_pull', { since_seq }),
  }
}

export function startSongCore(
  supabase: SupabaseClient,
  userId: string,
  onStatus: (status: SyncStatus, error?: string) => void = () => {}
) {
  const db = new SongCoreDb(userId)
  const engine = new SyncEngine(db, supabaseTransport(supabase))
  let stopped = false
  let timer: ReturnType<typeof setTimeout> | undefined

  const schedule = (delay: number) => {
    clearTimeout(timer)
    if (!stopped) timer = setTimeout(() => void sync(), delay)
  }

  const sync = async () => {
    clearTimeout(timer)
    if (stopped) return
    if (!navigator.onLine) return onStatus('offline')
    onStatus('syncing')
    try {
      await engine.sync()
      if (!stopped) onStatus('synced')
    } catch (error) {
      if (stopped) return
      onStatus(
        navigator.onLine ? 'error' : 'offline',
        error instanceof Error ? error.message : String(error)
      )
      schedule(RETRY_MS)
    }
  }

  const onOnline = () => void sync()
  const onOffline = () => onStatus('offline')
  window.addEventListener('online', onOnline)
  window.addEventListener('offline', onOffline)

  // Фільтр не потрібен: Realtime застосовує RLS і надсилає лише видимі користувачеві рядки.
  // Унікальна назва: канал із тією самою назвою ще може закриватися після попереднього stop().
  const channel = supabase.channel(`song-core-${crypto.randomUUID()}`)
  for (const table of REALTIME_TABLES) {
    channel.on('postgres_changes', { event: '*', schema: 'public', table }, () =>
      schedule(REALTIME_DEBOUNCE_MS)
    )
  }
  // Після (пере)підключення забираємо те, що змінилося, поки каналу не було.
  channel.subscribe((status) => {
    if (status === 'SUBSCRIBED') schedule(REALTIME_DEBOUNCE_MS)
  })

  void sync()

  return {
    db,
    repository: new SongCoreRepository(db, userId, () => void sync()),
    media: mediaStorage(supabase),
    links: setlistLinks(supabase),
    sync,
    /** Потребує мережі: рішення приймає сервер. */
    async resolveProposal(proposalId: string, accept: boolean) {
      const { error } = await supabase.rpc('resolve_proposal', { proposal_id: proposalId, accept })
      if (error) throw new Error(error.message)
      await sync()
    },
    stop() {
      stopped = true
      clearTimeout(timer)
      window.removeEventListener('online', onOnline)
      window.removeEventListener('offline', onOffline)
      void supabase.removeChannel(channel)
      db.close()
    },
  }
}

export type SongCore = ReturnType<typeof startSongCore>
