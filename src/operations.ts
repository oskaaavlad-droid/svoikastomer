import { flat, devices, locate, page, style, type Device, type Project } from './model.ts'

// Declarative writes for future integrations. No arbitrary URLs, styles or executable content.
import { sections, section, elements, element } from './templates.ts'
import { effects } from './motion.ts'
export type Operation =
  | { type: 'addSection'; pageId: string; name: string }
  | { type: 'addElement'; pageId: string; name: string }
  | { type: 'animate'; pageId: string; layerId: string; effect: string; duration: number }
  | { type: 'resize'; pageId: string; layerId: string; device: Device; w: number; h: number }
  | { type: 'createPage'; name: string }
  | { type: 'setText'; pageId: string; layerId: string; text: string }
  | { type: 'move'; pageId: string; layerId: string; device: Device; x: number; y: number }

export function applyOperations(source: Project, ops: readonly Operation[]): Project {
  if (!Array.isArray(ops) || ops.length > 100) throw Error('Invalid batch')
  const next = structuredClone(source)
  for (const op of ops as readonly Operation[]) {
    if (op.type === 'createPage') {
      if (typeof op.name !== 'string' || !op.name.trim() || op.name.length > 120) throw Error('Invalid name')
      next.pages.push(page(op.name))
      continue
    }
    const pg = next.pages.find((p) => p.id === op.pageId)
    if (!pg) throw Error('Missing page')
    if (op.type === 'addSection') {
      if (!sections.includes(op.name)) throw Error('Unknown section')
      pg.layers.push(section(op.name))
      continue
    }
    if (op.type === 'addElement') {
      if (!elements.includes(op.name)) throw Error('Unknown element')
      pg.layers.push(element(op.name))
      continue
    }
    const layer = locate(pg.layers, op.layerId)?.n
    if (!layer || layer.locked || flat(pg.layers).some((n) => n.locked && locate(n.children, op.layerId)))
      throw Error('Unavailable layer')
    switch (op.type) {
      case 'setText':
        if (
          !['Heading', 'Text', 'Paragraph', 'Button', 'Link', 'Input'].includes(layer.kind) ||
          typeof op.text !== 'string' ||
          op.text.length > 20000
        )
          throw Error('Invalid text')
        layer.text = op.text
        break
      case 'animate':
        if (
          !Object.hasOwn(effects, op.effect) ||
          !Number.isFinite(op.duration) ||
          op.duration < 1 ||
          op.duration > 60000
        )
          throw Error('Invalid animation')
        layer.effect = op.effect
        layer.duration = op.duration
        break
      case 'resize':
        if (
          !Object.hasOwn(devices, op.device) ||
          ![op.w, op.h].every((v) => Number.isFinite(v) && v > 0 && v <= 100000)
        )
          throw Error('Invalid size')
        style(layer, op.device, { w: op.w, h: op.h })
        break
      case 'move':
        if (
          !Object.hasOwn(devices, op.device) ||
          ![op.x, op.y].every((v) => Number.isFinite(v) && Math.abs(v) < 100000)
        )
          throw Error('Invalid position')
        style(layer, op.device, { x: op.x, y: op.y })
        break
      default:
        throw Error('Unsupported operation')
    }
  }
  return next
}
