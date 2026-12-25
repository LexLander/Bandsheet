'use client'

import { useEffect, useState } from 'react'
import { fetchSharedSetlist } from '@/lib/song-core/share'
import type { SharedSetlist } from '@/lib/song-core/stage'
import { createClient } from '@/lib/supabase/client'

const DEBOUNCE_MS = 200
/** Запасний шлях, якщо канал Realtime недоступний; заодно помічає кінець строку дії. */
const POLL_MS = 30_000

/** Сетлист за посиланням. Без мережі на екрані лишається останній отриманий. */
export function useSharedSetlist(token: string) {
  const [supabase] = useState(createClient)
  const [data, setData] = useState<SharedSetlist | null>()
  const [stale, setStale] = useState(false)
  const channelName = data?.channel

  useEffect(() => {
    let active = true
    let latest = 0
    let timer: ReturnType<typeof setTimeout> | undefined
    const load = async () => {
      const request = (latest += 1)
      try {
        const next = await fetchSharedSetlist(supabase, token)
        // Відповідь на старіший запит не має замінити новішу.
        if (!active || request !== latest) return
        setData((shown) => (JSON.stringify(shown) === JSON.stringify(next) ? shown : next))
        setStale(false)
      } catch {
        if (active && request === latest) setStale(true)
      }
    }
    const soon = () => {
      clearTimeout(timer)
      timer = setTimeout(() => void load(), DEBOUNCE_MS)
    }
    const onVisible = () => {
      if (document.visibilityState === 'visible') soon()
    }
    const onOffline = () => setStale(true)

    soon()
    const poll = setInterval(soon, POLL_MS)
    window.addEventListener('online', soon)
    window.addEventListener('offline', onOffline)
    document.addEventListener('visibilitychange', onVisible)
    const channel = channelName
      ? supabase
          .channel(channelName)
          .on('broadcast', { event: 'changed' }, soon)
          // Після (пере)підключення забираємо те, що змінилося, поки каналу не було.
          .subscribe((status) => {
            if (status === 'SUBSCRIBED') soon()
          })
      : null
    return () => {
      active = false
      clearTimeout(timer)
      clearInterval(poll)
      window.removeEventListener('online', soon)
      window.removeEventListener('offline', onOffline)
      document.removeEventListener('visibilitychange', onVisible)
      if (channel) void supabase.removeChannel(channel)
    }
  }, [supabase, token, channelName])

  return { data, stale }
}
