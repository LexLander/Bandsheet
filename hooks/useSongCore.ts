'use client'

import { useEffect, useMemo, useState } from 'react'
import { isAuthRetryableFetchError } from '@supabase/supabase-js'
import { liveQuery } from 'dexie'
import { storedUserId } from '@/lib/song-core/offlineSession'
import { startSongCore, type SongCore, type SyncStatus } from '@/lib/song-core/sync/client'
import { createClient } from '@/lib/supabase/client'

export type Membership = {
  group_id: string
  role: string
  groups: { name: string; is_deleted?: boolean } | null
}

async function currentUserId(supabase: ReturnType<typeof createClient>): Promise<string | null> {
  if (navigator.onLine) {
    const { data, error } = await supabase.auth.getSession()
    if (data.session) return data.session.user.id
    // Інша помилка означає, що вхід справді недійсний.
    if (!isAuthRetryableFetchError(error)) return null
  }
  return storedUserId(process.env.NEXT_PUBLIC_SUPABASE_URL!, document.cookie)
}

/** Ядро пісень для поточного користувача. userId: undefined — ще невідомо, null — без входу. */
export function useSongCore() {
  const [supabase] = useState(createClient)
  const [core, setCore] = useState<SongCore | null>(null)
  const [userId, setUserId] = useState<string | null>()
  const [status, setStatus] = useState<{ value: SyncStatus; error?: string }>({ value: 'syncing' })
  const [groups, setGroups] = useState<Membership[]>([])

  useEffect(() => {
    let active = true
    let started: SongCore | null = null
    void (async () => {
      const id = await currentUserId(supabase)
      if (!active) return
      setUserId(id)
      if (!id) return
      started = startSongCore(supabase, id, (value, error) => setStatus({ value, error }))
      setCore(started)
      const { data: rows } = await supabase
        .from('group_members')
        .select('group_id, role, groups(name, is_deleted)')
        .eq('user_id', id)
      const all = (rows ?? []) as unknown as Membership[]
      if (active) setGroups(all.filter((row) => !row.groups?.is_deleted))
    })()
    return () => {
      active = false
      started?.stop()
    }
  }, [supabase])

  return { core, userId, status, groups }
}

/** Результат запиту до локальної копії, що оновлюється разом із нею. */
export function useLive<T>(
  core: SongCore | null,
  query: (core: SongCore) => Promise<T>,
  initial: T
): T {
  const [value, setValue] = useState(initial)
  useEffect(() => {
    if (!core) return
    const subscription = liveQuery(() => query(core)).subscribe({
      next: setValue,
      error: (error) => console.error(error),
    })
    return () => subscription.unsubscribe()
  }, [core, query])
  return value
}

/** Учасники групи для вибору ведучого. Без мережі лишається останній отриманий список. */
export function useGroupMembers(groupId: string, online: boolean) {
  const [supabase] = useState(createClient)
  const [loaded, setLoaded] = useState<{
    groupId: string
    members: { id: string; name: string }[]
  } | null>(null)
  useEffect(() => {
    if (!groupId || !online) return
    let active = true
    void supabase
      .from('group_members')
      .select('user_id, profiles(name)')
      .eq('group_id', groupId)
      .then(({ data, error }) => {
        if (error) return console.error(error)
        if (!active) return
        const rows = data as unknown as {
          user_id: string
          profiles: { name: string | null } | null
        }[]
        setLoaded({
          groupId,
          members: rows.map((row) => ({ id: row.user_id, name: row.profiles?.name || '—' })),
        })
      })
    return () => {
      active = false
    }
  }, [supabase, groupId, online])
  return useMemo(() => (loaded?.groupId === groupId ? loaded.members : []), [loaded, groupId])
}
