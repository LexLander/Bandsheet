import type { PGlite } from '@electric-sql/pglite'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type {
  EditProposal,
  MediaItem,
  Setlist,
  SetlistItem,
  Song,
  SongVersion,
  SyncFields,
} from '@/lib/song-core/model'
import { createTestDb } from './db'

// Record<keyof T, 1> змушує tsc перевірити повноту списку, а тест порівнює його з базою.
type Columns<T> = Record<keyof T, 1>

const sync: Columns<SyncFields> = {
  id: 1,
  rev: 1,
  server_seq: 1,
  created_at: 1,
  updated_at: 1,
  updated_by: 1,
  deleted_at: 1,
}
const songs: Columns<Song> = {
  ...sync,
  group_id: 1,
  owner_id: 1,
  title: 1,
  authors: 1,
  original_key: 1,
  tempo_bpm: 1,
  time_signature: 1,
  tags: 1,
  ccli: 1,
  status: 1,
  visibility: 1,
  legacy_id: 1,
}
const song_versions: Columns<SongVersion> = {
  ...sync,
  song_id: 1,
  language: 1,
  kind: 1,
  label: 1,
  key: 1,
  capo: 1,
  chordpro: 1,
  sections: 1,
  arrangement: 1,
  chord_overrides: 1,
}
const media_items: Columns<MediaItem> = {
  ...sync,
  song_id: 1,
  version_id: 1,
  kind: 1,
  title: 1,
  source: 1,
  key: 1,
  tempo_bpm: 1,
  stems: 1,
  uploaded_by: 1,
}
const core_setlists: Columns<Setlist> = {
  ...sync,
  group_id: 1,
  title: 1,
  starts_at: 1,
  leader_id: 1,
  status: 1,
  legacy_id: 1,
}
const core_setlist_items: Columns<SetlistItem> = {
  ...sync,
  setlist_id: 1,
  version_id: 1,
  position: 1,
  key_override: 1,
  arrangement_override: 1,
  tempo_override: 1,
  media_ids: 1,
  note: 1,
  segue: 1,
  legacy_id: 1,
}
const edit_proposals: Columns<EditProposal> = {
  ...sync,
  entity_type: 1,
  entity_id: 1,
  base_rev: 1,
  patch: 1,
  reason: 1,
  author_id: 1,
  group_id: 1,
  status: 1,
  resolved_by: 1,
  resolved_at: 1,
}

describe('song core schema on an empty database', () => {
  let db: PGlite

  beforeAll(async () => {
    db = await createTestDb({ legacyData: false })
  }, 60_000)
  afterAll(() => db?.close())

  it.each(
    Object.entries({
      songs,
      song_versions,
      media_items,
      core_setlists,
      core_setlist_items,
      edit_proposals,
    })
  )('%s has exactly the columns of its TypeScript type', async (table, columns) => {
    const { rows } = await db.query<{ column_name: string }>(
      `select column_name from information_schema.columns
       where table_schema = 'public' and table_name = $1`,
      [table]
    )
    expect(rows.map((row) => row.column_name).sort()).toEqual(Object.keys(columns).sort())
  })

  it('imports nothing when there are no old songs', async () => {
    const { rows } = await db.query<{ n: number }>('select count(*)::int as n from songs')
    expect(rows[0].n).toBe(0)
  })

  it('maintains rev and server_seq itself and shares one sequence between tables', async () => {
    const song = await db.query<{ id: string; rev: number; server_seq: number }>(
      `insert into songs (title, rev, server_seq) values ('x', 50, 1) returning id, rev, server_seq`
    )
    const { id, rev, server_seq } = song.rows[0]
    expect(rev).toBe(1)

    const version = await db.query<{ server_seq: number }>(
      `insert into song_versions (song_id, language) values ($1, 'uk') returning server_seq`,
      [id]
    )
    expect(version.rows[0].server_seq).toBeGreaterThan(server_seq)

    const updated = await db.query<{ rev: number; server_seq: number }>(
      `update songs set title = 'y', rev = 99 where id = $1 returning rev, server_seq`,
      [id]
    )
    expect(updated.rows[0].rev).toBe(2)
    expect(updated.rows[0].server_seq).toBeGreaterThan(version.rows[0].server_seq)
  })

  it('accepts multitracks only as links', async () => {
    const { rows } = await db.query<{ id: string }>(
      `insert into songs (title) values ('m') returning id`
    )
    const add = (source: object) =>
      db.query(
        `insert into media_items (song_id, kind, title, source) values ($1, 'multitrack', 't', $2)`,
        [rows[0].id, JSON.stringify(source)]
      )
    await expect(add({ type: 'link', url: 'https://example.com/stems' })).resolves.toBeDefined()
    await expect(add({ type: 'upload', storageKey: 'k', sizeBytes: 1 })).rejects.toThrow(
      /media_items_multitrack_is_link/
    )
    await expect(add({ type: 'link' })).rejects.toThrow(/media_items_source_shape/)
  })
})
