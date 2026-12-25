'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { beatAt, midiSignal, pedalStep } from '@/lib/song-core/stage'

/** Не дає екрану згаснути, поки компонент відкритий. */
export function useWakeLock() {
  useEffect(() => {
    let active = true
    let lock: WakeLockSentinel | undefined
    const request = async () => {
      if (!('wakeLock' in navigator) || document.visibilityState !== 'visible') return
      try {
        const next = await navigator.wakeLock.request('screen')
        if (active) lock = next
        else await next.release()
      } catch {
        // Режим економії заряду може заборонити; екран просто згасне, як звичайно.
      }
    }
    void request()
    // Після згортання вкладки браузер знімає блокування.
    document.addEventListener('visibilitychange', request)
    return () => {
      active = false
      document.removeEventListener('visibilitychange', request)
      void lock?.release()
    }
  }, [])
}

/** Поточна частка такту; null, поки метроном не ввімкнено. */
export function useBeat(running: boolean, bpm: number | null, beats: number): number | null {
  const [beat, setBeat] = useState(0)
  useEffect(() => {
    if (!running || !bpm) return
    const start = performance.now()
    let frame = 0
    const tick = () => {
      setBeat(beatAt(performance.now() - start, bpm, beats))
      frame = requestAnimationFrame(tick)
    }
    tick()
    return () => cancelAnimationFrame(frame)
  }, [running, bpm, beats])
  return running && bpm ? beat : null
}

const FIELDS = 'input, select, textarea, [contenteditable]'

/** Педаль-клавіатура й клавіші. Не реагує, коли фокус у полі або кнопку натискають клавішею. */
export function usePedalKeys(onStep: (step: 1 | -1) => void) {
  const handler = useRef(onStep)
  useEffect(() => {
    handler.current = onStep
  })
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const step = pedalStep(event.key)
      if (!step || event.ctrlKey || event.metaKey || event.altKey) return
      const target = event.target instanceof Element ? event.target : null
      if (target?.closest(FIELDS)) return
      if ([' ', 'Enter'].includes(event.key) && target?.closest('button, a')) return
      event.preventDefault()
      // Затримана педаль не має перегорнути всю пісню.
      if (!event.repeat) handler.current(step)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
}

const MIDI_STORAGE = 'stage-midi-pedal'
type MidiMap = { next?: string; previous?: string }
type Learning = keyof MidiMap | null

function savedMidi(): MidiMap {
  try {
    return (JSON.parse(localStorage.getItem(MIDI_STORAGE) ?? '{}') as MidiMap | null) ?? {}
  } catch {
    return {}
  }
}

/** MIDI-педаль: перший раз треба показати, яка кнопка вперед, а яка назад. */
export function useMidiPedal(onStep: (step: 1 | -1) => void) {
  const [map, setMap] = useState<MidiMap>({})
  const [learning, setLearning] = useState<Learning>(null)
  const [state, setState] = useState<'off' | 'on' | 'failed'>('off')
  const access = useRef<MIDIAccess | null>(null)
  const current = useRef({ map, learning, onStep })
  useEffect(() => {
    current.current = { map, learning, onStep }
  })

  const onMessage = useCallback((event: MIDIMessageEvent) => {
    const signal = event.data && midiSignal(event.data)
    if (!signal) return
    const { map: known, learning: role, onStep: step } = current.current
    if (role) {
      const next = role === 'next' ? { next: signal } : { ...known, previous: signal }
      localStorage.setItem(MIDI_STORAGE, JSON.stringify(next))
      setMap(next)
      // Та сама кнопка двічі — педаль з однією кнопкою, лише вперед.
      setLearning(role === 'next' ? 'previous' : null)
    } else if (signal === known.next) step(1)
    else if (signal === known.previous) step(-1)
  }, [])

  const listen = useCallback(() => {
    access.current?.inputs.forEach((input) => {
      input.onmidimessage = onMessage
    })
  }, [onMessage])

  const connect = useCallback(async () => {
    try {
      const midi = await navigator.requestMIDIAccess()
      access.current = midi
      midi.onstatechange = listen
      listen()
      const saved = savedMidi()
      setMap(saved)
      if (!saved.next) setLearning('next')
      setState('on')
    } catch {
      setState('failed')
    }
  }, [listen])

  useEffect(
    () => () => {
      if (!access.current) return
      access.current.onstatechange = null
      access.current.inputs.forEach((input) => {
        input.onmidimessage = null
      })
    },
    []
  )

  return {
    state,
    learning,
    connect,
    relearn: () => setLearning('next'),
    cancel: () => setLearning(null),
  }
}
