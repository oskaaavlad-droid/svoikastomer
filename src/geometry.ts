import { type Layer, type Device, type Guide, devices, view, style } from './model.ts'
export function snap(
  start: number,
  size: number,
  delta: number,
  marks: number[],
  tolerance: number,
  grid: boolean,
) {
  let best = tolerance,
    match: number | undefined,
    offset = 0
  for (const pos of [start, start + size / 2, start + size])
    for (const mark of marks) {
      const diff = mark - pos - delta
      if (Math.abs(diff) < best) {
        match = mark
        best = Math.abs(diff)
        offset = diff
      }
    }
  return {
    line: match,
    delta: match === undefined && grid ? Math.round((start + delta) / 10) * 10 - start : delta + offset,
  }
}
export function targets(
  nodes: Layer[],
  axis: Guide['axis'],
  length: number,
  guides: Guide[],
  origin: number,
) {
  const side = axis === 'x' ? 'w' : 'h'
  return [
    0,
    length / 2,
    length,
    ...guides.filter((a) => a.axis === axis).map((g) => g.at - origin),
    ...nodes.filter((n) => !n.hidden).flatMap((n) => [n[axis], n[axis] + n[side] / 2, n[axis] + n[side]]),
  ]
}
export function convert(list: Layer[], id: string) {
  const index = list.findIndex((n) => n.id === id),
    n = list[index]
  if (!n || n.locked) return
  if (n.kind === 'Section') {
    for (const d of ['Mobile', 'Tablet', 'Laptop', 'Desktop'] as Device[]) {
      const y = list
        .slice(0, index)
        .reduce((s, a) => s + (a.kind === 'Section' && !view(a, d).hidden ? view(a, d).h : 0), 0)
      style(n, d, { y })
    }
    n.kind = 'Frame'
  } else if (n.kind === 'Frame' || n.kind === 'Container' || n.kind === 'Group') {
    n.kind = 'Section'
    for (const d of Object.keys(devices) as Device[]) style(n, d, { x: 0, w: devices[d] })
  }
}
export function resize(b: Layer, edge: string, dx: number, dy: number) {
  const rad = (b.angle * Math.PI) / 180,
    c = Math.cos(rad),
    s = Math.sin(rad),
    sx = edge.includes('w') ? -1 : 1,
    sy = edge.includes('n') ? -1 : 1
  const w = Math.max(4, Math.round(b.w + sx * (dx * c + dy * s))),
    h = Math.max(4, Math.round(b.h + sy * (dy * c - dx * s)))
  const dw = (w - b.w) / 2,
    dh = (h - b.h) / 2
  return {
    w,
    h,
    x: Math.round(b.x + dw * (sx * c - 1) - sy * dh * s),
    y: Math.round(b.y + dh * (sy * c - 1) + sx * dw * s),
  }
}
export function ordered(list: Layer[], device: Device) {
  return list
    .filter((n) => n.kind === 'Section')
    .map((n) => view(n, device))
    .sort((a, b) => a.order - b.order)
}
export function moveSection(list: Layer[], device: Device, id: string, step: number) {
  const sorted = ordered(list, device),
    idx = sorted.findIndex((a) => a.id === id)
  if (idx < 0 || idx + step < 0 || idx + step >= sorted.length) return
  sorted.splice(idx + step, 0, ...sorted.splice(idx, 1))
  const byId = new Map(list.map((a) => [a.id, a]))
  if (device === 'Desktop') {
    let i = 0
    for (const [j, a] of list.entries())
      if (a.kind === 'Section') {
        const b = byId.get(sorted[i++].id)!
        list[j] = b
        b.order = 0
      }
  } else sorted.forEach((n, i) => style(byId.get(n.id)!, device, { order: i }))
}
