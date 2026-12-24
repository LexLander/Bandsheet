// Локальна копія ядра в IndexedDB. Окрема база на кожного користувача: правки одного
// ніколи не підуть на сервер від імені іншого, хто ввійшов у тому самому браузері.

import Dexie, { type Table } from 'dexie'
import type {
  EditProposal,
  EntityType,
  MediaItem,
  Setlist,
  SetlistItem,
  Song,
  SongVersion,
} from '../model'
import { applyPending, type Operation, type Row } from '../sync/operations'
import type { Issue } from '../validate'

export type SyncedEntity = EntityType | 'edit_proposal'

export type OutboxEntry = Operation & {
  seq?: number
  /** 1 = уже відправляли, результат невідомий: зміст змінювати не можна. */
  sent: 0 | 1
}

export type RejectedEntry = Operation & {
  error: string
  /** Правку застосовано, але пісня стала чернеткою: ось причини. */
  issues?: Issue[]
}

type ServerRow = { entity: SyncedEntity; id: string; row: Row; generation: number }

export type SyncState = {
  key: 'main'
  /** Останній отриманий server_seq. */
  server_seq: number
  /** Відбиток доступу; коли змінюється, копію звіряють заново. */
  scope: string | null
  generation: number
  /** true, поки триває повна звірка. */
  resync: boolean
}

export const initialSyncState: SyncState = {
  key: 'main',
  server_seq: 0,
  scope: null,
  generation: 1,
  resync: true,
}

export class SongCoreDb extends Dexie {
  songs!: Table<Song, string>
  song_versions!: Table<SongVersion, string>
  media_items!: Table<MediaItem, string>
  setlists!: Table<Setlist, string>
  setlist_items!: Table<SetlistItem, string>
  edit_proposals!: Table<EditProposal, string>
  /** Рядки точно такими, якими їх віддав сервер; таблиці вище = вони + outbox. */
  server_rows!: Table<ServerRow, [string, string]>
  outbox!: Table<OutboxEntry, number>
  /** Правки, які сервер відхилив або застосував без публікації: щоб це не минуло мовчки. */
  rejected!: Table<RejectedEntry, string>
  sync_state!: Table<SyncState, string>

  constructor(userId: string) {
    super(`song-core-${userId}`)
    this.version(1).stores({
      songs: 'id, group_id',
      song_versions: 'id, song_id',
      media_items: 'id, song_id',
      setlists: 'id, group_id',
      setlist_items: 'id, setlist_id',
      edit_proposals: 'id, status, entity_id',
      server_rows: '[entity+id], generation',
      outbox: '++seq, op_id, [entity+entity_id]',
      rejected: 'op_id',
      sync_state: 'key',
    })
  }

  entityTable(entity: SyncedEntity): Table<Row, string> {
    const tables = {
      song: this.songs,
      song_version: this.song_versions,
      media_item: this.media_items,
      setlist: this.setlists,
      setlist_item: this.setlist_items,
      edit_proposal: this.edit_proposals,
    }
    return tables[entity] as unknown as Table<Row, string>
  }

  pendingFor(entity: SyncedEntity, id: string) {
    return this.outbox.where('[entity+entity_id]').equals([entity, id]).sortBy('seq')
  }

  /** Перераховує видимий рядок. Викликати всередині транзакції над усіма таблицями. */
  async refreshRow(entity: SyncedEntity, id: string) {
    const [server, pending] = await Promise.all([
      this.server_rows.get([entity, id]),
      this.pendingFor(entity, id),
    ])
    const row = applyPending(server?.row, pending)
    if (row) await this.entityTable(entity).put(row)
    else await this.entityTable(entity).delete(id)
  }

  write<T>(work: () => Promise<T>): Promise<T> {
    return this.transaction('rw', this.tables, work)
  }
}
