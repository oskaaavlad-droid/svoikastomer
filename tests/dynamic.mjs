import { chromium } from 'playwright-core'
import { createServer } from 'vite'
import assert from 'node:assert/strict'
import { mkdtemp, mkdir, readFile, writeFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { openExchange } from '../src/exchange/format.ts'
import { unpack } from '../src/exchange/archive.ts'
const server = await createServer({ server: { host: '127.0.0.1', port: 5187 } })
await server.listen()
const url = server.resolvedUrls.local[0],
  b = await chromium.launch({ executablePath: process.env.CHROME_PATH }),
  p = await b.newPage({ viewport: { width: 1440, height: 920 } }),
  dir = await mkdtemp(join(tmpdir(), 'dtext'))
const errors = []
p.on('pageerror', (e) => errors.push(String(e)))
p.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text())
})
p.setDefaultTimeout(6500)
const click = (name) => p.getByRole('button', { name, exact: true }).first().click(),
  download = async (name) => {
    const event = p.waitForEvent('download')
    await click(name)
    return readFile(await (await event).path())
  }
const names = ['Ubilart Technology', 'Ubilart Media Production', 'Ubilart Production']
async function check(target, order = [names[0], names[2], names[1]]) {
  for (const name of order) await target.getByText(name, { exact: true }).first().waitFor({ timeout: 12000 })
}
try {
  await p.goto(url)
  await p.locator('.language').selectOption('ru')
  await p.reload()
  await p.getByText('Дизайн', { exact: true }).waitFor()
  assert.equal(await p.locator('html').getAttribute('lang'), 'ru')
  for (const label of ['Элементы', 'Секции', 'Компоненты', 'Ресурсы', 'Страницы', 'Библиотеки', 'Слои'])
    await click(label)
  await p.locator('.node[data-layer=Heading]').first().click({ button: 'right' })
  await p.locator('.menu').getByText('Изменяющийся текст').waitFor()
  await p.mouse.click(70, 40)
  await p.locator('.language').selectOption('en')
  await p.reload()
  await click('Forma Studio')
  await click('New blank project')
  await p.locator('.ask input').fill('Dynamic')
  await click('Save')
  await p.locator('#root > dialog').waitFor({ state: 'detached' })
  await click('Elements')
  await p.locator('.tiles').getByRole('button', { name: 'Heading', exact: true }).click()
  const node = p.locator('.node').first()
  await node.click({ button: 'right' })
  await click('Dynamic Text')
  await p.getByLabel('Use dynamic text').check()
  for (let i = 0; i < 3; i++) {
    if (i) await click('Add variant')
    await p.getByLabel('Variant ' + (i + 1), { exact: true }).fill(names[i])
    assert.equal(await node.innerText().then((v) => v.includes(names[i])), true)
  }
  await click('Duplicate variant')
  await p.locator('.phrase').nth(1).getByTitle('Delete variant').click()
  assert.equal(await p.locator('.phrase').count(), 3)
  await p.locator('.effectPick').click()
  assert.equal(await p.locator('.effectGrid article').count(), 16)
  await p.getByRole('button', { name: 'Preview · Flip', exact: true }).click()
  assert.ok((await node.innerText()).includes(names[0]))
  await p.locator('.textLibrary').getByLabel('Duration (ms)').fill('321')
  await p.locator('.textLibrary').getByLabel('Duration (ms)').blur()
  await click('Close')
  assert.equal(await p.locator('.dynamicPanel').getByLabel('Duration (ms)').inputValue(), '600')
  await p.locator('.effectPick').click()
  await click('Smooth Morph')
  await click('Preview text')
  console.log(await p.locator('.phrase textarea').evaluateAll((a) => a.map((x) => x.value)))
  await check(node, names)
  const rows = p.locator('.phrase')
  await rows.nth(1).getByTitle('Set initial text').click()
  assert.ok((await node.innerText()).includes(names[1]))
  await rows.first().getByTitle('Set initial text').click()
  await rows.nth(2).dragTo(rows.nth(1))
  assert.equal(await rows.nth(1).locator('textarea').inputValue(), names[2])
  await p.getByLabel('Use dynamic text').uncheck()
  await node.dblclick()
  await node.locator('textarea').fill('Plain')
  await node.locator('textarea').blur()
  assert.ok((await node.innerText()).includes('Plain'))
  await p.getByLabel('Use dynamic text').check()
  assert.equal(await rows.first().locator('textarea').inputValue(), 'Plain')
  await rows.first().locator('textarea').fill(names[0])
  await rows.nth(1).getByLabel('Hold (ms)').fill('2550')
  await rows.nth(1).getByLabel('Hold (ms)').blur()
  await p.locator('[title="Saved · Save"]').waitFor()
  await p.reload()
  await check(node)
  await click('Preview')
  await check(p.frameLocator('iframe').locator('h1'))
  await click('Close')
  await click('Export')
  const bytes = await download('Save project (.ubbx)'),
    doc = await openExchange(bytes)
  const d = doc.pages[0].layers[0].dynamic
  assert.deepEqual(
    d.items.map((a) => a.text),
    [names[0], names[2], names[1]],
  )
  assert.equal(d.items[1].hold, 2550)
  assert.equal(d.effect, 'Smooth Morph')
  assert.equal(d.duration, 600)
  assert.equal(d.interval, 2500)
  assert.equal(d.loop, true)
  const zip = await unpack(await download('Download website ZIP'))
  for (const [path, data] of zip) {
    const dest = join(dir, path)
    await mkdir(dirname(dest), { recursive: true })
    await writeFile(dest, data)
  }
  await p.goto(url + 'start')
  await p
    .getByLabel('Open UBBX')
    .setInputFiles({ name: 'dynamic.ubbx', mimeType: 'application/octet-stream', buffer: bytes })
  await p.locator('#root > dialog').waitFor({ state: 'detached' })
  await check(node)
  await p.goto(url)
  await p.evaluate(async () => {
    const { convert } = await import('/src/exchange/convert.ts')
    const { hybrid } = await import('/src/exchange/hybrid.ts')
    const utf = (s) => new TextEncoder().encode(s),
      html = `<style>@keyframes rotateWord{0%{opacity:1}50%,100%{opacity:0}}.words span{animation:rotateWord 5s infinite;position:absolute}.words span+span{animation-delay:2.5s}</style><div class="words"><span>Red</span><span>Blue</span></div><h2 id="title">First</h2><script src="shared.js"></script>`
    const files = new Map([
        ['index.html', utf(html)],
        ['other.html', utf(html)],
        [
          'shared.js',
          utf(
            `let i=0;setInterval(()=>document.querySelector('#title').innerText=['First','Second'][++i%2],800)`,
          ),
        ],
      ]),
      options = { animations: true, name: 'Words', entry: 'index.html', layout: true, responsive: false }
    const project = await convert(files, options),
      [css, js] = project.pages[0].layers
    if (
      css.dynamic?.imported?.kind !== 'CSS' ||
      css.dynamic.interval !== 2500 ||
      js.dynamic?.imported?.kind !== 'JS'
    )
      throw Error('Missing cycle')
    css.dynamic.imported.original = false
    js.dynamic.imported.original = false
    const result = await hybrid(project),
      read = (map, k) => new TextDecoder().decode(map.get(k))
    if (
      !read(result.files, 'index.html').includes('ubb-cycle-1.js') ||
      read(result.files, 'other.html') !== html ||
      read(result.files, 'shared.js') !== read(files, 'shared.js')
    )
      throw Error('Shared source changed')
    if ((await convert(files, { ...options, animations: false })).pages[0].layers.some((n) => n.dynamic))
      throw Error('Animation import not disabled')
    const { playText } = await import('/src/dynamic/player.js')
    const { dynamic, effects } = await import('/src/dynamic/config.ts')
    const config = dynamic('Alpha')
    config.items.push({ text: 'Beta', id: 'b', hold: 0 })
    config.loop = false
    config.duration = 90
    config.interval = 25
    const tests = []
    for (const effect of Object.keys(effects)) tests.push({ ...config, effect })
    for (const mode of ['Hover', 'Scroll', 'Click', 'Manual']) tests.push({ ...config, mode })
    const rows = tests.map((d) => {
      const parent = document.createElement('div'),
        el = document.createElement('span')
      document.body.append(parent)
      parent.append(el)
      const stop = playText(el, d)
      if (d.mode === 'Hover') parent.dispatchEvent(new MouseEvent('mouseenter'))
      if (d.mode === 'Click') parent.click()
      if (d.mode === 'Scroll') window.dispatchEvent(new Event('scroll'))
      return { el, parent, d, stop }
    })
    await new Promise((ok) => setTimeout(ok, 450))
    for (const { el, parent, d, stop } of rows) {
      if (el.textContent !== (d.mode === 'Manual' ? 'Alpha' : 'Beta'))
        throw Error([d.mode, d.effect, el.textContent].join(' '))
      stop()
      parent.remove()
    }
  })
  await p.goto(pathToFileURL(join(dir, 'index.html')).href)
  await check(p.locator('h1'))
  assert.deepEqual(errors, [])
  console.log('Language & Dynamic Text passed')
} finally {
  console.log('Console errors:', errors)
  await b.close()
  await server.close()
  await rm(dir, { recursive: true, force: true })
}
