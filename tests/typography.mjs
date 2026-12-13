import { chromium } from 'playwright-core'
import { createServer } from 'vite'
import assert from 'node:assert/strict'
import { mkdtemp, mkdir, readFile, writeFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { openExchange } from '../src/exchange/format.ts'
import { unpack } from '../src/exchange/archive.ts'
const server = await createServer({ server: { host: '127.0.0.1', port: 5197 } })
await server.listen()
const url = server.resolvedUrls.local[0],
  b = await chromium.launch({ executablePath: process.env.CHROME_PATH }),
  p = await b.newPage({ viewport: { width: 1440, height: 900 } }),
  dir = await mkdtemp(join(tmpdir(), 'ink-'))
const errors = []
p.on('pageerror', (e) => errors.push(String(e)))
p.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text())
})
p.setDefaultTimeout(5000)
const click = (name) => p.getByRole('button', { name, exact: true }).first().click(),
  download = async (name) => {
    const event = p.waitForEvent('download')
    await click(name)
    return readFile(await (await event).path())
  }
const field = (k) => p.getByLabel(k, { exact: true }).first(),
  get = async (k) => Number(await field(k).inputValue()),
  change = async (k, v) => {
    await field(k).fill(String(v))
    await field(k).press('Enter')
  }
const node = p.locator('.node.selected').first(),
  ink = node.locator('.ubb-ink'),
  paint = (el) => el.evaluate((a) => getComputedStyle(a).backgroundImage),
  size = (el) => el.evaluate((a) => parseFloat(getComputedStyle(a).fontSize))
async function drag(selector, dx, dy) {
  const el = p.locator(selector).first()
  await el.scrollIntoViewIfNeeded()
  const r = await el.boundingBox(),
    x = r.x + r.width / 2,
    y = r.y + r.height / 2
  await p.mouse.move(x, y)
  await p.mouse.down()
  await p.mouse.move(x + dx, y + dy, { steps: 8 })
  await p.mouse.up()
}
async function reopen(bytes) {
  await p.goto(url + 'start')
  await field('Open UBBX').setInputFiles({
    name: 'ink.ubbx',
    mimeType: 'application/octet-stream',
    buffer: bytes,
  })
  await p.locator('#root > dialog').waitFor({ state: 'detached' })
}
try {
  await p.goto(url)
  await node.waitFor()
  await p.evaluate(() => document.fonts.ready)
  const initial = await size(node),
    x = await get('X'),
    y = await get('Y')
  await drag('.outline .se', 54, 32)
  const bigger = await size(node)
  assert.ok(bigger > initial)
  assert.equal(bigger, await get('Font Size'))
  assert.equal(await get('X'), x)
  assert.equal(await get('Y'), y)
  await drag('.outline .se', -80, -45)
  assert.ok((await size(node)) < initial)
  const before = await size(node),
    w = await get('W')
  await drag('.outline .e', 75, 8)
  assert.equal(await size(node), before)
  assert.ok((await get('W')) > w)
  await change('Font Size', 68)
  assert.equal(await size(node), 68)
  await p.keyboard.press('Control+Shift+Period')
  assert.equal(await size(node), 69)
  await p.keyboard.press('Control+Shift+Comma')
  assert.equal(await size(node), 68)
  await node.dblclick()
  await node.locator('textarea').fill('One line')
  await node.locator('textarea').blur()
  await drag('.outline .s', 0, -105)
  assert.ok((await get('H')) >= 63)
  await field('Text Fill').selectOption('linear')
  assert.match(await paint(ink), /linear-gradient/)
  assert.equal(await p.locator('.inkPresets button').count(), 6)
  await click('Aurora')
  await click('Add stop')
  assert.equal(await p.locator('.inkRail button').count(), 4)
  await click('Delete stop')
  assert.equal(await p.locator('.inkRail button').count(), 3)
  await drag('.inkRail button:nth-child(2)', 27, 0)
  assert.ok((await get('Stop position %')) > 50)
  await field('Stop color').fill('#ff0099')
  await change('Stop opacity %', 40)
  await change('Stop position %', 64)
  await change('Angle', 33)
  assert.match(await paint(ink), /33deg.*255, 0, 153, 0.4.*64%/)
  await field('Gradient direction').selectOption('90')
  await field('Text Fill').selectOption('radial')
  await change('Center X %', 35)
  const radial = await paint(ink)
  assert.match(radial, /radial-gradient.*35%/)
  await click('Save gradient')
  await field('Gradient name').fill('My Ink')
  await p.locator('.ask button.primary').click()
  await p.locator('.ask').waitFor({ state: 'detached' })
  await field('Text Fill').selectOption('solid')
  assert.equal(await ink.count(), 0)
  await click('Libraries')
  await click('My Ink')
  assert.equal(await paint(ink), radial)
  await ink.dblclick()
  await node.locator('textarea').fill('Hello\nМир')
  await node.locator('textarea').blur()
  await p
    .locator('.right select')
    .filter({ has: p.locator('option[value="Georgia"]') })
    .first()
    .selectOption('Georgia')
  await p
    .locator('.right select')
    .filter({ has: p.locator('option[value="700"]') })
    .first()
    .selectOption('700')
  await change('H', 5)
  assert.ok((await get('H')) >= 127)
  assert.equal(await paint(ink), radial)
  await p.locator('[title="Saved · Save"]').waitFor()
  await p.reload()
  assert.equal(await paint(ink), radial)
  await click('Export')
  const bytes = await download('Save project (.ubbx)'),
    doc = await openExchange(bytes)
  assert.equal(doc.gradients[0].ink.stops[1].opacity, 40)
  const zip = await unpack(await download('Download website ZIP'))
  for (const [path, data] of zip) {
    const dest = join(dir, path)
    await mkdir(dirname(dest), { recursive: true })
    await writeFile(dest, data)
  }
  await reopen(bytes)
  await p.locator('.node .ubb-ink').first().click()
  assert.equal(await paint(ink), radial)
  assert.equal(await size(node), 68)
  await click('Animation')
  await field('Use dynamic text').check()
  await click('Add variant')
  await field('Variant 2').fill('Motion')
  await click('Preview text')
  await node
    .locator('span:not(:has(span))')
    .filter({ hasText: /^Motion$/ })
    .first()
    .waitFor({ timeout: 6500 })
  assert.equal(
    await paint(
      node
        .locator('span:not(:has(span))')
        .filter({ hasText: /^Motion$/ })
        .first(),
    ),
    radial,
  )
  await p.goto(pathToFileURL(join(dir, 'index.html')).href)
  const exported = p.locator('h1 .ubb-ink')
  assert.equal(await paint(exported), radial)
  assert.equal(await size(exported), 68)
  assert.equal(await exported.textContent(), 'Hello\nМир')
  assert.equal(await exported.evaluate((a) => getComputedStyle(a).backgroundClip), 'text')
  await p.goto(url)
  const imported = await p.evaluate(async () => {
    const { convert } = await import('/src/exchange/convert.ts'),
      { exchange } = await import('/src/exchange/format.ts')
    const doc = await convert(
      new Map([
        [
          'index.html',
          new TextEncoder().encode('<h1 style="margin:100px;width:300px;font:700 40px Arial">Imported</h1>'),
        ],
      ]),
      { name: 'Imported', entry: 'index.html', layout: true, responsive: false, animations: true },
    )
    return Array.from(await exchange(doc))
  })
  await reopen(Buffer.from(imported))
  await p.locator('.node').first().click()
  await drag('.outline .se', 60, 14)
  const px = await size(node)
  assert.ok(px > 40)
  await field('Text Fill').selectOption('linear')
  await click('Sunset')
  await click('Export')
  const event = p.waitForEvent('download')
  await click('Download website ZIP')
  await click('Confirm')
  const hybrid = await unpack(await readFile(await (await event).path()))
  await writeFile(join(dir, 'hybrid.html'), hybrid.get('index.html'))
  await p.goto(pathToFileURL(join(dir, 'hybrid.html')).href)
  assert.equal(await size(p.locator('h1')), px)
  assert.match(await paint(p.locator('h1')), /linear-gradient/)
  assert.deepEqual(errors, [])
  console.log('Typography tests passed')
} finally {
  console.log('Console errors:', errors)
  await b.close()
  await server.close()
  await rm(dir, { recursive: true, force: true })
}
