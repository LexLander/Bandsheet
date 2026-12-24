import { readFileSync, readdirSync } from 'node:fs'
import path from 'node:path'
import { PGlite } from '@electric-sql/pglite'
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto'
import { uuid_ossp } from '@electric-sql/pglite/contrib/uuid_ossp'

const MIGRATIONS = path.resolve('supabase/migrations')
const FIRST_CORE_MIGRATION = '025'

const fixture = (name: string) => readFileSync(path.resolve('tests/song-core', name), 'utf8')

/** Справжній Postgres у пам'яті з усіма міграціями проєкту. */
export async function createTestDb({ legacyData }: { legacyData: boolean }) {
  const db = await PGlite.create({ extensions: { pgcrypto, uuid_ossp } })
  await db.exec(fixture('supabase-stub.sql'))

  const files = readdirSync(MIGRATIONS)
    .filter((file) => file.endsWith('.sql'))
    .sort()
  let seeded = !legacyData
  for (const file of files) {
    if (!seeded && file >= FIRST_CORE_MIGRATION) {
      await db.exec(fixture('legacy-seed.sql'))
      seeded = true
    }
    await db.exec(readFileSync(path.join(MIGRATIONS, file), 'utf8'))
  }
  return db
}

/** Виконує запит від імені користувача, як це робить PostgREST. null = без входу. */
export async function queryAs<T>(
  db: PGlite,
  userId: string | null,
  sql: string,
  params: unknown[] = []
) {
  return db.transaction(async (tx) => {
    await tx.query(`select set_config('request.jwt.claim.sub', $1, true)`, [userId ?? ''])
    await tx.exec(`set local role ${userId ? 'authenticated' : 'anon'}`)
    return tx.query<T>(sql, params)
  })
}

export const users = {
  leaderA: '00000000-0000-0000-0000-0000000000a1',
  memberA: '00000000-0000-0000-0000-0000000000a2',
  deputyA: '00000000-0000-0000-0000-0000000000a3',
  leaderB: '00000000-0000-0000-0000-0000000000b1',
  outsider: '00000000-0000-0000-0000-0000000000c1',
}
export const groupA = '00000000-0000-0000-0000-00000000000a'
export const groupB = '00000000-0000-0000-0000-00000000000b'
