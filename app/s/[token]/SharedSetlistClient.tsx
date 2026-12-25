'use client'

import { useMemo } from 'react'
import { useLanguage } from '@/components/i18n/LanguageProvider'
import StageSetlist from '@/components/setlist/StageSetlist'
import { useSharedSetlist } from '@/hooks/useSharedSetlist'
import { stageSongs } from '@/lib/song-core/stage'

export default function SharedSetlistClient({ token }: { token: string }) {
  const text = useLanguage().t.stage
  const { data, stale } = useSharedSetlist(token)
  const songs = useMemo(() => (data ? stageSongs(data, data.setlist.id) : []), [data])

  if (!data) {
    return (
      // Сервер не знає мови гостя, тому перший текст може відрізнятися.
      <p role="status" className="p-6" suppressHydrationWarning>
        {data === null ? text.linkGone : stale ? text.linkFailed : text.loading}
      </p>
    )
  }
  return (
    <StageSetlist title={data.setlist.title} songs={songs}>
      {stale ? <span role="status">{text.offline}</span> : null}
    </StageSetlist>
  )
}
