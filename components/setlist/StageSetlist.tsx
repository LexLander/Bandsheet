'use client'

import { useRef, useState, type ReactNode } from 'react'
import { useLanguage } from '@/components/i18n/LanguageProvider'
import SongView, { type SectionStep } from '@/components/song/SongView'
import { useBeat, useMidiPedal, usePedalKeys, useWakeLock } from '@/hooks/useStage'
import { semitonesBetween } from '@/lib/song-core/chords'
import { beatsPerBar, shiftedKey, type StageSong } from '@/lib/song-core/stage'

const FONT_STEPS = [0.6, 0.75, 0.9, 1, 1.2, 1.4, 1.7, 2]
const CAPO_MAX = 11
const button = 'min-h-11 min-w-11 rounded border border-white/40 px-2 disabled:opacity-30'

type Props = {
  title: string
  songs: StageSong[]
  /** Стан мережі та вихід; показується вгорі. */
  children?: ReactNode
}

/**
 * Сетлист на сцені: гортання секцій і пісень кнопками, клавішами або педаллю.
 * Транспонування, каподастр і розмір — лише на цьому екрані, вони не зберігаються.
 */
export default function StageSetlist({ title, songs, children }: Props) {
  const text = useLanguage().t.stage
  const [place, setPlace] = useState({ itemId: songs[0]?.itemId, index: 0 })
  const [section, setSection] = useState(0)
  const [mode, setMode] = useState<'stage' | 'rehearsal'>('stage')
  const [shift, setShift] = useState(0)
  const [capos, setCapos] = useState<Record<string, number>>({})
  const [font, setFont] = useState(FONT_STEPS.indexOf(1))
  const [settings, setSettings] = useState(false)
  const [metronome, setMetronome] = useState(false)
  useWakeLock()

  // Лідер може переставити пісні під час виконання: тримаємося своєї пісні, а не номера.
  const found = songs.findIndex((song) => song.itemId === place.itemId)
  const index = found >= 0 ? found : Math.min(place.index, songs.length - 1)
  const current = songs[index]
  const beats = beatsPerBar(current?.song.time_signature ?? null)
  const beat = useBeat(metronome, current?.song.tempo_bpm ?? null, beats)

  function openSong(to: number, atSection = 0) {
    if (!songs[to]) return
    setPlace({ itemId: songs[to].itemId, index: to })
    setSection(atSection)
  }

  // Секції гортає SongView: лише він знає, чи вмістилася секція на екран.
  const sectionStep = useRef<SectionStep | null>(null)
  const scroller = useRef<HTMLDivElement>(null)
  const step: SectionStep = (direction) => {
    if (mode === 'stage') sectionStep.current?.(direction)
    else scroller.current?.scrollBy({ top: direction * scroller.current.clientHeight * 0.8 })
  }
  usePedalKeys(step)
  const midi = useMidiPedal(step)

  if (!current) {
    return (
      <div className="flex h-dvh flex-col gap-4 bg-black p-4 text-white">
        <div className="flex flex-wrap items-center gap-2">{children}</div>
        <h1 className="text-xl font-bold">{title}</h1>
        <p>{text.empty}</p>
      </div>
    )
  }

  const next = songs[index + 1]
  const capo = capos[current.itemId] ?? current.version.capo ?? 0
  const setCapo = (value: number) => setCapos({ ...capos, [current.itemId]: value })

  const nextLabel = next ? `${current.segue ? text.segue : text.nextSong}: ${next.song.title}` : ''
  const view = {
    song: current.song,
    version: current.version,
    displayKey: shiftedKey(current.key, shift) ?? undefined,
    arrangement: current.arrangement,
    capo,
  }

  return (
    <div className="flex h-dvh flex-col bg-black text-white">
      <div className="flex flex-wrap items-center gap-2 px-4 pt-2">
        {children}
        <select
          aria-label={text.song}
          className="min-h-11 min-w-0 flex-1 rounded border border-white/40 bg-black px-2"
          value={current.itemId}
          onChange={(event) => {
            openSong(songs.findIndex((song) => song.itemId === event.target.value))
            // Інакше педаль гортала б список, а не секції.
            event.target.blur()
          }}
        >
          {songs.map((song, number) => (
            <option key={song.itemId} value={song.itemId}>
              {number + 1}. {song.song.title}
            </option>
          ))}
        </select>
        <button
          type="button"
          className={button}
          aria-expanded={settings}
          onClick={() => setSettings(!settings)}
        >
          {text.settings}
        </button>
      </div>
      {settings ? (
        <div className="flex flex-wrap items-center gap-2 px-4 pt-2">
          <button
            type="button"
            className={button}
            onClick={() => setMode(mode === 'stage' ? 'rehearsal' : 'stage')}
          >
            {mode === 'stage' ? text.wholeSong : text.bySections}
          </button>
          <Stepper
            name={text.transpose}
            value={shift > 0 ? `+${shift}` : String(shift)}
            onDown={shift > -11 ? () => setShift(shift - 1) : undefined}
            onUp={shift < 11 ? () => setShift(shift + 1) : undefined}
          />
          <Stepper
            name={text.capo}
            value={String(capo)}
            onDown={capo > 0 ? () => setCapo(capo - 1) : undefined}
            onUp={capo < CAPO_MAX ? () => setCapo(capo + 1) : undefined}
          />
          {mode === 'stage' ? (
            <Stepper
              name={text.textSize}
              value={`${Math.round(FONT_STEPS[font] * 100)}%`}
              onDown={font > 0 ? () => setFont(font - 1) : undefined}
              onUp={font < FONT_STEPS.length - 1 ? () => setFont(font + 1) : undefined}
            />
          ) : null}
          <button
            type="button"
            className={button}
            aria-pressed={metronome}
            disabled={!current.song.tempo_bpm}
            onClick={() => setMetronome(!metronome)}
          >
            {metronome ? text.metronomeOff : text.metronomeOn}
          </button>
          <MidiControls midi={midi} />
        </div>
      ) : null}
      {beat === null ? null : (
        <div className="flex gap-2 px-4 pt-2" role="img" aria-label={text.metronome}>
          {Array.from({ length: beats }, (_, number) => (
            <span
              key={number}
              className={`h-4 flex-1 rounded ${
                number !== beat ? 'bg-white/15' : number === 0 ? 'bg-amber-300' : 'bg-white'
              }`}
            />
          ))}
        </div>
      )}
      {current.note ? <p className="px-4 pt-2 text-lg italic">{current.note}</p> : null}
      {mode === 'stage' ? (
        <div className="min-h-0 flex-1">
          <SongView
            {...view}
            mode="stage"
            fontScale={FONT_STEPS[font]}
            currentSection={section}
            onSectionChange={setSection}
            inSetlist={{
              step: sectionStep,
              onPreviousSong: index > 0 ? () => openSong(index - 1, Infinity) : undefined,
              onNextSong: next ? () => openSong(index + 1) : undefined,
              nextSong: nextLabel,
            }}
          />
        </div>
      ) : (
        <div
          key={current.itemId}
          ref={scroller}
          className="min-h-0 flex-1 overflow-y-auto bg-background p-4 text-foreground"
        >
          <SongView
            {...view}
            mode="rehearsal"
            onDisplayKeyChange={(key) => {
              if (current.key) setShift(semitonesBetween(current.key, key))
            }}
          />
          {next ? (
            <button
              type="button"
              className="mt-6 min-h-14 w-full rounded border"
              onClick={() => openSong(index + 1)}
            >
              {nextLabel}
            </button>
          ) : null}
        </div>
      )}
    </div>
  )
}

function Stepper({
  name,
  value,
  onDown,
  onUp,
}: {
  name: string
  value: string
  onDown?: () => void
  onUp?: () => void
}) {
  return (
    <span role="group" aria-label={name} className="flex items-center gap-1">
      {name}
      <button
        type="button"
        className={button}
        aria-label={`${name} −`}
        disabled={!onDown}
        onClick={onDown}
      >
        −
      </button>
      <span className="min-w-8 text-center font-bold">{value}</span>
      <button
        type="button"
        className={button}
        aria-label={`${name} +`}
        disabled={!onUp}
        onClick={onUp}
      >
        +
      </button>
    </span>
  )
}

function MidiControls({ midi }: { midi: ReturnType<typeof useMidiPedal> }) {
  const text = useLanguage().t.stage
  if (midi.state === 'failed') return <span role="status">{text.midiFailed}</span>
  if (midi.learning) {
    return (
      <>
        <span role="status">
          {midi.learning === 'next' ? text.midiPressNext : text.midiPressPrevious}
        </span>
        <button type="button" className={button} onClick={midi.cancel}>
          {text.cancel}
        </button>
      </>
    )
  }
  return (
    <button
      type="button"
      className={button}
      onClick={midi.state === 'on' ? midi.relearn : () => void midi.connect()}
    >
      {midi.state === 'on' ? text.midiRelearn : text.midiConnect}
    </button>
  )
}
