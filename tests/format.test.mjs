import { test } from 'node:test'
import assert from 'node:assert/strict'
import { zipSync } from 'fflate'
import { sites } from './fixtures.mjs'
import { project, layer } from '../src/model.ts'
import { pack, unpack, utf8, text, b64 } from '../src/exchange/archive.ts'
import { exchange, openExchange, sourceFiles } from '../src/exchange/format.ts'
import { analyze } from '../src/exchange/analyze.ts'
import { sandbox } from '../src/exchange/sandbox.ts'
const files = new Map(Object.entries(sites).map(([path, s]) => [path, utf8(s)]))
test('UBBX persists native document, original bytes, source changes and metadata', async () => {
  const p = project('Студия', [layer('Text', 0, 0, 300, 50, { text: 'Заголовок' })])
  p.assets.push({
    id: 'leaf',
    name: 'leaf.svg',
    url: 'data:image/svg+xml;base64,' + b64(files.get('img/leaf.svg')),
  })
  p.source = {
    report: analyze(new Map(files).set('app.js', utf8('// Update'))),
    original: [...files].map(([path, bytes]) => ({ path, base64: b64(bytes) })),
    changes: [{ path: 'app.js', text: '// Update' }],
  }
  const data = await exchange(p)
  const restored = await openExchange(data)
  assert.deepEqual(restored, p)
  assert.equal(text(sourceFiles(restored.source, true).get('app.js')), sites['app.js'])
  assert.equal(text(sourceFiles(restored.source).get('app.js')), '// Update')
  assert.deepEqual(await openExchange(await exchange(restored)), p)
})
test('invalid archives, traversal, duplicates, CRC, size limits', async () => {
  for (const name of [
    '../x',
    '/absolute',
    'C:/path',
    'folder/./test',
    '%2e%2e/x',
    'a\\b',
    '__proto__',
    'foo//bar',
  ])
    await assert.rejects(unpack(zipSync({ [name]: utf8('test') })))
  await assert.rejects(unpack(zipSync({ x: utf8('1'), X: utf8('2') })))
  const data = zipSync({ file: utf8('abc') }, { level: 0 })
  data[34] ^= 1
  await assert.rejects(unpack(data), /CRC/)
  await assert.rejects(unpack(data.slice(0, -1)))
  const large = zipSync({ x: utf8('abc') })
  new DataView(large.buffer).setUint32(large.length - 22 - 47 + 24, 100_000_000, true)
  await assert.rejects(unpack(large))
})
test('reject forged manifest, unsupported version, missing or modified file', async () => {
  const valid = await unpack(await exchange(project()))
  const manifest = JSON.parse(text(valid.get('manifest.json')))
  await assert.rejects(openExchange(pack(files)))
  for (const version of [2, 0])
    await assert.rejects(
      openExchange(pack(new Map(valid).set('manifest.json', utf8(JSON.stringify({ ...manifest, version }))))),
    )
  valid.set('document.json', utf8('{}'))
  await assert.rejects(openExchange(pack(valid)), /Integrity/)
  valid.delete('document.json')
  await assert.rejects(openExchange(pack(valid)))
})
test('report follows imports, nested paths and missing media', () => {
  const f = new Map(files)
  f.delete('img/leaf.svg')
  f.set('app.js', utf8('import "lib"; import("./mod.js")'))
  f.set('mod.js', utf8('import "./other.js"'))
  const r = analyze(f)
  assert.equal(r.pages.length, 8)
  assert.ok(r.dependencies.some((d) => d.target === 'other.js' && d.state === 'missing'))
  assert.ok(r.dependencies.some((d) => d.target === 'lib' && d.state === 'external'))
  assert.ok(r.unknown.includes('extra.xyz'))
  assert.ok(r.unused.includes('extra.xyz'))
  assert.ok(r.dependencies.some((d) => d.target === 'img/leaf.svg' && d.state === 'missing'))
  assert.ok(!analyze(files).dependencies.some((d) => d.state === 'missing'))
})
test('source preview strips active content, handlers and remote frames', () => {
  for (const path of ['custom.html', 'animation.html']) {
    const { html } = sandbox(files, path)
    assert.doesNotMatch(html, /<script|<iframe|onclick=|parent.postMessage|invalid.example/)
    assert.match(html, /script-src 'none'/)
  }
})
async function reseal(files) {
  const m = JSON.parse(text(files.get('manifest.json')))
  m.documentVersion = JSON.parse(text(files.get('document.json'))).version
  for (const row of m.contents) {
    const data = files.get(row.path)
    row.bytes = data.length
    row.sha256 = b64(new Uint8Array(await crypto.subtle.digest('SHA-256', data)))
  }
  files.set('manifest.json', utf8(JSON.stringify(m)))
  return pack(files)
}
test('UBBX migrates old documents, rejects future documents even with valid hashes', async () => {
  const data = await unpack(await exchange(project()))
  const doc = JSON.parse(text(data.get('document.json')))
  delete doc.styles
  delete doc.colorNames
  delete doc.breakpoints
  for (const version of [1, 99]) {
    data.set('document.json', utf8(JSON.stringify({ ...doc, version })))
    data.set(
      'metadata/compatibility.json',
      utf8(JSON.stringify({ documentVersion: version, requiresSource: false })),
    )
    const archive = await reseal(data)
    if (version === 1) assert.equal((await openExchange(archive)).version, 2)
    else await assert.rejects(openExchange(archive))
  }
})
test('reject bogus media bytes with a correctly updated manifest and dangling asset references', async () => {
  const p = project('Demo', [layer('Image', 0, 0, 200, 200, { src: 'asset:leaf' })])
  await assert.rejects(exchange(p), /Missing resource/)
  p.assets.push({
    id: 'leaf',
    name: 'leaf.svg',
    url: 'data:image/svg+xml;base64,' + b64(files.get('img/leaf.svg')),
  })
  const data = await unpack(await exchange(p))
  data.set('assets/icons/0.svg', utf8('<html>not an svg</html>'))
  await assert.rejects(openExchange(await reseal(data)), /Invalid media content/)
})
test('Dynamic Text UBBX validation and dictionary coverage', async () => {
  const { dynamic, effects, triggers } = await import('../src/dynamic/config.ts')
  const { readFile } = await import('node:fs/promises')
  const dict = async (code) => JSON.parse(await readFile(`src/locales/${code}.json`, 'utf8'))
  const en = await dict('en'),
    ru = await dict('ru')
  assert.deepEqual(Object.keys(en).sort(), Object.keys(ru).sort())
  for (const key of [...Object.keys(effects), ...Object.values(effects), ...triggers])
    assert.ok(ru[key] && ru[key] !== en[key], key)
  const d = dynamic('Start')
  d.items.push({ id: 'second', hold: 1200, text: '</script> 👨‍👩‍👧‍👦' })
  const p = project('Cycle', [layer('Text', 0, 0, 350, 80, { text: 'Start', dynamic: d })])
  assert.deepEqual(await openExchange(await exchange(p)), p)
  for (const bad of [
    { interval: -1 },
    { duration: 0 },
    { initial: 'missing' },
    { mode: 'invalid' },
    { items: [] },
    { effect: 'bogus' },
    { items: [d.items[0], d.items[0]] },
  ]) {
    p.pages[0].layers[0].dynamic = { ...d, ...bad }
    await assert.rejects(exchange(p), /Invalid dynamic text/)
  }
})
test('Static detection: inline Typed.js, external literal cycle, unknown code preserved', async () => {
  const { detectCycles } = await import('../src/dynamic/detect.ts')
  const html = `<script>new Typed('#role',{strings:['Art','Film'], backDelay:1400})</script><script src="app.js"></script><script>new Typed('#unknown',{strings:getData()})</script>`
  const script = `const el=document.getElementById('title'),list=['First','Second'];let i=0;setInterval(()=>el.innerText=list[i++%2],2000)`
  const result = detectCycles(
    new Map([
      ['index.html', utf8(html)],
      ['app.js', utf8(script)],
    ]),
    'index.html',
  )
  assert.deepEqual(
    result.map((c) => [c.selector, c.interval, c.values]),
    [
      ['#role', 1400, ['Art', 'Film']],
      ['#title', 2000, ['First', 'Second']],
    ],
  )
  assert.equal(script.slice(result[1].start, result[1].end), 'el.innerText=list[i++%2]')
})
