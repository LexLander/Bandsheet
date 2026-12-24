// Перевірка перед публікацією. Помилки блокують її, попередження лише показуються.
// Сервер повторює помилки у core_publish_issues (міграція 029); однаковість перевіряє
// tests/song-core/publish.db.test.ts.

import { deriveVersionFields, validateArrangement, type StoredSection } from './chordpro'
import { isValidKey, type Palette } from './chords'
import type { Song, SongVersion } from './model'

export type IssueCode =
  | 'missing_key'
  | 'missing_tempo'
  | 'missing_time_signature'
  | 'unknown_chord'
  | 'empty_section'
  | 'arrangement_missing_section'
  | 'empty_body'

export type Issue = {
  code: IssueCode
  severity: 'error' | 'warning'
  versionId?: string
  /** Недопустиме значення, акорд або мітка секції. */
  detail?: string
}

export const TEMPO_MIN = 20
export const TEMPO_MAX = 300

const isValidTempo = (tempo: number) =>
  Number.isInteger(tempo) && tempo >= TEMPO_MIN && tempo <= TEMPO_MAX
const isValidTimeSignature = (value: string) => /^[1-9]\d?\/(1|2|4|8|16|32)$/.test(value)

type SongFields = Pick<Song, 'original_key' | 'tempo_bpm' | 'time_signature'>
type VersionFields = Pick<SongVersion, 'id' | 'chordpro' | 'arrangement' | 'chord_overrides'>

function requiredField<T extends string | number>(
  code: IssueCode,
  value: T | null,
  isValid: (value: T) => boolean
): Issue[] {
  if (value === null || value === '') return [{ code, severity: 'error' }]
  return isValid(value) ? [] : [{ code, severity: 'error', detail: String(value) }]
}

const hasContent = (section: StoredSection) =>
  section.lines.some((line) => line.kind === 'lyrics' || line.kind === 'comment')

function validateVersion(version: VersionFields, palette: Palette): Issue[] {
  const versionId = version.id
  const { sections, unknownChords } = deriveVersionFields(version.chordpro, version.arrangement, {
    ...palette,
    overrides: { ...palette.overrides, ...version.chord_overrides },
  })
  if (!sections.some((section) => section.lines.some((line) => line.kind === 'lyrics'))) {
    return [{ code: 'empty_body', severity: 'error', versionId }]
  }
  return [
    ...validateArrangement(sections, version.arrangement).map(
      (detail): Issue => ({
        code: 'arrangement_missing_section',
        severity: 'error',
        versionId,
        detail,
      })
    ),
    ...unknownChords.map(
      (detail): Issue => ({
        code: 'unknown_chord',
        severity: 'warning',
        versionId,
        detail,
      })
    ),
    ...sections
      .filter((section) => !hasContent(section))
      .map(
        (section): Issue => ({
          code: 'empty_section',
          severity: 'warning',
          versionId,
          detail: section.name || section.label,
        })
      ),
  ]
}

/** Тональність, темп і розмір — поля пісні, тому для перекладів окремо не перевіряються. */
export function validateForPublish(
  song: SongFields,
  versions: VersionFields[],
  palette: Palette = {}
): Issue[] {
  return [
    ...requiredField('missing_key', song.original_key, isValidKey),
    ...requiredField('missing_tempo', song.tempo_bpm, isValidTempo),
    ...requiredField('missing_time_signature', song.time_signature, isValidTimeSignature),
    ...(versions.length === 0
      ? [{ code: 'empty_body', severity: 'error' } satisfies Issue]
      : versions.flatMap((version) => validateVersion(version, palette))),
  ]
}

export const canPublish = (issues: Issue[]) => !issues.some((issue) => issue.severity === 'error')
