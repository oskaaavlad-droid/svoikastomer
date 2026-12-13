import { parse, parseFragment, serialize } from 'parse5'
import { parse as imports, init } from 'es-module-lexer/js'
import { attr, mime, resolveRef, walk } from './analyze'
import { b64, text, utf8, type Files } from './archive'

// This document is executable. Only mount after consent, in an opaque-origin frame.
// Never use it for measurement or persist its rewritten URLs into the document.
export async function liveDocument(files: Files, path: string, googleFonts: boolean) {
  await init
  const doc = parse(text(files.get(path)!)),
    blocked = new Set<string>()
  let remaining = 96 * 1024 * 1024
  const charge = (value: string) => {
    remaining -= value.length
    if (remaining < 0) throw Error('Live preview exceeds 96 MiB. Use the fidelity ZIP.')
    return value
  }
  const data = (type: string, bytes: Uint8Array) => `data:${type};base64,${b64(bytes)}`
  const local = (from: string, url: string, kind: string) => {
    const dep = resolveRef(files, from, url, kind)
    if (dep.state === 'local') return dep.target
    blocked.add(url)
    return ''
  }
  function resource(from: string, url: string, depth = 0): string {
    if (!url || /^(?:data:|#)/i.test(url)) return url
    if (googleFonts && /^https:\/\/fonts\.(?:googleapis|gstatic)\.com\//.test(url)) return url
    const key = local(from, url, 'resource')
    if (!key) return 'data:,'
    const bytes = files.get(key)!
    if (/\.css$/i.test(key)) {
      if (depth > 10) throw Error('Nested or cyclic CSS import: ' + key)
      return charge(data('text/css;charset=utf-8', utf8(css(key, text(bytes), depth + 1))))
    }
    return charge(data(mime(key) || 'application/octet-stream', bytes))
  }
  function css(from: string, code: string, depth = 0): string {
    return code.replace(
      /@import\s+(["'])(.*?)\1|url\(\s*(["']?)(.*?)\3\s*\)/gi,
      (_, q, ref, _quote, other) => {
        const url = resource(from, ref ?? other, depth).replaceAll('"', '%22')
        return q ? `@import "${url}"` : `url("${url}")`
      },
    )
  }
  // Keep module identities (including cycles) using an import map local to this frame.
  const modules = new Map<string, string>(),
    queue = new Map<string, string>()
  function moduleName(key: string) {
    if (!queue.has(key)) queue.set(key, 'ubb-local-' + queue.size)
    return queue.get(key)!
  }
  function moduleCode(key: string, code: string) {
    const [refs] = imports(code)
    for (const r of [...refs].reverse()) {
      if (!('specifier' in r) || !r.specifier) continue
      const dep = local(key, r.specifier, 'module')
      if (!dep) continue
      const id = moduleName(dep)
      code = code.slice(0, r.start) + (r.type === 'dynamic' ? JSON.stringify(id) : id) + code.slice(r.end)
    }
    return code
  }
  walk(doc, (n) => {
    const tag = n.tagName
    if (
      tag === 'base' ||
      tag === 'iframe' ||
      tag === 'object' ||
      tag === 'embed' ||
      (tag === 'meta' && attr(n, 'http-equiv').toLowerCase() === 'refresh')
    ) {
      n.attrs = []
      return
    }
    if (tag === 'link' && !/^(?:stylesheet|icon)$/i.test(attr(n, 'rel'))) {
      n.attrs = []
      return
    }
    if (tag === 'script') {
      const src = n.attrs.find((a) => a.name === 'src'),
        module = attr(n, 'type') === 'module'
      if (src && !src.value.startsWith('data:')) {
        const key = local(path, src.value, 'script')
        if (!key) {
          n.attrs = [{ name: 'type', value: 'application/x-disabled' }]
          return
        }
        const bytes = files.get(key)!
        if (module) {
          moduleName(key)
          src.value = 'ubb-entry:' + key
        } else src.value = charge(data('text/javascript;charset=utf-8', bytes))
      } else if (module)
        for (const child of n.childNodes) if ('value' in child) child.value = moduleCode(path, child.value)
    }
    if (tag === 'style')
      for (const child of n.childNodes) if ('value' in child) child.value = css(path, child.value)
    n.attrs = n.attrs.filter((a) => !['ping', 'srcdoc', 'integrity', 'nonce'].includes(a.name))
    for (const a of n.attrs) {
      if (a.name === 'style') a.value = css(path, a.value)
      if (a.name === 'href' && tag === 'a' && !a.value.startsWith('#')) a.value = '#'
      if (
        (a.name === 'src' && tag !== 'script') ||
        a.name === 'poster' ||
        (a.name === 'href' && ['link', 'use', 'image'].includes(tag))
      )
        a.value = resource(path, a.value)
      if (a.name === 'srcset' && !a.value.includes('data:'))
        a.value = a.value
          .split(',')
          .map((item) => {
            const [url, ...rest] = item.trim().split(/\s+/)
            return [resource(path, url), ...rest].join(' ')
          })
          .join(', ')
    }
  })
  for (const [key, name] of queue)
    modules.set(
      name,
      charge(data('text/javascript;charset=utf-8', utf8(moduleCode(key, text(files.get(key)!))))),
    )
  walk(doc, (n) => {
    if (n.tagName === 'script') {
      const src = n.attrs.find((a) => a.name === 'src')
      if (src?.value.startsWith('ubb-entry:')) src.value = modules.get(queue.get(src.value.slice(10))!)!
    }
  })
  const policy = `default-src 'none'; script-src 'unsafe-inline' data:; style-src 'unsafe-inline' data:${googleFonts ? ' https://fonts.googleapis.com' : ''}; img-src data: blob:; media-src data: blob:; font-src data:${googleFonts ? ' https://fonts.gstatic.com' : ''}; connect-src 'none'; frame-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'`
  const meta =
    `<meta http-equiv="Content-Security-Policy" content="${policy}"><meta name="referrer" content="no-referrer">` +
    (modules.size
      ? `<script type="importmap">${JSON.stringify({ imports: Object.fromEntries(modules) })}</script>`
      : '')
  walk(doc, (n) => {
    if (n.tagName === 'head') n.childNodes.unshift(...parseFragment(meta).childNodes)
  })
  return { html: serialize(doc), blocked: [...blocked] }
}
