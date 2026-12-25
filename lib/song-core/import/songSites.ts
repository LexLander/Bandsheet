/**
 * Сайти, з яких дозволено імпорт за посиланням. Сервер відкриває лише їх: довільна адреса
 * дала б змогу звертатися через нього до внутрішніх служб.
 */
export const SONG_SITES = ['holychords.pro', 'holychords.com'] as const

const hosts = new Set(SONG_SITES.flatMap((site) => [site, `www.${site}`]))

export const isSongSite = (url: URL) =>
  url.protocol === 'https:' &&
  !url.port &&
  !url.username &&
  !url.password &&
  hosts.has(url.hostname)

/** Адреса, введена людиною: «holychords.pro/123» теж підходить. null — сайт не підтримується. */
export function parseSongUrl(input: string): URL | null {
  const text = input.trim()
  try {
    const url = new URL(/^[a-z][a-z\d+.-]*:/i.test(text) ? text : `https://${text}`)
    if (url.protocol === 'http:') url.protocol = 'https:'
    url.hash = ''
    return isSongSite(url) ? url : null
  } catch {
    return null
  }
}
