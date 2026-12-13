import { chromium } from 'playwright-core'
import { unzipSync } from 'fflate'
import assert from 'node:assert/strict'
import { mkdtemp, mkdir, writeFile, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { createServer } from 'vite'
const server = await createServer({ server: { host: '127.0.0.1', port: 5187 } })
await server.listen()
const browser = await chromium.launch({
  args: ['--enable-unsafe-swiftshader'],
  executablePath: process.env.CHROME_PATH,
})
const page = await browser.newPage({ viewport: { width: 1366, height: 900 } })
const errors = []
page.on('pageerror', (x) => errors.push(x.message))
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text())
})
page.setDefaultTimeout(4500)
const dir = await mkdtemp(join(tmpdir(), 'ubilart-'))
const click = (t) => page.getByRole('button', { name: t, exact: true }).first().click()
const field = (k) => page.getByLabel(k, { exact: true }).first()
const get = async (k) => Number(await field(k).inputValue())
const change = async (k, v) => {
  await field(k).fill(String(v))
  await field(k).press('Enter')
}
const saved = () => page.locator('[title="Saved · Save"]').waitFor()
const drag = async (selector, x, y) => {
  const r = await page.locator(selector).first().boundingBox()
  const a = r.x + r.width / 2,
    b = r.y + r.height / 2
  await page.mouse.move(a, b)
  await page.mouse.down()
  await page.mouse.move(a + x, b + y, { steps: 6 })
  await page.mouse.up()
}
try {
  await page.goto(server.resolvedUrls.local[0])
  await saved()
  await click('Zoom in')
  const scale = await page.locator('.board').evaluate((n) => n.getBoundingClientRect().width / 1200)
  await drag('.selected', 60, 20)
  assert.equal(await get('X'), 64 + Math.round(60 / scale))
  await drag('.se', 30, 12)
  assert.equal(await get('W'), 415 + Math.round(30 / scale))
  const scaledSize = Math.round(((128 * (415 + Math.round(30 / scale))) / 415) * 100) / 100
  assert.equal(await get('Font Size'), scaledSize)
  await click('Undo')
  assert.equal(await get('Font Size'), 128)
  assert.equal(await get('W'), 415)
  await click('Redo')
  assert.notEqual(await get('W'), 415)
  await page
    .locator('.layer')
    .filter({ hasText: 'Trademark' })
    .click({ modifiers: ['Shift'] })
  await page.keyboard.press('Control+g')
  await page.locator('[data-layer="Group"]').waitFor()
  await page.keyboard.press('Control+Shift+g')
  assert.equal(await page.locator('[data-layer="Group"]').count(), 0)
  await click('Sections')
  await click('Gallery')
  await click('Free Canvas')
  assert.equal(await page.locator('[data-layer="Gallery"]').count(), 1)
  await click('Elements')
  await click('Circle')
  await change('W', 156)
  await click('Mobile')
  await change('W', 81)
  await click('Desktop')
  assert.equal(await get('W'), 156)
  await click('Animation')
  await page.locator('.right select').first().selectOption('Fade')
  await click('Play on canvas')
  assert.equal(
    await page.locator('[data-layer=Circle]').evaluate((n) => getComputedStyle(n).animationName),
    'Fade',
  )
  await click('Stop playback')
  await click('Assets')
  await click('Manage assets')
  await page.locator('input[type=file]').first().setInputFiles('public/casa.jpg')
  await page.locator('.asset input[type=file]').first().setInputFiles('public/stone.jpg')
  await page.locator('.asset img').evaluate((i) => i.decode())
  await click('Use asset')
  await saved()
  await page.reload()
  await saved()
  assert.equal(await page.locator('[data-layer="Circle"]').count(), 1)
  assert.equal(await page.locator('img[src^="data:"]').count(), 1)
  if (process.env.TEST_3D) {
    await click('Assets')
    await click('Manage assets')
    const model = {
      asset: { version: '2.0' },
      scene: 0,
      scenes: [{ nodes: [0] }],
      nodes: [{ mesh: 0 }],
      meshes: [{ primitives: [{ attributes: { POSITION: 0 } }] }],
      buffers: [
        {
          uri:
            'data:application/octet-stream;base64,' +
            Buffer.from(new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]).buffer).toString('base64'),
          byteLength: 36,
        },
      ],
      bufferViews: [{ buffer: 0, byteLength: 36 }],
      accessors: [
        { bufferView: 0, componentType: 5126, count: 3, type: 'VEC3', min: [0, 0, 0], max: [1, 1, 0] },
      ],
    }
    await page
      .locator('input[type=file]')
      .first()
      .setInputFiles({
        name: 'triangle.gltf',
        mimeType: 'model/gltf+json',
        buffer: Buffer.from(JSON.stringify(model)),
      })
    await page.waitForFunction(() => document.querySelector('model-viewer')?.loaded)
    console.log('model ok')
    await page.getByRole('button', { name: 'Use asset' }).last().click()
    await saved()
  }
  await click('Preview')
  await page.frameLocator('iframe').locator('h1').waitFor()
  await click('Close')
  await click('Pages')
  await click('Add page')
  await field('Page name').fill('New page')
  await click('Save')
  await click('Elements')
  await click('Heading')
  await page.getByLabel('Internal page').selectOption({ label: 'Home' })
  await click('Form')
  await change('POST URL', 'https://example.invalid/submit')
  await saved()
  await click('Export')
  await click('View source')
  await page.locator('.source textarea').waitFor()
  assert.match(await page.locator('.source textarea').inputValue(), /\.\.\/index.html/)
  await click('Close')
  await click('Export')
  const pending = page.waitForEvent('download')
  await click('Download website ZIP')
  const zip = unzipSync(await readFile(await (await pending).path()))
  for (const [name, value] of Object.entries(zip)) {
    if (name.endsWith('/')) continue
    await mkdir(dirname(join(dir, name)), { recursive: true })
    await writeFile(join(dir, name), value)
  }
  await click('Close')
  await click('Forma Studio')
  await click('New blank project')
  await field('New project name').fill('Blank')
  await click('Save')
  await page.locator('#root > dialog').waitFor({ state: 'detached' })
  await saved()
  assert.equal(await page.locator('.node').count(), 0)
  await click('Elements')
  await page
    .locator('.tiles')
    .getByRole('button', { name: 'Paragraph', exact: true })
    .dragTo(page.locator('.board'), { targetPosition: { x: 100, y: 80 } })
  await page.locator('[data-layer="Paragraph"]').waitFor()
  await click('Lock')
  await page.keyboard.press('ArrowRight')
  await click('Lock')
  await click('Hide')
  assert.equal(await page.locator('[data-layer="Paragraph"]').isVisible(), false)
  await click('Hide')
  await page.keyboard.press('Control+c')
  await page.keyboard.press('Control+v')
  assert.equal(await page.locator('[data-layer="Paragraph"]').count(), 2)
  await page.keyboard.press('Control+d')
  assert.equal(await page.locator('[data-layer="Paragraph"]').count(), 3)
  await page.keyboard.press('Control+a')
  await page.keyboard.press('Delete')
  await click('Confirm')
  await page.locator('.node').first().waitFor({ state: 'detached' })
  await saved()
  await click('Blank')
  await page.locator('#root > dialog').getByRole('button', { name: 'Forma Studio' }).click()
  await page.locator('#root > dialog').waitFor({ state: 'detached' })
  await saved()
  assert.equal(await page.locator('[data-layer="Circle"]').count(), 1)
  await page.goto('file://' + join(dir, 'index.html'))
  await page.locator('h1').waitFor()
  if (process.env.TEST_3D) {
    await page.locator('model-viewer').scrollIntoViewIfNeeded()
    await page.waitForFunction(() => document.querySelector('model-viewer')?.loaded, null, { timeout: 12000 })
  }
  assert.ok(await page.evaluate(() => [...document.images].every((i) => i.naturalWidth > 0)))
  assert.equal(await page.locator('h1').evaluate((n) => getComputedStyle(n).fontSize), scaledSize + 'px')
  assert.ok(
    await page.evaluate(() =>
      [...document.querySelectorAll('div')].some((n) => getComputedStyle(n).animationName === 'Fade'),
    ),
  )
  await page.setViewportSize({ width: 390, height: 780 })
  assert.equal(
    await page.locator('h1').evaluate((n) => getComputedStyle(n).fontSize),
    Math.round(((scaledSize * 390) / 1200) * 100) / 100 + 'px',
  )
  await page.goto('file://' + join(dir, 'pages/new-page.html'))
  assert.equal(await page.locator('form').getAttribute('method'), 'post')
  assert.equal(await page.locator('form').getAttribute('action'), 'https://example.invalid/submit')
  assert.ok(await page.locator('form input').evaluate((el) => el.required))
  await page.locator('a[href="../index.html"]').click()
  await page.locator('h1').waitFor()
  assert.deepEqual(errors, [])
  console.log('Browser scenarios passed')
} finally {
  console.log('Console errors:', errors)
  await browser.close()
  await server.close()
  await rm(dir, { recursive: true, force: true })
}
