import { test } from 'node:test'
import assert from 'node:assert/strict'
import { layer, group, ungroup, project, page, migrate, view, style, record } from '../src/model.ts'
test('round trip project and pages, reject unknown versions', () => {
  const p = project()
  p.pages.push(page('Work'))
  assert.deepEqual(migrate(JSON.parse(JSON.stringify(p))), p)
  assert.throws(() => migrate({ ...p, version: 99 }))
})
test('group and ungroup retain device coordinates', () => {
  const a = layer('Text', 65, 10),
    b = layer('Image', 11, 32),
    list = [a, b]
  style(a, 'Mobile', { x: 42 })
  const g = group(list, [a.id, b.id])
  assert.equal(list.length, 1)
  ungroup(list, g)
  assert.equal(view(a, 'Mobile').x, 42)
  assert.equal(a.x, 65)
  assert.equal(b.y, 32)
})
test('history bounded', () =>
  assert.equal(Array.from({ length: 100 }).reduce((h) => record(h, project()), []).length, 60))
import { publish, transformLayers, clone } from '../src/model.ts'
test('publishing keeps instance identity, location and breakpoint overrides', () => {
  const a = layer('Text', 0, 0, 100, 10, { text: 'Hello' }),
    b = clone(a),
    c = clone(a)
  b.x = 52
  style(b, 'Tablet', { x: 82 })
  const id = b.id
  a.component = b.component = c.component = c.id
  const p = project('Site', [a, b])
  p.components = [c]
  a.text = 'World'
  publish(p, a)
  assert.equal(b.text, 'World')
  assert.equal(b.x, 52)
  assert.equal(view(b, 'Tablet').x, 82)
  assert.equal(b.id, id)
})
test('drag keeps old snapshot and unrelated layers intact', () => {
  const a = layer('Text'),
    b = layer('Circle')
  const p = project('Site', [a, b])
  const next = transformLayers(p, p.pages[0].id, [a.id], 'Mobile', () => ({ x: 46 }))
  assert.equal(view(next.pages[0].layers[0], 'Mobile').x, 46)
  assert.equal(view(a, 'Mobile').x, 0)
  assert.equal(next.pages[0].layers[1], b)
})
test('reject invalid style overrides on import', () => {
  const a = layer('Text')
  a.overrides.Mobile = { w: 'wide' }
  assert.throws(() => migrate(project('Bad', [a])))
})
import { applyOperations } from '../src/operations.ts'
test('command batches are atomic and reject unauthorized writes', () => {
  const a = layer('Text')
  const p = project('Site', [a])
  const op = { type: 'setText', pageId: p.pages[0].id, layerId: a.id, text: 'Updated' }
  assert.equal(applyOperations(p, [op]).pages[0].layers[0].text, 'Updated')
  assert.throws(() => applyOperations(p, [op, { ...op, type: 'rawHtml' }]))
  assert.equal(a.text, '')
  a.locked = true
  assert.throws(() => applyOperations(p, [op]))
})
import { bind, updateToken } from '../src/tokens.ts'
import { snap, resize, convert } from '../src/geometry.ts'
import { defaultKeys, motion } from '../src/motion.ts'
import { slots, instantiate, definition } from '../src/model.ts'
test('migrate v1 and keep legacy overrides', () => {
  const n = layer('Text')
  delete n.gradient
  style(n, 'Mobile', { w: 22 })
  const p = project('Old', [n])
  p.version = 1
  delete p.styles
  const v = migrate(p)
  assert.equal(v.version, 2)
  assert.equal(v.pages[0].layers[0].gradient, '')
  assert.equal(view(v.pages[0].layers[0], 'Mobile').w, 22)
})
test('color and style links survive until user overrides a property', () => {
  const a = layer('Button'),
    b = layer('Text'),
    p = project('Tokens', [a])
  p.pages.push(page('Work', [b]))
  for (const n of [a, b]) bind(n, 'Desktop', 't', { size: 28, color: '#bbbbbb' })
  style(b, 'Desktop', { size: 48 })
  style(a, 'Mobile', { size: 20 })
  updateToken(p, 't', { size: 34, color: '#121212' })
  assert.equal(a.size, 34)
  assert.equal(b.size, 48)
  assert.equal(b.color, '#121212')
  assert.equal(view(a, 'Mobile').size, 20)
})
test('instance overrides remain local across publication and variant changes', () => {
  const a = layer('Group', 0, 0, 200, 100, { children: [layer('Text', 0, 0, 100, 40, { text: 'Title' })] })
  slots(a)
  const master = definition(a)
  a.component = master.component = master.id
  const copy = clone(a),
    p = project('Site', [a, copy])
  p.components.push(master)
  copy.children[0].params = { text: 'Local' }
  a.children[0].text = 'Published'
  publish(p, a)
  assert.equal(copy.children[0].text, 'Local')
  assert.equal(p.components[0].children[0].text, 'Published')
  const variant = clone(p.components[0])
  variant.fill = '#111111'
  assert.equal(instantiate(copy, variant).children[0].text, 'Local')
})
test('snap center and edges, rotated resize, section conversion', () => {
  assert.equal(snap(20, 40, 9, [50], 3, false).delta, 10)
  assert.equal(snap(20, 40, 8, [70], 3, false).delta, 10)
  const r = resize(layer('Box', 0, 0, 100, 80, { angle: 90 }), 'se', 0, 20)
  assert.deepEqual(r, { w: 120, h: 80, x: -10, y: 10 })
  const list = [layer('Section'), layer('Section')]
  convert(list, list[1].id)
  assert.equal(list[1].y, 100)
  convert(list, list[1].id)
  assert.equal(list[1].kind, 'Section')
})
test('CSS keyframes include trigger, stagger and playback settings', () => {
  const n = layer('Text', 0, 0, 100, 20, {
    effect: 'Keyframes',
    keys: defaultKeys(),
    trigger: 'Hover',
    delay: 100,
    repeat: 3,
    direction: 'alternate',
  })
  const css = motion(n, '.l4', 35)
  assert.match(css, /@keyframes keysl4/)
  assert.match(css, /\.l4:hover/)
  assert.match(css, /135ms 3 alternate/)
})
import { ordered, moveSection } from '../src/geometry.ts'
import { sections, section, elements, element } from '../src/templates.ts'
test('responsive reordering does not change the desktop tree', () => {
  const list = ['Header', 'Hero', 'FAQ'].map(section)
  moveSection(list, 'Mobile', list[2].id, -1)
  assert.equal(ordered(list, 'Mobile')[1].name, 'FAQ')
  assert.equal(ordered(list, 'Desktop')[1].name, 'Hero')
})
test('all templates round-trip without losing layer types or settings', () => {
  const p = project('Site', [...sections.map(section), ...elements.map(element)])
  assert.deepEqual(migrate(JSON.parse(JSON.stringify(p))), p)
})
test('integration operations add templates, motion and device styles', () => {
  const a = layer('Text'),
    p = project('Site', [a]),
    target = { layerId: a.id, pageId: p.pages[0].id }
  const doc = applyOperations(p, [
    { ...target, type: 'addSection', name: 'Hero' },
    { ...target, type: 'animate', effect: 'Fade', duration: 200 },
    { ...target, type: 'resize', device: 'Tablet', w: 111, h: 45 },
  ])
  assert.equal(doc.pages[0].layers.length, 2)
  assert.equal(doc.pages[0].layers[0].effect, 'Fade')
  assert.equal(view(doc.pages[0].layers[0], 'Tablet').w, 111)
  assert.equal(a.effect, 'None')
})
test('Text resize preserves the opposite corner and scales typography only at corners', () => {
  const n = layer('Heading', 50, 60, 300, 100, { size: 40, tracking: 2 })
  for (const edge of ['se', 'sw', 'ne', 'nw']) {
    const r = resize(n, edge, edge.includes('w') ? -150 : 150, edge.includes('n') ? -50 : 50)
    assert.equal(r.w, 450)
    assert.equal(r.h, 150)
    assert.equal(r.size, 60)
    assert.equal(r.tracking, 3)
    assert.equal(r.x, edge.includes('w') ? -100 : 50)
    assert.equal(r.y, edge.includes('n') ? 10 : 60)
  }
  const width = resize(n, 'w', 25, 50)
  assert.equal(width.w, 275)
  assert.equal(width.x, 75)
  assert.equal(width.size, undefined)
  assert.equal(width.h, 100)
  const height = resize(n, 'n', 200, 80, () => 72)
  assert.equal(height.h, 72)
  assert.equal(height.y, 88)
  assert.equal(height.w, 300)
})
test('Gradient validation rejects invalid stops and unsafe CSS, including overrides and library', async () => {
  const { presets } = await import('../src/ink.ts')
  const n = layer('Text', 0, 0),
    p = project('Ink', [n])
  n.textFill = presets[0].ink
  assert.equal(migrate(p), p)
  const bad = {
    ...n.textFill,
    stops: [{ color: 'url(test)', position: 0, opacity: 50 }, n.textFill.stops[1]],
  }
  style(n, 'Mobile', { textFill: bad })
  assert.throws(() => migrate(p), /Invalid text gradient/)
  style(n, 'Mobile', { textFill: null })
  p.gradients = [{ name: 'Bad', ink: bad }]
  assert.throws(() => migrate(p), /Invalid text gradient/)
})
