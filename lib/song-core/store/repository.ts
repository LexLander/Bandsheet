// Єдина точка читання й запису даних ядра для екранів.
// Запис одразу потрапляє в локальну копію та outbox; мережа для цього не потрібна.
// Для живих екранів обгорніть читання у liveQuery з Dexie.

import type {
  EditProposal,
  EntityType,
  MediaItem,
  Setlist,
  SetlistItem,
  Song,
  SongVersion,
  SyncFields,
} from '../model'
import { deriveVersionFields } from '../chordpro'
import { combineFields, diffFields, isPublish, type Row } from '../sync/operations'
import type { RejectedEntry, SongCoreDb } from './db'

type EntityMap = {
  song: Song
  song_version: SongVersion
  media_item: MediaItem
  setlist: Setlist
  setlist_item: SetlistItem
}

type ServerManaged = keyof SyncFields | 'legacy_id' | 'owner_id' | 'uploaded_by'
type Data<E extends EntityType> = Omit<EntityMap[E], ServerManaged>

type Required = {
  song: 'title'
  song_version: 'song_id' | 'language'
  media_item: 'song_id' | 'kind' | 'title' | 'source'
  setlist: 'group_id' | 'title'
  setlist_item: 'setlist_id' | 'version_id' | 'position'
}
export type NewEntity<E extends EntityType> = Partial<Data<E>> &
  Pick<Data<E>, Required[E] & keyof Data<E>>

/** Батьківський запис після створення не змінюється. */
type Immutable = 'song_id' | 'setlist_id'
export type EntityChanges<E extends EntityType> = Partial<Omit<Data<E>, Immutable>>

const defaults: { [E in EntityType]: Omit<Data<E>, Required[E]> } = {
  song: {
    group_id: null,
    authors: [],
    original_key: null,
    tempo_bpm: null,
    time_signature: null,
    tags: [],
    ccli: null,
    status: 'draft',
    visibility: 'private',
  },
  song_version: {
    kind: 'original',
    label: null,
    key: null,
    capo: null,
    chordpro: '',
    sections: [],
    arrangement: [],
    chord_overrides: {},
  },
  media_item: { version_id: null, key: null, tempo_bpm: null, stems: null },
  setlist: { starts_at: null, leader_id: null, status: 'draft' },
  setlist_item: {
    key_override: null,
    arrangement_override: null,
    tempo_override: null,
    media_ids: [],
    note: null,
    segue: false,
  },
}

export type PendingProposal = EditProposal & {
  /** Пісня, якої стосується пропозиція; null для сетлистів. */
  song_id: string | null
}

export class SongCoreRepository {
  constructor(
    private readonly db: SongCoreDb,
    private readonly userId: string,
    private readonly onWrite: () => void = () => {}
  ) {}

  // --- Читання ---

  async get<E extends EntityType>(entity: E, id: string): Promise<EntityMap[E] | undefined> {
    const row = await this.db.entityTable(entity).get(id)
    return row && !row.deleted_at ? (row as unknown as EntityMap[E]) : undefined
  }

  async listSongs(): Promise<Song[]> {
    const songs = await this.db.songs.filter((song) => !song.deleted_at).toArray()
    return songs.sort((a, b) => a.title.localeCompare(b.title))
  }

  listVersions(songId: string): Promise<SongVersion[]> {
    return this.db.song_versions
      .where({ song_id: songId })
      .filter((version) => !version.deleted_at)
      .sortBy('created_at')
  }

  listMedia(songId: string): Promise<MediaItem[]> {
    return this.db.media_items
      .where({ song_id: songId })
      .filter((item) => !item.deleted_at)
      .sortBy('created_at')
  }

  listSetlists(groupId: string): Promise<Setlist[]> {
    return this.db.setlists
      .where({ group_id: groupId })
      .filter((setlist) => !setlist.deleted_at)
      .sortBy('starts_at')
  }

  async listSetlistItems(setlistId: string): Promise<SetlistItem[]> {
    const items = await this.db.setlist_items
      .where({ setlist_id: setlistId })
      .filter((item) => !item.deleted_at)
      .toArray()
    // id розрізняє однакові position, що могли виникнути на двох пристроях
    return items.sort((a, b) => a.position - b.position || a.id.localeCompare(b.id))
  }

  async listPendingProposals(): Promise<PendingProposal[]> {
    const proposals = await this.db.edit_proposals.where({ status: 'pending' }).sortBy('created_at')
    return Promise.all(
      proposals.map(async (proposal) => ({ ...proposal, song_id: await this.songOf(proposal) }))
    )
  }

  /** Останнє повідомлення сервера про те, чому пісня лишилася чернеткою. */
  async getPublishRejection(songId: string): Promise<RejectedEntry | undefined> {
    const entries = await this.db.rejected
      .filter((entry) => entry.entity_id === songId && !!entry.issues)
      .sortBy('created_at')
    return entries.at(-1)
  }

  private async songOf({ entity_type, entity_id, patch }: EditProposal): Promise<string | null> {
    if (entity_type === 'song') return entity_id
    if (entity_type !== 'song_version' && entity_type !== 'media_item') return null
    const row = await this.db.entityTable(entity_type).get(entity_id)
    return ((row?.song_id ?? patch.song_id?.value) as string | undefined) ?? null
  }

  // --- Запис ---

  async create<E extends EntityType>(entity: E, data: NewEntity<E>): Promise<string> {
    const id = crypto.randomUUID()
    const now = new Date().toISOString()
    const author =
      entity === 'song'
        ? { owner_id: this.userId }
        : entity === 'media_item'
          ? { uploaded_by: this.userId }
          : {}
    const values = { ...defaults[entity], ...data, ...author, created_at: now }

    await this.db.write(async () => {
      await this.db.outbox.add({
        op_id: crypto.randomUUID(),
        entity,
        entity_id: id,
        base_rev: 0,
        fields: Object.fromEntries(
          Object.entries(values).map(([name, value]) => [name, { base: null, value }])
        ),
        author_id: this.userId,
        created_at: now,
        sent: 0,
      })
      await this.db.refreshRow(entity, id)
    })
    this.onWrite()
    return id
  }

  /** seen — значення полів на момент, коли користувач почав правити (для форм із текстом). */
  update<E extends EntityType>(
    entity: E,
    id: string,
    changes: EntityChanges<E>,
    seen?: EntityChanges<E>
  ): Promise<void> {
    return this.change(entity, id, changes, seen)
  }

  /**
   * Публікує пісню разом з іншими її правками. Без мережі теж працює, але остаточно вирішує
   * сервер: якщо він знайде помилки, пісня повернеться в чернетки (див. getPublishRejection).
   */
  async publish(songId: string, changes: EntityChanges<'song'> = {}, seen?: EntityChanges<'song'>) {
    // Сервер звіряє порядок виконання із sections, тому вони мають відповідати тексту.
    for (const version of await this.listVersions(songId)) {
      const { sections } = deriveVersionFields(version.chordpro)
      await this.change('song_version', version.id, { sections })
    }
    await this.dismissPublishRejection(songId)
    await this.change('song', songId, { ...changes, status: 'published' }, seen)
  }

  async dismissPublishRejection(songId: string) {
    await this.db.rejected.filter((e) => e.entity_id === songId && !!e.issues).delete()
  }

  /** М'яке видалення. */
  remove(entity: EntityType, id: string): Promise<void> {
    return this.change(entity, id, { deleted_at: new Date().toISOString() })
  }

  private async change(
    entity: EntityType,
    id: string,
    changes: Record<string, unknown>,
    seen?: Record<string, unknown>
  ) {
    await this.db.write(async () => {
      const row = (await this.db.entityTable(entity).get(id)) as Row | undefined
      if (!row || row.deleted_at) throw new Error(`${entity} ${id} not found`)
      const fields = diffFields(row, changes, seen)
      if (Object.keys(fields).length === 0) return

      const last = (await this.db.pendingFor(entity, id)).at(-1)
      // Публікація — окрема операція після вже зроблених правок тексту.
      const separate = isPublish({ entity, fields })
      if (last?.seq !== undefined && !last.sent && !separate) {
        const combined = combineFields(last.fields, fields, 'created_at' in last.fields)
        if (Object.keys(combined).length === 0) await this.db.outbox.delete(last.seq)
        else await this.db.outbox.update(last.seq, { fields: combined })
      } else {
        await this.db.outbox.add({
          op_id: crypto.randomUUID(),
          entity,
          entity_id: id,
          base_rev: row.rev as number,
          fields,
          author_id: this.userId,
          created_at: new Date().toISOString(),
          sent: 0,
        })
      }
      await this.db.refreshRow(entity, id)
    })
    this.onWrite()
  }
}
