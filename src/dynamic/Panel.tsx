import { t } from '../locales'
import { useState, useRef } from 'react'
import { Copy, Trash2, GripVertical, Star, Plus, Play } from 'lucide-react'
import { uid } from '../model'
import type { Editor } from '../editor'
import { Btn, Field } from '../ui'
import { dynamic, effects, triggers, type Dynamic } from './config'
import { TextPlayer } from './TextPlayer'
import './dynamic.css'
function Gallery({
  data,
  choose,
  close,
}: {
  data: Dynamic
  choose: (k: Partial<Dynamic>) => void
  close: () => void
}) {
  const [replay, play] = useState(''),
    [duration, time] = useState(data.duration),
    [delay, wait] = useState(data.delay),
    [reverse, turn] = useState(data.reverse)
  return (
    <dialog
      className="textLibrary"
      ref={(el) => {
        if (el && !el.open) el.showModal()
      }}
      onCancel={close}
    >
      <header>
        {t('Text animation library')}
        <i />
        <button onClick={close}>{t('Close')}</button>
      </header>
      <div className="effectTiming">
        <Field label="Duration (ms)" min={1} max={86400000} value={duration} on={(v) => time(+v)} />
        <Field label="Delay (ms)" min={0} max={86400000} value={delay} on={(v) => wait(+v)} />
        <label>
          <input type="checkbox" checked={reverse} onChange={(ev) => turn(ev.target.checked)} />
          {t('Reverse direction')}
        </label>
      </div>
      {data.imported && (
        <button onClick={() => choose({ imported: { ...data.imported!, original: true } })}>
          {t('Imported Animation')} · {data.imported.file}
        </button>
      )}
      <div className="effectGrid">
        {(Object.keys(effects) as Dynamic['effect'][]).map((effect) => {
          const demo = {
            ...dynamic('Aa'),
            effect,
            items: [
              { id: 'first', text: 'Aa', hold: 0 },
              { id: 'b', text: 'Ab Cd', hold: 0 },
            ],
            interval: 750,
            duration,
            delay,
            reverse,
          }
          return (
            <article key={effect} onMouseEnter={() => play(uid() + effect)}>
              <button
                aria-label={t(effect)}
                onClick={() =>
                  choose({
                    effect,
                    delay,
                    duration,
                    reverse,
                    imported: data.imported && { ...data.imported, original: false },
                  })
                }
                className={!data.imported?.original && data.effect === effect ? 'active' : ''}
              >
                <div key={replay.endsWith(effect) ? replay : effect}>
                  <TextPlayer data={demo} demo />
                </div>
                <b>{t(effect)}</b>
                <small>{t(effects[effect])}</small>
              </button>
              <Btn icon={Play} title={t('Preview') + ' · ' + t(effect)} run={() => play(uid() + effect)} />
            </article>
          )
        })}
      </div>
    </dialog>
  )
}
export function DynamicPanel({ e }: { e: Editor }) {
  const { n, pin, pinText } = e,
    d = n.dynamic,
    [library, show] = useState(false),
    drag = useRef('')
  const selected = d?.items.find((a) => a.id === pin)?.id || d?.initial
  function patch(update: Partial<Dynamic>) {
    if (e.replay.id === n.id) e.restartText({ id: '', token: '' })
    const next = { ...(d ?? dynamic(n.text)), ...update }
    e.change({ dynamic: next, text: next.items.find((a) => a.id === next.initial)!.text })
  }
  function add(copy?: string) {
    if (!d) return
    const item = { ...(d.items.find((a) => a.id === copy) ?? { text: '', hold: 0 }), id: uid() }
    const items = d.items.slice()
    items.splice(copy ? items.findIndex((a) => a.id === copy) + 1 : items.length, 0, item)
    patch({ items })
    pinText(item.id)
  }
  function timing(label: string, key: 'delay' | 'pause' | 'interval' | 'duration' | 'first', min = 0) {
    return (
      d && <Field label={label} value={d[key]} min={min} max={86400000} on={(v) => patch({ [key]: +v })} />
    )
  }
  const original = d?.imported?.original
  return (
    <div className="dynamicPanel">
      <h3>{t('Dynamic Text')}</h3>
      <label>
        <input
          type="checkbox"
          checked={!!d?.enabled}
          onChange={(v) => {
            patch({ enabled: v.target.checked })
            pinText('')
          }}
        />{' '}
        {t('Use dynamic text')}
      </label>
      {d?.enabled && (
        <>
          {d.imported && (
            <>
              <button
                className={original ? 'active' : ''}
                onClick={() => {
                  patch({ imported: { ...d.imported!, original: true } })
                  pinText('')
                }}
              >
                {t('Imported Animation')}
              </button>
              <small>
                {d.imported.file} · {d.imported.detail}
              </small>
              {original && (
                <small>
                  {t('Original runs in Fidelity preview. Choose a built-in effect to replace it.')}
                </small>
              )}
            </>
          )}
          {d.items.map((item, i) => (
            <div
              key={item.id}
              className={'phrase ' + (selected === item.id ? 'picked' : '')}
              draggable
              onDragStart={(ev) => {
                drag.current = item.id
                ev.dataTransfer.setData('text/plain', item.id)
              }}
              onDragEnd={() => (drag.current = '')}
              onDragOver={(ev) => ev.preventDefault()}
              onDrop={(ev) => {
                ev.preventDefault()
                const items = d.items.slice(),
                  from = items.findIndex((a) => a.id === drag.current)
                if (from < 0) return
                items.splice(i, 0, ...items.splice(from, 1))
                patch({ items })
              }}
            >
              <div className="row">
                <button title={t('Variant') + ' ' + (i + 1)} onClick={() => pinText(item.id)}>
                  <GripVertical />
                  {i + 1}
                </button>
                <i />
                <Btn
                  icon={Star}
                  title="Set initial text"
                  on={d.initial === item.id}
                  run={() => {
                    pinText(item.id)
                    patch({ initial: item.id })
                  }}
                />
                <Btn
                  title="Duplicate variant"
                  icon={Copy}
                  disabled={d.items.length >= 100}
                  run={() => add(item.id)}
                />
                <Btn
                  title="Delete variant"
                  disabled={d.items.length === 1}
                  icon={Trash2}
                  run={() => {
                    const items = d.items.filter((a) => a.id !== item.id)
                    patch({ items, initial: d.initial === item.id ? items[0].id : d.initial })
                    pinText('')
                  }}
                />
              </div>
              <textarea
                aria-label={t('Variant ' + (i + 1))}
                value={item.text}
                onClick={() => pinText(item.id)}
                onFocus={() => pinText(item.id)}
                onChange={(ev) =>
                  patch({ items: d.items.map((a) => (a === item ? { ...a, text: ev.target.value } : a)) })
                }
              />
              <Field
                label="Hold (ms)"
                value={item.hold}
                min={0}
                max={86400000}
                on={(v) => patch({ items: d.items.map((a) => (a === item ? { ...a, hold: +v } : a)) })}
              />
            </div>
          ))}
          <small>{t('0 uses the shared interval. Star sets the first phrase.')}</small>
          <button disabled={d.items.length >= 100} onClick={() => add()}>
            <Plus />
            {t('Add variant')}
          </button>
          <button className="effectPick" onClick={() => show(true)}>
            {t('Choose animation ·')} {t(original ? 'Imported Animation' : d.effect)}
          </button>
          {library && (
            <Gallery
              data={d}
              close={() => show(false)}
              choose={(update) => {
                patch(update)
                pinText('')
                show(false)
              }}
            />
          )}
          {!original && (
            <>
              <select
                aria-label={t('Switch mode')}
                value={d.mode}
                onChange={(v) => patch({ mode: v.target.value as Dynamic['mode'] })}
              >
                {triggers.map((k) => (
                  <option key={k} value={k}>
                    {t(k)}
                  </option>
                ))}
              </select>
              {timing('Duration (ms)', 'duration', 1)}
              {timing('Delay (ms)', 'delay')}
              {d.mode === 'Auto' && (
                <>
                  {timing('Interval (ms)', 'interval', 1)}
                  {timing('First delay (ms)', 'first')}
                  {timing('Pause (ms)', 'pause')}
                </>
              )}
              <label>
                <input
                  type="checkbox"
                  checked={d.reverse}
                  onChange={(v) => patch({ reverse: v.target.checked })}
                />
                {t('Reverse direction')}
              </label>
              <select
                aria-label={t('Repeat mode')}
                value={d.loop ? 'Loop' : 'Once'}
                onChange={(v) => patch({ loop: v.target.value === 'Loop' })}
              >
                <option value="Loop">{t('Loop')}</option>
                <option value="Once">{t('Once')}</option>
              </select>
            </>
          )}
          <button
            className="primary"
            onClick={() => {
              if (original) e.show('Preview')
              else {
                pinText('')
                e.restartText({ id: n.id, token: uid() })
              }
            }}
          >
            <Play />
            {t('Preview text')}
          </button>
        </>
      )}
    </div>
  )
}
