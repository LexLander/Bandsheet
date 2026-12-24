'use client'

import { useLanguage } from '@/components/i18n/LanguageProvider'
import { button } from '@/components/song/SongVersionPanel'
import { validateArrangement, type StoredSection } from '@/lib/song-core/chordpro'

/** Порядок виконання з міток секцій: V1 C V2 C B C. */
export default function ArrangementEditor({
  title,
  sections,
  value,
  inherited,
  resetLabel,
  onChange,
}: {
  title: string
  sections: StoredSection[]
  /** null = свого порядку немає, показується inherited. */
  value: string[] | null
  inherited: string[]
  resetLabel: string
  onChange: (value: string[] | null) => void
}) {
  const text = useLanguage().t.arrangement
  const labels = [...new Set(sections.map((section) => section.label))]
  const order = value ?? inherited
  const missing = validateArrangement(sections, order)
  const nameOf = (label: string) =>
    sections.find((section) => section.label === label)?.name.replace(/\s*:$/, '') || label

  const move = (index: number, by: number) => {
    const next = [...order]
    next.splice(index + by, 0, ...next.splice(index, 1))
    onChange(next)
  }
  // Порожній порядок показав би пісню як у тексті, тож це те саме, що свого порядку немає.
  const remove = (index: number) => {
    const next = order.filter((_, i) => i !== index)
    onChange(next.length > 0 ? next : null)
  }
  const small = `${button} !px-2`

  return (
    <fieldset className="space-y-2 text-sm">
      <legend>{title}</legend>
      <ol className="flex flex-wrap gap-2">
        {order.map((label, index) => (
          <li
            key={index}
            className={`flex items-center rounded border ${
              missing.includes(label) ? 'border-red-600' : 'border-black/20 dark:border-white/20'
            }`}
          >
            <button
              type="button"
              className="px-2 py-1 disabled:opacity-30"
              aria-label={`${text.earlier}: ${label}, ${index + 1}`}
              disabled={index === 0}
              onClick={() => move(index, -1)}
            >
              ‹
            </button>
            <span title={nameOf(label)} className="font-semibold">
              {label}
            </span>
            <button
              type="button"
              className="px-2 py-1 disabled:opacity-30"
              aria-label={`${text.later}: ${label}, ${index + 1}`}
              disabled={index === order.length - 1}
              onClick={() => move(index, 1)}
            >
              ›
            </button>
            <button
              type="button"
              className="px-2 py-1"
              aria-label={`${text.remove}: ${label}, ${index + 1}`}
              onClick={() => remove(index)}
            >
              ×
            </button>
          </li>
        ))}
      </ol>
      <div className="flex flex-wrap items-center gap-2">
        {labels.map((label) => (
          <button
            key={label}
            type="button"
            className={small}
            aria-label={`${text.add}: ${nameOf(label)}`}
            onClick={() => onChange([...order, label])}
          >
            + {label}
          </button>
        ))}
        {value ? (
          <button type="button" className={small} onClick={() => onChange(null)}>
            {resetLabel}
          </button>
        ) : null}
      </div>
      {missing.length > 0 ? (
        <p className="text-red-600">
          {text.missing}: {missing.join(', ')}
        </p>
      ) : null}
    </fieldset>
  )
}
