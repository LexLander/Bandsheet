import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/supabase/server', () => ({ createClient: vi.fn(), getAuthUser: vi.fn() }))
vi.mock('@/lib/access', () => ({ hasFeature: vi.fn() }))

import { POST } from '@/app/api/song-import/route'
import { hasFeature } from '@/lib/access'
import { getAuthUser } from '@/lib/supabase/server'

const post = async (body: unknown) => {
  const response = await POST(
    new Request('http://localhost/api/song-import', { method: 'POST', body: JSON.stringify(body) })
  )
  return [response.status, await response.json()]
}
const url = 'https://holychords.pro/1'

describe('POST /api/song-import', () => {
  const request = vi.fn()
  beforeEach(() => {
    vi.stubGlobal('fetch', request)
    vi.mocked(getAuthUser).mockResolvedValue({ id: 'u' } as never)
    vi.mocked(hasFeature).mockResolvedValue(true)
  })
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.resetAllMocks()
  })

  it('needs a sign-in and a plan with import by link', async () => {
    vi.mocked(getAuthUser).mockResolvedValueOnce(null)
    expect(await post({ url })).toEqual([401, { error: 'unauthorized' }])
    vi.mocked(hasFeature).mockResolvedValueOnce(false)
    expect(await post({ url })).toEqual([403, { error: 'plan' }])
    expect(hasFeature).toHaveBeenCalledWith('u', 'import_url')
    expect(request).not.toHaveBeenCalled()
  })

  it('never opens other addresses', async () => {
    for (const body of [{ url: 'http://127.0.0.1/' }, { url: 5 }, null]) {
      expect(await post(body)).toEqual([400, { error: 'unsupported_site' }])
    }
    expect(request).not.toHaveBeenCalled()
  })

  it('returns the song text or explains the failure', async () => {
    const headers = { 'content-type': 'text/html' }
    request.mockResolvedValueOnce(
      new Response('<h1>Ранок</h1><pre>Am\nТихий ранок</pre>', { headers })
    )
    expect(await post({ url })).toEqual([
      200,
      { title: 'Ранок', authors: [], text: 'Am\nТихий ранок' },
    ])
    request.mockResolvedValueOnce(new Response('<p>Новини</p>', { headers }))
    expect(await post({ url })).toEqual([422, { error: 'no_song' }])
    request.mockResolvedValueOnce(new Response('', { status: 404 }))
    expect(await post({ url })).toEqual([502, { error: 'not_found' }])
  })
})
