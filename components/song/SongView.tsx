'use client'

import { useEffect, useMemo, useRef, useState, type CSSProperties, type RefObject } from 'react'
import { useLanguage } from '@/components/i18n/LanguageProvider'
import SongLines from '@/components/song/SongLines'
import { prepareSongDisplay, type Section, type SongDisplay } from '@/lib/song-core/chordpro'
import { transposeKey } from '@/lib/song-core/chords'
import type { Song, SongVersion } from '@/lib/song-core/model'

/** Крок педалі: довга секція спершу прокручується, далі йде сусідня секція або пісня. */
export type SectionStep = (direction: 1 | -1) => void

/** Для stage усередині сетлиста: перехід між піснями. Екран займає висоту батьківського блоку. */
type InSetlist = {
  step: RefObject<SectionStep | null>
  onPreviousSong?: () => void
  onNextSong?: () => void
  /** Що далі після останньої секції; порожній рядок, якщо пісня остання. */
  nextSong: string
}

export type SongViewProps = {
  song: Song
  version: SongVersion
  mode: 'rehearsal' | 'stage' | 'print'
  /** Тональність показу; за замовчуванням тональність версії. */
  displayKey?: string
  /** Якщо задано, зсув тональності зберігає батьківський компонент у displayKey. */
  onDisplayKeyChange?: (key: string) => void
  /** Порядок секцій; за замовчуванням порядок версії. */
  arrangement?: string[]
  capo?: number
  /** Змінюється лише на цьому екрані. */
  fontScale?: number
  showChords?: boolean
  /** Для stage: поточна секція. Без неї екран сам пам'ятає, де він. */
  currentSection?: number
  onSectionChange?: (index: number) => void
  inSetlist?: InSetlist
}

type ModeProps = {
  song: Song
  display: SongDisplay
  fontScale: number
  showChords: boolean
}

const FONT_STEPS = [0.7, 0.85, 1, 1.15, 1.3, 1.5, 1.75, 2]
/** Довші пісні друкуються у дві колонки. */
const PRINT_COLUMN_LINES = 40

const textStyle = (chord: string, fontSize: string) =>
  ({ '--chord': chord, fontSize }) as CSSProperties

function useSectionName() {
  const text = useLanguage().t.songView
  return ({ name, type, label }: Section) => {
    if (name) return name.replace(/\s*:$/, '')
    if (type === 'other') return ''
    return [text[type], /\d+$/.exec(label)?.[0]].filter(Boolean).join(' ')
  }
}

/** Дані пісні одним рядком: тональність, каподастр з аплікатурою, темп, розмір. */
function SongFacts({ song, display }: { song: Song; display: SongDisplay }) {
  const text = useLanguage().t.songView
  const { concertKey, shapeKey, capo } = display
  const facts = [
    concertKey && [text.key, concertKey],
    capo > 0 && [text.capo, shapeKey ? `${capo} (${text.chordShapes} ${shapeKey})` : String(capo)],
    song.tempo_bpm && [text.tempo, String(song.tempo_bpm)],
    song.time_signature && [text.timeSignature, song.time_signature],
  ].filter((fact): fact is [string, string] => !!fact)
  return (
    <dl className="flex flex-wrap gap-x-4">
      {facts.map(([name, value]) => (
        <div key={name} className="flex gap-1">
          <dt>{name}:</dt>
          <dd className="font-semibold">{value}</dd>
        </div>
      ))}
    </dl>
  )
}

function SongSection({
  section,
  showChords,
  className = '',
}: {
  section: Section
  showChords: boolean
  className?: string
}) {
  const name = useSectionName()(section)
  return (
    <section className={className} aria-label={name || undefined}>
      {name ? <h3 className="font-semibold opacity-80 mb-[0.2em]">{name}</h3> : null}
      <SongLines lines={section.lines} showChords={showChords} />
    </section>
  )
}

function Rehearsal({
  song,
  display,
  fontScale,
  showChords,
  onShift,
}: ModeProps & { onShift: (semitones: number) => void }) {
  const text = useLanguage().t.songView
  const [step, setStep] = useState(FONT_STEPS.indexOf(1))
  const button = 'min-w-11 min-h-11 rounded border px-2 disabled:opacity-50'
  return (
    <article className="space-y-4">
      <header className="space-y-2">
        <h2 className="text-xl font-bold">{song.title}</h2>
        <SongFacts song={song} display={display} />
        <div className="flex flex-wrap gap-2">
          {[-1, 1].map((semitones) => (
            <button
              key={semitones}
              type="button"
              className={button}
              aria-label={semitones < 0 ? text.semitoneDown : text.semitoneUp}
              disabled={!display.concertKey}
              onClick={() => onShift(semitones)}
            >
              {semitones < 0 ? '−1' : '+1'}
            </button>
          ))}
          <button
            type="button"
            className={`${button} ml-4`}
            aria-label={text.textSmaller}
            disabled={step === 0}
            onClick={() => setStep(step - 1)}
          >
            A−
          </button>
          <button
            type="button"
            className={button}
            aria-label={text.textLarger}
            disabled={step === FONT_STEPS.length - 1}
            onClick={() => setStep(step + 1)}
          >
            A+
          </button>
        </div>
      </header>
      {/* Колір акордів змішано з кольором тексту, тому він читається у світлій і темній темі. */}
      <div
        className="space-y-[1.2em]"
        style={textStyle(
          'color-mix(in oklab, #2563eb 65%, var(--foreground))',
          `${fontScale * FONT_STEPS[step]}rem`
        )}
      >
        {display.sections.map((section, index) => (
          <SongSection key={index} section={section} showChords={showChords} />
        ))}
      </div>
    </article>
  )
}

function Stage({
  song,
  display,
  fontScale,
  showChords,
  currentSection,
  onSectionChange,
  inSetlist,
}: ModeProps & Pick<SongViewProps, 'currentSection' | 'onSectionChange' | 'inSetlist'>) {
  const text = useLanguage().t.songView
  const [own, setOwn] = useState(0)
  const scroller = useRef<HTMLDivElement>(null)
  const shown = useRef<HTMLDivElement>(null)
  const { sections } = display
  const last = Math.max(0, sections.length - 1)
  const index = Math.min(Math.max(0, currentSection ?? own), last)

  useEffect(() => {
    if (scroller.current) scroller.current.scrollTop = 0
  }, [index, song.id])

  function go(to: number) {
    setOwn(to)
    onSectionChange?.(to)
  }
  const previous = index > 0 ? () => go(index - 1) : inSetlist?.onPreviousSong
  const next = index < last ? () => go(index + 1) : inSetlist?.onNextSong

  useEffect(() => {
    if (!inSetlist) return
    inSetlist.step.current = (direction) => {
      const box = scroller.current
      const section = shown.current
      if (box && section) {
        const hidden =
          direction > 0
            ? section.getBoundingClientRect().bottom - box.getBoundingClientRect().bottom > 4
            : box.scrollTop > 0
        if (hidden) return box.scrollBy({ top: direction * box.clientHeight * 0.8 })
      }
      if (direction > 0) next?.()
      else previous?.()
    }
  })

  const button = 'min-h-14 flex-1 rounded border border-white/40 text-2xl disabled:opacity-30'
  return (
    <article
      className={`flex flex-col bg-black text-white ${inSetlist ? 'h-full' : 'h-dvh'}`}
      style={textStyle('#fcd34d', `calc(clamp(1.5rem, 4vw, 2.75rem) * ${fontScale})`)}
    >
      <header className="px-4 py-2 text-lg">
        <h2 className="font-bold">{song.title}</h2>
        <SongFacts song={song} display={display} />
      </header>
      <div ref={scroller} className="min-h-0 flex-1 overflow-y-auto px-4 pb-4" aria-live="polite">
        {sections[index] ? (
          <div ref={shown}>
            <SongSection section={sections[index]} showChords={showChords} />
          </div>
        ) : null}
        {sections[index + 1] ? (
          <div className="mt-[1em] border-t border-white/30 pt-[0.6em] text-[0.6em] text-white/80">
            <p>{text.next}:</p>
            <SongSection section={sections[index + 1]} showChords={showChords} />
          </div>
        ) : inSetlist?.nextSong ? (
          <p className="mt-[1em] border-t border-white/30 pt-[0.6em] text-[0.6em] text-white/80">
            {inSetlist.nextSong}
          </p>
        ) : null}
      </div>
      <nav className="flex items-center gap-4 px-4 py-2 text-lg">
        <button
          type="button"
          className={button}
          aria-label={text.previousSection}
          disabled={!previous}
          onClick={previous}
        >
          ←
        </button>
        <span>
          {sections.length === 0 ? 0 : index + 1} / {sections.length}
        </span>
        <button
          type="button"
          className={button}
          aria-label={text.nextSection}
          disabled={!next}
          onClick={next}
        >
          →
        </button>
      </nav>
    </article>
  )
}

function Print({ song, display, fontScale, showChords }: ModeProps) {
  const lines = display.sections.reduce((sum, section) => sum + section.lines.length + 1, 0)
  return (
    <article
      className="mx-auto max-w-[210mm] bg-white p-[10mm] text-black print:max-w-none print:p-0"
      style={textStyle('#1e3a8a', `${11 * fontScale}pt`)}
    >
      <header className="mb-[1em] border-b border-black pb-[0.5em]">
        <h2 className="text-[1.5em] font-bold">{song.title}</h2>
        {song.authors.length > 0 ? <p>{song.authors.join(', ')}</p> : null}
        <SongFacts song={song} display={display} />
        {song.ccli ? <p>CCLI {song.ccli}</p> : null}
      </header>
      <div className={lines > PRINT_COLUMN_LINES ? 'columns-2 gap-[8mm]' : ''}>
        {display.sections.map((section, index) => (
          <SongSection
            key={index}
            section={section}
            showChords={showChords}
            className="mb-[1em] break-inside-avoid"
          />
        ))}
      </div>
    </article>
  )
}

/** Показ версії пісні в трьох режимах. Нічого не зберігає: зсув і розмір живуть на екрані. */
export default function SongView(props: SongViewProps) {
  const { song, version, displayKey, onDisplayKeyChange } = props
  const startKey = onDisplayKeyChange ? '' : (displayKey ?? '')
  // Нова пісня, версія або тональність починається без попереднього зсуву.
  return <SongViewContent key={`${song.id}:${version.id}:${startKey}`} {...props} />
}

function SongViewContent({
  song,
  version,
  mode,
  displayKey,
  onDisplayKeyChange,
  arrangement,
  capo,
  fontScale = 1,
  showChords = true,
  currentSection,
  onSectionChange,
  inSetlist,
}: SongViewProps) {
  const [chosenKey, setChosenKey] = useState(displayKey)
  const shownKey = mode === 'rehearsal' && !onDisplayKeyChange ? chosenKey : displayKey
  const display = useMemo(
    () => prepareSongDisplay(song, version, { displayKey: shownKey, arrangement, capo }),
    [song, version, shownKey, arrangement, capo]
  )
  const common = { song, display, fontScale, showChords }

  if (mode === 'stage') {
    return <Stage {...common} {...{ currentSection, onSectionChange, inSetlist }} />
  }
  if (mode === 'print') return <Print {...common} />
  return (
    <Rehearsal
      {...common}
      onShift={(semitones) =>
        (onDisplayKeyChange ?? setChosenKey)(transposeKey(display.concertKey!, semitones))
      }
    />
  )
}
