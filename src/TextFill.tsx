import { useState, useRef, type ReactNode, type PointerEvent } from 'react'
import { t } from './locales'
import { promptText } from './ask'
import { gradient, inkStyle, presets, type Ink, type Stop } from './ink'
import { isText } from './dynamic/config'
import type { Editor } from './editor'
import { Btn, Field } from './ui'
import { Plus, Trash2, ArrowLeftRight, Bookmark } from 'lucide-react'
import { transformLayers } from './model'
import './textFill.css'

export function SavedGradients({ e, q = '' }: { e: Editor; q?: string }) {
  if (!e.p.gradients?.length) return null
  return (
    <>
      <h3>{t('Saved gradients')}</h3>
      {e.p.gradients.map(
        ({ name, ink }, i) =>
          name.toLowerCase().includes(q.toLowerCase()) && (
            <div className="row savedInk" key={i}>
              <button disabled={!isText(e.n)} title={name} onClick={() => e.patch({ textFill: ink })}>
                <span style={{ background: gradient(ink) }} />
                {name}
              </button>
              <Btn
                title="Delete gradient"
                icon={Trash2}
                run={() => e.edit((p) => p.gradients!.splice(i, 1))}
              />
            </div>
          ),
      )}
    </>
  )
}
function position(event: { clientX: number }, bar: HTMLElement) {
  const r = bar.getBoundingClientRect()
  return Math.max(0, Math.min(100, Math.round(((event.clientX - r.left) * 100) / r.width)))
}
export function TextFill({ e, solid }: { e: Editor; solid: ReactNode }) {
  const g = e.n.textFill,
    [selected, select] = useState(0)
  const previous = useRef<Ink | null>(null)
  const index = g && selected < g.stops.length ? selected : 0,
    point = g?.stops[index]
  function set(ink: Ink | null) {
    if (!ink && g) previous.current = g
    e.patch({ textFill: ink })
  }
  function change(p: Partial<Ink>) {
    if (g) set({ ...g, ...p })
  }
  function updated(i: number, patch: Partial<Stop>) {
    return g!.stops.map((a, j) => (j === i ? { ...a, ...patch } : a))
  }
  function add(at?: number) {
    if (!g || g.stops.length >= 32) return
    const ordered = [...g.stops].sort((a, b) => a.position - b.position)
    let start = ordered[0],
      end = ordered[1]
    for (let i = 1; i < ordered.length; i++)
      if (ordered[i].position - ordered[i - 1].position > end.position - start.position) {
        start = ordered[i - 1]
        end = ordered[i]
      }
    const pos = at ?? Math.round((start.position + end.position) / 2)
    const left = ordered.filter((a) => a.position <= pos).at(-1) ?? ordered[0],
      right = ordered.find((a) => a.position >= pos) ?? ordered.at(-1)!
    const mix = (a: number, b: number) =>
      Math.round(a + ((b - a) * (pos - left.position)) / (right.position - left.position || 1))
    const channel = (s: Stop, i: number) => parseInt(s.color.slice(i, i + 2), 16)
    const color =
      '#' +
      [1, 3, 5].map((i) => mix(channel(left, i), channel(right, i)).toString(16).padStart(2, '0')).join('')
    select(g.stops.length)
    change({ stops: [...g.stops, { color, opacity: mix(left.opacity, right.opacity), position: pos }] })
  }
  function drag(event: PointerEvent<HTMLButtonElement>, i: number) {
    event.stopPropagation()
    select(i)
    const button = event.currentTarget,
      bar = button.parentElement!
    button.setPointerCapture(event.pointerId)
    let last: typeof e.p | undefined
    button.onpointermove = (ev) => {
      const pos = position(ev, bar)
      last = transformLayers(e.p, e.page.id, e.ids, e.device, (b) =>
        !isText(b) ? {} : { textFill: { ...g!, stops: updated(i, { position: pos }) } },
      )
      e.setDrag(true)
      e.set(last)
    }
    button.onlostpointercapture = () => {
      button.onpointermove = null
      button.onlostpointercapture = null
      if (last) {
        e.commit(last)
        e.setDrag(false)
      }
    }
  }
  return (
    <section className="inkEditor">
      <h3>
        {t('Text Fill')}
        {g && (
          <Btn
            title="Save gradient"
            icon={Bookmark}
            run={async () => {
              const name = await promptText('Gradient name')
              if (name) {
                e.edit((p) => {
                  ;(p.gradients ??= []).push({ name, ink: structuredClone(g) })
                })
                e.say('Gradient saved in Libraries')
              }
            }}
          />
        )}
      </h3>
      <select
        aria-label={t('Text Fill')}
        value={g?.type ?? 'solid'}
        onChange={(v) => {
          const type = v.target.value
          select(0)
          set(
            type === 'solid'
              ? null
              : {
                  ...(g ?? previous.current ?? presets[0].ink),
                  type: type === 'linear' ? 'linear' : 'radial',
                },
          )
        }}
      >
        <option value="solid">{t('Solid Color')}</option>
        <option value="linear">{t('Linear Gradient')}</option>
        <option value="radial">{t('Radial Gradient')}</option>
      </select>
      {g && point ? (
        <>
          <div className="inkExample">
            <span style={inkStyle(g)}>Aa</span>
            <span style={inkStyle(g)}>123</span>
          </div>
          <div
            className="inkRail"
            title={t('Click to add a stop')}
            style={{ backgroundImage: gradient({ ...g, type: 'linear', angle: 90 }) }}
            onPointerDown={(ev) => add(position(ev, ev.currentTarget))}
          >
            {g.stops.map((a, i) => (
              <button
                key={i}
                aria-label={`${t('Color stop')} ${i + 1}`}
                aria-pressed={i === index}
                style={{ left: a.position + '%', backgroundColor: a.color }}
                onPointerDown={(ev) => drag(ev, i)}
                onFocus={() => select(i)}
                onClick={() => select(i)}
                onKeyDown={(ev) => {
                  if (['ArrowLeft', 'ArrowRight'].includes(ev.key)) {
                    ev.preventDefault()
                    ev.stopPropagation()
                    change({
                      stops: updated(i, {
                        position: Math.min(100, Math.max(0, a.position + (ev.key === 'ArrowLeft' ? -1 : 1))),
                      }),
                    })
                  }
                }}
              />
            ))}
          </div>
          <div className="row inkTools">
            <input
              aria-label={t('Stop color')}
              type="color"
              value={point.color}
              onChange={(v) => change({ stops: updated(index, { color: v.target.value }) })}
            />
            <code>{point.color.toUpperCase()}</code>
            <i />
            <Btn title="Add stop" icon={Plus} disabled={g.stops.length >= 32} run={() => add()} />
            <Btn
              title="Delete stop"
              icon={Trash2}
              disabled={g.stops.length <= 2}
              run={() => {
                select(Math.max(0, index - 1))
                change({ stops: g.stops.filter((_, j) => j !== index) })
              }}
            />
            <Btn
              title="Reverse gradient"
              icon={ArrowLeftRight}
              run={() => change({ stops: g.stops.map((a) => ({ ...a, position: 100 - a.position })) })}
            />
          </div>
          <Field
            label="Stop position %"
            value={point.position}
            min={0}
            max={100}
            on={(v) => change({ stops: updated(index, { position: +v }) })}
          />
          <Field
            label="Stop opacity %"
            value={point.opacity}
            min={0}
            max={100}
            on={(v) => change({ stops: updated(index, { opacity: +v }) })}
          />
          {g.type === 'linear' ? (
            <div className="row">
              <Field label="Angle" value={g.angle} on={(v) => change({ angle: +v })} />
              <select
                aria-label={t('Gradient direction')}
                value={g.angle}
                onChange={(v) => change({ angle: +v.target.value })}
              >
                {![0, 45, 90, 135, 180, 225, 270, 315].includes(g.angle) && (
                  <option value={g.angle}>{g.angle}°</option>
                )}
                {['↑', '↗', '→', '↘', '↓', '↙', '←', '↖'].map((arrow, i) => (
                  <option key={arrow} value={i * 45}>
                    {arrow} {i * 45}°
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <div className="two">
              <Field label="Center X %" value={g.x} min={0} max={100} on={(v) => change({ x: +v })} />
              <Field label="Center Y %" value={g.y} min={0} max={100} on={(v) => change({ y: +v })} />
            </div>
          )}
          <div className="inkPresets">
            {presets.map(({ name, ink }) => (
              <button
                key={name}
                onClick={() => {
                  select(0)
                  set({ ...ink, type: g.type, x: g.x, y: g.y })
                }}
              >
                <span style={{ backgroundImage: gradient({ ...ink, type: g.type }) }} />
                {t(name)}
              </button>
            ))}
          </div>
        </>
      ) : (
        solid
      )}
    </section>
  )
}
