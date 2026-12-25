import { NextResponse } from 'next/server'
import { hasFeature } from '@/lib/access'
import { fetchSongPage, PageLoadError } from '@/lib/song-core/import/fetchPage'
import { parseSongUrl } from '@/lib/song-core/import/songSites'
import { readWebSong } from '@/lib/song-core/import/webPage'
import { getAuthUser } from '@/lib/supabase/server'

const fail = (error: string, status: number) => NextResponse.json({ error }, { status })

/** Текст пісні зі сторінки сайту. Нічого не зберігає: чернетку перевіряє й зберігає людина. */
export async function POST(request: Request) {
  const user = await getAuthUser()
  if (!user) return fail('unauthorized', 401)
  if (!(await hasFeature(user.id, 'import_url'))) return fail('plan', 403)

  const body = (await request.json().catch(() => null)) as { url?: unknown } | null
  const url = typeof body?.url === 'string' ? parseSongUrl(body.url) : null
  if (!url) return fail('unsupported_site', 400)

  try {
    const song = readWebSong(await fetchSongPage(url))
    return song ? NextResponse.json(song) : fail('no_song', 422)
  } catch (error) {
    if (error instanceof PageLoadError) return fail(error.code, 502)
    throw error
  }
}
