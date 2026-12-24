import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  buildChordPro,
  deriveVersionFields,
  expandArrangement,
  parseChordPro,
  transposeChordPro,
  validateArrangement,
} from '@/lib/song-core/chordpro'

const dir = path.resolve('lib/song-core/__fixtures__')
const files = readdirSync(dir).filter((file) => /\.(cho|txt)$/.test(file))
const fixture = (name: string) => readFileSync(path.join(dir, name), 'utf8')
const trimLines = (text: string) => text.replace(/[^\S\n]+$/gm, '')
const labels = (text: string) => parseChordPro(text).sections.map((section) => section.label)

describe('fixtures', () => {
  it.each(files)('%s survives parse and build', (file) => {
    const text = fixture(file)
    expect(trimLines(buildChordPro(parseChordPro(text)))).toBe(trimLines(text))
  })

  it.each(files.filter((file) => file.endsWith('.cho')))(
    '%s comes back after transposing there and back',
    (file) => {
      const text = fixture(file).replace(/\[H/g, '[B').replace(/\/H/g, '/B')
      const key = parseChordPro(text).meta.key
      const there = transposeChordPro(text, key, key.endsWith('m') ? 'F#m' : 'E')
      expect(there).not.toBe(text)
      expect(transposeChordPro(there, key.endsWith('m') ? 'F#m' : 'E', key)).toBe(text)
    }
  )

  it('reads the Ukrainian song', () => {
    const song = parseChordPro(fixture('01-rankove-svitlo.cho'))
    expect(song.meta).toMatchObject({ title: 'Ранкове світло', key: 'D', tempo: '72', time: '4/4' })
    expect(song.sections.map((s) => s.label)).toEqual(['I', 'V1', 'C', 'V2', 'C', 'B', 'O'])
    expect(song.unknownChords).toEqual([])
  })

  it('reads the Russian song with German H, repeats and a plain comment', () => {
    const song = parseChordPro(fixture('02-tihaya-reka.cho'))
    expect(song.meta).toMatchObject({ title: 'Тихая река', capo: '2' })
    expect(song.sections.map((s) => s.label)).toEqual(['I', 'V1', 'C', 'V2', 'C', 'Inst', 'C', 'O'])
    expect(song.sections[2].lines).toContainEqual(
      expect.objectContaining({ kind: 'comment', text: 'тихо, без барабанов' })
    )
    expect(song.unknownChords).toEqual(['C7M', 'Em6/9'])
  })

  it('reads directive sections, joins a heading comment with the section and finds a new text', () => {
    const song = parseChordPro(fixture('04-doroha-dodomu.cho'))
    expect(song.sections.map((s) => [s.label, s.name])).toEqual([
      ['X', ''],
      ['V1', ''],
      ['C', 'Приспів'],
      ['V2', ''],
      ['C', ''],
      ['B', ''],
      ['C2', 'Приспів, останній'],
    ])
    expect(song.unknownChords).toEqual(['Fqux'])
  })
})

describe('parseChordPro', () => {
  it('puts chords at the start, inside a word and at the end of a line', () => {
    const [section] = parseChordPro('Сло[D]во і [A/C#]пісня[G]').sections
    expect(section.lines).toMatchObject([
      {
        kind: 'lyrics',
        segments: [
          { text: 'Сло' },
          { chord: { root: 'D' }, text: 'во і ' },
          { chord: { root: 'A', bass: 'C#' }, text: 'пісня' },
          { chord: { root: 'G' }, text: '' },
        ],
      },
    ])
  })

  it.each([
    ['Куплет 2', 'V2'],
    ['2 куплет', 'V2'],
    ['Припев:', 'C'],
    ['ПРИСПІВ', 'C'],
    ['Бридж', 'B'],
    ['Вступление', 'I'],
    ['Вступ', 'I'],
    ['Проигрыш', 'Inst'],
    ['Програш', 'Inst'],
    ['Концовка', 'O'],
    ['Кінцівка', 'O'],
    ['Verse 3', 'V3'],
    ['Chorus x2', 'C'],
    ['Bridge', 'B'],
    ['Intro', 'I'],
    ['Outro', 'O'],
  ])('recognizes the comment "%s" as %s', (name, label) => {
    expect(labels(`{comment: ${name}}\n[C]текст`)).toEqual([label])
  })

  it('does not take an ordinary comment for a section', () => {
    expect(labels('{c: Куплет 1}\nа\n{c: приспів грати голосніше}\nб')).toEqual(['V1'])
  })

  it('numbers different texts, reuses the label for the same text', () => {
    const text = '{soc}\n[C]а\n{eoc}\n{soc}\n[C]б\n{eoc}\n{soc}\n[C]а \n{eoc}\n{c: Приспів 2}'
    expect(labels(text)).toEqual(['C', 'C2', 'C', 'C2'])
    expect(labels('{c: Куплет}\nа\n{c: Куплет}\nб\n{c: Куплет 2}\nв')).toEqual(['V1', 'V2', 'V3'])
  })

  it('turns text outside sections into sections', () => {
    expect(labels('a\n{sov}\nb\n{eov}\n\nc')).toEqual(['X', 'V1', 'X2'])
    expect(parseChordPro('').sections).toEqual([])
  })

  it('takes the section name from a comment inside it', () => {
    const text = '{soc}\n{c: Приспів}\n[C]а\n{c: Приспів}\n{eoc}'
    const { sections } = parseChordPro(text)
    expect(sections).toMatchObject([{ label: 'C', name: 'Приспів' }])
    expect(buildChordPro(parseChordPro(text))).toBe(text)
  })

  it('keeps unknown directives, Windows line ends and unfinished brackets', () => {
    const text = '{x_custom: 1}\n{soc}\n[C незакритий [] {щось}\n{chorus}\n{eoc}\n{new_page}\n'
    const parsed = parseChordPro(text.replace(/\n/g, '\r\n'))
    expect(buildChordPro(parsed)).toBe(text)
    expect(parsed.unknownChords).toEqual([])
  })

  it('uses the palette', () => {
    expect(parseChordPro('[Fqux]а [Fqux]б [Zzz]').unknownChords).toEqual(['Fqux', 'Zzz'])
    expect(parseChordPro('[Fqux]а', { suffixes: ['qux'] }).unknownChords).toEqual([])
  })
})

describe('buildChordPro', () => {
  it('writes changed meta into its directive and adds missing meta on top', () => {
    const parsed = parseChordPro('{t: Стара}\n{key: D}\n[D]а\n{key: E}')
    parsed.meta = { ...parsed.meta, title: 'Нова', tempo: '80' }
    expect(buildChordPro(parsed)).toBe('{tempo: 80}\n{title: Нова}\n{key: D}\n[D]а\n{key: E}')
  })

  it('builds sections made in code', () => {
    const lines = parseChordPro('[D]а').sections[0].lines
    expect(
      buildChordPro({
        meta: { title: 'T' },
        unknownChords: [],
        sections: [
          { label: 'X', type: 'other', name: '', lines },
          {
            label: 'V1',
            type: 'verse',
            name: 'Куплет 1',
            lines: [{ kind: 'comment', text: 'тихо' }, { kind: 'empty' }],
          },
          { label: 'C', type: 'chorus', name: '', lines },
        ],
      })
    ).toBe(
      '{title: T}\n[D]а\n{start_of_verse: Куплет 1}\n{comment: тихо}\n\n{end_of_verse}\n{start_of_chorus}\n[D]а\n{end_of_chorus}'
    )
  })
})

describe('transposeChordPro', () => {
  const text = '{key: D}\n[D]а [Bm7/A]б [F#m]в [H7]г [Dadd9]д [Fqux]е [N.C.]'

  it('goes up to E with sharps and to F with flats', () => {
    expect(transposeChordPro(text, 'D', 'E')).toBe(
      '{key: E}\n[E]а [C#m7/B]б [G#m]в [C#7]г [Eadd9]д [Gqux]е [N.C.]'
    )
    expect(transposeChordPro('[D]а [G]б [Em]в', 'D', 'F')).toBe('[F]а [Bb]б [Gm]в')
  })

  it('returns the same text for the same key and shifts later key changes', () => {
    expect(transposeChordPro(text, 'D', 'D')).toBe(text)
    expect(transposeChordPro('{key: G}\n[G]\n{key: A}\n[A]\n{key: ?}', 'G', 'F')).toBe(
      '{key: F}\n[F]\n{key: G}\n[G]\n{key: ?}'
    )
    expect(transposeChordPro('[C#]а', 'C#', 'Db')).toBe('[Db]а')
  })
})

describe('arrangement', () => {
  const text =
    '{c: Куплет 1}\nа\n{c: Приспів}\nб\n{c: Куплет 2}\nв\n{c: Приспів}\n{c: Бридж}\nг\n{c: Приспів}'

  it('expands V1 C V2 C B C C', () => {
    const { sections } = parseChordPro(text)
    const order = ['V1', 'C', 'V2', 'C', 'B', 'C', 'C']
    const expanded = expandArrangement(sections, order)
    expect(expanded.map((s) => s.label)).toEqual(order)
    expect(expanded.every((s) => s.lines.some((line) => line.kind === 'lyrics'))).toBe(true)
  })

  it('falls back to the order of the text and reports labels without a section', () => {
    const { sections } = parseChordPro(text)
    expect(expandArrangement(sections, []).map((s) => s.label)).toEqual([
      'V1',
      'C',
      'V2',
      'C',
      'B',
      'C',
    ])
    expect(expandArrangement(sections, ['V1', 'O']).map((s) => s.label)).toEqual(['V1'])
    expect(validateArrangement(sections, ['V1', 'O', 'C3', 'O'])).toEqual(['O', 'C3'])
  })

  it('derives stored fields without duplicates and keeps an existing order', () => {
    const derived = deriveVersionFields(text)
    expect(derived.sections.map((s) => s.label)).toEqual(['V1', 'C', 'V2', 'B'])
    expect(derived.arrangement).toEqual(['V1', 'C', 'V2', 'C', 'B', 'C'])
    expect(Object.keys(derived.sections[0]).sort()).toEqual(['label', 'lines', 'name', 'type'])
    expect(JSON.parse(JSON.stringify(derived))).toEqual(derived)
    expect(deriveVersionFields(text, ['C', 'V1']).arrangement).toEqual(['C', 'V1'])
  })
})

it('song-core logic does not import React, Next.js or Supabase', () => {
  for (const folder of ['chords', 'chordpro']) {
    const root = path.resolve('lib/song-core', folder)
    for (const file of readdirSync(root)) {
      const source = readFileSync(path.join(root, file), 'utf8')
      expect(source).not.toMatch(/from '(react|next|@supabase|@\/)/)
    }
  }
})
