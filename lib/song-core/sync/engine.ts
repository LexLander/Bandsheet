// Рушій синхронізації: спершу відправляє outbox, потім отримує зміни після курсора.
// Не знає ні про Supabase, ні про React.

import { initialSyncState, type SongCoreDb, type SyncedEntity } from '../store/db'
import { selectBatch, type Operation, type PushResult, type Row } from './operations'

export type PullPage = {
  rows: { entity: SyncedEntity; row: Row }[]
  next_seq: number
  has_more: boolean
  scope: string
}

export type SyncTransport = {
  push(operations: Operation[]): Promise<PushResult[]>
  pull(sinceSeq: number): Promise<PullPage>
}

export class SyncEngine {
  private running: Promise<void> | null = null
  private again = false

  constructor(
    private readonly db: SongCoreDb,
    private readonly transport: SyncTransport
  ) {}

  /** Виклики під час роботи не запускають другий обмін, а додають ще одне коло після поточного. */
  sync(): Promise<void> {
    if (this.running) {
      this.again = true
      return this.running
    }
    this.running = this.loop().finally(() => {
      this.running = null
      this.again = false
    })
    return this.running
  }

  private async loop() {
    do {
      this.again = false
      await this.exclusive(async () => {
        await this.push()
        await this.pull()
      })
    } while (this.again)
  }

  /** Вкладки одного браузера мають спільну базу, тому синхронізуються по черзі. */
  private async exclusive(work: () => Promise<void>) {
    if (typeof navigator !== 'undefined' && navigator.locks) {
      await navigator.locks.request(this.db.name, work)
    } else {
      await work()
    }
  }

  private async push() {
    for (;;) {
      // Позначка sent ставиться до відправки: якщо відповідь загубиться, операцію
      // повторять з тим самим op_id і змістом, а нові правки стануть окремою операцією.
      const batch = await this.db.write(async () => {
        const selected = selectBatch(await this.db.outbox.orderBy('seq').toArray())
        await Promise.all(selected.map((entry) => this.db.outbox.update(entry.seq!, { sent: 1 })))
        return selected
      })
      if (batch.length === 0) return

      const results = await this.transport.push(
        batch.map(({ op_id, entity, entity_id, base_rev, fields, author_id, created_at }) => ({
          op_id,
          entity,
          entity_id,
          base_rev,
          fields,
          author_id,
          created_at,
        }))
      )
      const byId = new Map(results.map((result) => [result.op_id, result]))
      if (!batch.every((entry) => byId.has(entry.op_id))) {
        throw new Error('sync_push returned an incomplete result')
      }
      await this.db.write(async () => {
        for (const entry of batch) await this.acknowledge(entry, byId.get(entry.op_id)!)
      })
    }
  }

  private async acknowledge(entry: Operation & { seq?: number }, result: PushResult) {
    const { entity, entity_id: id } = entry
    await this.db.outbox.delete(entry.seq!)

    if (result.row) {
      await this.putServerRow(entity, result.row)
      // rev виріс рівно на нашу правку: чужих змін не було, тож пізніші локальні правки
      // зроблені вже від цієї версії. Інакше лишаємо старий base_rev, і сервер бачить розходження.
      const rev = result.row.rev as number
      if (rev === entry.base_rev + 1) {
        for (const later of await this.db.pendingFor(entity, id)) {
          await this.db.outbox.update(later.seq!, { base_rev: rev })
        }
      }
    }
    if (result.status === 'rejected' || result.issues) {
      const { op_id, base_rev, fields, author_id, created_at } = entry
      await this.db.rejected.put({
        op_id,
        entity,
        entity_id: id,
        base_rev,
        fields,
        author_id,
        created_at,
        error: result.error ?? (result.issues ? 'not_published' : 'rejected'),
        ...(result.issues ? { issues: result.issues } : {}),
      })
    }
    await this.db.refreshRow(entity, id)
  }

  private async pull() {
    for (;;) {
      const state = (await this.db.sync_state.get('main')) ?? initialSyncState
      const page = await this.transport.pull(state.server_seq)

      const hasMore = await this.db.write(async () => {
        if (state.scope !== null && state.scope !== page.scope) {
          // Доступ змінився: пройти все з початку, а потім прибрати те, чого не прийшло.
          await this.db.sync_state.put({
            key: 'main',
            server_seq: 0,
            scope: page.scope,
            generation: state.generation + 1,
            resync: true,
          })
          return true
        }

        await this.db.sync_state.put({
          ...state,
          server_seq: page.next_seq,
          scope: page.scope,
          resync: state.resync && page.has_more,
        })
        for (const { entity, row } of page.rows) {
          await this.putServerRow(entity, row)
          await this.db.refreshRow(entity, row.id)
        }
        if (state.resync && !page.has_more) await this.dropStaleRows(state.generation)
        return page.has_more
      })
      if (!hasMore) return
    }
  }

  private async putServerRow(entity: SyncedEntity, row: Row) {
    const known = await this.db.server_rows.get([entity, row.id])
    const newer = !known || (row.server_seq as number) >= (known.row.server_seq as number)
    const { generation } = (await this.db.sync_state.get('main')) ?? initialSyncState
    await this.db.server_rows.put({ entity, id: row.id, row: newer ? row : known.row, generation })
  }

  private async dropStaleRows(generation: number) {
    const stale = await this.db.server_rows.where('generation').below(generation).toArray()
    for (const { entity, id } of stale) {
      await this.db.server_rows.delete([entity, id])
      await this.db.refreshRow(entity, id)
    }
  }
}
