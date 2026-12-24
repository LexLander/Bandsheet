'use client'

import { useState } from 'react'
import { useLanguage } from '@/components/i18n/LanguageProvider'
import type { PendingProposal } from '@/lib/song-core/store/repository'

type Props = {
  proposals: PendingProposal[]
  /** Лідер групи або власник пісні; остаточно права перевіряє сервер. */
  canReview: boolean
  online: boolean
  /** Зрозуміла назва замість id; undefined — показати значення як є. */
  describe?: (field: string, value: unknown) => string | undefined
  onResolve: (proposalId: string, accept: boolean) => Promise<void>
}

const show = (value: unknown) =>
  value === null || value === undefined || value === ''
    ? '—'
    : typeof value === 'string'
      ? value
      : JSON.stringify(value)

export default function SongProposals({
  proposals,
  canReview,
  online,
  describe,
  onResolve,
}: Props) {
  const { t } = useLanguage()
  const text = t.songProposals
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function resolve(id: string, accept: boolean) {
    setBusy(true)
    setError(null)
    try {
      await onResolve(id, accept)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause))
    } finally {
      setBusy(false)
    }
  }

  return (
    <section aria-label={text.title} className="space-y-3">
      <h2 className="font-semibold">
        {text.title} ({proposals.length})
      </h2>
      {proposals.length === 0 ? <p className="text-sm">{text.empty}</p> : null}
      {canReview && !online && proposals.length > 0 ? (
        <p className="text-sm">{text.needsNetwork}</p>
      ) : null}
      {error ? (
        <p role="alert" className="text-sm text-red-600">
          {error}
        </p>
      ) : null}
      <ul className="space-y-3">
        {proposals.map((proposal) => (
          <li
            key={proposal.id}
            className="rounded border border-black/15 dark:border-white/15 p-3 space-y-2 text-sm"
          >
            <p>
              {proposal.reason === 'member_edit' ? text.memberEdit : text.offlineConflict}
              {proposal.base_rev === 0 ? ` · ${text.newRecord}` : ''}
            </p>
            <dl className="space-y-2">
              {Object.entries(proposal.patch).map(([field, change]) => (
                <div key={field}>
                  <dt className="font-mono text-xs">{field}</dt>
                  <dd className="whitespace-pre-wrap break-words">
                    {text.before}: {describe?.(field, change.base) ?? show(change.base)}
                  </dd>
                  <dd className="whitespace-pre-wrap break-words">
                    {text.after}: {describe?.(field, change.value) ?? show(change.value)}
                  </dd>
                </div>
              ))}
            </dl>
            {canReview ? (
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={busy || !online}
                  onClick={() => resolve(proposal.id, true)}
                  className="px-3 py-1.5 rounded border disabled:opacity-60"
                >
                  {text.accept}
                </button>
                <button
                  type="button"
                  disabled={busy || !online}
                  onClick={() => resolve(proposal.id, false)}
                  className="px-3 py-1.5 rounded border disabled:opacity-60"
                >
                  {text.reject}
                </button>
              </div>
            ) : (
              <p>{text.waiting}</p>
            )}
          </li>
        ))}
      </ul>
    </section>
  )
}
