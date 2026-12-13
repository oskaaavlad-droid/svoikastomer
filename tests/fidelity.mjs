// Independent regression fixture. No product code depends on these strings or effects.
import assert from 'node:assert/strict'
import { createServer as http } from 'node:http'
import { readFile } from 'node:fs/promises'
import { createServer } from 'vite'
import { chromium } from 'playwright-core'
import { pack, unpack, utf8 } from '../src/exchange/archive.ts'
import { openExchange, sourceFiles } from '../src/exchange/format.ts'
const fixture = new Map([
  [
    'index.html',
    utf8(
      `<!doctype html><html><head><link rel="stylesheet" href="css/main.css"><script defer src="cycle.js"></script><script type="module" src="js/main.js"></script></head><body><h1>Lab <span>Alpha</span></h1><p>Before</p><div class="dot"></div></body></html>`,
    ),
  ],
  [
    'css/main.css',
    utf8(
      `@import 'fonts.css';h1{font-family:Probe,monospace;font-weight:730;letter-spacing:2px;font-size:38px;color:rgb(9,30,77)}span{font-style:italic}p{transition:color .1s}p:hover{color:red}.dot{width:6px;height:6px;background:green;animation:travel 1s linear infinite}@keyframes travel{to{transform:translateY(40px);opacity:0}}`,
    ),
  ],
  [
    'css/fonts.css',
    utf8(`@font-face{font-family:Probe;font-weight:100 900;src:url('../fonts/sample.woff2')}`),
  ],
  [
    'fonts/sample.woff2',
    new Uint8Array(
      await readFile('node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2'),
    ),
  ],
  [
    'cycle.js',
    utf8(
      `let i=0;setInterval(()=>document.querySelector('span').textContent=['Alpha','Beta','Gamma'][++i%3],150);try{parent.document.body.dataset.leak='yes'}catch{document.body.dataset.isolated='yes'}`,
    ),
  ],
  ['js/main.js', utf8(`import {frame} from './animate.js';requestAnimationFrame(frame)`)],
  [
    'js/animate.js',
    utf8(`export function frame(t){document.body.dataset.tick=t;requestAnimationFrame(frame)}`),
  ],
])
const vite = await createServer({ server: { host: '127.0.0.1', port: 5195 } })
await vite.listen()
const root = vite.resolvedUrls.local[0]
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH })
const page = await browser.newPage({ viewport: { width: 1440, height: 950 } })
page.setDefaultTimeout(10000)
const errors = []
function monitor(p) {
  p.on('pageerror', (e) => errors.push(e.message))
  p.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(0, 260))
  })
}
monitor(page)
const click = (name) => page.getByRole('button', { name, exact: true }).first().click()
async function download(name) {
  const pending = page.waitForEvent('download')
  await click(name)
  if (name === 'Download website ZIP') await click('Confirm')
  const d = await pending
  assert.equal(await d.failure(), null)
  if (name.includes('ubbx')) assert.match(d.suggestedFilename(), /\.ubbx$/)
  return readFile(await d.path())
}
async function inspect(scope, paragraph = 'Before', isolated = true) {
  const h = scope.locator('h1')
  await h.waitFor()
  const initial = await h.evaluate(async (el) => {
    await document.fonts.ready
    const c = getComputedStyle(el)
    return [
      c.fontFamily,
      c.fontWeight,
      c.fontSize,
      c.letterSpacing,
      c.color,
      [...document.fonts].some((f) => f.family === 'Probe' && f.status === 'loaded'),
      getSelection().toString(),
    ]
  })
  assert.deepEqual(initial, ['Probe, monospace', '730', '38px', '2px', 'rgb(9, 30, 77)', true, ''])
  if (isolated) assert.equal(await scope.locator('body').getAttribute('data-isolated'), 'yes')
  const states = await h.evaluate(async (el) => {
    const names = new Set()
    const start = performance.now()
    while (performance.now() - start < 1200 && names.size < 3) {
      names.add(el.innerText)
      await new Promise((ok) => setTimeout(ok, 35))
    }
    return [...names].sort()
  })
  assert.deepEqual(states, ['Lab Alpha', 'Lab Beta', 'Lab Gamma'])
  assert.equal(await scope.locator('p').textContent(), paragraph)
  await scope.locator('p').hover()
  await scope.locator('p').evaluate(async (el) => {
    await Promise.all(el.getAnimations().map((a) => a.finished))
  })
  assert.equal(await scope.locator('p').evaluate((el) => getComputedStyle(el).color), 'rgb(255, 0, 0)')
  const samples = await scope.locator('.dot').evaluate(async (el) => {
    const get = () => [el.getBoundingClientRect().y, document.body.dataset.tick, getComputedStyle(el).opacity]
    const a = get()
    await new Promise((ok) => setTimeout(ok, 125))
    return [a, get()]
  })
  for (let i = 0; i < 3; i++) assert.notEqual(samples[0][i], samples[1][i])
  return initial
}
let server
try {
  await page.goto(root + 'converter')
  await page
    .getByLabel('Website ZIP')
    .setInputFiles({ name: 'Lab.zip', mimeType: 'application/zip', buffer: Buffer.from(pack(fixture)) })
  for (let i = 0; i < 3; i++) await click('Continue')
  await click('Convert site')
  await click('Run trusted source')
  const hybrid = page.frameLocator('iframe[title="Live hybrid"]')
  const original = page.frameLocator('iframe[title="Live original"]')
  const a = await inspect(hybrid)
  await click('Compare original')
  assert.deepEqual(await inspect(original), a)
  assert.equal(await page.locator('body').getAttribute('data-leak'), null)
  await click('Continue')
  // Failed object URL creation must not report success. A second click should work.
  await page.evaluate(() => {
    const create = URL.createObjectURL
    URL.createObjectURL = () => {
      URL.createObjectURL = create
      throw Error('URL unavailable')
    }
  })
  await click('Download .ubbx')
  await page.getByText(/Cannot prepare .ubbx:.*URL unavailable/).waitFor()
  assert.equal(await page.locator('.downloadFallback').count(), 0)
  const bundle = await download('Download .ubbx')
  const doc = await openExchange(bundle)
  assert.equal(doc.fidelity, true)
  const detected = doc.pages[0].layers[0].dynamic
  assert.equal(detected.imported.original, true)
  assert.deepEqual(
    detected.items.map((i) => i.text),
    ['Lab Alpha', 'Lab Beta', 'Lab Gamma'],
  )
  assert.equal(doc.assets[0].fontWeight, '100 900')
  assert.match(doc.pages[0].layers[0].font, /^Custom.+, monospace$/)
  assert.deepEqual(sourceFiles(doc.source, true), fixture)
  const manual = page.waitForEvent('download')
  await page.locator('.downloadFallback a').click()
  assert.deepEqual(await readFile(await (await manual).path()), bundle)
  await page.reload()
  await page.goto(root + 'start')
  await page
    .getByLabel('Open UBBX')
    .setInputFiles({ name: 'Lab.ubbx', mimeType: 'application/octet-stream', buffer: bundle })
  await page.locator('.node').filter({ hasText: 'Before' }).last().click()
  await page.locator('.right textarea').fill('After')
  await page.locator('.right textarea').blur()
  await click('Preview')
  await click('Run trusted source')
  assert.deepEqual(await inspect(hybrid, 'After'), a)
  await click('Compare original')
  await inspect(original)
  await click('Close')
  await click('Export')
  const files = await unpack(await download('Download website ZIP'))
  for (const [key, data] of fixture) if (key !== 'index.html') assert.deepEqual(files.get(key), data)
  server = http((req, res) => {
    const key = req.url.slice(1),
      file = files.get(key)
    if (!file) {
      res.writeHead(204).end()
      return
    }
    res.setHeader(
      'Content-Type',
      { html: 'text/html', woff2: 'font/woff2', css: 'text/css', js: 'text/javascript' }[
        key.split('.').pop()
      ],
    )
    res.end(file)
  })
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok))
  const offline = await browser.newPage()
  monitor(offline)
  await offline.goto(`http://127.0.0.1:${server.address().port}/index.html`)
  await inspect(offline, 'After', false)
  await click('Close')
  await page.locator('.node').filter({ hasText: 'Lab Alpha' }).first().click({ button: 'right' })
  await click('Dynamic Text')
  await page.getByRole('button', { name: 'Imported Animation', exact: true }).waitFor()
  await page.locator('.effectPick').click()
  await click('Flip')
  await click('Preview')
  await click('Run trusted source')
  await hybrid.locator('[data-ubb-text]').waitFor()
  await hybrid.locator('h1 > span > [data-ubb-text]').getByText('Beta', { exact: true }).first().waitFor()
  await click('Close')
  await click('Imported Animation')
  await click('Export')
  const restored = await unpack(await download('Download website ZIP'))
  assert.deepEqual(restored.get('cycle.js'), fixture.get('cycle.js'))
  assert.deepEqual(errors, [])
  console.log(
    'Fidelity: live original, hybrid, real download + manual retry, reload, edit and exported site passed',
  )
} finally {
  console.log('Console errors:', errors)
  await browser.close()
  server?.close()
  await vite.close()
}
