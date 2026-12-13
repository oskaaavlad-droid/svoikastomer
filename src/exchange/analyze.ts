import { parse, type DefaultTreeAdapterTypes as AST } from 'parse5'
import { check, pathCheck, text, type Files } from './archive.ts'
import type { Dependency, Report } from './types.ts'
export type ElementNode = AST.Element
export const attr = (n: ElementNode, key: string) => n.attrs.find((a) => a.name === key)?.value ?? ''
export const content = (n: ElementNode) => n.childNodes.map((c) => ('value' in c ? c.value : '')).join('')
export const ext = (p: string) => p.split('.').pop()!.toLowerCase()
export const types: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  gif: 'image/gif',
  avif: 'image/avif',
  svg: 'image/svg+xml',
  ico: 'image/x-icon',
  mp4: 'video/mp4',
  webm: 'video/webm',
  woff: 'font/woff',
  woff2: 'font/woff2',
  ttf: 'font/ttf',
  otf: 'font/otf',
  glb: 'model/gltf-binary',
  gltf: 'model/gltf+json',
}
export const mime = (path: string) => (Object.hasOwn(types, ext(path)) ? types[ext(path)] : '')
export function kind(path: string) {
  const x = ext(path)
  if (/^(html?|xhtml)$/.test(x)) return 'HTML'
  if (x === 'css') return 'CSS'
  if (/^[cm]?js$/.test(x)) return 'JS'
  if (x === 'svg') return 'SVG'
  if (mime(path)) return mime(path).split('/')[0]
  if (
    [
      'json',
      'txt',
      'md',
      'map',
      'xml',
      'csv',
      'ts',
      'tsx',
      'jsx',
      'vue',
      'scss',
      'less',
      'mjs',
      'webmanifest',
      'bin',
      'wasm',
      'pdf',
      'mp3',
      'ogg',
    ].includes(x)
  )
    return x
  return 'unknown'
}
export const editable = (path: string) =>
  [
    'HTML',
    'CSS',
    'JS',
    'SVG',
    'json',
    'txt',
    'md',
    'xml',
    'ts',
    'tsx',
    'jsx',
    'vue',
    'scss',
    'less',
    'gltf',
    'webmanifest',
  ].includes(kind(path)) || ext(path) === 'gltf'
export function resolveRef(files: Files, from: string, ref: string, reason: string): Dependency {
  const result = (target: string, state: Dependency['state']): Dependency => ({
    from,
    ref,
    target,
    reason,
    state,
  })
  const url = ref.trim().split(/[?#]/)[0]
  if (!url) return result(from, 'local')
  if (/^(?:[a-z][\w.+-]*:|\/\/)/i.test(url) || (reason === 'module' && !/^[./]/.test(url)))
    return result(ref, 'external')
  try {
    const parts = url.startsWith('/') ? [] : from.split('/').slice(0, -1)
    for (const piece of decodeURIComponent(url).split('/')) {
      if (!piece || piece === '.') continue
      if (piece === '..') {
        if (!parts.length) throw Error()
        parts.pop()
      } else parts.push(piece)
    }
    const name = parts.join('/') + (url.endsWith('/') ? (parts.length ? '/' : '') + 'index.html' : '')
    pathCheck(name)
    const root = from.split('/')[0]
    const match = [
      name,
      ...(url.startsWith('/') && from.includes('/') ? [root + '/' + name] : []),
      name + '.html',
      name + '/index.html',
      ...(reason === 'module' ? [name + '.js', name + '/index.js'] : []),
    ].find((k) => files.has(k))
    return result(match ?? name, match ? 'local' : 'missing')
  } catch {
    return result(ref, 'unresolved')
  }
}
export function walk(root: AST.ParentNode, visit: (n: ElementNode) => void) {
  let count = 0
  function descend(el: AST.ParentNode, depth: number) {
    if (depth > 90) throw Error('HTML nesting exceeds 90 levels')
    for (const a of el.childNodes)
      if ('tagName' in a) {
        if (++count > 4000) throw Error('Limit: 4000 elements per page')
        visit(a)
        descend(a, depth + 1)
      }
  }
  descend(root, 0)
}
export const unsupported = (tag: string) =>
  ['canvas', 'iframe', 'object', 'embed', 'audio', 'math', 'template', 'noscript'].includes(tag) ||
  (tag.includes('-') && tag !== 'model-viewer')
export function analyze(files: Files) {
  check(files)
  const r: Report = {
      pages: [],
      dependencies: [],
      files: [],
      unused: [],
      unknown: [],
      components: [],
      notes: [],
    },
    notes = new Set<string>(),
    components = new Set<string>()
  const seen = new Set<string>()
  let total = 0
  for (const [path, data] of files) {
    const k = kind(path)
    r.files.push({ path, kind: k, size: data.length })
    if (k === 'unknown') r.unknown.push(path)
    if (!editable(path)) continue
    if (data.length > 4 * 1024 * 1024) {
      notes.add(path + ': too large for text analysis')
      continue
    }
    let s = ''
    try {
      s = text(data)
    } catch {
      notes.add(path + ': not UTF-8')
      continue
    }
    function add(ref: string, reason: string) {
      if (!ref || /^(data:|mailto:|tel:)/i.test(ref)) return
      const key = JSON.stringify([path, ref, reason])
      if (seen.has(key)) return
      seen.add(key)
      if (seen.size > 15000) throw Error('Too many references')
      r.dependencies.push(resolveRef(files, path, ref, reason))
    }
    function css(code: string) {
      for (const m of code.matchAll(/url\(\s*['"]?([^)'"\s]+)|@import\s*['"]([^'"]+)/gi))
        add(m[1] ?? m[2], 'CSS url/import')
      if (/@media/i.test(code)) components.add('Responsive CSS')
      if (/@keyframes/i.test(code)) components.add('CSS animation')
      for (const m of code.matchAll(/@(?:-webkit-)?keyframes\s+([\w-]+)/gi))
        components.add(`${path} · keyframes: ${m[1]}`)
      if (/:hover\b/i.test(code)) components.add(`${path} · hover`)
      if (/transition(?:-property)?\s*:/i.test(code)) components.add(`${path} · transitions`)
      if (/@font-face/i.test(code)) components.add(`${path} · embedded font rules`)
      if (/display\s*:\s*\w*flex/i.test(code)) components.add('Flexbox')
      if (/display\s*:\s*\w*grid/i.test(code)) components.add('Grid')
    }
    function js(code: string) {
      for (const m of code.matchAll(
        /\b(requestAnimationFrame|setInterval|setTimeout|IntersectionObserver|scroll|animate|getContext|textContent|innerText|gsap)\b/g,
      ))
        components.add(`${path} · ${m[1]}`)
      for (const m of code.matchAll(/(?:\bfrom\s*|\bimport\s*\(?\s*|\brequire\s*\(\s*)['"]([^'"\n]+)/g))
        add(m[1], 'module')
      for (const m of code.matchAll(/(?:fetch|new URL|new Worker)\(\s*['"]([^'"\n]+)/g))
        add(m[1], 'JS reference')
      for (const m of code.matchAll(
        /\b(ReactDOM|React|Vue|Angular|jQuery|gsap|THREE|Swiper|anime|ScrollTrigger)\b/g,
      ))
        components.add(`Library hint: ${m[1]} · ${path}`)
      if (code.trim()) notes.add(path + ': JavaScript retained in Source Mode, not executed')
    }
    if (k === 'HTML') {
      r.pages.push(path)
      walk(parse(s), (n) => {
        const t = n.tagName
        if (++total > 10000) throw Error('Limit: 10,000 source elements')
        if (t === 'script' && attr(n, 'src')) components.add('Script: ' + attr(n, 'src'))
        if (unsupported(t)) notes.add(`${path}: <${t}> · Code Component`)
        if (
          ['section', 'nav', 'form', 'header', 'footer', 'model-viewer', 'button', 'video', 'svg'].includes(
            t,
          ) ||
          unsupported(t)
        )
          components.add(t)
        if (t === 'style') css(content(n))
        if (t === 'script') js(content(n))
        for (const a of n.attrs) {
          if (
            ['href', 'src', 'poster', 'action', 'data-src'].includes(a.name) ||
            (t === 'object' && a.name === 'data')
          )
            add(a.value, `${t}.${a.name}`)
          if (a.name === 'srcset' && !a.value.includes('data:'))
            for (const v of a.value.split(',')) add(v.trim().split(/\s/)[0], 'srcset')
          if (a.name === 'style') css(a.value)
          if (a.name.startsWith('on')) notes.add(path + ': event handlers retained in source')
        }
      })
    }
    if (k === 'CSS') css(s)
    if (k === 'JS') js(s)
    if (ext(path) === 'gltf')
      try {
        const gltf = JSON.parse(s)
        for (const a of [...(gltf.buffers ?? []), ...(gltf.images ?? [])])
          if (a.uri) add(a.uri, 'glTF dependency')
      } catch {
        notes.add(path + ': invalid glTF')
      }
    if (/package\.json$/.test(path))
      try {
        for (const name of Object.keys(JSON.parse(s).dependencies ?? {})) {
          add(name, 'module')
          components.add('Package: ' + name)
        }
      } catch {
        notes.add(path + ': invalid package manifest')
      }
    if (['vue', 'jsx', 'tsx', 'ts', 'scss', 'less'].includes(k))
      notes.add(path + ': build source; upload compiled HTML for visual editing')
  }
  r.pages.sort(
    (a, b) =>
      Number(!/^(.*\/)?index\.html?$/i.test(a)) - Number(!/^(.*\/)?index\.html?$/i.test(b)) ||
      a.length - b.length ||
      a.localeCompare(b),
  )
  if (r.pages.length > 40) throw Error('Limit: 40 HTML pages')
  const used = new Set(r.pages)
  const edges = new Map<string, string[]>()
  for (const d of r.dependencies)
    if (d.state === 'local') {
      if (!edges.has(d.from)) edges.set(d.from, [])
      edges.get(d.from)!.push(d.target)
    }
  for (const key of used) for (const dest of edges.get(key) ?? []) used.add(dest)
  r.unused = [...files.keys()].filter((k) => !used.has(k))
  r.notes = [...notes]
  r.components = [...components]
  return r
}
