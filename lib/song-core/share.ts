// Посилання на перегляд сетлиста без входу (міграція 031).

import type { SupabaseClient } from '@supabase/supabase-js'
import type { SharedSetlist } from './stage'

/** Рядок таблиці core_setlist_links. */
export type SetlistLink = {
  id: string
  setlist_id: string
  token: string
  expires_at: string
}

export const LINK_DAYS = [1, 7, 30, 90] as const
const TOKEN = /^[0-9a-f]{64}$/

export const linkUrl = (origin: string, token: string) => `${origin}/s/${token}`

/** Керування посиланням; доступне лідеру й заступнику, потребує мережі. */
export function setlistLinks(supabase: SupabaseClient) {
  return {
    async get(setlistId: string): Promise<SetlistLink | null> {
      const { data, error } = await supabase
        .from('core_setlist_links')
        .select('id, setlist_id, token, expires_at')
        .eq('setlist_id', setlistId)
        .is('revoked_at', null)
        .maybeSingle()
      if (error) throw new Error(error.message)
      return data
    },
    async create(setlistId: string, days: number): Promise<SetlistLink> {
      const { data, error } = await supabase.rpc('setlist_link_create', {
        p_setlist_id: setlistId,
        p_days: days,
      })
      if (error) throw new Error(error.message)
      return data as SetlistLink
    },
    async revoke(setlistId: string): Promise<void> {
      const { error } = await supabase.rpc('setlist_link_revoke', { p_setlist_id: setlistId })
      if (error) throw new Error(error.message)
    },
  }
}
export type SetlistLinks = ReturnType<typeof setlistLinks>

/** null — посилання не існує, відкликане або прострочене; помилка мережі — виняток. */
export async function fetchSharedSetlist(
  supabase: SupabaseClient,
  token: string
): Promise<SharedSetlist | null> {
  if (!TOKEN.test(token)) return null
  const { data, error } = await supabase.rpc('shared_setlist', { p_token: token })
  if (error) throw new Error(error.message)
  return data as SharedSetlist | null
}
