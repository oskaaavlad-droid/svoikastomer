import { t } from './locales'
import { useState, type PointerEvent } from 'react'
import type { Editor } from './editor'
import type { Guide } from './model'
export function Rulers({ e, w, h, scale }: { e: Editor; w: number; h: number; scale: number }) {
  const guides = e.page.guides ?? [],
    [drag, set] = useState<Guide>()
  const step = Math.max(10, Math.ceil(45 / scale / 10) * 10)
  function start(v: PointerEvent, axis: Guide['axis'], i = -1) {
    v.stopPropagation()
    const rect = v.currentTarget.closest('.wrap')!.getBoundingClientRect()
    const point = (ev: globalThis.PointerEvent) =>
      Math.round((axis === 'x' ? ev.clientX - rect.left : ev.clientY - rect.top) / scale)
    document.onpointermove = (a) => set({ axis, at: point(a), device: e.device })
    document.onpointerup = (a) => {
      const at = point(a),
        next = guides.filter((_, j) => j !== i)
      if (at >= 0 && at <= (axis === 'x' ? w : h)) next.push({ axis, at, device: e.device })
      e.edit((p) => (p.pages.find((pg) => pg.id === e.page.id)!.guides = next))
      set(undefined)
      document.onpointerup = document.onpointermove = null
    }
  }
  return (
    <>
      {(['x', 'y'] as const).map((axis) => (
        <div
          key={axis}
          title={t('Drag a guide onto the canvas')}
          className={'measure ' + axis}
          onPointerDown={(v) => start(v, axis)}
        >
          {Array.from({ length: Math.min(2000, Math.ceil((axis === 'x' ? w : h) / step)) }, (_, i) => (
            <span key={i} style={{ [axis === 'x' ? 'left' : 'top']: i * step * scale }}>
              {i * step}
            </span>
          ))}
        </div>
      ))}
      {[...guides, drag].map(
        (g, i) =>
          g?.device === e.device && (
            <div
              key={i}
              title={t('Drag outside to remove')}
              className={'manual ' + g.axis}
              style={{ [g.axis === 'x' ? 'left' : 'top']: g.at * scale }}
              onPointerDown={(v) => start(v, g.axis, i)}
            >
              {g === drag && (
                <small>
                  {g.at}
                  {t('px')}
                </small>
              )}
            </div>
          ),
      )}
    </>
  )
}
