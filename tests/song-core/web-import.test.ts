import { describe, expect, it, vi } from 'vitest'
import { deriveVersionFields } from '@/lib/song-core/chordpro'
import { importSong } from '@/lib/song-core/import'
import { fetchSongPage } from '@/lib/song-core/import/fetchPage'
import { parseSongUrl } from '@/lib/song-core/import/songSites'
import { readWebSong } from '@/lib/song-core/import/webPage'

const page = (body: string, head = '<title>Тихий ранок - Гурт | Сайт пісень</title>') => `
  <!doctype html><html><head><meta charset="utf-8">${head}</head><body>
  <header><nav><a href="/a">A</a> <a href="/b">B</a> <a href="/c">C</a> <a>D</a><br>Пісні</nav></header>
  <script>var x = "Am C G"</script>
  <main>${body}</main>
  <aside><p>Am C G<br>Схожа пісня</p></aside>
  <footer>Про сайт</footer></body></html>`
const expected = [
  '{comment: Куплет 1}',
  '[Am]Тихий ранок [F]над рікою',
  '[C]Сонце встало [G]за горою',
  '',
  '{comment: Приспів}',
  '[F]Співай, [G]земле, [Am]зі мною',
].join('\n')
const chordpro = (html: string) => importSong(readWebSong(html)!.text).chordpro

const over = `Куплет 1:
Am          F
Тихий ранок над рікою
C            G
Сонце встало за горою

Приспів:
F       G      Am
Співай, земле, зі мною`

describe('readWebSong', () => {
  it('reads <pre> and takes the title from the heading', () => {
    const html = page(`<h1>Тихий ранок (аккорды)</h1><p>Додано вчора</p><pre>${over}</pre>`)
    expect(readWebSong(html)).toEqual({ title: 'Тихий ранок (аккорды)', text: over })
    expect(chordpro(html)).toBe(expected)
  })

  it('keeps chord positions when the site preserves spaces with CSS', () => {
    const marked = over.replace(/\b(Am|F|C|G)\b/g, '<span class="chord">$1</span>')
    expect(chordpro(page(`<div id="text">${marked}</div>`))).toBe(expected)
    expect(chordpro(page(`<div>${over.replace(/\n/g, '<br>\n')}</div>`))).toBe(expected)
  })

  it('reads lines separated by <br> with non-breaking spaces', () => {
    const lines = over.replace(/ {2}/g, '&nbsp;&nbsp;').split('\n')
    expect(chordpro(page(`<div>\n      ${lines.join('<br>')}\n    </div>`))).toBe(expected)
  })

  it('reads chords marked inside the words', () => {
    const html = page(`<div class="song">
      <p>Куплет 1:<br><b class="chord">Am</b>Тихий ранок <b class="chord">F</b>над рікою<br>
      <b class="chord">C</b>Сонце встало <b class="chord">G</b>за горою</p>
      <p>Приспів:<br><b class="chord">F</b>Співай, <b class="chord">G</b>земле, <b class="chord">Am</b>зі мною</p>
    </div>`)
    expect(chordpro(html)).toBe(expected)
  })

  it('keeps every verse when they are separate blocks', () => {
    const [verse, chorus] = over.split('\n\n')
    const html = page(`<section><pre>${verse}</pre><pre>${chorus}</pre></section>`)
    expect(chordpro(html)).toContain('Тихий ранок')
    expect(chordpro(html)).toContain('Співай')
  })

  it('reads holychords markup: sections, tempo, repeats and German notation', () => {
    const chord = (name: string) =>
      `<a class="tooltip"><span class="c" data-chord="${name}">${name}</span></a>`
    const over = (line: string) =>
      `<span class="chopds">${line.replace(/[A-H]#?m?/g, (name) => chord(name))}</span>`
    const text = (line: string) => `<span class="text">${line}</span>`
    const block = (type: string, label: string, ...lines: string[]) =>
      `<div class="blocks sct-${type}"><b class="videlit_line">${label}</b>\n${lines.join('\n')}\n</div>`
    const song = [
      block('intro', 'Intro: (bpm 140, 3/4)', over('H - G#m - E')),
      block('verse', '1 куплет:', over('H       E'), text('Ранок над полем встає')),
      block('chorus', 'Приспів:', over('E      H'), text('Світло прийшло')),
      block('verse', '2 куплет:', text('Вечір над лісом іде')),
      block('chorus', 'Приспів: (2Х)'),
      block('interlude', 'Interlude 2: (breakdown)', over('E - H')),
      block('bridge', 'Брідж: (2X, 2 all-in)', over('G#m    E'), text('Знову світає')),
      block('tag', 'Tag:', over('E     H'), text('Вранці')),
    ].join('')
    const html = page(`<h1>Ранок</h1><pre id="music_text" class="H" itemprop="lyrics">${song}</pre>
      <p>Коментарі</p><pre id="music_text">${song}</pre>`)
    const imported = importSong(readWebSong(html)!.text)
    expect(imported).toMatchObject({ tempo: 140, time: '3/4', key: null, suggestedKey: 'B' })
    expect(imported.unknownChords).toEqual([])
    expect(imported.chordpro.replace(/\n+/g, '\n').split('\n')).toEqual([
      '{comment: Intro}',
      '[B] [G#m] [E]',
      '{comment: 1 куплет}',
      '[B]Ранок [E]над полем встає',
      '{comment: Приспів}',
      '[E]Світло [B]прийшло',
      '{comment: 2 куплет}',
      'Вечір над лісом іде',
      '{comment: Приспів (2Х)}',
      '{comment: Interlude 2 (breakdown)}',
      '[E] [B]',
      '{comment: Брідж (2X, 2 all-in)}',
      '[G#m]Знову [E]світає',
      '{comment: Tag}',
      '[E]Вранці [B]',
    ])
    expect(deriveVersionFields(imported.chordpro).arrangement).toEqual([
      'I',
      'V1',
      'C',
      'V2',
      'C',
      'Inst2',
      'B',
      'X',
    ])
  })

  it('falls back to the page title without the site name', () => {
    expect(readWebSong(page(`<pre>${over}</pre>`))?.title).toBe('Тихий ранок - Гурт')
    const meta = '<meta property="og:title" content="Ранок &amp; вечір | Сайт">'
    expect(readWebSong(page(`<pre>${over}</pre>`, meta))?.title).toBe('Ранок & вечір')
  })

  it('returns null without a song', () => {
    expect(readWebSong(page('<p>Просто текст про музику</p>'))).toBeNull()
    expect(readWebSong('')).toBeNull()
  })
})

describe('parseSongUrl', () => {
  it('accepts only song sites over https', () => {
    expect(parseSongUrl(' holychords.pro/123#top ')?.href).toBe('https://holychords.pro/123')
    expect(parseSongUrl('http://www.holychords.pro/1')?.href).toBe('https://www.holychords.pro/1')
    for (const url of [
      'https://example.com/1',
      'https://holychords.pro.example.com/',
      'https://holychords.pro:8443/1',
      'https://user:pass@holychords.pro/1',
      'https://holychords.pro@127.0.0.1/',
      'http://169.254.169.254/',
      'file:///etc/passwd',
      'ftp://holychords.pro/',
      '',
    ]) {
      expect(parseSongUrl(url), url).toBeNull()
    }
  })
})

describe('fetchSongPage', () => {
  const url = new URL('https://holychords.pro/1')
  const html = (body: BodyInit, init: ResponseInit = {}) =>
    new Response(body, { headers: { 'content-type': 'text/html; charset=utf-8' }, ...init })
  const load = (...responses: Response[]) => {
    const request = vi.fn()
    for (const response of responses) request.mockResolvedValueOnce(response)
    return { request, result: fetchSongPage(url, request) }
  }

  it('follows a redirect only within the allowed sites', async () => {
    const to = (location: string) => new Response(null, { status: 302, headers: { location } })
    const inside = load(to('/2'), html('ок'))
    await expect(inside.result).resolves.toBe('ок')
    expect(String(inside.request.mock.calls[1][0])).toBe('https://holychords.pro/2')

    const outside = load(to('http://127.0.0.1/admin'), html('таємне'))
    await expect(outside.result).rejects.toMatchObject({ code: 'unsupported_site' })
    expect(outside.request).toHaveBeenCalledTimes(1)
    await expect(load(to('/1'), to('/1'), to('/1'), to('/1')).result).rejects.toMatchObject({
      code: 'unavailable',
    })
  })

  it('reads windows-1251 pages', async () => {
    const bytes = new Uint8Array([0xcf, 0xf0, 0xe8, 0xe2, 0xb3, 0xf2])
    const headers = { 'content-type': 'text/html; charset=windows-1251' }
    await expect(load(html(bytes, { headers })).result).resolves.toBe('Привіт')
    const meta = Buffer.concat([Buffer.from('<meta charset="windows-1251">'), bytes])
    const plain = { 'content-type': 'text/html' }
    await expect(load(html(meta, { headers: plain })).result).resolves.toContain('Привіт')
  })

  it('rejects missing, wrong and oversized pages', async () => {
    const code = (response: Response) => expect(load(response).result).rejects
    await code(html('', { status: 404 })).toMatchObject({ code: 'not_found' })
    await code(html('', { status: 500 })).toMatchObject({ code: 'unavailable' })
    await code(
      new Response('{}', { headers: { 'content-type': 'application/json' } })
    ).toMatchObject({ code: 'unavailable' })
    await code(html('x'.repeat(2 * 1024 * 1024 + 1))).toMatchObject({ code: 'too_large' })
    await expect(
      fetchSongPage(url, vi.fn().mockRejectedValue(new TypeError('network')))
    ).rejects.toMatchObject({ code: 'unavailable' })
  })
})
