import { isText } from './dynamic/config'
import { textHeight, fitChange } from './textFit'
import { routeName } from './paths'
import { confirmAction } from './ask'
import { ordered } from './geometry'
import { useState, useLayoutEffect, useEffect, useRef } from 'react'
import {
  publish,
  slots,
  definition,
  type Project,
  type Layer,
  type Device,
  type Style,
  record,
  flat,
  view,
  locate,
  group,
  ungroup,
  style,
  clone,
  devices,
} from './model'
import { element, section } from './templates'
import { save, snapshot } from './store'
export function useEditor(initial: Project) {
  const [p, set] = useState(initial),
    [pageId, go] = useState(initial.pages[0].id),
    [ids, select] = useState<string[]>(() =>
      !initial.source && initial.pages[0].layers[1]?.children[1]
        ? [initial.pages[0].layers[1].children[1].id]
        : [],
    ),
    [device, deviceSet] = useState<Device>('Desktop'),
    [mode, modeSet] = useState('Free Canvas'),
    [tool, toolSet] = useState('Select'),
    [panel, open] = useState('Layers'),
    [modal, show] = useState(
      routeName() === 'converter' ? 'UBB Converter' : routeName() === 'start' ? 'Projects' : '',
    ),
    [status, statusSet] = useState('Saving'),
    [notice, say] = useState(''),
    [grid, gridSet] = useState(false),
    [anim, tab] = useState(false),
    [pin, pinText] = useState(''),
    [replay, restartText] = useState({ id: '', token: '' }),
    [dynamicOpen, openDynamic] = useState(0),
    [simple, simplify] = useState(false)
  useEffect(() => {
    pinText('')
    restartText({ id: '', token: '' })
  }, [ids.join(',')])
  const past = useRef<Project[]>([]),
    future = useRef<Project[]>([]),
    clipboard = useRef<Layer[]>([]),
    delay = useRef(0)
  const page = p.pages.find((x) => x.id === pageId) ?? p.pages[0],
    list = page.layers,
    all = flat(list),
    selected = all.filter((n) => ids.includes(n.id)),
    raw = selected[0],
    n = raw && view(raw, device)
  function write(doc = p) {
    const k = ++delay.current
    statusSet('Saving')
    save(doc)
      .then(() => {
        if (delay.current === k) {
          statusSet('Saved')
          snapshot(doc).catch(() => say('History unavailable · check storage'))
        }
      })
      .catch(() => statusSet('Save failed'))
  }
  const [drag, setDrag] = useState(false)
  useLayoutEffect(() => {
    if (!drag) write()
    else statusSet('Editing')
  }, [p, drag])
  useEffect(() => {
    if (notice) {
      const t = setTimeout(() => say(''), 2400)
      return () => clearTimeout(t)
    }
  }, [notice])
  function commit(next: Project) {
    past.current = record(past.current, p)
    future.current = []
    set(next)
  }
  function edit(fn: (a: Project, l: Layer[]) => void) {
    const next = {
      ...structuredClone({ ...p, source: undefined, assets: [] }),
      source: p.source,
      assets: p.assets.map((a) => ({ ...a })),
    }
    fn(next, next.pages.find((x) => x.id === page.id)!.layers)
    commit(next)
  }
  function history(redo = false) {
    const from = redo ? future : past,
      to = redo ? past : future
    const prev = from.current.pop()
    if (prev) {
      to.current = record(to.current, p)
      set(prev)
    }
  }
  function switchTo(doc: Project) {
    clipboard.current = []
    past.current = []
    future.current = []
    set(doc)
    go(doc.pages[0].id)
    select([])
    show('')
    open('Layers')
  }
  function patch(s: Partial<Style>, target = ids) {
    edit((_, l) =>
      flat(l)
        .filter((a) => target.includes(a.id) && !a.locked && (!('textFill' in s) || isText(a)))
        .forEach((a) => style(a, device, fitChange(view(a, device), s))),
    )
  }
  function change(s: Partial<Layer>, id = raw?.id) {
    if (!locate(list, id)) return
    edit((_, l) => {
      const a = locate(l, id)!.n
      if (s.text !== undefined && !s.dynamic && a.dynamic) {
        const d = a.dynamic,
          item = d.items.find((v) => d.enabled && v.id === pin) ?? d.items.find((v) => v.id === d.initial)!
        item.text = s.text
        s = { ...s, text: d.items.find((v) => v.id === d.initial)!.text }
      }
      Object.assign(a, s)
      if (s.text !== undefined && isText(a)) {
        const node = view(a, device),
          min = textHeight(node)
        if (node.h < min) style(a, device, { h: min })
      }
    })
  }
  function add(k: string, point?: { x: number; y: number; container?: string }, item?: Layer) {
    const a = item ?? (k.startsWith('+') ? section(k.slice(1)) : element(k))
    const r = devices[device] / 1200
    const parent = raw && locate(list, raw.id)
    const box =
      raw &&
      (['Section', 'Group', 'Frame', 'Container', 'Card', 'Form'].includes(raw.kind) ? raw : parent?.parent)
    let target = box && !box.locked ? box.id : ''
    if (point && a.kind !== 'Section') target = point.container ?? pointParent(point)
    if (a.component && a.component === box?.component) target = ''
    if (a.kind !== 'Section') {
      a.x = Math.round((point?.x ?? 50 * r) / r)
      a.y = Math.round((point?.y ?? 60 * r) / r)
      if (!point) {
        const container = target ? locate(list, target)?.n : undefined
        const siblings = (container?.children ?? list).filter(
          (n) => !n.hidden && !n.locked && n.kind !== 'Section',
        )
        const width = container?.w ?? 1200,
          height = container?.h ?? Infinity
        const xs = [
          Math.max(0, Math.min(a.x, width - a.w)),
          0,
          ...siblings.slice(-30).map((n) => n.x + n.w + 18),
        ]
        const ys = [
          a.y,
          0,
          ...siblings
            .slice(-60)
            .map((n) => n.y + n.h + 18)
            .sort((a, b) => a - b),
        ]
        let placed = false
        outer: for (const y of ys)
          for (const x of xs) {
            if (x < 0 || y < 0 || x + a.w > width || y + a.h > height) continue
            if (siblings.every((b) => x >= b.x + b.w || x + a.w <= b.x || y >= b.y + b.h || y + a.h <= b.y)) {
              a.x = x
              a.y = Math.round(y)
              placed = true
              break outer
            }
          }
        if (!placed) {
          a.x = xs[0]
          a.y = Math.max(0, Math.min(height - a.h, 60 + siblings.length * 24))
        }
      }
      if (a.overrides[device]) style(a, device, { x: Math.round(a.x * r), y: Math.round(a.y * r) })
    }
    edit((_, l) => {
      const container = target && locate(l, target)?.n
      if (container && a.kind !== 'Section') container.children.push(a)
      else if (a.kind === 'Section' && point) {
        let y = 0
        const before = ordered(l, device).find((n) => {
          if (n.hidden) return false
          y += n.h
          return point.y < y - n.h / 2
        })
        if (before)
          l.splice(
            l.findIndex((n) => n.id === before.id),
            0,
            a,
          )
        else l.push(a)
      } else l.push(a)
    })
    select([a.id])
    toolSet('Select')
  }
  function pointParent(pt: { x: number; y: number }) {
    let y = 0
    for (const a of ordered(list, device)) {
      const b = a
      if (a.kind === 'Section' && !b.hidden) {
        if (pt.y >= y && pt.y < y + b.h && !a.locked) {
          pt.y -= y
          return a.id
        }
        y += b.h
      }
    }
    return ''
  }
  async function action(cmd: string) {
    if (cmd === 'Undo') return history()
    if (cmd === 'Redo') return history(true)
    if (cmd === 'Paste' || cmd === 'Duplicate') {
      const copies = (cmd === 'Paste' ? clipboard.current : selected).map(clone)
      if (!copies.length) return
      edit((_, l) => {
        const dest = raw ? locate(l, raw.id)!.list : l
        copies.forEach((a) => {
          const b = view(a, device)
          style(a, device, { x: b.x + 18, y: b.y + 18 })
          ;(a.kind === 'Section' ? l : dest).push(a)
        })
      })
      select(copies.map((a) => a.id))
      return
    }
    if (cmd === 'Select all')
      return select((raw ? locate(list, raw.id)!.list : list).filter((a) => !a.locked).map((a) => a.id))
    if (!n) return
    if (cmd === 'Copy') {
      clipboard.current = selected
      say('Copied')
      return
    }
    if (cmd === 'Delete' && !(await confirmAction('Delete selected layers?'))) return
    edit((doc, l) => {
      const { list: ls, n: a } = locate(l, n.id)!
      switch (cmd) {
        case 'Group': {
          if (selected.some((a) => a.kind === 'Section')) {
            say('Group layers inside a section')
            break
          }
          const g = group(ls, ids)
          if (g) select([g.id])
          else say('Select unlocked siblings')
          break
        }
        case 'Ungroup':
          if (a.kind === 'Group' && !a.locked) {
            ungroup(ls, a)
            select(a.children.map((b) => b.id))
          }
          break
        case 'Delete':
          for (const id of ids) {
            const b = locate(l, id)
            if (b && !b.n.locked) b.list.splice(b.list.indexOf(b.n), 1)
          }
          select([])
          break
        case 'Lock':
          a.locked = !a.locked
          break
        case 'Hide':
          style(a, device, { hidden: !n.hidden })
          break
        case 'Component': {
          let node = a
          if (ids.length > 1) {
            const g = group(ls, ids)
            if (!g) {
              say('Select unlocked siblings')
              return
            }
            select([g.id])
            node = g
          }
          slots(node)
          const master = definition(node)
          node.component = master.component = master.id
          node.family = master.family = master.id
          node.variant = master.variant = 'Default'
          doc.components.push(master)
          open('Components')
          break
        }
        case 'Publish':
          publish(doc, a)
          say('Instances updated')
          break
        case 'Forward':
        case 'Backward': {
          const i = ls.indexOf(a)
          ls.splice(i, 1)
          ls.splice(Math.max(0, i + (cmd === 'Forward' ? 1 : -1)), 0, a)
          break
        }
      }
    })
  }
  return {
    p,
    page,
    go,
    ids,
    select,
    device,
    deviceSet,
    mode,
    modeSet,
    tool,
    toolSet,
    panel,
    open,
    modal,
    show,
    status,
    notice,
    say,
    grid,
    gridSet,
    simple,
    simplify,
    list,
    n,
    raw,
    selected,
    anim,
    tab,
    pin,
    pinText,
    replay,
    restartText,
    dynamicOpen,
    openDynamic,
    activeText: (a: Layer) =>
      a.dynamic?.enabled ? (a.dynamic.items.find((v) => v.id === pin)?.text ?? a.text) : a.text,
    write,
    commit,
    edit,
    history,
    switchTo,
    patch,
    change,
    add,
    action,
    set,
    setDrag,
    canUndo: !!past.current.length,
    canRedo: !!future.current.length,
  }
}
export type Editor = ReturnType<typeof useEditor>
