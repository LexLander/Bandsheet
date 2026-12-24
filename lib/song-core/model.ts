// Модель спільного ядра пісень. Поля збігаються з колонками таблиць
// (supabase/migrations/025_song_core_schema.sql); це перевіряє tests/song-core/schema.db.test.ts.
// Ядро не залежить від React, Next.js і Supabase.

export type SongStatus = 'draft' | 'published' | 'archived'
export type SongVisibility = 'private' | 'team' | 'public'
export type SongVersionKind = 'original' | 'translation' | 'arrangement'
export type MediaKind = 'reference' | 'audio' | 'video' | 'multitrack' | 'sheet' | 'click'
export type SetlistStatus = 'draft' | 'ready' | 'done'
export type ProposalReason = 'member_edit' | 'offline_conflict'
export type ProposalStatus = 'pending' | 'accepted' | 'rejected'
export type EntityType = 'song' | 'song_version' | 'media_item' | 'setlist' | 'setlist_item'

/** Службові колонки кожної синхронізованої таблиці. */
export type SyncFields = {
  /** Генерується на пристрої, щоб нові записи без мережі не конфліктували. */
  id: string
  /** Зростає на 1 з кожною прийнятою правкою. */
  rev: number
  /** Глобальний курсор синхронізації, ставить сервер. */
  server_seq: number
  created_at: string
  updated_at: string
  updated_by: string | null
  /** М'яке видалення. */
  deleted_at: string | null
}

export type Song = SyncFields & {
  /** Команда (groups.id); null для особистої або загальної пісні. */
  group_id: string | null
  owner_id: string | null
  title: string
  authors: string[]
  original_key: string | null
  tempo_bpm: number | null
  time_signature: string | null
  tags: string[]
  ccli: string | null
  status: SongStatus
  visibility: SongVisibility
  /** 'public:<uuid>' або 'private:<uuid>' для пісень, перенесених зі старих таблиць. */
  legacy_id: string | null
}

/** Розібрана секція ChordPro; точну форму визначить модуль chordpro (завдання 2). */
export type SongSection = Record<string, unknown>

export type SongVersion = SyncFields & {
  song_id: string
  /** 'uk' | 'ru' | 'en' або інший код. */
  language: string
  kind: SongVersionKind
  label: string | null
  /** null = тональність пісні. */
  key: string | null
  capo: number | null
  /** Джерело правди для тексту й акордів. */
  chordpro: string
  sections: SongSection[]
  arrangement: string[]
  chord_overrides: Record<string, string>
}

export type MediaSource =
  | { type: 'upload'; storageKey: string; sizeBytes: number }
  | { type: 'link'; url: string }

export type MediaItem = SyncFields & {
  song_id: string
  version_id: string | null
  kind: MediaKind
  title: string
  /** Для multitrack дозволено лише посилання. */
  source: MediaSource
  key: string | null
  tempo_bpm: number | null
  stems: string[] | null
  uploaded_by: string | null
}

/** Таблиця core_setlists (setlists зайнята старою моделлю). */
export type Setlist = SyncFields & {
  group_id: string
  title: string
  starts_at: string | null
  /** Ведучий служіння; прав на запис не дає. */
  leader_id: string | null
  status: SetlistStatus
  legacy_id: string | null
}

/** Таблиця core_setlist_items. */
export type SetlistItem = SyncFields & {
  setlist_id: string
  version_id: string
  /** Дробовий індекс: між 1 і 2 можна вставити 1.5. */
  position: number
  key_override: string | null
  arrangement_override: string[] | null
  tempo_override: number | null
  media_ids: string[]
  note: string | null
  segue: boolean
  legacy_id: string | null
}

export type ProposalPatch = Record<string, { base: unknown; value: unknown }>

export type EditProposal = SyncFields & {
  entity_type: EntityType
  entity_id: string
  base_rev: number
  patch: ProposalPatch
  reason: ProposalReason
  author_id: string | null
  /** Група, чий лідер розглядає пропозицію; null для особистої пісні. */
  group_id: string | null
  status: ProposalStatus
  resolved_by: string | null
  resolved_at: string | null
}
