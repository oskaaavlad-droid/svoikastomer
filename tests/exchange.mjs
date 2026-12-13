import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { mkdir, readFile, mkdtemp, writeFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { pathToFileURL } from 'node:url'
import { dirname, join } from 'node:path'
import { createServer } from 'vite'
import { sites, svg, model } from './fixtures.mjs'
import { pack, unpack, utf8, text } from '../src/exchange/archive.ts'
import { openExchange, sourceFiles } from '../src/exchange/format.ts'
import { flat, view } from '../src/model.ts'
const server = await createServer({ server: { host: '127.0.0.1', port: 5188 } })
await server.listen()
const root = server.resolvedUrls.local[0]
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH,
  args: ['--enable-unsafe-swiftshader'],
})
const p = await browser.newPage({ viewport: { width: 1440, height: 950 } })
p.setDefaultTimeout(10000)
const errors = []
p.on('pageerror', (e) => errors.push(e.message))
p.on('console', (e) => {
  if (e.type() === 'error') errors.push(e.text().slice(0, 200))
})
p.on('request', (r) => {
  if (r.url().includes('invalid.example')) errors.push(r.url())
})
await p.addInitScript(() => {
  window.ran = false
  addEventListener('message', (e) => {
    if (e.data === 42) window.ran = true
  })
})
const click = (name) => p.getByRole('button', { name, exact: true }).first().click()
const next = () => click('Continue')
const download = async (name, confirm = false) => {
  const pending = p.waitForEvent('download')
  await click(name)
  if (confirm) await click('Confirm')
  const d = await pending
  return readFile(await d.path())
}
const dir = await mkdtemp(join(tmpdir(), 'ubbx-'))
const saved = () => p.locator('[title="Saved · Save"]').waitFor()
try {
  await p.goto(root + 'converter')
  const externalModel = { ...model, buffers: [{ uri: 'buffers/mesh.bin', byteLength: 36 }] }
  const archive = pack(
    new Map(
      Object.entries(sites)
        .filter(([k]) => k !== 'img/leaf.svg')
        .map(([k, v]) => [k, utf8(k === 'scene.gltf' ? JSON.stringify(externalModel) : v)])
        .concat([
          ['buffers/mesh.bin', new Uint8Array(Buffer.from(model.buffers[0].uri.split(',')[1], 'base64'))],
        ]),
    ),
  )
  await p
    .getByLabel('Website ZIP')
    .setInputFiles({ name: 'Oak.zip', mimeType: 'application/zip', buffer: Buffer.from(archive) })
  await p.getByText('Compatibility report').waitFor()
  await next()
  await p
    .getByLabel('Repair img/leaf.svg')
    .setInputFiles({ name: 'leaf.svg', mimeType: 'image/svg+xml', buffer: Buffer.from(svg) })
  await p.getByText('No missing local files').waitFor()
  await next()
  const original = p.frameLocator('[title="Original site"]')
  await original.locator('h1').waitFor()
  const metrics = (n) => {
    const r = n.getBoundingClientRect(),
      c = getComputedStyle(n)
    return [r.x, r.y, parseFloat(c.fontSize), c.color]
  }
  const reference = await original.locator('h1').evaluate(metrics)
  await next()
  await click('Convert site')
  await p.getByText('Check the result').waitFor()
  await click('Static comparison')
  const current = p.frameLocator('[title="Native result"]')
  await current.locator('h1').waitFor()
  await p.locator('[title="Native result"]').evaluate((el) => (el.style.width = '1200px'))
  await current
    .locator('.site')
    .evaluate(() => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(() => ok()))))
  assert.deepEqual(await current.locator('h1').evaluate(metrics), reference)

  assert.equal(await current.locator('h1').textContent(), 'Oak North')
  await next()
  const bundle = await download('Download .ubbx')
  const doc = await openExchange(bundle)
  assert.equal(doc.pages.length, 8)
  assert.equal(doc.source.report.code, 3)
  const find = (path) => flat(doc.pages.find((pg) => pg.sourcePath === path).layers)
  const heading = find('index.html').find((n) => n.kind === 'Heading')
  assert.deepEqual([heading.x, heading.y, heading.size], [...reference.slice(0, 3)])
  assert.equal(heading.color, '#184136')
  assert.equal(
    view(
      find('mobile.html').find((n) => n.kind === 'Heading'),
      'Mobile',
    ).size,
    30,
  )
  assert.equal(find('photos.html').filter((n) => n.kind === 'Image' && n.src).length, 80)
  assert.ok(find('layout.html').some((n) => n.layout === 'Grid'))
  assert.ok(find('layout.html').some((n) => n.layout === 'Row'))
  assert.ok(find('model.html').some((n) => n.kind === 'Model'))
  assert.equal(
    JSON.parse(Buffer.from(doc.assets.find((a) => a.name === 'scene.gltf').url.split(',')[1], 'base64'))
      .buffers[0].uri,
    model.buffers[0].uri,
  )
  assert.ok(find('animation.html').some((n) => n.effect === 'Fade'))
  assert.equal(await p.evaluate(() => window.ran), false)
  await click('Close')
  await p.goto(root + 'start')
  await p.getByRole('button', { name: 'Open existing project' }).waitFor()
  await p
    .getByLabel('Open UBBX')
    .setInputFiles({ name: 'Oak.ubbx', mimeType: 'application/octet-stream', buffer: bundle })
  await p.locator('.node').filter({ hasText: 'Oak North' }).last().click()
  await p.locator('.right textarea').fill('Oak South')
  await p.locator('.right textarea').blur()
  await saved()
  await click('Source Mode')
  assert.equal(
    await p.getByLabel('Source code').evaluate((el) => el.value.slice(el.selectionStart, el.selectionEnd)),
    '<h1>',
  )
  await click('app.js')
  await p.getByLabel('Source code').fill('// new source')
  await click('Save source')
  await click('Export source')
  const hybrid = await unpack(await download('Source + native edits ZIP', true))
  assert.match(text(hybrid.get('index.html')), /Oak South/)
  assert.equal(text(hybrid.get('app.js')), '// new source')
  await click('Native Mode')
  await saved()
  await p.reload()
  await saved()
  await p.getByText('Oak South', { exact: true }).first().waitFor()
  await click('Export')
  const round = await openExchange(await download('Save project (.ubbx)'))
  assert.equal(text(sourceFiles(round.source, true).get('app.js')), sites['app.js'])
  assert.equal(text(sourceFiles(round.source).get('app.js')), '// new source')
  await p.getByLabel('Website output').selectOption('native')
  const out = await unpack(await download('Download website ZIP'))
  assert.match(text(out.get('index.html')), /Oak South/)
  assert.doesNotMatch(text(out.get('index.html')), /app.js/)
  await click('Close')
  const siteDir = join(dir, 'native')
  for (const [path, data] of out) {
    const dest = join(siteDir, path)
    await mkdir(dirname(dest), { recursive: true })
    await writeFile(dest, data)
  }
  const offline = await browser.newPage({ viewport: { width: 1200, height: 900 } })
  offline.on('pageerror', (e) => errors.push(e.message))
  offline.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  const visit = (path) => offline.goto(pathToFileURL(join(siteDir, path)).href)
  await visit('index.html')
  assert.deepEqual(await offline.locator('h1').evaluate(metrics), reference)
  await offline.getByText('Projects').click()
  await offline.getByText('Work', { exact: true }).waitFor()
  await offline.getByText('Home').click()
  await offline.getByText('Oak South').waitFor()
  await offline.setViewportSize({ width: 390, height: 850 })
  await visit('pages/mobile.html')
  assert.equal((await offline.locator('h1').evaluate(metrics))[2], 30)
  assert.equal(await offline.locator('img').evaluate((el) => el.naturalWidth), 96)
  await visit('pages/photos.html')
  assert.equal(
    await offline.locator('img').evaluateAll((imgs) => imgs.filter((el) => el.naturalWidth === 96).length),
    80,
  )
  await offline.close()
  await click('Source Mode')
  await click('index.html')
  const edited = sites['index.html'].replace('Oak North', 'Updated source')
  await p.getByLabel('Source code').fill(edited)
  await click('Save source')
  await click('Export source')
  const guarded = await unpack(await download('Source + native edits ZIP', true))
  assert.equal(text(guarded.get('index.html')), edited)
  await click('Reconvert as copy')
  await click('Confirm')
  await p.getByText('Updated source', { exact: true }).first().waitFor()
  await saved()
  assert.equal(await p.evaluate(() => window.ran), false)
  await click('UBB Converter')
  await rm(siteDir, { recursive: true })
  await writeFile(join(dir, 'index.html'), sites['index.html'])
  await writeFile(join(dir, 'app.css'), sites['app.css'])
  await p.getByLabel('Website folder').setInputFiles(dir)
  await p.getByText('Compatibility report').waitFor()
  assert.deepEqual(errors, [])
  console.log('Exchange tests passed')
} finally {
  console.log('Console errors:', errors)

  await browser.close()
  await server.close()
  await rm(dir, { recursive: true, force: true })
}
