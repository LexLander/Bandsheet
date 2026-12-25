import { combineChunks, stringFromBase64URL } from '@supabase/ssr'

const PREFIX = 'base64-'

/**
 * Користувач зі збереженого входу. Потрібен без мережі: getSession не повертає сесію, коли її
 * строк минув, а оновити її ніяк, і пісні на пристрої були б недоступні через годину.
 * Доступу до сервера це не дає.
 */
export async function storedUserId(supabaseUrl: string, cookies: string): Promise<string | null> {
  const key = `sb-${new URL(supabaseUrl).hostname.split('.')[0]}-auth-token`
  const values = new Map(
    cookies.split('; ').map((part) => {
      const at = part.indexOf('=')
      return [part.slice(0, at), part.slice(at + 1)] as const
    })
  )
  try {
    const value = await combineChunks(key, (name) => {
      const raw = values.get(name)
      return raw === undefined ? null : decodeURIComponent(raw)
    })
    if (!value) return null
    const json = value.startsWith(PREFIX) ? stringFromBase64URL(value.slice(PREFIX.length)) : value
    return (JSON.parse(json) as { user?: { id?: string } }).user?.id ?? null
  } catch {
    return null
  }
}
