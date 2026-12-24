import { formatChord } from '@/lib/song-core/chords'
import type { Line, Segment } from '@/lib/song-core/chordpro'

type Piece = { chord?: string; unknown?: boolean; text: string }

/**
 * Ділить рядок на слова, а слово — на шматки з акордом над кожним. Переносити можна лише
 * між словами, тому акорд ніколи не відривається від свого складу.
 */
function toWords(segments: Segment[]): Piece[][] {
  const words: Piece[][] = []
  let open = false
  for (const { chord, text } of segments) {
    const chunks = text.match(/\S+\s*|\s+/g) ?? ['']
    chunks.forEach((chunk, index) => {
      const piece: Piece = { text: chunk }
      if (index === 0 && chord) {
        piece.chord = formatChord(chord)
        piece.unknown = !chord.known
      }
      if (open) words.at(-1)!.push(piece)
      else words.push([piece])
      open = chunk !== '' && !/\s$/.test(chunk)
    })
  }
  return words
}

function LyricsLine({
  segments,
  showChords,
  markUnknown,
}: {
  segments: Segment[]
  showChords: boolean
  markUnknown?: boolean
}) {
  const hasText = segments.some((segment) => segment.text.trim() !== '')
  const hasChords = segments.some((segment) => segment.chord)
  if (!showChords || !hasChords) {
    return hasText ? <p>{segments.map((segment) => segment.text).join('')}</p> : null
  }
  return (
    <p className="leading-tight">
      {toWords(segments).map((word, index) => (
        <span key={index} className="inline-flex whitespace-pre align-bottom" data-word>
          {word.map((piece, part) => (
            <span key={part} className="inline-flex flex-col">
              <span
                className={`h-[1.25em] font-bold text-(--chord) ${piece.chord ? 'pr-[0.35em]' : ''} ${
                  markUnknown && piece.unknown ? 'underline decoration-wavy decoration-red-600' : ''
                }`}
                data-chord={piece.chord}
              >
                {piece.chord}
              </span>
              {hasText ? <span className="h-[1.35em]">{piece.text}</span> : null}
            </span>
          ))}
        </span>
      ))}
    </p>
  )
}

/** Рядки однієї секції: спільна розмітка для всіх режимів SongView. */
export default function SongLines({
  lines,
  showChords,
  markUnknown,
}: {
  lines: Line[]
  showChords: boolean
  /** Підкреслити акорди, яких немає в палітрі (перевірка після імпорту). */
  markUnknown?: boolean
}) {
  return lines.map((line, index) => {
    switch (line.kind) {
      case 'lyrics':
        return (
          <LyricsLine
            key={index}
            segments={line.segments}
            showChords={showChords}
            markUnknown={markUnknown}
          />
        )
      case 'comment':
        return (
          <p key={index} className="italic opacity-80">
            {line.text}
          </p>
        )
      case 'empty':
        return <div key={index} className="h-[0.6em] last:hidden" />
      case 'directive':
        return null
    }
  })
}
