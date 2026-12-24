import type { Chord } from '../chords'

export type Segment = { chord?: Chord; text: string }

export type Line =
  | { kind: 'lyrics'; segments: Segment[] }
  | { kind: 'comment'; text: string; raw?: string }
  | { kind: 'empty' }
  /** Інші директиви та рядки з #: не показуються, але зберігаються під час збирання. */
  | { kind: 'directive'; raw: string }

export type SectionType = 'verse' | 'chorus' | 'bridge' | 'intro' | 'interlude' | 'outro' | 'other'

export type Section = {
  /** V1, V2, C, C2, B, I, Inst, O; X для тексту без позначеної секції. */
  label: string
  type: SectionType
  /** Назва з тексту («Приспів 2»); порожня, якщо секцію позначено лише директивою. */
  name: string
  lines: Line[]
  /** Рядки, що відкривають секцію, як вони були в тексті. */
  start?: string[]
  /** Рядок, що закриває секцію, і все до наступної. */
  end?: string[]
}

export type ParsedSong = {
  meta: Record<string, string>
  /** Рядки до першої секції: метадані, порожні рядки. */
  header?: string[]
  sections: Section[]
  /** Записи акордів, яких немає в палітрі, без повторів. */
  unknownChords: string[]
}
