import { parse, serializeOuter, type DefaultTreeAdapterTypes as AST } from 'parse5'
import { attr, content, mime, resolveRef, unsupported, walk } from './analyze.ts'
import { b64, text, utf8, type Files } from './archive.ts'
export const escape = (s: string) =>
  s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;')
const tags = new Set(
  'html head title body main aside header footer nav article section div span h1 h2 h3 h4 h5 h6 p a button label ul ol li dl dt dd figure figcaption blockquote address pre code em strong b small i s u mark sub sup form input select option textarea fieldset legend details summary table caption thead tbody tfoot tr td th hr br img video picture time'.split(
    ' ',
  ),
)
const voidTags = ['img', 'hr', 'br', 'input']
// No user markup is assigned to a live DOM. Parse inertly, then rebuild a restricted document.
export function sandbox(files: Files, path: string, measure = false) {
  const doc = parse(text(files.get(path)!))
  const paths = new Map<string, string>(),
    styles = new Set<string>()
  let size = 0
  const index = new Map<AST.Element, number>()
  walk(doc, (n) => index.set(n, index.size))
  const charge = (s: string) => {
    size += s.length
    if (size > 60 * 1024 * 1024) throw Error('Preview resource limit: ' + path)
    return s
  }
  function asset(from: string, url: string) {
    if (/^data:(?:image|font)\/[\w.+-]+;base64,[a-z0-9+/=]+$/i.test(url)) return charge(url)
    const target = resolveRef(files, from, url, 'resource')
    const type = mime(target.target)
    if (target.state !== 'local' || !type || !/^(image|font)\//.test(type)) return ''
    let value = paths.get(target.target)
    if (!value) {
      value = `data:${type};base64,` + b64(files.get(target.target)!)
      paths.set(target.target, value)
    }
    return charge(value)
  }
  function css(from: string, s: string, depth = 0): string {
    if (depth > 10) return ''
    return s
      .replace(/@import\s+(?:url\(\s*)?["']?([^\s"';)]+)["']?\s*\)?([^;]*);/gi, (_, ref, query) =>
        styleFile(from, ref, query, depth + 1),
      )
      .replace(/url\(\s*(['"]?)(.*?)\1\s*\)/gi, (_, q, ref) => {
        void q
        return `url("${asset(from, ref)}")`
      })
      .replace(/</g, '\\3c ')
  }
  function styleFile(from: string, url: string, query = '', depth = 0) {
    const d = resolveRef(files, from, url, 'css')
    if (d.state !== 'local' || styles.has(d.target) || !d.target.toLowerCase().endsWith('.css')) return ''
    styles.add(d.target)
    const s = css(d.target, text(files.get(d.target)!), depth)
    return query.trim() ? `@media ${query.replace(/</g, '')} {${s}}` : s
  }
  function paint(n: AST.ChildNode): string {
    if ('value' in n) return escape(n.value)
    if (!('tagName' in n)) return ''
    const t = n.tagName
    if (t === 'style') return `<style>${css(path, content(n))}</style>`
    if (t === 'link' && attr(n, 'rel').toLowerCase().includes('stylesheet'))
      return `<style>${styleFile(path, attr(n, 'href'), attr(n, 'media'))}</style>`
    if (['script', 'link', 'meta', 'base', 'source', 'track', 'param'].includes(t)) return ''
    const code = unsupported(t) || (!tags.has(t) && t !== 'svg' && t !== 'model-viewer'),
      tag = t === 'svg' ? 'img' : tags.has(t) || /^[a-z][a-z\d]*-[a-z\d-]+$/.test(t) ? t : 'div'
    let attributes = ` data-tag="${escape(t)}" data-ubb="${index.get(n)}"${code ? ' data-code="true"' : ''}`
    for (const { name, value } of n.attrs) {
      if (
        [
          'class',
          'id',
          'lang',
          'dir',
          'width',
          'height',
          'alt',
          'placeholder',
          'value',
          'colspan',
          'rowspan',
          'open',
          'hidden',
          'role',
          'checked',
          'selected',
          'disabled',
          'type',
          'name',
          'required',
          'title',
        ].includes(name) ||
        /^aria-[a-z-]+$/.test(name)
      )
        attributes += ` ${name}="${escape(value)}"`
      else if (name === 'style') attributes += ` style="${escape(css(path, value))}"`
      else if (name === 'href' && t === 'a') attributes += ' href="#"'
    }
    const sub = n.childNodes.find((a) => 'tagName' in a && a.tagName === 'source')
    const src = attr(n, 'src') || (sub && 'tagName' in sub ? attr(sub, 'src') : '')
    if (src && !code) attributes += ` data-resource="${escape(src)}"`
    if (t === 'img' || t === 'svg') {
      const data =
        t === 'img'
          ? asset(path, src)
          : 'data:image/svg+xml;base64,' +
            b64(
              utf8(
                serializeOuter(n).replace(
                  /^<svg\b(?![^>]*xmlns=)/,
                  '<svg xmlns="http://www.w3.org/2000/svg"',
                ),
              ),
            )
      if (data) attributes += ` src="${data}"`
    }
    if (t === 'a' || t === 'form')
      attributes += ` data-link="${escape(attr(n, t === 'a' ? 'href' : 'action'))}"`
    if (t === 'video' && attr(n, 'poster')) attributes += ` poster="${asset(path, attr(n, 'poster'))}"`
    if (t === 'head')
      return `<head>${policy}${n.childNodes.map(paint).join('')}<style>html{scrollbar-width:none}*{pointer-events:none!important;${measure ? 'animation-play-state:paused!important;transition:none!important;' : ''}}</style></head>`
    return (
      `<${tag}${attributes}>` + (voidTags.includes(tag) ? '' : n.childNodes.map(paint).join('') + `</${tag}>`)
    )
  }
  const policy = `<meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'none'; style-src 'unsafe-inline'; img-src data:; font-src data:; form-action 'none'; base-uri 'none'; object-src 'none'">`
  return { html: '<!doctype html>' + doc.childNodes.map(paint).join(''), paths }
}
export async function measurePage<T>(html: string, width: number, fn: (doc: Document) => T) {
  const frame = document.createElement('iframe')
  frame.setAttribute('sandbox', 'allow-same-origin')
  frame.setAttribute('aria-hidden', 'true')
  frame.style.cssText = `position:fixed;top:0;left:-20000px;visibility:hidden;pointer-events:none;width:${width}px;height:900px;border:0;`
  try {
    await new Promise<void>((ok, fail) => {
      const timeout = setTimeout(() => fail(Error('Layout timeout')), 12000)
      frame.onload = () => {
        clearTimeout(timeout)
        ok()
      }
      frame.srcdoc = html
      document.body.append(frame)
    })
    const doc = frame.contentDocument!
    await doc.fonts.ready
    return fn(doc)
  } finally {
    frame.remove()
  }
}
