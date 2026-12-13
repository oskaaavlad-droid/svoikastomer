import { chromium } from 'playwright-core'
import { unzipSync } from 'fflate'
import assert from 'node:assert/strict'
import { mkdtemp, mkdir, writeFile, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { createServer } from 'vite'
const server = await createServer({ server: { host: '127.0.0.1', port: 5189 } })
await server.listen()
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH })
const p = await browser.newPage({ viewport: { width: 1420, height: 940 } })
p.setDefaultTimeout(6000)
const errors = []
p.on('pageerror', (e) => errors.push(e.message))
p.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text())
})
const dir = await mkdtemp(join(tmpdir(), 'studio-'))
const click = (name) => p.getByRole('button', { name, exact: true }).first().click()
const close = () => click('Close')
const ask = async (v) => {
  await p.locator('.ask input').fill(v)
  await click('Save')
  await p.locator('.ask').waitFor({ state: 'detached' })
}
const saved = () => p.locator('[title="Saved · Save"]').waitFor()
async function widgets(doc) {
  const w = (sel) => doc.locator(sel).first()
  await w('.ub-Tabs button:nth-child(2)').click()
  assert.ok(await w('[role=tabpanel]:not([hidden])').isVisible())
  assert.match(await w('[role=tabpanel]:not([hidden])').textContent(), /site/)
  await w('.ub-Accordion summary').click()
  assert.ok(await w('details[open]').isVisible())
  await w('[data-open]').click()
  assert.ok(await w('.ub-Modal dialog').isVisible())
  await w('.ub-Modal [data-close]').click()
  await w('[data-photo]').click()
  assert.ok(await w('.ub-ImageGallery dialog img').isVisible())
  await w('.ub-ImageGallery [data-close]').click()
  await w('[data-step="1"]').click()
  assert.ok(await w('[data-slide]:nth-child(2)').isVisible())
  await w('.ub-Dropdown select').selectOption('Consulting')
  assert.equal(await w('select').inputValue(), 'Consulting')
  await w('.ub-InteractiveCard button').click()
  assert.equal(await w('.ub-InteractiveCard button').getAttribute('aria-expanded'), 'true')
  assert.equal(await w('progress').getAttribute('value'), '75')
  assert.equal(await w('.ub-Marquee div').evaluate((a) => getComputedStyle(a).animationName), 'ubTicker')
  await w('[data-count]').scrollIntoViewIfNeeded()
  await w('[data-count]')
    .getByText('75', { exact: true })
    .or(doc.locator('[data-count]:text-is("75")'))
    .first()
    .waitFor()
  assert.ok(
    await w('main>div:last-child').evaluate((n) => getComputedStyle(n).backgroundImage.includes('gradient')),
  )
}
try {
  await p.goto(server.resolvedUrls.local[0])
  await saved()
  await click('Components')
  await click('Save selection')
  await click('Save as variant')
  await ask('Light')
  await p.getByLabel('Variant', { exact: true }).selectOption({ label: 'Default' })
  await click('Libraries')
  await click('Save Typography')
  await ask('Display')
  await click('Project settings')
  await click('Version history')
  await click('Save named version')
  await ask('Before change')
  await p.getByText('Before change').waitFor()
  await close()
  await click('Elements')
  await click('Rectangle')
  await saved()
  await p.reload()
  await saved()
  await click('Project settings')
  await click('Version history')
  await p.locator('dialog .row').filter({ hasText: 'Before change' }).getByText('Restore').click()
  await click('Confirm')
  await p.locator('#root > dialog').waitFor({ state: 'detached' })
  await saved()
  assert.equal(await p.locator('[data-layer=Rectangle]').count(), 0)
  const fixture = await p.evaluate(async () => {
    const { widgetTypes, widget } = await import('/src/widgets.ts')
    const { project, layer } = await import('/src/model.ts')
    const nodes = widgetTypes
      .filter((a) => a !== 'Video Background')
      .map((k, i) => ({ ...widget(k), y: 50 + 400 * i, x: 50, speed: k === 'Carousel' ? 0 : 1 }))
    nodes.push(
      layer('Rectangle', 600, 100, 200, 100, { gradient: '#ff00ff', fill: '#ffff00', effect: 'Keyframes' }),
    )
    return JSON.stringify(project('Widgets', nodes))
  })
  await click('Forma Studio')
  await p
    .locator('dialog input[accept=".json"]')
    .setInputFiles({ name: 'site.json', mimeType: 'application/json', buffer: Buffer.from(fixture) })
  await p.locator('#root > dialog').waitFor({ state: 'detached' })
  await saved()
  await click('Preview')
  await widgets(p.frameLocator('iframe'))
  await close()
  await click('Export')
  const pending = p.waitForEvent('download')
  await click('Download website ZIP')
  const archive = unzipSync(await readFile(await (await pending).path()))
  for (const [name, value] of Object.entries(archive)) {
    if (name.endsWith('/')) continue
    await mkdir(dirname(join(dir, name)), { recursive: true })
    await writeFile(join(dir, name), value)
  }
  await p.goto('file://' + join(dir, 'index.html'))
  await widgets(p)
  await p.emulateMedia({ reducedMotion: 'reduce' })
  await p.reload()
  assert.equal(await p.locator('.ub-Marquee div').evaluate((a) => getComputedStyle(a).animationName), 'none')
  assert.deepEqual(errors, [])
  console.log('Studio scenarios passed')
} finally {
  console.log('Console errors:', errors)
  await browser.close()
  await server.close()
  await rm(dir, { recursive: true, force: true })
}
