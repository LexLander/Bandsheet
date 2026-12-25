/**
 * Робить сторінку доступною без мережі після першого відкриття (public/sw.js).
 * Діє лише на шлях path, решту сайту не зачіпає. У розробці вимкнено: файли там без версій.
 */
export async function keepPageOffline(path: string) {
  if (process.env.NODE_ENV !== 'production' || !('serviceWorker' in navigator)) return
  try {
    const registration = await navigator.serviceWorker.register('/sw.js', { scope: path })
    const worker = registration.installing ?? registration.waiting ?? registration.active
    const assets = performance
      .getEntriesByType('resource')
      .map((entry) => new URL(entry.name))
      .filter((url) => url.origin === location.origin && url.pathname.startsWith('/_next/static/'))
      .map((url) => url.href)
    worker?.postMessage({ type: 'keep', page: path, assets: [...new Set(assets)] })
  } catch (error) {
    console.error(error)
  }
}
