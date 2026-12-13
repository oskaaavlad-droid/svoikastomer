import {
  devices,
  defaults,
  layer,
  page,
  project,
  uid,
  view,
  flat,
  type Device,
  type Layer,
  type Style,
  type Project,
} from '../model'
import { detectCycles, imported } from '../dynamic/detect'
import { isText } from '../dynamic/config'
import { mediaType, fontId } from '../media'
import { analyze, mime, resolveRef, kind } from './analyze'
import { b64, text, utf8, type Files } from './archive'
import { hash } from './format'
import { matchesMedia } from './mediaCheck'
import { measurePage, sandbox } from './sandbox'
export type Options = {
  name: string
  entry: string
  responsive: boolean
  layout: boolean
  animations: boolean
  fidelity?: boolean
}
const px = (value: string) => Math.round((parseFloat(value) || 0) * 100) / 100
const colors = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!
function color(s: string) {
  colors.fillStyle = s
  const value = colors.fillStyle
  if (value.startsWith('#')) return value
  colors.clearRect(0, 0, 1, 1)
  colors.fillRect(0, 0, 1, 1)
  const channels = colors.getImageData(0, 0, 1, 1).data
  if (!channels[3]) return 'transparent'
  return (
    '#' +
    Array.from(channels.slice(0, channels[3] === 255 ? 3 : 4), (c) => c.toString(16).padStart(2, '0')).join(
      '',
    )
  )
}
const tags: Record<string, string> = {
  img: 'Image',
  video: 'Video',
  'model-viewer': 'Model',
  a: 'Link',
  button: 'Button',
  p: 'Paragraph',
  input: 'Input',
  form: 'Form',
  hr: 'Divider',
  nav: 'Navbar',
}
type Face = { id: string; min: number; max: number; italic: boolean }
function readFonts(files: Files, p: Project) {
  const assets = new Map(p.assets.filter((a) => mediaType(a.url) === 'Font').map((a) => [a.name, a]))
  const families = new Map<string, Face[]>()
  if (!assets.size) return families
  for (const [key, bytes] of files) {
    if (!['HTML', 'CSS'].includes(kind(key)) || bytes.length > 4 * 1024 * 1024) continue
    let code: string
    try {
      code = text(bytes)
    } catch {
      continue
    }
    for (const [, rule] of code.matchAll(/@font-face\s*\{([^}]+)\}/gi)) {
      const family = rule
        .match(/font-family\s*:\s*['"]?([^;'"}]+)/i)?.[1]
        .trim()
        .toLowerCase()
      if (!family) continue
      const weights =
        rule.match(/font-weight\s*:\s*(bold|normal|\d{1,4}(?:\s+\d{1,4})?)/i)?.[1].toLowerCase() ?? 'normal'
      const [min, max = min] =
        weights === 'bold' ? [700] : weights === 'normal' ? [400] : weights.split(/\s+/).map(Number)
      for (const [, url] of rule.matchAll(/url\(\s*['"]?([^)'"\n]+)/gi)) {
        const asset = assets.get(resolveRef(files, key, url.trim(), 'font').target)
        if (!asset) continue
        asset.fontWeight = min === max ? String(min) : `${min} ${max}`
        const list = families.get(family) ?? []
        list.push({ id: fontId(asset), min, max, italic: /font-style\s*:\s*(italic|oblique)/i.test(rule) })
        families.set(family, list)
        break
      }
    }
  }
  return families
}
function fontStack(style: CSSStyleDeclaration, fonts: Map<string, Face[]>) {
  const weight = px(style.fontWeight)
  const score = (face: Face) =>
    Math.max(0, face.min - weight, weight - face.max) +
    (face.italic !== (style.fontStyle !== 'normal') ? 1000 : 0)
  return style.fontFamily
    .split(',')
    .map((part) => {
      const family = part.replace(/["']/g, '').trim().toLowerCase()
      const matches = fonts.get(family)
      return matches?.reduce((best, face) => (score(face) < score(best) ? face : best)).id ?? part.trim()
    })
    .filter((s) => s && !/[;{}<>@\\]|url\(/i.test(s))
    .join(', ')
}
function capture(
  doc: Document,
  path: string,
  files: Files,
  p: Project,
  options: Options,
  paths: Map<string, string>,
  assetMap: Map<string, string>,
  fontNames: Map<string, Face[]>,
  cycles: ReturnType<typeof detectCycles>,
) {
  const byURL = new Map([...paths].map(([k, v]) => [v, assetMap.get(k) ?? '']))
  const win = doc.defaultView!
  const nodes = new Map<number, Layer>()
  const notes = new Set<string>()
  let topY = 0
  const anim = new Map<HTMLElement, string[]>()
  for (const el of doc.body.querySelectorAll<HTMLElement>('[data-ubb]')) {
    const c = win.getComputedStyle(el)
    if (c.animationName !== 'none')
      anim.set(el, [
        c.animationName,
        c.animationDuration,
        c.animationDelay,
        c.animationIterationCount,
        c.animationTimingFunction,
        c.animationDirection,
      ])
  }
  const targets = new Map<Element, (typeof cycles)[number]>()
  for (const cycle of cycles) {
    try {
      const el = doc.querySelector(cycle.selector)
      if (el && !el.children.length) targets.set(el, cycle)
    } catch {
      /* ignore invalid selector */
    }
  }
  const reset = doc.createElement('style')
  reset.textContent = '*{animation:none!important}'
  doc.head.append(reset)
  const src = (url: string) => {
    if (!url) return ''
    if (/^data:image\/[\w.+-]+;base64,[a-z0-9+/=]+$/i.test(url)) return url
    return assetMap.get(resolveRef(files, path, url, 'src').target) ?? ''
  }
  const link = (url: string) => {
    if (!url || url.startsWith('#')) return url
    const result = resolveRef(files, path, url, 'link'),
      pg = p.pages.find((x) => x.sourcePath === result.target)
    return pg
      ? 'page:' + pg.id + (url.includes('#') ? '#' + url.split('#')[1] : '')
      : /^(https?:|mailto:|tel:)/i.test(url)
        ? url
        : ''
  }
  function read(el: HTMLElement, parent?: HTMLElement, parentFlow = false): Layer[] {
    const t = el.localName
    if (['style', 'br'].includes(t)) return []
    const c = win.getComputedStyle(el),
      rect = el.getBoundingClientRect(),
      par = parent?.getBoundingClientRect(),
      index = Number(el.dataset.ubb),
      children = Array.from(el.children).filter(
        (a) => !['style', 'br'].includes(a.localName),
      ) as HTMLElement[]
    const x = rect.left - (par?.left ?? 0) - (parent ? px(win.getComputedStyle(parent).borderLeftWidth) : 0),
      y = rect.top - (par?.top ?? 0) - (parent ? px(win.getComputedStyle(parent).borderTopWidth) : 0)
    const flow =
      options.layout &&
      children.length > 0 &&
      !children.some((a) => ['absolute', 'fixed'].includes(win.getComputedStyle(a).position))
        ? c.display.includes('grid')
          ? 'Grid'
          : c.display.includes('flex')
            ? c.flexDirection.startsWith('column')
              ? 'Column'
              : 'Row'
            : 'Free'
        : 'Free'
    const code = !!el.dataset.code || (t === 'model-viewer' && !src(el.dataset.resource ?? ''))
    const isSection =
      !parent &&
      ['header', 'section', 'footer', 'main', 'article'].includes(t) &&
      Math.abs(y - topY) < 1 &&
      Math.abs(rect.width - win.innerWidth) < 1
    if (isSection) topY += rect.height
    const leaf =
      !children.length ||
      (children.every(
        (a) =>
          ['b', 'em', 'strong', 'small', 'i', 'span', 'u', 's', 'mark', 'sub', 'sup'].includes(a.localName) &&
          win.getComputedStyle(a).display === 'inline' &&
          !a.querySelector('img,button,a'),
      ) &&
        flow === 'Free')
    const content = leaf
      ? (el.innerText ?? el.textContent ?? '').trim()
      : Array.from(el.childNodes)
          .filter((a) => a.nodeType === 3)
          .map((a) => a.textContent?.trim())
          .filter(Boolean)
          .join(' ')
    const cssCycle =
      options.animations &&
      children.length >= 2 &&
      children.length <= 100 &&
      Array.from(el.childNodes).every((a) => a.nodeType !== 3 || !a.textContent?.trim()) &&
      children.every(
        (a) =>
          a.localName === 'span' &&
          anim.has(a) &&
          !a.children.length &&
          a.textContent?.trim() &&
          anim.get(a)![0] === anim.get(children[0])?.[0] &&
          anim.get(a)![3] === 'infinite',
      ) &&
      new Set(children.map((a) => anim.get(a)![2])).size === children.length
    const k = code
      ? 'Code'
      : isSection
        ? 'Section'
        : /^h[1-6]$/.test(t)
          ? 'Heading'
          : (tags[t] ?? (cssCycle || targets.has(el) || (leaf && content) ? 'Text' : 'Container'))
    const size = px(c.fontSize),
      cols = c.gridTemplateColumns.split(' '),
      shadow = c.boxShadow.replace(/rgba?\([^)]+\)/g, '').match(/[\d.]+px/g),
      bg = c.backgroundImage.match(/url\(["']?([^"')]+)/)?.[1] ?? '',
      gradient = c.backgroundImage.match(/rgba?\([^)]+\)/g),
      font = fontStack(c, fontNames)
    const value = layer(
      k,
      Math.round(x),
      Math.round(y),
      Math.max(1, px(String(rect.width))),
      Math.max(1, px(String(rect.height))),
      {
        name:
          el.id ||
          el.getAttribute('alt') ||
          `${code ? 'Code · ' : ''}${t}${el.classList[0] ? '.' + el.classList[0] : ''}`,
        origin: { path, index, tag: el.dataset.tag ?? t, code, anchor: el.id || undefined },
        text: t === 'input' ? (el.getAttribute('placeholder') ?? '') : content,
        href: link(el.dataset.link ?? ''),
        src:
          t === 'img'
            ? byURL.get(el.getAttribute('src') ?? '') || src(el.getAttribute('src') ?? '')
            : code
              ? ''
              : src(el.dataset.resource ?? ''),
        fieldName: el.getAttribute('name') ?? undefined,
        inputType: el.getAttribute('type') ?? undefined,
        required: el.hasAttribute('required'),
        size,
        weight: px(c.fontWeight),
        font: font || 'inherit',
        line: c.lineHeight === 'normal' || !size ? 120 : Math.round((px(c.lineHeight) * 100) / size),
        tracking: px(c.letterSpacing),
        align:
          c.textAlign === 'center'
            ? 'center'
            : c.textAlign === 'right' || c.textAlign === 'end'
              ? 'right'
              : 'left',
        color: color(c.color),
        hidden: c.display === 'none' || c.visibility === 'hidden',
        layout: flow,
        gap: px(c.columnGap) || px(c.rowGap),
        columns: Math.max(1, cols.length),
        wrap: c.flexWrap === 'wrap',
        justify: c.justifyContent,
        itemsAlign: c.alignItems,
        order: px(c.order),
        edgePadding: leaf || flow !== 'Free' ? c.padding : '',
        edgeMargin: parentFlow ? c.margin : '',
        gridTracks:
          flow === 'Grid' && /^[.0-9px ]+$/.test(c.gridTemplateColumns) ? c.gridTemplateColumns : '',
        shadowCss: c.boxShadow === 'none' ? '' : c.boxShadow,
        padding: leaf || flow !== 'Free' ? px(c.paddingTop) : 0,
        margin: parentFlow ? px(c.marginTop) : 0,
        clip: c.overflow === 'hidden',
        opacity: Math.round(+c.opacity * 100),
        radius: px(c.borderTopLeftRadius),
        stroke: color(c.borderTopColor),
        border: px(c.borderTopWidth),
        borderStyle: c.borderTopStyle === 'none' ? 'solid' : c.borderTopStyle,
        fit: bg && ['contain', 'cover'].includes(c.backgroundSize) ? c.backgroundSize : c.objectFit,
        fill: gradient ? color(gradient[0]) : color(c.backgroundColor),
        gradient: gradient ? color(gradient.at(-1)!) : '',
        gradientAngle: px(c.backgroundImage.match(/[-\d.]+deg/)?.[0] ?? '180'),
        background: byURL.get(bg) ?? '',
        shadow: shadow?.[2] ? px(shadow[2]) : 0,
        blend: c.mixBlendMode,
      },
    )
    if (c.position === 'fixed' || c.position === 'sticky' || c.transform !== 'none')
      notes.add(`${path}: ${value.name} · position or transform captured at rest`)
    if (code) notes.add(`${path}: ${value.name} · preserved in source, static fallback in Native Mode`)
    if (leaf && children.length) notes.add(`${path}: inline formatting flattened in native text`)
    if (options.animations && anim.has(el)) {
      const [
        animationName,
        animationDuration,
        animationDelay,
        animationIterationCount,
        animationTimingFunction,
        animationDirection,
      ] = anim.get(el)!
      const c = {
        animationName,
        animationDuration,
        animationDelay,
        animationIterationCount,
        animationTimingFunction,
        animationDirection,
      }
      value.effect = /slide|move/i.test(c.animationName)
        ? 'Slide'
        : /rotat|spin/i.test(c.animationName)
          ? 'Rotate'
          : /scale|zoom/i.test(c.animationName)
            ? 'Scale'
            : 'Fade'
      value.duration = Math.max(1, px(c.animationDuration) * 1000)
      value.delay = Math.max(0, px(c.animationDelay) * 1000)
      value.repeat = c.animationIterationCount === 'infinite' ? 0 : px(c.animationIterationCount)
      value.easing = c.animationTimingFunction
      value.direction = c.animationDirection
      notes.add(`${path}: CSS animation ${c.animationName} mapped to ${value.effect}`)
    }
    if (isText(value)) {
      const target = targets.has(el)
        ? el
        : leaf && children.length === 1
          ? children.find((a) => targets.has(a))
          : undefined
      const cycle = target && targets.get(target)
      if (cycle && target) {
        const values = cycle.values.map((s) =>
          target === el
            ? s
            : Array.from(el.childNodes)
                .map((a) => (a === target ? s : a.nodeType === 3 ? a.textContent : ''))
                .join('')
                .trim(),
        )
        value.dynamic = imported(
          values,
          cycle.interval,
          { file: cycle.file, kind: 'JS', original: true, detail: cycle.selector },
          content,
        )
      } else if (cssCycle) {
        const [name, time] = anim.get(children[0])!
        const values = children.map((a) => a.textContent!.trim())
        value.dynamic = imported(
          values,
          Math.min(86400000, Math.max(1, Math.round((px(time) * 1000) / values.length))),
          { file: path, kind: 'CSS', original: true, detail: name },
          values[0],
        )
      }
      if (value.dynamic) {
        value.text = value.dynamic.items.find((a) => a.id === value.dynamic!.initial)!.text
        value.effect = 'None'
      }
    }
    nodes.set(index, value)
    if (!leaf && value.dynamic?.imported?.kind !== 'CSS')
      value.children = children.flatMap((a) => read(a, el, flow !== 'Free'))
    return [value]
  }
  const layers = Array.from(doc.body.children).flatMap((el) => read(el as HTMLElement))
  if (doc.body.children.length === 0 && doc.body.textContent?.trim())
    layers.push(layer('Text', 8, 8, win.innerWidth - 16, 40, { text: doc.body.textContent.trim(), size: 16 }))
  const body = win.getComputedStyle(doc.body),
    root = win.getComputedStyle(doc.documentElement)
  const backdrop = body.backgroundImage !== 'none' ? body : root
  if (backdrop.backgroundImage !== 'none') {
    const gradient = backdrop.backgroundImage.match(/rgba?\([^)]+\)/g),
      url = backdrop.backgroundImage.match(/url\(["']?([^"')]+)/)?.[1] ?? ''
    const surface = layer(
      'Rectangle',
      0,
      0,
      win.innerWidth,
      Math.max(doc.body.scrollHeight, doc.documentElement.scrollHeight),
      {
        locked: true,
        name: 'Page background',
        fill: gradient ? color(gradient[0]) : 'transparent',
        gradient: gradient ? color(gradient.at(-1)!) : '',
        gradientAngle: px(backdrop.backgroundImage.match(/[-\d.]+deg/)?.[0] ?? '180'),
        background: byURL.get(url) ?? '',
        fit: backdrop.backgroundSize === 'contain' ? 'contain' : 'cover',
      },
    )
    nodes.set(-2, surface)
    layers.unshift(surface)
  }
  return {
    nodes,
    layers,
    title: doc.title,
    notes,
    paper:
      color(body.backgroundColor) === 'transparent'
        ? color(root.backgroundColor)
        : color(body.backgroundColor),
  }
}
function inlineModel(path: string, data: Uint8Array, files: Files) {
  const model = JSON.parse(text(data))
  let total = data.length
  for (const item of [...(model.images ?? []), ...(model.buffers ?? [])]) {
    if (!item.uri || item.uri.startsWith('data:')) continue
    const dep = resolveRef(files, path, item.uri, 'glTF')
    const file = files.get(dep.target)
    if (!file || dep.state !== 'local' || (total += file.length) > 20 * 1024 * 1024)
      throw Error('unavailable sidecar')
    item.uri = `data:${mime(dep.target) || 'application/octet-stream'};base64,${b64(file)}`
  }
  return utf8(JSON.stringify(model))
}
export async function convert(files: Files, options: Options, progress?: (s: string) => void) {
  const report = analyze(files)
  if (!report.pages.includes(options.entry)) throw Error('No matching static HTML page')
  const p = project(options.name || 'Imported site')
  p.pages = [options.entry, ...report.pages.filter((s) => s !== options.entry)].map((path) => ({
    ...page(path.replace(/\.html?$/i, '')),
    sourcePath: path,
  }))
  const assets = new Map<string, string>()
  const notes = new Set(report.notes)
  for (const [path, data] of files) {
    if (!mime(path) || !data.length) continue
    let media = data
    if (mime(path) === 'model/gltf+json')
      try {
        media = inlineModel(path, data, files)
      } catch {
        notes.add(path + ': model could not be embedded. Original retained.')
        continue
      }
    if (!matchesMedia(media, mime(path))) {
      notes.add(path + ': invalid or unsupported media; retained in Source Mode')
      continue
    }
    const url = `data:${mime(path)};base64,${b64(media)}`,
      id = uid()
    const a = { name: path, id, url }
    p.assets.push(a)
    assets.set(path, 'asset:' + id)
  }
  const fontNames = readFonts(files, p)
  for (const pg of p.pages) {
    const path = pg.sourcePath!,
      { html, paths } = sandbox(files, path, true)
    pg.sourceHash = await hash(files.get(path)!)
    const cycles = options.animations ? detectCycles(files, path) : []
    const sample = async (d: Device) => {
      progress?.(`${path} · ${d}`)
      return measurePage(html, devices[d], (doc) =>
        capture(doc, path, files, p, options, paths, assets, fontNames, cycles),
      )
    }
    const base = await sample('Desktop')
    pg.layers = base.layers
    if (!pg.layers.length) {
      pg.layers.push(
        layer('Code', 0, 0, 1200, 160, {
          name: 'Code · ' + path,
          origin: { path, index: -1, tag: 'body', code: true },
        }),
      )
      notes.add(path + ': no static body. Open Source Mode to inspect application code.')
    }
    pg.paper = base.paper
    pg.title = base.title
    if (base.title) pg.name = report.pages.length > 1 ? `${base.title} · ${path}` : base.title
    for (const note of base.notes) notes.add(note)
    if (options.responsive)
      for (const d of ['Laptop', 'Tablet', 'Mobile'] as const) {
        const current = await sample(d)
        for (const [index, n] of base.nodes) {
          const node = current.nodes.get(index)
          if (!node) continue
          const auto = view(n, d)
          const diff = Object.fromEntries(
            (Object.keys(defaults) as (keyof Style)[])
              .filter((k) => node[k] !== auto[k])
              .map((k) => [k, node[k]]),
          )
          if (Object.keys(diff).length) n.overrides[d] = diff
        }
      }
    for (const a of flat(pg.layers))
      if (a.origin)
        a.origin.baseline = JSON.stringify({
          text: a.text,
          href: a.href,
          src: a.src,
          x: a.x,
          y: a.y,
          w: a.w,
          h: a.h,
          color: a.color,
          fill: a.fill,
          size: a.size,
          weight: a.weight,
          tracking: a.tracking,
          line: a.line,
          align: a.align,
          radius: a.radius,
          opacity: a.opacity,
          hidden: a.hidden,
        })
  }
  const layers = flat(p.pages.flatMap((a) => a.layers))
  report.code = layers.filter((n) => n.origin?.code).length
  report.native = layers.length - report.code
  report.notes = [...notes]
  p.fidelity = options.fidelity ?? true
  p.source = {
    original: [...files].map(([path, bytes]) => ({ path, base64: b64(bytes) })),
    changes: [],
    report,
  }
  return p
}
