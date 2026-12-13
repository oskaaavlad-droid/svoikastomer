import { imagePath, sampleImage, basePath } from './paths'
import { inkCSS, gradient } from './ink'
import { textHTML, textRuntime } from './dynamic/output'
import { initialMotion, motion } from './motion'
import { widgetHTML } from './widgets'
import runtime from './runtime.js?raw'
import widgetCss from './widgets.css?raw'
import { mediaType, fontCss, fontId, fonts, modelAttrs, viewerUrl, resolve } from './media'
import viewerLicense from '@google/model-viewer/LICENSE?raw'
import { zipSync, strToU8 } from 'fflate'
import font from '@fontsource-variable/inter/files/inter-latin-wght-normal.woff2?inline'
import { anchor, arrange, css } from './render'
import { devices, view, flat, type Device, type Project, type Layer, type Page } from './model'
const esc = (s: string) =>
  String(s).replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
const safe = (url: string) =>
  /^(https?:|mailto:|tel:|#|\/|data:(image|video|model)\/)/i.test(url) ? esc(url) : ''
const route = (p: Project, index: number) => {
  if (!index) return 'index.html'
  const used = new Set<string>()
  let slug = ''
  for (const pg of p.pages.slice(1, index + 1)) {
    const base = pg.slug.replace(/[^\p{L}\d_-]/gu, '-') || 'page'
    slug = base
    let count = 1
    while (used.has(slug.toLowerCase())) slug = base + '-' + ++count
    used.add(slug.toLowerCase())
  }
  return 'pages/' + slug + '.html'
}
const base =
  widgetCss +
  `*{box-sizing:border-box;margin:0}body{overflow-x:hidden}a{color:inherit;text-decoration:none}button,input{font:inherit}img,video,input,model-viewer{width:100%;height:100%;object-fit:cover}.site{position:relative;overflow:hidden}html{scroll-behavior:smooth}@media(prefers-reduced-motion:reduce){*{animation:none!important;scroll-behavior:auto!important}*,*::before,*::after{transition:none!important}}` +
  initialMotion
export const script = runtime + textRuntime
function rules(pg: Page, p: Project) {
  const previousInk = new Map<string, string>()
  const previous = new Map<string, Record<string, unknown>>()
  const all = new Map(flat(pg.layers).map((a, i) => [a.id, i]))
  return (Object.keys(devices) as Device[])
    .map((d, i) => {
      const { nodes, height } = arrange(pg.layers, d)
      let result =
        (!i && ['Slide', 'Fade', 'Scale', 'Reveal'].includes(pg.transition ?? '')
          ? `.site{animation:${pg.transition} 480ms ease both}`
          : '') +
        `.site{background-color:${pg.paper && /^(#[a-f0-9]{6}(?:[a-f0-9]{2})?|rgba?\([0-9., ]+\))$/i.test(pg.paper) ? pg.paper : 'transparent'};width:${devices[d]}px;height:${height}px}\n`
      function walk(list: Layer[], flow = false) {
        let delay = 0
        for (const n of list) {
          const id = all.get(n.id),
            selector = '.l' + id
          const props = { ...css(n, flow) },
            last = previous.get(n.id)
          previous.set(n.id, props)
          const styles = Object.entries(props)
            .filter(([key, val]) => val !== last?.[key])
            .map(([k, v]) => {
              const key = k.replace(/[A-Z]/g, (m) => '-' + m.toLowerCase())
              if (typeof v === 'string' && /[;{}<>\\@]|url\(/i.test(v)) throw Error('Invalid style')
              return (
                key +
                ':' +
                (v ?? 'initial') +
                (typeof v === 'number' &&
                !['fontWeight', 'lineHeight', 'opacity', 'flexShrink', 'order'].includes(k)
                  ? 'px'
                  : '')
              )
            })
            .join(';')
          if (styles) result += selector + '{' + styles + '}\n'
          if (n.src || n.background || Object.values(n.overrides).some((o) => o.background))
            result += `${selector}>img,${selector}>video{object-fit:${['cover', 'contain', 'fill', 'scale-down'].includes(n.fit) ? n.fit : 'cover'};border-radius:inherit}${selector}>.ub-bg[data-image]{display:none}${selector}>.ub-bg[data-image~="${d}"]{display:block}\n`
          const ink = n.textFill ? gradient(n.textFill) : 'none'
          if (ink !== (previousInk.get(n.id) ?? 'none')) {
            const paint = n.textFill
            result += `${selector}>.ubb-ink{${paint ? inkCSS(paint) : 'background-image:none;color:inherit;-webkit-text-fill-color:currentColor'}}${selector}>[data-ubb-text]{--ubb-ink:${ink};--ubb-face:${paint ? 'transparent' : 'currentColor'}}\n`
            previousInk.set(n.id, ink)
          }
          if (!i) result += motion(n, selector, delay) + '\n'
          delay += Number(n.stagger ?? 0)
          walk(
            n.children.map((a) => view(a, d)),
            n.layout !== 'Free',
          )
        }
      }
      walk(nodes)
      return i ? `@media(max-width:${p.breakpoints[i - 1]}px){\n${result}}` : result
    })
    .join('\n')
}
export function site(p: Project, pg: Page, preview = true, files = new Map<string, string>()) {
  const index = p.pages.indexOf(pg),
    prefix = index ? '../' : '',
    all = flat(pg.layers),
    indexById = new Map(all.map((a, i) => [a.id, i]))
  let heading = false
  function draw(n: Layer): string {
    const k = n.kind
    const url = imagePath(n.href),
      link = p.pages.findIndex((a) => 'page:' + a.id === url.split('#')[0])
    let href =
      link >= 0
        ? preview
          ? '#page-' + link
          : prefix + route(p, link) + (url.includes('#') ? '#' + esc(url.split('#')[1]) : '')
        : url.startsWith('data:')
          ? ''
          : safe(url)
    if (files.has(url)) href = prefix + files.get(url)
    const tag =
      k === 'Section'
        ? ({ Header: 'header', Footer: 'footer' } as Record<string, string>)[n.name] || 'section'
        : k === 'Form'
          ? 'form'
          : k === 'Navbar'
            ? 'nav'
            : href
              ? 'a'
              : k === 'Heading'
                ? heading
                  ? 'h2'
                  : 'h1'
                : k === 'Paragraph'
                  ? 'p'
                  : k === 'Button'
                    ? 'button'
                    : 'div'
    if (k === 'Heading') heading = true
    const source = resolve(p, n.src)
    const src = files.has(source) ? prefix + files.get(source) : safe(source)
    const attrs = modelAttrs(n)
    let body = n.entries
      ? widgetHTML(n, (url) => {
          const s = resolve(p, url)
          return files.has(s) ? prefix + files.get(s) : safe(s)
        })
      : n.kind === 'Video Background'
        ? src
          ? `<video class="ub-bg" loop muted playsinline src="${src}"></video>`
          : ''
        : src
          ? k === 'Model'
            ? `<model-viewer ${n.controls === false ? '' : 'camera-controls'} ${Object.entries(attrs)
                .map(([k, v]) => `${k}="${esc(String(v))}"`)
                .join(
                  ' ',
                )} ${(n.play ?? n.spin) ? 'data-play' : ''} ${!preview && source.startsWith('data:model/') ? `data-local="${esc(source)}"` : ''} src="${src}" ${n.spin ? 'data-spin' : ''}></model-viewer>`
            : k === 'Video'
              ? `<video controls src="${src}"></video>`
              : `<img src="${src}" alt="${esc(n.name)}">`
          : k === 'Input'
            ? `<input type="${esc(n.inputType ?? 'email')}" ${n.required === false ? '' : 'required'} name="${esc(n.fieldName ?? 'email')}" placeholder="${esc(n.text)}">`
            : n.dynamic?.enabled && !n.dynamic.imported?.original
              ? textHTML(n.dynamic)
              : n.textFill || Object.values(n.overrides).some((s) => s.textFill)
                ? `<span class="ubb-ink">${esc(n.text)}</span>`
                : esc(n.text)
    const backgrounds = new Map<string, Device[]>()
    for (const d of Object.keys(devices) as Device[]) {
      const key = view(n, d).background
      if (key) backgrounds.set(key, [...(backgrounds.get(key) ?? []), d])
    }
    const media = [...backgrounds]
      .map(([key, displays]) => {
        const image = resolve(p, key)
        const d = displays.join(' ')
        if (!image) return ''
        const source = files.has(image) ? prefix + files.get(image) : safe(image)
        const common = `class="ub-bg" data-image="${d}" src="${source}"`
        return mediaType(image) === 'Video'
          ? `<video muted playsinline loop ${common}></video>`
          : `<img alt="" ${common}>`
      })
      .join('')
    body = media + body
    const attr = tag === 'form' ? ` method="post" action="${href}"` : tag === 'a' ? ` href="${href}"` : ''
    return `<${tag} ${n.effect === 'Parallax' ? `data-parallax="${Number(n.distance ?? 120)}"` : ''} class="l${indexById.get(n.id)}${n.trigger === 'Scroll' ? ' scroll' : ''}"${n.origin?.anchor || k === 'Section' ? ` id="${esc(n.origin?.anchor || anchor(n))}"` : ''}${attr}>${body}${n.children.map(draw).join('')}</${tag}>\n`
  }
  const sheet = rules(pg, p)
  const styles =
    base +
    fontCss(p, preview ? undefined : files) +
    `@font-face{font-family:Inter;src:url('${preview ? font : '../fonts/inter.woff2'}')}\n`
  const html = `<!doctype html>\n<html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${esc(pg.title || pg.name + ' — ' + p.name)}</title>${pg.noindex ? '<meta name="robots" content="noindex,nofollow">' : ''}${pg.canonical && /^https?:/.test(pg.canonical) ? `<link rel="canonical" href="${esc(pg.canonical)}">` : ''}<meta name="description" content="${esc(pg.description)}">${preview ? `<style>${styles + sheet}</style>` : `<link rel="stylesheet" href="${prefix}css/style.css"><link rel="stylesheet" href="${prefix}css/page-${index}.css">`}${all.some((n) => n.kind === 'Model') ? `<script defer src="${preview ? viewerUrl : prefix + 'js/viewer.js'}"></script>` : ''}</head><body id="top"><main class="site">${pg.layers.map(draw).join('')}</main>${preview ? `<script>${script}window.onhashchange=()=>{if(location.hash.startsWith('#page-'))parent.postMessage(location.hash,'*')}</script>` : `<script src="${prefix}js/script.js"></script>`}</body></html>`
  return { html, styles, sheet }
}
export async function buildFiles(p: Project) {
  const zip: Record<string, Uint8Array> = {
      'js/script.js': strToU8(script),
      'assets/': new Uint8Array(),
      'models/': new Uint8Array(),
    },
    files = new Map<string, string>()
  async function file(url: string, path: string) {
    const res = await fetch(url)
    if (!res.ok) throw Error('Cannot export ' + path)
    zip[path] = new Uint8Array(await res.arrayBuffer())
  }
  await file(basePath + 'inter-license.txt', 'fonts/LICENSE.txt')
  await file(font, 'fonts/inter.woff2')
  if (p.pages.some((pg) => flat(pg.layers).some((n) => n.kind === 'Model'))) {
    await file(viewerUrl, 'js/viewer.js')
    zip['js/viewer-LICENSE.txt'] = strToU8(viewerLicense)
  }
  for (const a of fonts(p)) {
    const path = 'fonts/' + fontId(a) + '.' + a.url.split(';')[0].slice(10)
    await file(a.url, path)
    files.set(a.url, path)
  }
  for (const pg of p.pages)
    for (const n of flat(pg.layers))
      for (const url of [
        resolve(p, n.src),
        imagePath(n.href),
        ...(n.entries ?? []).map((s) => resolve(p, s)),
        resolve(p, n.background),
        ...Object.values(n.overrides).map((s) => resolve(p, s.background ?? '')),
      ]) {
        if (!url || files.has(url)) continue
        if (
          (url.startsWith(basePath) && sampleImage('/' + url.slice(basePath.length))) ||
          /^data:(image|video|model)\//.test(url)
        ) {
          const ext = url.startsWith('/')
            ? 'jpg'
            : url
                .slice(5, 60)
                .split(';')[0]
                .split('/')[1]
                ?.replace('+xml', '')
                .replace(/[^a-z0-9]/gi, '') || 'bin'
          const path = url.startsWith('data:model/')
            ? 'models/file-' + files.size + (url.startsWith('data:model/gltf+json') ? '.gltf' : '.glb')
            : 'assets/file-' + files.size + '.' + ext
          await file(url, path)
          files.set(url, path)
        }
      }
  p.pages.forEach((pg, i) => {
    const { html, sheet, styles } = site(p, pg, false, files)
    zip[route(p, i)] = strToU8(html)
    zip['css/style.css'] = strToU8(styles)
    zip['css/page-' + i + '.css'] = strToU8(sheet)
  })
  return zip
}
export async function archive(p: Project) {
  const zip = await buildFiles(p)
  return zipSync(zip, { level: 3 })
}
export function download(name: string, content: string | Uint8Array) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([typeof content === 'string' ? content : new Uint8Array(content)]))
  a.download = name
  a.hidden = true
  document.body.append(a)
  try {
    a.click()
  } finally {
    setTimeout(() => {
      URL.revokeObjectURL(a.href)
      a.remove()
    }, 60000)
  }
}
