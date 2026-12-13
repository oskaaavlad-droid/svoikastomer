import { validateInk, type Ink, type SavedInk } from './ink.ts'
import { validateDynamic, type Dynamic } from './dynamic/config.ts'
import type { SourceTree } from './exchange/types'
export const devices = { Desktop: 1200, Laptop: 1024, Tablet: 768, Mobile: 390 }
export type Device = keyof typeof devices
export type KeyPoint = { at: number; x: number; y: number; scale: number; rotation: number; opacity: number }
export type Guide = { axis: 'x' | 'y'; at: number; device: Device }
export type Style = {
  textFill?: Ink | null
  edgePadding?: string
  edgeMargin?: string
  gridTracks?: string
  shadowCss?: string

  margin: number
  justify: string
  itemsAlign: string
  wrap: boolean
  sizing: string
  minWidth: number
  maxWidth: number
  borderStyle: string
  blend: string
  brightness: number
  contrast: number
  saturation: number
  gradient: string
  gradientAngle: number
  background: string
  fit: string
  clip: boolean

  x: number
  y: number
  w: number
  h: number
  angle: number
  opacity: number
  fill: string
  color: string
  font: string
  size: number
  weight: number
  line: number
  tracking: number
  align: 'left' | 'center' | 'right'
  radius: number
  stroke: string
  border: number
  shadow: number
  blur: number
  hidden: boolean
  layout: 'Free' | 'Row' | 'Column' | 'Grid'
  gap: number
  padding: number
  columns: number
  order: number
}
export type Layer = Style & {
  customName?: boolean
  dynamic?: Dynamic
  origin?: { path: string; anchor?: string; tag: string; index: number; code?: boolean; baseline?: string }
  id: string
  name: string
  kind: string
  text: string
  src: string
  href: string
  locked: boolean
  children: Layer[]
  overrides: Partial<Record<Device, Partial<Style>>>
  effect: string
  duration: number
  delay: number
  trigger: string
  azimuth?: number
  polar?: number
  exposure?: number
  spin?: boolean
  component?: string
  slot?: string
  family?: string
  variant?: string
  params?: Partial<Pick<Layer, 'text' | 'href' | 'src'>>
  links?: Partial<Record<Device, Partial<Record<keyof Style, string>>>>
  entries?: string[]
  speed?: number
  amount?: number
  inputType?: string
  required?: boolean
  fieldName?: string
  easing?: string
  direction?: string
  repeat?: number
  stagger?: number
  keys?: KeyPoint[]
  distance?: number
  yaw?: number
  pitch?: number
  roll?: number
  fov?: number
  lighting?: number
  environment?: string
  controls?: boolean
  play?: boolean
  modelSpeed?: number
  animationName?: string
  spinSpeed?: number
}
export type Preset = {
  id: string
  name: string
  type: 'Typography' | 'Appearance' | 'Spacing'
  values: Partial<Style>
}
export type Page = {
  customName?: boolean
  paper?: string
  sourceHash?: string
  sourcePath?: string
  guides?: Guide[]
  title?: string
  canonical?: string
  noindex?: boolean
  transition?: string
  id: string
  name: string
  slug: string
  description: string
  layers: Layer[]
}
export type Project = {
  gradients?: SavedInk[]
  fidelity?: boolean
  source?: SourceTree
  version: 2
  styles: Preset[]
  colorNames: string[]
  breakpoints: number[]
  id: string
  name: string
  pages: Page[]
  assets: { id?: string; name: string; url: string; fontWeight?: string }[]
  components: Layer[]
  palette: string[]
}
export const uid = () => crypto.randomUUID()
export const defaults: Style = {
  edgePadding: '',
  edgeMargin: '',
  gridTracks: '',
  shadowCss: '',

  margin: 0,
  justify: 'flex-start',
  itemsAlign: 'flex-start',
  wrap: false,
  sizing: 'Fixed',
  minWidth: 0,
  maxWidth: 0,
  borderStyle: 'solid',
  blend: 'normal',
  brightness: 100,
  contrast: 100,
  saturation: 100,
  gradient: '',
  gradientAngle: 135,
  background: '',
  fit: 'cover',
  clip: false,
  x: 0,
  y: 0,
  w: 240,
  h: 100,
  angle: 0,
  opacity: 100,
  fill: 'transparent',
  color: '#141414',
  font: 'Inter',
  size: 32,
  weight: 400,
  line: 120,
  tracking: 0,
  align: 'left',
  radius: 0,
  stroke: '#171717',
  border: 0,
  shadow: 0,
  blur: 0,
  hidden: false,
  layout: 'Free',
  gap: 20,
  padding: 0,
  columns: 2,
  order: 0,
}
export function layer(kind: string, x = 0, y = 0, w = 240, h = 100, props: Partial<Layer> = {}): Layer {
  return {
    ...defaults,
    id: uid(),
    kind,
    name: kind,
    x,
    y,
    w,
    h,
    text: '',
    src: '',
    href: '',
    locked: false,
    children: [],
    overrides: {},
    effect: 'None',
    duration: 600,
    delay: 0,
    trigger: 'Load',
    ...props,
  }
}
export const page = (name = 'Home', layers: Layer[] = []): Page => ({
  name,
  id: uid(),
  layers,
  slug: name.toLowerCase().replace(/[^a-z0-9а-я]+/gi, '-'),
  description: '',
})
export const project = (name = 'Forma Studio', layers: Layer[] = []): Project => ({
  name,
  id: uid(),
  pages: [page('Home', layers)],
  version: 2,
  styles: [],
  colorNames: ['Ink', 'Paper', 'Brand', 'Sky', 'Sand'],
  breakpoints: [1100, 850, 540],
  assets: [],
  components: [],
  palette: ['#141414', '#ffffff', '#7357ff', '#b9d4eb', '#f8c785'],
})
export const flat = (list: Layer[]): Layer[] => list.flatMap((n) => [n, ...flat(n.children)])
export function locate(
  list: Layer[],
  id: string,
  parent?: Layer,
): { list: Layer[]; n: Layer; parent?: Layer } | undefined {
  for (const n of list) {
    if (n.id === id) return { list, n, parent }
    const r = locate(n.children, id, n)
    if (r) return r
  }
}
export function clone(n: Layer): Layer {
  const { children, ...attrs } = n
  return { ...structuredClone(attrs), id: uid(), children: children.map(clone) }
}
export function view(n: Layer, d: Device = 'Desktop'): Layer {
  if (d === 'Desktop') return n
  const ratio = devices[d] / 1200
  const resized = { ...n }
  for (const k of [
    'x',
    'y',
    'w',
    'h',
    'radius',
    'size',
    'tracking',
    'gap',
    'padding',
    'margin',
    'minWidth',
    'maxWidth',
  ] as const)
    resized[k] = Math.round(n[k] * ratio * 100) / 100
  return Object.assign(resized, n.overrides[d])
}
export function style(n: Layer, d: Device, s: Partial<Style>) {
  if ('padding' in s || 'margin' in s || 'columns' in s || 'shadow' in s) {
    s = { ...s }
    if ('padding' in s) s.edgePadding = ''
    if ('margin' in s) s.edgeMargin = ''
    if ('columns' in s) s.gridTracks = ''
    if ('shadow' in s) s.shadowCss = ''
  }
  if (n.links?.[d]) {
    const links = { ...n.links[d] }
    for (const k of Object.keys(s) as (keyof Style)[]) delete links[k]
    n.links = { ...n.links, [d]: links }
  }
  if (d === 'Desktop') Object.assign(n, s)
  else n.overrides[d] = { ...n.overrides[d], ...s }
}
export function group(list: Layer[], ids: string[]) {
  const nodes = list.filter((n) => ids.includes(n.id))
  if (nodes.length !== ids.length || nodes.length < 2 || nodes.some((n) => n.locked)) return
  const g = layer('Group', 0, 0, 1, 1, { children: nodes })
  for (const d of ['Mobile', 'Tablet', 'Laptop', 'Desktop'] as Device[]) {
    const a = nodes.map((n) => view(n, d)),
      x = Math.min(...a.map((n) => n.x)),
      y = Math.min(...a.map((n) => n.y))
    style(g, d, {
      x,
      y,
      w: Math.max(...a.map((n) => n.x + n.w)) - x,
      h: Math.max(...a.map((n) => n.y + n.h)) - y,
    })
    nodes.forEach((n, i) => style(n, d, { x: a[i].x - x, y: a[i].y - y }))
  }
  list.splice(list.indexOf(nodes[0]), 1, g)
  for (const n of nodes.slice(1)) list.splice(list.indexOf(n), 1)
  return g
}
export function ungroup(list: Layer[], g: Layer) {
  for (const d of ['Mobile', 'Tablet', 'Laptop', 'Desktop'] as Device[]) {
    const b = view(g, d)
    for (const n of g.children) {
      const a = view(n, d)
      style(n, d, { x: a.x + b.x, y: a.y + b.y })
    }
  }
  list.splice(list.indexOf(g), 1, ...g.children)
}
function validateValue(k: string, v: unknown) {
  if (
    !Object.hasOwn(defaults, k) ||
    typeof v !== typeof defaults[k as keyof Style] ||
    (typeof v === 'number' && !Number.isFinite(v)) ||
    (k !== 'background' && typeof v === 'string' && /[;{}<>@\\]|url\(/i.test(v))
  )
    throw Error('Invalid style')
}
export function migrate(
  input: Project | (Omit<Project, 'version' | 'styles' | 'colorNames' | 'breakpoints'> & { version: 1 }),
): Project {
  const p: Project =
    input.version === 1
      ? {
          ...input,
          version: 2,
          styles: [],
          colorNames: input.palette.map((_, i) => `Color ${i + 1}`),
          breakpoints: [1100, 850, 540],
        }
      : input
  if (
    typeof p.name !== 'string' ||
    !Array.isArray(p.pages) ||
    p.version !== 2 ||
    !Array.isArray(p.styles) ||
    !Array.isArray(p.colorNames) ||
    !Array.isArray(p.breakpoints) ||
    p.breakpoints.length !== 3 ||
    !p.breakpoints.every((a, i) => Number.isFinite(a) && a > 0 && (!i || p.breakpoints[i - 1] > a)) ||
    !p.pages?.length ||
    !Array.isArray(p.assets) ||
    !Array.isArray(p.components) ||
    !Array.isArray(p.palette)
  )
    throw Error('Unsupported project')
  const ids = new Set<string>()
  const unique = (id: string) => {
    if (typeof id !== 'string' || !id || ids.has(id)) throw Error('Invalid or duplicate ID')
    ids.add(id)
  }
  if (
    !p.palette.every((c) => typeof c === 'string' && /^#[a-f0-9]{6}$/i.test(c)) ||
    !p.colorNames.every((n) => typeof n === 'string')
  )
    throw Error('Invalid palette')
  for (const pg of p.pages) {
    unique(pg.id)
    if (
      pg.guides &&
      !pg.guides.every(
        (g) => ['x', 'y'].includes(g.axis) && Number.isFinite(g.at) && Object.hasOwn(devices, g.device),
      )
    )
      throw Error('Invalid guide')
  }
  if (p.gradients !== undefined) {
    if (!Array.isArray(p.gradients)) throw Error('Invalid text gradient')
    for (const g of p.gradients) {
      if (!g || typeof g.name !== 'string') throw Error('Invalid text gradient')
      validateInk(g.ink)
    }
  }
  for (const s of p.styles) {
    unique(s.id)
    if (typeof s.name !== 'string' || !['Typography', 'Appearance', 'Spacing'].includes(s.type))
      throw Error('Invalid style')
    for (const [k, v] of Object.entries(s.values)) validateValue(k, v)
  }
  for (const pg of p.pages)
    if (typeof pg.slug !== 'string' || typeof pg.name !== 'string' || !pg.id || !Array.isArray(pg.layers))
      throw Error('Invalid page')
  for (const a of p.assets)
    if (
      !/^data:(?:font|image|video|model)\/[a-z0-9.+-]+;base64,[a-z0-9+/=]+$/i.test(a.url) ||
      typeof a.name !== 'string'
    )
      throw Error('Invalid media')
  for (const pg of [...p.pages, { layers: p.components }])
    for (const n of flat(pg.layers)) {
      unique(n.id)
      if (n.dynamic !== undefined) validateDynamic(n.dynamic)
      if (
        n.params &&
        Object.entries(n.params).some(
          ([k, v]) => !['text', 'href', 'src'].includes(k) || typeof v !== 'string',
        )
      )
        throw Error('Invalid parameters')
      for (const [device, links] of Object.entries(n.links ?? {}))
        if (!Object.hasOwn(devices, device) || Object.keys(links).some((k) => !Object.hasOwn(defaults, k)))
          throw Error('Invalid links')

      if (
        ![n.name, n.text, n.src, n.kind, n.href].every((v) => typeof v === 'string') ||
        !n.id ||
        !n.overrides ||
        !Array.isArray(n.children) ||
        !Number.isFinite(n.w)
      )
        throw Error('Invalid layer')
      for (const key of ['edgePadding', 'edgeMargin', 'gridTracks', 'shadowCss'] as const) n[key] ??= ''
      if (input.version === 1)
        for (const [k, v] of Object.entries(defaults)) if (!(k in n)) Object.assign(n, { [k]: v })
      if (!Object.keys(defaults).every((k) => Object.hasOwn(n, k))) throw Error('Missing style')
      if (n.entries && !n.entries.every((v) => typeof v === 'string')) throw Error('Invalid contents')
      if (n.keys && !n.keys.every((v) => Object.values(v).every(Number.isFinite)))
        throw Error('Invalid keyframes')
      for (const obj of [n, ...Object.values(n.overrides)]) {
        for (const [k, v] of Object.entries(obj)) {
          if (k === 'textFill') {
            if (v !== null) validateInk(v as Ink)
            continue
          }
          if (!Object.hasOwn(defaults, k)) {
            if (obj !== n) throw Error('Invalid override')
            continue
          }
          validateValue(k, v)
        }
      }
    }
  return p
}
export function record(history: Project[], p: Project) {
  return [...history.slice(-59), p]
}
// Overrides belong to the instance, not the published master. Child slots survive clones.
export function slots(n: Layer) {
  for (const a of flat([n])) a.slot ??= uid()
}
export function instantiate(n: Layer, master: Layer) {
  const next = clone(master),
    overrides = new Map(
      flat([n])
        .filter((a) => a.slot && a.params)
        .map((a) => [a.slot, a.params]),
    )
  for (const d of ['Mobile', 'Tablet', 'Laptop', 'Desktop'] as Device[]) {
    const b = view(n, d)
    style(next, d, { x: b.x, y: b.y })
  }
  for (const a of flat([next])) {
    const params = a === next ? n.params : overrides.get(a.slot)
    if (params) Object.assign(a, params, { params })
  }
  return { ...next, id: n.id }
}
export function definition(n: Layer, old?: Layer) {
  const next = clone(n),
    lookup = new Map(old ? flat([old]).map((a) => [a.slot, a]) : [])
  for (const a of flat([next])) {
    const original = lookup.get(a.slot)
    if (a.params && original)
      for (const k of Object.keys(a.params) as ('text' | 'href' | 'src')[]) a[k] = original[k]
    delete a.params
  }
  return next
}
export function publish(p: Project, source: Layer) {
  const id = source.component,
    idx = p.components.findIndex((c) => c.id === id)
  if (idx < 0 || !id) throw Error('Missing master')
  slots(source)
  const master = { ...definition(source, p.components[idx]), id }
  p.components[idx] = master
  const targets = flat([
    ...p.pages.flatMap((pg) => pg.layers),
    ...p.components.flatMap((c) => c.children),
  ]).filter((n) => n.component === id && n !== source)
  for (const a of targets) Object.assign(a, instantiate(a, master))
}
export function transformLayers(
  doc: Project,
  pageId: string,
  ids: string[],
  device: Device,
  fn: (b: Layer) => Partial<Style>,
) {
  function walk(nodes: Layer[]): Layer[] {
    return nodes.map((n) => {
      if (n.locked) return n
      if (ids.includes(n.id)) {
        const copy = { ...n, overrides: { ...n.overrides } }
        style(copy, device, fn(view(n, device)))
        return copy
      }
      return n.children.length ? { ...n, children: walk(n.children) } : n
    })
  }
  return {
    ...doc,
    pages: doc.pages.map((pg) => (pg.id === pageId ? { ...pg, layers: walk(pg.layers) } : pg)),
  }
}
