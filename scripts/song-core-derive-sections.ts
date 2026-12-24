// Заповнює sections і порожній arrangement у версій перенесених пісень.
//   npm run song-core:sections              лише звіт, база не змінюється
//   npm run song-core:sections -- --write   записати
// Повторний запуск змінює тільки те, що не відповідає тексту.

import path from 'node:path'
import { loadEnvConfig } from '@next/env'
import { planVersionBackfill } from '../lib/song-core/chordpro/backfill'
import type { SongVersion } from '../lib/song-core/model'
import { createAdminClient } from '../lib/supabase/admin'

loadEnvConfig(path.resolve(process.cwd()))

const PAGE = 200

type Row = Pick<
  SongVersion,
  'id' | 'rev' | 'chordpro' | 'sections' | 'arrangement' | 'chord_overrides'
> & { songs: { title: string } }

async function main() {
  const write = process.argv.includes('--write')
  const admin = createAdminClient()
  const report = {
    mode: write ? 'write' : 'dry-run',
    versions: 0,
    toUpdate: 0,
    updated: 0,
    skippedChangedMeanwhile: 0,
    withoutText: 0,
    songsWithUnknownChords: [] as { title: string; chords: string[] }[],
  }

  let lastId = '00000000-0000-0000-0000-000000000000'
  for (;;) {
    const { data, error } = await admin
      .from('song_versions')
      .select('id, rev, chordpro, sections, arrangement, chord_overrides, songs!inner(title)')
      .not('songs.legacy_id', 'is', null)
      .is('deleted_at', null)
      .gt('id', lastId)
      .order('id')
      .limit(PAGE)
    if (error) throw new Error(error.message)
    const rows = (data ?? []) as unknown as Row[]

    for (const row of rows) {
      report.versions += 1
      if (!row.chordpro.trim()) report.withoutText += 1
      const { update, unknownChords } = planVersionBackfill(row)
      if (unknownChords.length > 0) {
        report.songsWithUnknownChords.push({ title: row.songs.title, chords: unknownChords })
      }
      if (!update) continue
      report.toUpdate += 1
      if (!write) continue

      // rev у фільтрі: не перезаписати правку, зроблену під час роботи скрипта.
      const { data: saved, error: saveError } = await admin
        .from('song_versions')
        .update(update)
        .eq('id', row.id)
        .eq('rev', row.rev)
        .select('id')
      if (saveError) throw new Error(`${row.songs.title}: ${saveError.message}`)
      if (saved.length > 0) report.updated += 1
      else report.skippedChangedMeanwhile += 1
    }

    if (rows.length < PAGE) break
    lastId = rows[rows.length - 1].id
  }

  process.stdout.write(
    `${JSON.stringify({ ...report, unknownChordSongs: report.songsWithUnknownChords.length }, null, 2)}\n`
  )
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
