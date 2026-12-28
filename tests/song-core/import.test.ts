import { readFileSync } from 'node:fs'
import { strToU8, zipSync } from 'fflate'
import { describe, expect, it } from 'vitest'
import { deriveVersionFields } from '@/lib/song-core/chordpro'
import { findDuplicate, importSong, readSongFile, titleFromFileName } from '@/lib/song-core/import'

const body = (...lines: string[]) => importSong(lines.join('\n')).chordpro

describe('chords over lyrics', () => {
  it('puts chords into the words, finds sections, title and key', () => {
    const song = importSong(
      [
        'Вечірня пісня',
        '',
        'Куплет 1',
        '      Am            F',
        'Сонце сідає за синій гай,',
        'C               G/B',
        'Пташка додому летить.',
        '',
        '[Приспів:]',
        'F        G       Am',
        'Спочинь, моя земле, засинай,',
      ].join('\n')
    )
    expect(song).toMatchObject({ title: 'Вечірня пісня', language: 'uk', key: null })
    expect(song.suggestedKey).toBe('Am')
    expect(song.chordpro).toBe(
      [
        '{comment: Куплет 1}',
        'Сонце [Am]сідає за синій [F]гай,',
        '[C]Пташка додому ле[G/B]тить.',
        '',
        '{comment: Приспів}',
        '[F]Спочинь, [G]моя зем[Am]ле, засинай,',
      ].join('\n')
    )
  })

  it('spreads chords over words when their spacing was lost', () => {
    expect(body('\t\tDm Gm F Am', '\t\tТихо, тихо, ніч настала знов')).toBe(
      '[Dm]Тихо, [Gm]тихо, [F]ніч [Am]настала знов'
    )
  })

  it('reads Cyrillic lookalikes, joined chords, dashes and bars', () => {
    expect(body('С | Аm | DH | -- // G')).toBe('[C] [Am] [D] [B] [G]')
    expect(body('Hm --- Hm7/F# -- // --')).toBe('[Bm] [Bm7/F#]')
  })

  it('does not take words for chords', () => {
    expect(body('А я співаю')).toBe('А я співаю')
    expect(body('Аве Марія', 'Add more')).toBe('Аве Марія\nAdd more')
  })

  it('keeps notes, labelled chords and verse numbers', () => {
    expect(body('1. Перший рядок', '1: Am | F', 'Куплет Gm C | Dm', 'G D C Bass:(C-H-A)')).toBe(
      [
        '{comment: Куплет 1}',
        'Перший рядок',
        '1: [Am] [F]',
        '{comment: Куплет}',
        '[Gm] [C] [Dm]',
        '[G] [D] [C] Bass:(C-H-A)',
      ].join('\n')
    )
  })

  it('takes tempo, time and key only when they are written', () => {
    const song = importSong('Тональність: D\nТемп: 72\nРозмір 6/8\n\nD   G\nСлово за словом')
    expect(song).toMatchObject({ key: 'D', tempo: 72, time: '6/8', capo: null })
    expect(importSong('D   G\nСлово за словом')).toMatchObject({
      key: null,
      tempo: null,
      time: null,
    })
  })
})

describe('notation', () => {
  it('reads B as B flat next to H, and lets the user change it', () => {
    const text = 'F   B   Hdim  C\nОдин два три чотири'
    expect(importSong(text)).toMatchObject({ hasPlainB: true, flatB: true })
    expect(importSong(text).chordpro).toContain('[Bb]')
    expect(importSong(text, { flatB: false }).chordpro).toContain('[B]')
  })

  it('keeps B natural in sharp keys', () => {
    expect(importSong('E   A   B   E\nОдин два три чотири')).toMatchObject({
      flatB: false,
      suggestedKey: 'E',
    })
  })

  it('converts capo shapes to sounding chords and never sets the key itself', () => {
    const text = 'Капо 2\nKey: G\nG   C   D   G\nОдин два три чотири'
    const song = importSong(text)
    expect(song).toMatchObject({ capo: 2, capoShapes: true, key: null, suggestedKey: 'A' })
    expect(song.chordpro).toBe('[A]Один [D]два [E]три [A]чотири')
    expect(importSong(text, { capoShapes: false }).suggestedKey).toBe('G')
  })
})

it('keeps ChordPro as it is and lists unknown chords', () => {
  const text = '{title: Пісня}\n{key: Hm}\n{tempo: 90}\n{soc}\n[Hm]Слова [Gqux]далі\n{eoc}'
  const song = importSong(text, { fileName: 'інша назва.cho' })
  expect(song).toMatchObject({ title: 'Пісня', key: 'Bm', tempo: 90, unknownChords: ['Gqux'] })
  expect(song.chordpro).toBe(
    '{title: Пісня}\n{key: Bm}\n{tempo: 90}\n{soc}\n[Bm]Слова [Gqux]далі\n{eoc}'
  )
})

it('reads a WorshipTools export', () => {
  const source = readFileSync('lib/song-core/__fixtures__/06-worshiptools.cho')
  const [file] = readSongFile('Тиша.cho', new Uint8Array(source))
  const song = importSong('text' in file ? file.text : '', { fileName: file.name })
  expect(song).toMatchObject({
    title: 'Тиша',
    authors: ['Тестовий гурт'],
    key: 'C',
    tempo: 70,
    language: 'uk',
    unknownChords: [],
  })
  expect(song.chordpro).toBe(source.toString().trimEnd())

  // Приспів і другий куплет повторюються з іншим останнім акордом: це окремі варіанти.
  const { sections, arrangement } = deriveVersionFields(song.chordpro)
  expect(arrangement).toEqual(['I', 'V1', 'C', 'V2', 'C2', 'C', 'Inst', 'V3'])
  expect(sections.map(({ type, name }) => [type, name])).toEqual([
    ['intro', 'Інтро'],
    ['verse', 'Куплет 1'],
    ['chorus', 'Приспів'],
    ['verse', 'Куплет 2'],
    ['chorus', 'Приспів'],
    ['interlude', 'Програш'],
    ['verse', 'Куплет 2'],
  ])
  const chords = (index: number) =>
    sections[index].lines.flatMap((line) =>
      line.kind === 'lyrics' ? [line.segments.map(({ chord }) => chord?.raw)] : []
    )
  expect(chords(0)).toEqual([['F', 'Am', 'Gsus4', 'G']])
  expect(chords(5)).toHaveLength(2)
})

it('collects authors from standard directives without repeats', () => {
  const text = '{artist: Гурт}\n{composer: Іван, Олена}\n{lyricist: Олена}\n[C]Слова'
  expect(importSong(text).authors).toEqual(['Гурт', 'Іван', 'Олена'])
})

it('makes a title from the file name', () => {
  expect(titleFromFileName('пісні/Тихий вечір акорди.docx')).toBe('Тихий вечір')
  expect(titleFromFileName('Акорди.txt')).toBe('Акорди')
})

describe('files', () => {
  const document = `<w:document><w:body>
    <w:p><w:pPr><w:tabs><w:tab w:val="left"/></w:tabs></w:pPr><w:r><w:t>Am  &amp; C</w:t></w:r></w:p>
    <w:p><w:r><w:t xml:space="preserve">Сло</w:t></w:r><w:r><w:tab/><w:t>во</w:t><w:br/><w:t>два</w:t></w:r></w:p>
    <w:p/></w:body></w:document>`
  const docx = zipSync({ 'word/document.xml': strToU8(document) })

  it('reads .docx paragraphs, tabs and line breaks', () => {
    expect(readSongFile('a.docx', docx)).toEqual([
      { name: 'a.docx', text: 'Am  & C\nСло\tво\nдва\n\n' },
    ])
  })

  it('reads text in UTF-8 and Windows-1251', () => {
    const bytes = Uint8Array.of(0xcf, 0xb3, 0xf1, 0xed, 0xff)
    expect(readSongFile('a.txt', bytes)).toEqual([{ name: 'a.txt', text: 'Пісня' }])
    expect(readSongFile('a.cho', strToU8('Пісня'))).toEqual([{ name: 'a.cho', text: 'Пісня' }])
  })

  it('reads songs from an archive and reports what it could not read', () => {
    const archive = zipSync({
      'Пісні/a.docx': docx,
      'Пісні/broken.docx': strToU8('not a zip'),
      'Пісні/~$a.docx': strToU8('lock'),
      '__MACOSX/a.docx': strToU8('x'),
      'photo.jpg': strToU8('x'),
    })
    expect(readSongFile('all.zip', archive)).toEqual([
      expect.objectContaining({ name: 'Пісні/a.docx' }),
      { name: 'Пісні/broken.docx', error: 'damaged' },
    ])
    expect(readSongFile('a.pdf', docx)).toEqual([{ name: 'a.pdf', error: 'unsupported' }])
    expect(readSongFile('a.txt', strToU8(' \n'))).toEqual([{ name: 'a.txt', error: 'empty' }])
  })
})

describe('duplicates', () => {
  const songs = [
    { id: 'a', title: 'Тихий вечір' },
    { id: 'b', title: 'Ранок' },
  ]
  const versions = [{ song_id: 'b', chordpro: '{comment: Куплет}\n[C]Сонце встає [G]над полем' }]

  it('matches by title, then by first line', () => {
    expect(findDuplicate({ title: 'тихий  вечір!', chordpro: '' }, songs, versions)).toEqual({
      songId: 'a',
      reason: 'title',
    })
    const chordpro = 'Сонце [D]встає над полем'
    expect(findDuplicate({ title: 'Нова', chordpro }, songs, versions)).toEqual({
      songId: 'b',
      reason: 'first_line',
    })
    expect(findDuplicate({ title: 'Нова', chordpro: 'Алілуя' }, songs, versions)).toBeNull()
  })
})
