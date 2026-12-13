import type { Layer, Style } from './model'
import { isText } from './dynamic/config'
// Use the browser's actual font shaping, line breaks and box model. Measure off-board
// so canvas zoom, rotation and selection decorations never affect the result.
export function textHeight(n: Layer) {
  const probe = document.createElement('div')
  Object.assign(probe.style, {
    position: 'fixed',
    visibility: 'hidden',
    pointerEvents: 'none',
    left: '-100000px',
    top: 0,
    width: n.w + 'px',
    boxSizing: 'border-box',
    padding: n.edgePadding || n.padding + 'px',
    border: n.border + 'px solid',
    fontFamily: n.font,
    fontSize: n.size + 'px',
    fontWeight: String(n.weight),
    lineHeight: String(n.line / 100),
    letterSpacing: n.tracking + 'px',
    whiteSpace: 'pre-wrap',
    overflowWrap: 'anywhere',
  })
  const texts = n.dynamic?.enabled ? n.dynamic.items.map((a) => a.text) : [n.text]
  for (const text of texts) {
    const line = document.createElement('div')
    line.textContent = text || ' '
    probe.append(line)
  }
  document.body.append(probe)
  const height = Math.max(...Array.from(probe.children, (a) => a.getBoundingClientRect().height))
  const computed = getComputedStyle(probe)
  const h = Math.ceil(
    height + parseFloat(computed.paddingTop) + parseFloat(computed.paddingBottom) + 2 * n.border,
  )
  probe.remove()
  return h
}
export function fitChange(n: Layer, patch: Partial<Style>) {
  if (!isText(n) || !['size', 'w', 'h', 'line', 'font', 'weight', 'tracking'].some((k) => k in patch))
    return patch
  const result = { ...patch }
  if (patch.w !== undefined) Object.assign(result, { sizing: 'Fixed', minWidth: 0, maxWidth: 0 })
  const next = { ...n, ...result },
    min = textHeight(next)
  if (next.h < min) result.h = min
  return result
}
