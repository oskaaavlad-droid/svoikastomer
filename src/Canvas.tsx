import { textHeight } from './textFit'
import { t } from './locales'
import { confirmAction } from './ask'
import { moveSection } from './geometry'
import { marquee } from './marquee'
import { Rulers } from './Rulers'
import { snap, targets as marksFor, resize } from './geometry'
import { Ruler } from 'lucide-react'
import { resolve } from './media'
import { useRef, useState, useLayoutEffect, type PointerEvent, type ReactNode } from 'react'
import {
  Monitor,
  Laptop,
  Tablet,
  Smartphone,
  Minus,
  Plus,
  MousePointer2,
  Hand,
  Frame,
  Type,
  Square,
  Image,
  Grid2X2,
  Maximize,
  PanelRightOpen,
  ArrowDown,
  ArrowUp,
  Trash2,
} from 'lucide-react'
import type { Editor } from './editor'
import { devices, flat, transformLayers, view, locate, type Device, type Layer, type Style } from './model'
import { isText } from './dynamic/config'
import { TextPlayer } from './dynamic/TextPlayer'
import { Background, arrange, css, Content } from './render'
import { Btn } from './ui'
export function Canvas({ e, expand }: { e: Editor; expand?: () => void }) {
  const { device, list, p, ids, select, tool, toolSet, mode } = e,
    sections = mode === 'Sections',
    width = devices[device],
    { nodes, height } = arrange(list, device)
  const area = useRef<HTMLDivElement>(null),
    board = useRef<HTMLDivElement>(null),
    [space, measure] = useState(900),
    [zoom, z] = useState(0),
    [menu, context] = useState<number[]>(),
    [guide, showGuide] = useState<number>(),
    [horizontal, showY] = useState<number>(),
    [rulers, toggle] = useState(false),
    [editing, type] = useState('')
  useLayoutEffect(() => {
    const ro = new ResizeObserver(([v]) => measure(v.contentRect.width))
    ro.observe(area.current!)
    return () => ro.disconnect()
  }, [])
  useLayoutEffect(() => {
    const el = area.current!
    const prevent = (v: WheelEvent) => {
      if (v.ctrlKey) v.preventDefault()
    }
    el.addEventListener('wheel', prevent, { passive: false })
    return () => el.removeEventListener('wheel', prevent)
  }, [])
  useLayoutEffect(() => {
    area.current?.scrollTo(0, 0)
  }, [e.page.id])
  useLayoutEffect(() => {
    if (e.n?.kind === 'Section') {
      const el = board.current?.querySelector('.selected')
      if (el) el.scrollIntoView({ block: 'nearest', inline: 'nearest' })
    }
  }, [e.n?.id])
  const scale = zoom || Math.min(1, (space - Math.min(108, space * 0.13)) / width),
    percent = Math.round(scale * 100)
  const zoomBy = (step: number) => z(Math.min(3, Math.max(0.1, (percent + step) / 100)))
  function insert(kind: string, x: number, y: number) {
    const box = board.current!.getBoundingClientRect()
    if (x < box.left || x > box.right || y < box.top || y > box.bottom) return
    const container =
      !kind.startsWith('+') && document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-container]')
    if (container && !container.closest('.locked')) {
      const pos = container.getBoundingClientRect()
      e.add(kind, { x: (x - pos.left) / scale, y: (y - pos.top) / scale, container: container.dataset.id })
    } else e.add(kind, { x: (x - box.left) / scale, y: (y - box.top) / scale })
  }
  function pointer(ev: PointerEvent, n?: Layer, edge = '') {
    if (ev.button === 2 || editing) return
    context(undefined)
    ev.stopPropagation()
    const a = area.current!,
      box = board.current!.getBoundingClientRect()
    const startX = ev.clientX,
      startY = ev.clientY
    if (tool === 'Hand' || ev.button === 1) {
      const x = a.scrollLeft,
        y = a.scrollTop
      document.onpointermove = (v) => a.scrollTo(x + startX - v.clientX, y + startY - v.clientY)
      document.onpointerup = () => (document.onpointermove = null)
      return
    }
    if (tool !== 'Select') {
      if (startX < box.left || startX > box.right || startY < box.top || startY > box.bottom) return
      insert(tool, startX, startY)
      return
    }
    if (!n) {
      select([])
      marquee(board.current!, startX, startY, select)
      return
    }
    const groupParent = locate(list, n.id)?.parent
    if (!edge && !ev.altKey && groupParent?.kind === 'Group') n = view(groupParent, device)
    const id = n.id
    if (ev.shiftKey) {
      select(ids.includes(id) ? ids.filter((i) => i !== id) : [...ids, id])
      return
    }
    const targets = ids.includes(id) ? ids : [id]
    select(targets)
    if (n.locked || (!edge && n.kind === 'Section')) {
      marquee(board.current!, startX, startY, select)
      return
    }
    const element = ev.currentTarget.closest('.node') ?? ev.currentTarget
    const actual = edge && isText(n) ? getComputedStyle(element) : null
    const start = actual ? { w: parseFloat(actual.width) || n.w, h: parseFloat(actual.height) || n.h } : null
    const bounds = element.getBoundingClientRect(),
      parent = locate(list, id)!,
      siblings = parent.list.filter((a) => !targets.includes(a.id)).map((a) => view(a, device))
    let last: typeof p | undefined
    const base = parent.parent && view(parent.parent, device),
      ox = (bounds.left - box.left) / scale - n.x,
      oy = (bounds.top - box.top) / scale - n.y
    const guides = rulers ? (e.page.guides?.filter((a) => a.device === device) ?? []) : []
    const mx = marksFor(siblings, 'x', base?.w ?? width, guides, ox),
      my = marksFor(siblings, 'y', base?.h ?? height, guides, oy)
    const angle = (x: number, y: number) =>
      (Math.atan2(y - bounds.top - bounds.height / 2, x - bounds.left - bounds.width / 2) * 180) / Math.PI
    function move(v: globalThis.PointerEvent) {
      let dx = Math.round((v.clientX - startX) / scale),
        dy = Math.round((v.clientY - startY) / scale)
      if (!last && Math.abs(dx) + Math.abs(dy) < 3) return
      if (!edge && !v.altKey) {
        const a = snap(n!.x, n!.w, dx, mx, 3 / scale, e.grid),
          b = snap(n!.y, n!.h, dy, my, 3 / scale, e.grid)
        dx = a.delta
        dy = b.delta
        showGuide(a.line === undefined ? undefined : a.line + ox)
        showY(b.line === undefined ? undefined : b.line + oy)
      }
      const doc = transformLayers(p, e.page.id, targets, device, (b) => {
        let s: Partial<Style> = { x: b.x + dx, y: b.y + dy }
        if (edge === 'rotate') {
          const value = b.angle + angle(v.clientX, v.clientY) - angle(startX, startY)
          s = { angle: v.shiftKey ? Math.round(value / 15) * 15 : Math.round(value) }
        } else if (edge) s = resize(start && b.id === id ? { ...b, ...start } : b, edge, dx, dy, textHeight)
        return s
      })
      last = doc
      e.setDrag(true)
      e.set(doc)
    }
    function stop() {
      if (last) e.commit(last)
      e.setDrag(false)
      showGuide(undefined)
      showY(undefined)
      document.onpointermove = null
      document.onpointerup = null
      document.onpointercancel = null
    }
    document.onpointermove = move
    document.onpointerup = stop
    document.onpointercancel = stop
  }
  let run = 0
  function draw(n: Layer, flow = false): ReactNode {
    const active = ids.includes(n.id),
      editable = editing === n.id
    return (
      <div
        key={n.id}
        className={'node run' + run++ + ' ' + (active ? 'selected ' : '') + (n.locked ? 'locked' : '')}
        style={css(n, flow)}
        data-id={n.id}
        data-section={n.kind === 'Section' ? '' : undefined}
        data-container={
          ['Frame', 'Container', 'Group', 'Card', 'Form', 'Section'].includes(n.kind) ? '' : undefined
        }
        data-layer={n.name}
        onPointerDown={(v) => pointer(v, n)}
        onDoubleClick={(v) => {
          v.stopPropagation()
          if ((n.text || n.dynamic?.enabled) && !n.locked) {
            type(n.id)
            select([n.id])
          }
        }}
        onContextMenu={(v) => {
          v.preventDefault()
          v.stopPropagation()
          if (!ids.includes(n.id)) select([n.id])
          context([
            Math.min(innerWidth - 184, v.clientX),
            Math.max(0, Math.min(innerHeight - 398, v.clientY)),
          ])
        }}
      >
        <Background n={n} p={p} />
        {editable ? (
          <textarea
            autoFocus
            defaultValue={e.activeText(n)}
            onBlur={(v) => {
              type('')
              e.change({ text: v.target.value }, n.id)
            }}
          />
        ) : n.dynamic?.enabled && (!n.dynamic.imported?.original || (active && e.pin)) ? (
          <TextPlayer
            key={e.replay.id === n.id ? e.replay.token : n.id}
            demo={e.replay.id === n.id && n.dynamic.mode !== 'Auto'}
            ink={n.textFill}
            data={n.dynamic}
            pin={active ? e.pin : undefined}
          />
        ) : (
          <Content p={p} n={n} src={resolve(p, n.src)} />
        )}
        {n.children.map((c) => draw(view(c, device), n.layout !== 'Free'))}
        {active && !editable && (
          <div className="outline">
            {!n.locked &&
              ['nw', 'ne', 'sw', 'se', ...(isText(n) ? ['w', 'e', 'n', 's'] : []), 'rotate'].map((edge) => (
                <span
                  key={edge}
                  title={
                    isText(n) && edge !== 'rotate'
                      ? t(
                          edge.length === 2
                            ? 'Scale text'
                            : edge === 'e' || edge === 'w'
                              ? 'Resize text width'
                              : 'Resize text height',
                        )
                      : undefined
                  }
                  className={edge}
                  onPointerDown={(v) => pointer(v, n, edge)}
                />
              ))}
            <small>
              {Math.round(n.w)} × {Math.round(n.h)}
            </small>
          </div>
        )}
      </div>
    )
  }
  return (
    <main>
      <div className="canvasbar">
        <div>
          <Btn icon={Grid2X2} on={e.grid} run={() => e.gridSet(!e.grid)} title="Grid" />
          <Btn icon={Ruler} title="Rulers and guides" on={rulers} run={() => toggle(!rulers)} />
          <Btn icon={Maximize} run={() => z(0)} title="Fit width" />
        </div>
        <div>
          {Object.entries({ Desktop: Monitor, Laptop, Tablet, Mobile: Smartphone }).map(([d, I]) => (
            <Btn
              key={d}
              title={t(d)}
              icon={I}
              on={device === d}
              run={() => {
                e.deviceSet(d as Device)
                z(0)
              }}
            />
          ))}
        </div>
        <div>
          <Btn icon={Minus} title="Zoom out" run={() => zoomBy(-10)} />
          <button title={t('Fit')} onClick={() => z(0)}>
            {percent}%
          </button>
          <Btn title="Zoom in" icon={Plus} run={() => zoomBy(10)} />
          {expand && <Btn icon={PanelRightOpen} title="Properties" run={expand} />}
        </div>
      </div>
      <div
        className={'area ' + (tool === 'Hand' ? 'pan' : tool !== 'Select' ? 'insert' : '')}
        ref={area}
        onPointerDown={(v) => pointer(v)}
        onWheel={(v) => {
          if (v.ctrlKey) zoomBy(v.deltaY > 0 ? -5 : 5)
        }}
        onDragOver={(v) => v.preventDefault()}
        onDrop={(v) => {
          const k = v.dataTransfer.getData('add')
          if (k) {
            insert(k, v.clientX, v.clientY)
          }
        }}
      >
        <div className="wrap" style={{ width: width * scale, height: height * scale }}>
          {rulers && <Rulers e={e} w={width} h={height} scale={scale} />}
          <div className="caption" style={rulers ? { top: -46 } : undefined}>
            <Monitor />
            {t(device)} <span>·</span> {width} {t('px')}
            <i />
            {e.page.sourcePath || e.page.customName ? e.page.name : t(e.page.name)}
          </div>
          <div
            className="board"
            ref={board}
            style={
              {
                width,
                height,
                transform: `scale(${scale})`,
                backgroundColor: e.page.paper && e.page.paper !== 'transparent' ? e.page.paper : 'white',
                '--unit': 1 / scale + 'px',
              } as React.CSSProperties
            }
          >
            {nodes.map((n) => draw(n))}
            {!nodes.length && tool === 'Select' && (
              <div className="startBlank" onPointerDown={(ev) => ev.stopPropagation()}>
                <strong>{t('Start your page')}</strong>
                <div className="row">
                  <button onClick={() => e.open('Elements')}>{t('Browse elements')}</button>
                  <button
                    className="primary"
                    onClick={() => {
                      e.modeSet('Sections')
                      e.open('Sections')
                    }}
                  >
                    {t('Add a section')}
                  </button>
                </div>
              </div>
            )}
            {sections &&
              nodes
                .filter((a) => a.kind === 'Section' && !a.hidden)
                .map((a) => (
                  <button
                    className="sectiontag"
                    key={a.id}
                    style={{ top: a.y }}
                    onPointerDown={(v) => {
                      v.stopPropagation()
                      select([a.id])
                    }}
                  >
                    {a.origin || a.customName ? a.name : t(a.name)}
                  </button>
                ))}
            {guide !== undefined && <div className="guide" style={{ left: guide }} />}
            {horizontal !== undefined && (
              <div className="guide" style={{ top: horizontal, height: 'var(--unit)', width: '100%' }} />
            )}
            {e.grid && <div className="grid" />}
          </div>
        </div>
        {sections && (
          <button className="append" onClick={() => e.open('Sections')}>
            <Plus /> {t('Add section')}
          </button>
        )}
      </div>
      <div className="dock">
        {sections ? (
          <>
            <button onClick={() => e.open('Sections')}>
              <Plus />
              {t('Add section')}
            </button>
            {e.n && list.find((a) => flat([a]).includes(e.raw))?.kind === 'Section' && (
              <>
                {[
                  ['Backward', ArrowUp],
                  ['Forward', ArrowDown],
                  ['Delete', Trash2],
                ].map(([k, I]) => (
                  <Btn
                    key={String(k)}
                    title={t(String(k))}
                    icon={I as typeof Plus}
                    run={async () => {
                      const root = list.find((a) => flat([a]).includes(e.raw))
                      if (root) {
                        if (k === 'Delete') {
                          if (await confirmAction('Delete section?'))
                            e.edit((_, l) => l.splice(list.indexOf(root), 1))
                        } else e.edit((_, l) => moveSection(l, device, root.id, k === 'Backward' ? -1 : 1))
                      }
                    }}
                  />
                ))}
              </>
            )}
          </>
        ) : (
          <>
            {Object.entries({ Select: MousePointer2, Hand, Frame, Text: Type, Rectangle: Square, Image }).map(
              ([k, I]) => (
                <Btn title={t(k)} key={k} icon={I} run={() => toolSet(k)} on={tool === k} />
              ),
            )}
            <Btn title="Add element" icon={Plus} run={() => e.open('Elements')} />
          </>
        )}
      </div>
      {menu && (
        <div className="shield" onPointerDown={() => context(undefined)}>
          <div
            className="menu"
            style={{ left: menu[0], top: menu[1] }}
            onPointerDown={(v) => v.stopPropagation()}
          >
            {ids.length === 1 && isText(e.n) && (
              <button
                onClick={() => {
                  expand?.()
                  e.tab(true)
                  e.openDynamic((x) => x + 1)
                  context(undefined)
                }}
              >
                {t('Dynamic Text')}
              </button>
            )}
            {[
              'Copy',
              'Paste',
              'Duplicate',
              'Component',
              'Forward',
              'Backward',
              'Lock',
              'Hide',
              ids.length > 1 ? 'Group' : 'Ungroup',
              'Delete',
            ].map((k) => (
              <button
                key={k}
                onClick={() => {
                  e.action(k)
                  context(undefined)
                }}
              >
                {t(k)}
              </button>
            ))}
          </div>
        </div>
      )}
    </main>
  )
}
