import { inkCSS, gradient } from '../ink'
import { isText } from '../dynamic/config'
import { detectCycles } from '../dynamic/detect'
import { textHTML, textRuntime } from '../dynamic/output'
import { parse } from 'parse5'
import { flat, type Project } from '../model'
import { hash, sourceFiles } from './format'
import { attr, walk, resolveRef } from './analyze'
import { text, utf8 } from './archive'
import { escape } from './sandbox'
// Patch only known source spans. Never serialize the whole tree, rewrite unrelated scripts, or infer deleted nodes.
export async function hybrid(p: Project) {
  const files = sourceFiles(p.source!)
  const warnings = new Set<string>()
  const seen = new Set<string>()
  for (const pg of p.pages) {
    const path = pg.sourcePath
    if (!path || !files.has(path)) {
      warnings.add('New pages require native export')
      continue
    }
    if (seen.has(path) || pg.sourceHash !== (await hash(files.get(path)!))) {
      warnings.add(
        path + ': HTML changed or duplicated. Native patches skipped. Reconvert this source first.',
      )
      continue
    }
    seen.add(path)
    const html = text(files.get(path)!),
      tree = parse(html, { sourceCodeLocationInfo: true }),
      patches: { start: number; end: number; value: string }[] = []
    const nodes = flat(pg.layers)
    const mapped = new Map<number, (typeof nodes)[number] | null>()
    for (const a of nodes) {
      if (a.origin?.path === path) {
        const i = a.origin.index
        mapped.set(i, mapped.has(i) ? null : a)
      }
    }
    if (mapped.size !== nodes.length) warnings.add('New or duplicated layers require native export')
    let runtime = false
    const replacements = new Map<string, Set<number>>()
    const cycles = nodes.some((a) => a.dynamic?.imported?.kind === 'JS' && !a.dynamic.imported.original)
      ? detectCycles(files, path)
      : []
    let index = 0
    walk(tree, (el) => {
      const n = mapped.get(index++),
        loc = el.sourceCodeLocation
      if (
        ['script', 'style', 'template'].includes(el.tagName) ||
        !n?.origin?.baseline ||
        !loc?.startTag ||
        n.origin.tag !== el.tagName
      )
        return
      const start = loc.startTag
      let insert = start.endOffset - 1
      if (html[insert - 1] === '/') insert--
      function attribute(name: string, value: string) {
        const old = loc?.attrs?.[name]
        patches.push({
          start: old?.startOffset ?? insert,
          end: old?.endOffset ?? insert,
          value: ` ${name}="${escape(value)}"`,
        })
      }
      const old = JSON.parse(n.origin.baseline)
      const d = n.dynamic
      if (d?.enabled && !d.imported?.original && loc.endTag) {
        let from = start.endOffset,
          to = loc.endTag.startOffset,
          config = d
        if (d.imported?.kind === 'JS') {
          const matches = cycles.filter(
            (a) => a.selector === d.imported!.detail && a.file === d.imported!.file,
          )
          if (matches.length !== 1 || p.source!.changes.some((c) => c.path === matches[0].file)) {
            warnings.add('Reconvert source before replacing animation')
            return
          }
          const cycle = matches[0]
          const nested = el.childNodes.filter((c) => 'tagName' in c)
          if (nested.length) {
            const child = nested[0],
              span = child.sourceCodeLocation
            if (
              nested.length !== 1 ||
              !span?.startTag ||
              !span.endTag ||
              !child.childNodes.every((c) => c.nodeName === '#text')
            ) {
              warnings.add('Rich text kept in ' + path)
              return
            }
            // Preserve the inline wrapper, including its classes and surrounding text.
            const index = el.childNodes.indexOf(child)
            const prefix = el.childNodes
              .slice(0, index)
              .map((c) => ('value' in c ? c.value : ''))
              .join('')
              .trimStart()
            const suffix = el.childNodes
              .slice(index + 1)
              .map((c) => ('value' in c ? c.value : ''))
              .join('')
              .trimEnd()
            if (!d.items.every((a) => a.text.startsWith(prefix) && a.text.endsWith(suffix))) {
              warnings.add('Rich text kept in ' + path)
              return
            }
            config = {
              ...d,
              items: d.items.map((a) => ({
                ...a,
                text: a.text.slice(prefix.length, a.text.length - suffix.length),
              })),
            }
            from = span.startTag.endOffset
            to = span.endTag.startOffset
          }
          if (!replacements.has(cycle.file)) replacements.set(cycle.file, new Set())
          replacements.get(cycle.file)!.add(cycle.start)
        }
        if (d.imported || el.childNodes.every((c) => c.nodeName === '#text')) {
          patches.push({ start: from, end: to, value: textHTML(config) })
          runtime = true
        } else warnings.add('Rich text kept in ' + path)
      } else if (n.text !== old.text && !d?.imported?.original) {
        if (el.tagName === 'input') attribute('placeholder', n.text)
        else if (loc.endTag && el.childNodes.every((c) => c.nodeName === '#text'))
          patches.push({ start: start.endOffset, end: loc.endTag.startOffset, value: escape(n.text) })
        else warnings.add('Rich text kept in ' + path)
      }
      if (n.href !== old.href && /^(?:https?:|mailto:|tel:|#|\/)/i.test(n.href))
        attribute(el.tagName === 'form' ? 'action' : 'href', n.href)
      if (n.src !== old.src) {
        const a = p.assets.find((a) => 'asset:' + a.id === n.src)
        if (a) attribute('src', a.url)
      }
      const styles: string[] = []
      for (const [k, prop, unit] of [
        ['size', 'font-size', 'px'],
        ['color', 'color', ''],
        ['fill', 'background-color', ''],
        ['w', 'width', 'px'],
        ['h', 'height', 'px'],
        ['weight', 'font-weight', ''],
        ['tracking', 'letter-spacing', 'px'],
        ['line', 'line-height', '%'],
        ['align', 'text-align', ''],
        ['radius', 'border-radius', 'px'],
      ] as const)
        if (Object.hasOwn(old, k) && n[k] !== old[k]) styles.push(`${prop}:${n[k]}${unit}`)
      if (isText(n) && (n.size !== old.size || n.w !== old.w || n.h !== old.h)) {
        styles.push('min-height:min-content', 'overflow-wrap:anywhere')
        if (n.size !== old.size) styles.push(`line-height:${n.line}%`)
      }
      if (n.textFill) {
        if (d?.enabled && !d.imported?.original)
          styles.push('--ubb-ink:' + gradient(n.textFill), '--ubb-face:transparent')
        else styles.push(...inkCSS(n.textFill).split(';'))
      }
      if (n.opacity !== old.opacity) styles.push('opacity:' + n.opacity / 100)
      if (n.hidden !== old.hidden) styles.push(n.hidden ? 'display:none' : 'display:revert')
      if (n.x !== old.x || n.y !== old.y) styles.push(`translate:${n.x - old.x}px ${n.y - old.y}px`)
      if (styles.length)
        attribute('style', attr(el, 'style') + ';' + styles.join('!important;') + '!important')
    })
    for (const [file, starts] of replacements) {
      let js = text(files.get(file)!)
      for (const cycle of cycles
        .filter((a) => a.file === file && starts.has(a.start))
        .sort((a, b) => b.start - a.start)) {
        if (file === path) patches.push({ start: cycle.start, end: cycle.end, value: cycle.replacement })
        else js = js.slice(0, cycle.start) + cycle.replacement + js.slice(cycle.end)
      }
      if (file !== path) {
        // Never change a shared script for other pages. Keep relative module imports valid.
        const dir = file.slice(0, file.lastIndexOf('/') + 1)
        let i = 0,
          name = ''
        do {
          name = `ubb-cycle-${++i}.js`
        } while (files.has(dir + name))
        files.set(dir + name, utf8(js))
        walk(tree, (el) => {
          if (el.tagName !== 'script') return
          const url = attr(el, 'src'),
            loc = el.sourceCodeLocation?.attrs?.src
          if (!url || !loc || resolveRef(files, path, url, 'script').target !== file) return
          const clean = url.split(/[?#]/)[0]
          const src = clean.slice(0, clean.lastIndexOf('/') + 1) + name
          patches.push({ start: loc.startOffset, end: loc.endOffset, value: `src="${escape(src)}"` })
          const sri = el.sourceCodeLocation?.attrs?.integrity
          if (sri) patches.push({ start: sri.startOffset, end: sri.endOffset, value: '' })
        })
      }
    }
    if (patches.length) {
      let out = html
      for (const change of patches.sort((a, b) => b.start - a.start))
        out = out.slice(0, change.start) + change.value + out.slice(change.end)
      if (runtime) {
        const end = out.toLowerCase().lastIndexOf('</body>')
        const pos = end < 0 ? out.length : end
        out = out.slice(0, pos) + `<script>${textRuntime}</script>` + out.slice(pos)
      }
      files.set(path, utf8(out))
    }
  }
  return { files, warnings: [...warnings] }
}
