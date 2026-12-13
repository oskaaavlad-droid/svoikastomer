import { flat, style, type Style, type Layer, type Device, type Project, type Preset } from './model.ts'
const props: Record<Preset['type'], (keyof Style)[]> = {
  Typography: ['font', 'size', 'weight', 'line', 'tracking', 'align', 'color'],
  Appearance: [
    'fill',
    'gradient',
    'gradientAngle',
    'border',
    'borderStyle',
    'stroke',
    'radius',
    'shadow',
    'opacity',
    'blend',
    'blur',
    'brightness',
    'contrast',
    'saturation',
  ],
  Spacing: ['gap', 'margin', 'padding'],
}
export const capture = (n: Layer, type: Preset['type']) =>
  Object.fromEntries(props[type].map((k) => [k, n[k]])) as Partial<Style>
export function bind(n: Layer, d: Device, id: string, values: Partial<Style>) {
  style(n, d, values)
  n.links ??= {}
  const links = (n.links[d] ??= {})
  for (const k of Object.keys(values) as (keyof Style)[]) links[k] = id
}
export function updateToken(p: Project, id: string, value: string | Partial<Style>) {
  for (const n of flat([...p.components, ...p.pages.flatMap((pg) => pg.layers)]))
    for (const [device, links] of Object.entries(n.links ?? {})) {
      for (const [k, ref] of Object.entries(links)) {
        if (ref !== id) continue
        const v = typeof value === 'string' ? value : value[k as keyof Style]
        if (v !== undefined) bind(n, device as Device, id, { [k]: v })
      }
    }
}
