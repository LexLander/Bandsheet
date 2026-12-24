// Операції над локальною копією: чисті функції, без сховища й мережі.
// Правило конфліктів тут навмисно не дублюється: його застосовує сервер
// (core_merge_operation у міграції 028), однаково для всіх клієнтів.

import type { EntityType, ProposalPatch } from '../model'
import type { Issue } from '../validate'

export type Row = Record<string, unknown> & { id: string }

export type Operation = {
  op_id: string
  entity: EntityType
  entity_id: string
  /** rev, який бачив користувач; 0 для запису, якого на сервері ще немає. */
  base_rev: number
  fields: ProposalPatch
  author_id: string
  created_at: string
}

export type PushResult = {
  op_id: string
  status: 'applied' | 'partial' | 'proposed' | 'rejected'
  proposal_id?: string
  error?: string
  /** Чому пісня лишилася чернеткою, хоча правка мала б залишити чи зробити її опублікованою. */
  issues?: Issue[]
  row?: Row
}

/** Глибоке порівняння JSON-значень; порядок ключів об'єкта не важливий. */
export function sameValue(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false
  if (Array.isArray(a) !== Array.isArray(b)) return false
  const left = a as Record<string, unknown>
  const right = b as Record<string, unknown>
  const keys = Object.keys(left)
  return (
    keys.length === Object.keys(right).length &&
    keys.every((key) => key in right && sameValue(left[key], right[key]))
  )
}

/**
 * Лише ті поля, що справді змінилися, з попереднім і новим значенням.
 * seen — значення, які користувач бачив, коли почав правити: якщо рядок за цей час оновився
 * з сервера, це має стати розбіжністю, а не мовчазним перезаписом.
 */
export function diffFields(
  row: Row,
  changes: Record<string, unknown>,
  seen: Record<string, unknown> = {}
): ProposalPatch {
  const fields: ProposalPatch = {}
  for (const [name, value] of Object.entries(changes)) {
    if (value === undefined) continue
    const current = row[name] ?? null
    const base = name in seen ? (seen[name] ?? null) : current
    if (!sameValue(base, value) && !sameValue(current, value)) fields[name] = { base, value }
  }
  return fields
}

/**
 * Додає нову правку до ще не відправленої: попереднє значення лишається першим, нове — останнім.
 * Поле, яке повернули до початкового значення, з правки зникає (крім створення запису).
 */
export function combineFields(
  earlier: ProposalPatch,
  later: ProposalPatch,
  isCreate: boolean
): ProposalPatch {
  const result = { ...earlier }
  for (const [name, change] of Object.entries(later)) {
    const base = name in earlier ? earlier[name].base : change.base
    if (!isCreate && sameValue(base, change.value)) delete result[name]
    else result[name] = { base, value: change.value }
  }
  return result
}

/** Те, що бачить користувач: рядок сервера плюс власні невідправлені правки. */
export function applyPending(server: Row | undefined, pending: Operation[]): Row | null {
  let row = server ?? null
  for (const operation of pending) {
    if (!row) {
      // Без created_at це не створення, а правка запису, якого вже немає.
      if (operation.base_rev !== 0 || !('created_at' in operation.fields)) continue
      row = {
        id: operation.entity_id,
        rev: 0,
        server_seq: 0,
        updated_at: operation.created_at,
        updated_by: operation.author_id,
        deleted_at: null,
      }
    }
    row = { ...row }
    for (const [name, change] of Object.entries(operation.fields)) row[name] = change.value
  }
  return row
}

const PUSH_ORDER: EntityType[] = ['song', 'song_version', 'media_item', 'setlist', 'setlist_item']

/** Публікація наявного запису (не його створення). */
export const isPublish = (operation: Pick<Operation, 'entity' | 'fields'>) =>
  operation.entity === 'song' &&
  operation.fields.status?.value === 'published' &&
  !('created_at' in operation.fields)

/**
 * Одна пачка для sync_push: щонайбільше одна (найстаріша) операція на запис,
 * батьківські записи раніше за дочірні. Решта піде наступною пачкою з оновленим base_rev.
 * Публікація чекає на раніші правки версій: сервер перевіряє пісню разом із її текстом.
 */
export function selectBatch<T extends Operation>(queue: T[], limit = 100): T[] {
  const oldest = new Map<string, T>()
  const waiting = new Set<T>()
  let versionsAhead = false
  for (const operation of queue) {
    const key = `${operation.entity}:${operation.entity_id}`
    if (!oldest.has(key)) oldest.set(key, operation)
    if (operation.entity === 'song_version') versionsAhead = true
    else if (versionsAhead && isPublish(operation)) waiting.add(operation)
  }
  return [...oldest.values()]
    .filter((operation) => !waiting.has(operation))
    .sort((a, b) => PUSH_ORDER.indexOf(a.entity) - PUSH_ORDER.indexOf(b.entity))
    .slice(0, limit)
}
