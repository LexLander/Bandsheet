import type { PGlite } from '@electric-sql/pglite'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createTestDb, groupA, groupB, queryAs, users } from './db'

describe('security hardening', () => {
  let db: PGlite
  const as = (user: string | null, sql: string, params: unknown[] = []) =>
    queryAs<Record<string, unknown>>(db, user, sql, params)
  const denied = (user: string | null, sql: string, params: unknown[] = []) =>
    expect(as(user, sql, params)).rejects.toThrow(/permission denied/)
  const invite = async (invited: string | null) => {
    const { rows } = await db.query<{ token: string }>(
      `insert into invitations (group_id, email, invited_user_id) values ($1, 'x@test', $2)
       returning token`,
      [groupB, invited]
    )
    return rows[0].token
  }

  beforeAll(async () => {
    db = await createTestDb({ legacyData: true })
    await db.exec(`insert into site_settings (id, value)
      values ('ai_api_key', 'secret'), ('app_name', 'BandSheet')
      on conflict (id) do update set value = excluded.value`)
  }, 60_000)
  afterAll(() => db?.close())

  it.each([
    `platform_role = 'admin'`,
    'is_root_admin = true',
    'plan_id = null',
    'plan_expires_at = null',
    'is_blocked = false',
    `email = 'leader@test'`,
  ])('does not let a user set %s', async (change) => {
    await denied(users.outsider, `update profiles set ${change} where id = $1`, [users.outsider])
  })

  it('keeps privileged columns out of a new profile', async () => {
    await denied(users.outsider, `insert into profiles (id, platform_role) values ($1, 'admin')`, [
      users.outsider,
    ])
  })

  it('still lets users edit their own profile and nobody else’s', async () => {
    const own = await as(
      users.outsider,
      `insert into profiles (id, name) values ($1, 'Нове') on conflict (id)
       do update set id = excluded.id, name = excluded.name returning name`,
      [users.outsider]
    )
    expect(own.rows).toEqual([{ name: 'Нове' }])
    const edit = `update profiles set bio = 'Б', settings = '{}' where id = $1 returning id`
    expect((await as(users.outsider, edit, [users.outsider])).rows).toHaveLength(1)
    expect((await as(users.outsider, edit, [users.leaderA])).rows).toHaveLength(0)
  })

  it('guards privileged columns even if table rights are restored', async () => {
    await db.exec('begin; grant insert, update on profiles to authenticated')
    try {
      await db.query(`select set_config('request.jwt.claim.sub', $1, true)`, [users.outsider])
      await db.exec('set local role authenticated')
      await expect(
        db.query(`update profiles set platform_role = 'admin' where id = $1`, [users.outsider])
      ).rejects.toThrow(/not allowed/)
    } finally {
      await db.exec('rollback')
    }
  })

  it('creates a profile for a new account', async () => {
    const id = '00000000-0000-0000-0000-0000000000d1'
    await db.query(`insert into auth.users (id, email) values ($1, 'new@test')`, [id])
    const { rows } = await db.query('select email from profiles where id = $1', [id])
    expect(rows).toEqual([{ email: 'new@test' }])
  })

  it('shows an invitation by its token only', async () => {
    const token = await invite(users.outsider)
    await denied(null, 'select token from invitations')
    expect((await as(users.memberA, 'select token from invitations')).rows).toEqual([])
    const read = 'select * from invitation_by_token($1)'
    expect((await as(null, read, [token])).rows).toMatchObject([
      { email: 'x@test', role: 'member', status: 'pending', is_for_caller: false },
    ])
    expect((await as(users.outsider, read, [token])).rows[0].is_for_caller).toBe(true)
    expect((await as(null, read, ['wrong'])).rows).toEqual([])
    await db.query(`delete from invitations where token = $1`, [token])
  })

  it('accepts an invitation only on behalf of the caller', async () => {
    const token = await invite(null)
    const accept = 'select accept_invitation($1, $2) as id'
    await denied(null, accept, [token, users.outsider])
    await expect(as(users.memberA, accept, [token, users.outsider])).rejects.toThrow(/yourself/)
    expect((await as(users.outsider, accept, [token, users.outsider])).rows).toEqual([
      { id: groupB },
    ])
  })

  it('finds recent groups of the caller only', async () => {
    await db.query('update groups set created_at = now() where id = $1', [groupA])
    const find = `select id from find_recent_group_by_leader_name($1,
      (select name from groups where id = $2), 30)`
    expect((await as(users.leaderA, find, [users.leaderA, groupA])).rows).toEqual([{ id: groupA }])
    const name = (
      await db.query<{ name: string }>('select name from groups where id = $1', [groupA])
    ).rows[0].name
    const other = 'select id from find_recent_group_by_leader_name($1, $2, 30)'
    expect((await as(users.outsider, other, [users.leaderA, name])).rows).toEqual([])
  })

  it('hides the AI key from everyone but the server', async () => {
    for (const user of [null, users.outsider]) {
      const { rows } = await as(user, 'select id from site_settings')
      expect(rows).toContainEqual({ id: 'app_name' })
      expect(rows).not.toContainEqual({ id: 'ai_api_key' })
    }
  })

  it('lets only the server trust an admin device', async () => {
    await denied(
      users.leaderA,
      `insert into admin_device_registry (admin_id, device_hash, is_trusted) values ($1, 'd', true)`,
      [users.leaderA]
    )
  })

  it('keeps old setlists and their triggers working for editors', async () => {
    const { rows } = await db.query<{ id: string }>(
      `with event as (
         insert into events (group_id, name, created_by) values ($1, 'Подія', $2) returning id
       ), list as (
         insert into setlists (event_id, updated_at) select id, 'epoch' from event returning id
       ) select id from list`,
      [groupA, users.leaderA]
    )
    const song = await db.query<{ id: string }>('select id from songs_public limit 1')
    await as(
      users.deputyA,
      `insert into setlist_items (setlist_id, song_id, song_source, position) values ($1, $2, 'public', 1)`,
      [rows[0].id, song.rows[0].id]
    )
    const after = await db.query<{ fresh: boolean }>(
      `select updated_at > 'epoch' as fresh from setlists where id = $1`,
      [rows[0].id]
    )
    expect(after.rows).toEqual([{ fresh: true }])
  })

  it('leaves guests with public tables and functions only', async () => {
    const { rows: tables } = await db.query<{ name: string; writable: boolean }>(`
      select c.relname as name,
        has_table_privilege('anon', c.oid, 'insert, update, delete, truncate') as writable
      from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind = 'r'
        and has_table_privilege('anon', c.oid, 'select, insert, update, delete, truncate')
      order by 1`)
    expect(tables.map((table) => table.name)).toEqual([
      'i18n_languages',
      'i18n_values',
      'i18n_variables',
      'media_items',
      'site_settings',
      'song_versions',
      'songs',
      'songs_public',
    ])
    expect(tables.filter((table) => table.writable)).toEqual([])

    const { rows: functions } = await db.query<{ name: string }>(`
      select p.proname as name from pg_proc p
      where p.pronamespace = 'public'::regnamespace and has_function_privilege('anon', p.oid, 'execute')
        and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e')
      order by 1`)
    expect(functions.map((fn) => fn.name)).toEqual([
      'core_media_song',
      'invitation_by_token',
      'shared_setlist',
    ])
  })

  it('fixes search_path on every function of the project', async () => {
    const { rows } = await db.query(`
      select p.proname from pg_proc p
      where p.pronamespace = 'public'::regnamespace
        and not coalesce(array_to_string(p.proconfig, ',') like '%search_path=%', false)
        and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e')`)
    expect(rows).toEqual([])
  })
})
