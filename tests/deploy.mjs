// Serve only existing files from the production directory. No Vite, backend or SPA fallback.
import { chromium } from 'playwright-core'
import { createServer } from 'node:http'
import { readFile, readdir } from 'node:fs/promises'
import { extname } from 'node:path'
import assert from 'node:assert/strict'
import { openExchange } from '../src/exchange/format.ts'
import { pack, unpack, utf8 } from '../src/exchange/archive.ts'
const origin = 'https://builder.ubilart.ru'
const mime = {
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.html': 'text/html',
  '.woff2': 'font/woff2',
  '.svg': 'image/svg+xml',
  '.jpg': 'image/jpeg',
  '.txt': 'text/plain',
}
const files = new Map()
for (const path of await readdir('dist', { recursive: true })) {
  if (!extname(path)) continue
  const bytes = await readFile('dist/' + path)
  assert.ok(bytes.length > 0, path)
  if (/\.(html|css|js)$/.test(path))
    assert.doesNotMatch(
      bytes.toString(),
      /\/svoikastomer\/|oskaaavlad-droid\.github\.io|@vite\/client|\/src\/boot\.ts/,
    )
  files.set('/' + path.replaceAll('\\', '/'), bytes)
}
for (const name of ['start', 'converter']) {
  assert.ok(files.has(`/${name}/index.html`))
  assert.deepEqual(files.get(`/${name}/index.html`), files.get('/index.html'))
}
const server = createServer((req, res) => {
  const path = req.url.endsWith('/') ? req.url + 'index.html' : req.url
  if (!files.has(path)) return res.writeHead(404).end()
  res.writeHead(200, { 'Content-Type': mime[extname(path)] })
  res.end(files.get(path))
})
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH })
try {
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok))
  const local = `http://127.0.0.1:${server.address().port}`
  const p = await browser.newPage({ viewport: { width: 1440, height: 950 } }),
    errors = [],
    seen = new Set()
  p.setDefaultTimeout(10000)
  p.on('pageerror', (err) => errors.push(err.message))
  p.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  // Emulate the intended origin without any live DNS/hosting requests.
  await p.route('**/*', async (route) => {
    const url = new URL(route.request().url())
    if (url.origin !== origin || route.request().method() !== 'GET') {
      errors.push(url.href)
      await route.abort()
      return
    }
    const response = await route.fetch({ url: local + url.pathname })
    if (response.status() !== 200) errors.push(url.href)
    seen.add(url.pathname)
    await route.fulfill({ response })
  })
  const button = (name) => p.getByRole('button', { name, exact: true }).first()
  const download = async (name) => {
    const pending = p.waitForEvent('download')
    await button(name).click()
    return readFile(await (await pending).path())
  }
  await p.goto(origin + '/')
  await p.locator('.workspace').waitFor()
  await p.waitForFunction(() => document.querySelector('.node img')?.naturalWidth > 0)
  await p.getByLabel('Font Size', { exact: true }).fill('93')
  await p.getByLabel('Font Size', { exact: true }).press('Enter')
  await p.getByLabel('Text Fill', { exact: true }).selectOption('linear')
  await button('Aurora').click()
  await p.locator('[title="Saved · Save"]').waitFor()
  await p.reload()
  assert.equal(await p.getByLabel('Font Size', { exact: true }).inputValue(), '93')
  await p.locator('.node .ubb-ink').first().waitFor()
  await button('Export').click()
  const bytes = await download('Save project (.ubbx)')
  assert.equal((await openExchange(bytes)).name, 'Forma Studio')
  const site = await unpack(await download('Download website ZIP'))
  for (const path of [
    'index.html',
    'fonts/inter.woff2',
    'fonts/LICENSE.txt',
    'assets/file-0.jpg',
    'js/script.js',
  ])
    assert.ok(site.get(path)?.length, path)
  await p.goto(origin + '/start/')
  await p.reload()
  await p
    .getByLabel('Open UBBX')
    .setInputFiles({ name: 'site.ubbx', mimeType: 'application/octet-stream', buffer: bytes })
  await p.locator('#root > dialog').waitFor({ state: 'detached' })
  await p.locator('.node .ubb-ink').first().waitFor()
  assert.equal(p.url(), origin + '/')
  await p.goto(origin + '/converter/')
  await p.reload()
  const archive = pack(new Map([['index.html', utf8('<!doctype html><h1>Deploy test</h1>')]]))
  await p
    .getByLabel('Website ZIP')
    .setInputFiles({ name: 'check.zip', mimeType: 'application/zip', buffer: Buffer.from(archive) })
  for (let i = 0; i < 3; i++) await button('Continue').click()
  await button('Convert site').click()
  await button('Continue').click()
  const imported = await openExchange(await download('Download .ubbx'))
  assert.equal(imported.pages[0].layers[0].text, 'Deploy test')
  assert.ok([...seen].some((path) => path.endsWith('.woff2')))
  assert.deepEqual(errors, [])
  console.log(
    `OK: ${files.size} static files, simulated ${origin}, editor, storage, website ZIP, UBBX, converter. No external requests.`,
  )
} finally {
  server.close()
  await browser.close()
}
