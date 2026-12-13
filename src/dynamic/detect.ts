import { parse as js, type Node, type Expression } from 'acorn'
import { parse } from 'parse5'
import { attr, resolveRef, walk } from '../exchange/analyze.ts'
import { text, type Files } from '../exchange/archive.ts'
import { dynamic, type Dynamic } from './config.ts'

// Only literal lists and direct, statically addressable DOM writes qualify.
// Nothing from the source tree is evaluated, including selector expressions.
type Cycle = {
  file: string
  selector: string
  values: string[]
  interval: number
  start: number
  end: number
  replacement: string
}
function children(node: Node): Node[] {
  return Object.values(node)
    .flat()
    .filter((child) => child && typeof child === 'object' && typeof child.type === 'string')
}
function* descendants(node: Node): Generator<Node> {
  const pending = [node]
  while (pending.length) {
    const item = pending.pop()!
    yield item
    const sub = children(item)
    for (let i = sub.length - 1; i >= 0; i--) pending.push(sub[i])
  }
}
function cycles(code: string, file: string, offset: number) {
  const result: Cycle[] = []
  if (!(code.includes('setInterval') || code.includes('Typed')) || code.length > 1500000) return result
  const values = new Map<string, Expression>()
  const resolve = (node: Node): Expression =>
    (node.type === 'Identifier' ? values.get((node as { name?: string }).name ?? '') : undefined) ??
    (node as Expression)
  const ast = js(code, { ecmaVersion: 'latest', sourceType: 'module' })
  for (const node of descendants(ast)) {
    if (node.type === 'VariableDeclarator' && 'id' in node && 'init' in node) {
      const a = node as import('acorn').VariableDeclarator
      if (a.id.type === 'Identifier' && a.init) values.set(a.id.name, a.init)
    }
    // Only standalone Typed.js calls: removing a reference used later would break other code.
    if (node.type === 'ExpressionStatement') {
      const expr = (node as import('acorn').ExpressionStatement).expression
      if (
        expr.type === 'NewExpression' &&
        expr.callee.type === 'Identifier' &&
        expr.callee.name === 'Typed'
      ) {
        const [selector, opts] = expr.arguments
        if (
          selector?.type !== 'Literal' ||
          typeof selector.value !== 'string' ||
          !/^#[\w-]+$/.test(selector.value) ||
          opts?.type !== 'ObjectExpression'
        )
          continue
        const settings = new Map(
          opts.properties.flatMap((p) =>
            p.type === 'Property' && !p.computed && p.key.type === 'Identifier'
              ? [[p.key.name, resolve(p.value)] as const]
              : [],
          ),
        )
        const strings = settings.get('strings'),
          delay = settings.get('backDelay')
        if (
          strings?.type !== 'ArrayExpression' ||
          strings.elements.length < 2 ||
          strings.elements.length > 100
        )
          continue
        const phrases = strings.elements.flatMap((a) =>
          a?.type === 'Literal' && typeof a.value === 'string' && !/[<^`]/.test(a.value) ? [a.value] : [],
        )
        if (phrases.length === strings.elements.length)
          result.push({
            selector: selector.value,
            file,
            values: phrases,
            interval:
              delay?.type === 'Literal' &&
              typeof delay.value === 'number' &&
              delay.value > 0 &&
              delay.value <= 86400000
                ? delay.value
                : 700,
            start: expr.start + offset,
            end: expr.end + offset,
            replacement: 'void 0',
          })
      }
    }
    if (node.type !== 'CallExpression') continue
    const call = node as import('acorn').CallExpression
    if (call.callee.type !== 'Identifier' || call.callee.name !== 'setInterval' || call.arguments.length < 2)
      continue
    const fn = resolve(call.arguments[0]),
      delay = resolve(call.arguments[1])
    if (
      delay.type !== 'Literal' ||
      typeof delay.value !== 'number' ||
      delay.value < 1 ||
      delay.value > 86400000
    )
      continue
    for (const part of descendants(fn)) {
      if (part.type !== 'AssignmentExpression') continue
      const a = part as import('acorn').AssignmentExpression
      if (
        a.operator !== '=' ||
        a.left.type !== 'MemberExpression' ||
        a.left.property.type !== 'Identifier' ||
        !['textContent', 'innerText'].includes(a.left.property.name) ||
        a.right.type !== 'MemberExpression' ||
        !a.right.computed
      )
        continue
      const target = resolve(a.left.object),
        list = resolve(a.right.object)
      if (
        target.type !== 'CallExpression' ||
        target.callee.type !== 'MemberExpression' ||
        target.callee.object.type !== 'Identifier' ||
        target.callee.object.name !== 'document' ||
        target.callee.property.type !== 'Identifier' ||
        target.arguments[0]?.type !== 'Literal' ||
        typeof target.arguments[0].value !== 'string' ||
        list.type !== 'ArrayExpression' ||
        list.elements.length < 2 ||
        list.elements.length > 100
      )
        continue
      const method = target.callee.property.name
      if (!['getElementById', 'querySelector'].includes(method)) continue
      const selector = (method === 'getElementById' ? '#' : '') + target.arguments[0].value
      if (!/^[\w.# -]{1,100}$/.test(selector)) continue
      const phrases = list.elements.flatMap((el) =>
        el?.type === 'Literal' && typeof el.value === 'string' ? [el.value] : [],
      )
      if (phrases.length === list.elements.length)
        result.push({
          selector,
          file,
          values: phrases,
          interval: delay.value,
          start: a.start + offset,
          end: a.end + offset,
          replacement: code.slice(a.right.start, a.right.end),
        })
    }
  }
  return result
}
export function detectCycles(files: Files, path: string) {
  const found: Cycle[] = []
  let budget = 4 * 1024 * 1024
  const html = text(files.get(path)!)
  walk(parse(html, { sourceCodeLocationInfo: true }), (el) => {
    if (el.tagName !== 'script') return
    const src = attr(el, 'src'),
      ref = resolveRef(files, path, src, 'script')
    if (src && ref.state !== 'local') return
    const file = src ? ref.target : path
    try {
      const code = src
        ? text(files.get(file)!)
        : html.slice(el.sourceCodeLocation!.startTag!.endOffset, el.sourceCodeLocation!.endTag!.startOffset)
      budget -= code.length
      if (budget >= 0) found.push(...cycles(code, file, src ? 0 : el.sourceCodeLocation!.startTag!.endOffset))
    } catch {
      /* Unsupported syntax: keep original only. */
    }
  })
  return found
}
export function imported(
  values: string[],
  interval: number,
  source: NonNullable<Dynamic['imported']>,
  first: string,
) {
  const items = values.map((text, i) => ({ id: 'source' + i, text, hold: 0 }))
  return {
    ...dynamic(first),
    items,
    initial: (items.find((a) => a.text === first) ?? items[0]).id,
    interval,
    imported: source,
  }
}
