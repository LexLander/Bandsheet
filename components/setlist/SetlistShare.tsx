'use client'

import { useEffect, useState } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import { useLanguage } from '@/components/i18n/LanguageProvider'
import { useDate } from '@/components/setlist/SetlistItemCard'
import { box, button } from '@/components/song/SongVersionPanel'
import { LINK_DAYS, linkUrl, type SetlistLink, type SetlistLinks } from '@/lib/song-core/share'

type Props = { setlistId: string; links: SetlistLinks; online: boolean; now: Date }

/** QR-код і посилання для перегляду сетлиста без входу. Лише для лідера й заступника. */
export default function SetlistShare({ setlistId, links, online, now }: Props) {
  const text = useLanguage().t.setlistShare
  const formatDate = useDate()
  const [open, setOpen] = useState(false)
  const [link, setLink] = useState<SetlistLink | null>()
  const [days, setDays] = useState<number>(7)
  const [busy, setBusy] = useState(false)
  const [copied, setCopied] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!open || !online) return
    let active = true
    links.get(setlistId).then(
      (value) => {
        if (active) setLink(value)
      },
      (cause: Error) => {
        if (active) setError(cause.message)
      }
    )
    return () => {
      active = false
    }
  }, [open, online, links, setlistId])

  async function run(action: () => Promise<SetlistLink | null>) {
    setBusy(true)
    setError(null)
    setCopied(false)
    try {
      setLink(await action())
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause))
    } finally {
      setBusy(false)
    }
  }

  const expired = !!link && new Date(link.expires_at) <= now
  const url = link && !expired ? linkUrl(window.location.origin, link.token) : null

  return (
    <section aria-label={text.title} className="space-y-3 text-sm print:hidden">
      <button type="button" className={button} aria-expanded={open} onClick={() => setOpen(!open)}>
        {text.title}
      </button>
      {open ? (
        <div className="space-y-3 rounded border border-black/15 p-3 dark:border-white/15">
          <p>{text.hint}</p>
          {online ? null : <p role="status">{text.needsNetwork}</p>}
          {error ? (
            <p role="alert" className="text-red-600">
              {error}
            </p>
          ) : null}
          {expired ? <p>{text.expired}</p> : null}
          {url ? (
            <div className="space-y-2">
              {/* Білі поля потрібні, щоб код читався і в темній темі. */}
              <QRCodeSVG value={url} size={240} marginSize={4} title={text.title} />
              <p className="break-all">
                <a className="underline" href={url} target="_blank" rel="noreferrer">
                  {url}
                </a>
              </p>
              <p>
                {text.until} {formatDate(link!.expires_at, true)}
              </p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  className={button}
                  onClick={() =>
                    navigator.clipboard.writeText(url).then(
                      () => setCopied(true),
                      (cause: Error) => setError(cause.message)
                    )
                  }
                >
                  {copied ? text.copied : text.copy}
                </button>
                <button
                  type="button"
                  className={button}
                  disabled={busy || !online}
                  onClick={() => {
                    if (!window.confirm(text.confirmRevoke)) return
                    void run(async () => {
                      await links.revoke(setlistId)
                      return null
                    })
                  }}
                >
                  {text.revoke}
                </button>
              </div>
            </div>
          ) : null}
          <div className="flex items-end gap-2">
            <label>
              {text.days}
              <select
                className={box}
                value={days}
                onChange={(event) => setDays(Number(event.target.value))}
              >
                {LINK_DAYS.map((value) => (
                  <option key={value} value={value}>
                    {value}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              className={button}
              disabled={busy || !online || link === undefined}
              onClick={() => {
                if (url && !window.confirm(text.confirmReplace)) return
                void run(() => links.create(setlistId, days))
              }}
            >
              {url ? text.replace : text.create}
            </button>
          </div>
        </div>
      ) : null}
    </section>
  )
}
