import { t } from './locales'
import { defaultKeys, directions, easing, point } from './motion'
import { Field } from './ui'
import type { Editor } from './editor'
import type { KeyPoint } from './model'
export function MotionEditor({ e }: { e: Editor }) {
  const { n, change } = e
  const keys = n.keys ?? defaultKeys()
  function update(i: number, k: keyof KeyPoint, value: number) {
    if (k === 'at' && keys.some((key, j) => j !== i && key.at === value)) return
    change({ keys: keys.map((a, j) => (i === j ? { ...a, [k]: value } : a)).sort((a, b) => a.at - b.at) })
  }
  if (n.effect === 'Parallax')
    return <Field label="Travel px" value={n.distance ?? 120} on={(v) => change({ distance: +v })} />
  return (
    <>
      <small>{t('Easing · direction')}</small>
      <select
        aria-label={t('Easing')}
        value={n.easing ?? 'ease'}
        onChange={(v) => change({ easing: v.target.value })}
      >
        {easing.map((a) => (
          <option key={a} value={a}>
            {t(a)}
          </option>
        ))}
      </select>
      <select
        aria-label={t('Direction')}
        value={n.direction ?? 'normal'}
        onChange={(v) => change({ direction: v.target.value })}
      >
        {directions.map((a) => (
          <option key={a} value={a}>
            {t(a)}
          </option>
        ))}
      </select>
      <Field label="Repeat · 0 = loop" value={n.repeat ?? 1} min={0} on={(v) => change({ repeat: +v })} />
      <Field label="Stagger ms" min={0} value={n.stagger ?? 0} on={(v) => change({ stagger: +v })} />
      <small>{t('Stagger offsets each following sibling in the same parent.')}</small>
      {n.effect === 'Keyframes' && (
        <>
          <h3>{t('Keyframes')}</h3>
          <div
            className="keys"
            title={t('Click to add · drag to retime')}
            onClick={(ev) => {
              const r = ev.currentTarget.getBoundingClientRect(),
                at = Math.round(((ev.clientX - r.left) * 100) / r.width)
              if (!keys.some((a) => a.at === at))
                change({ keys: [...keys, point(at)].sort((a, b) => a.at - b.at) })
            }}
          >
            {keys.map((k, i) => (
              <button
                key={k.at}
                style={{ left: k.at + '%' }}
                title={t(k.at + '%')}
                onClick={(ev) => ev.stopPropagation()}
                onPointerDown={(v) => {
                  const el = v.currentTarget,
                    r = el.parentElement!.getBoundingClientRect()
                  let t = k.at
                  document.onpointermove = (ev) => {
                    t = Math.max(0, Math.min(100, Math.round(((ev.clientX - r.left) * 100) / r.width)))
                    el.style.left = t + '%'
                  }
                  document.onpointerup = () => {
                    document.onpointermove = document.onpointerup = null
                    el.style.left = k.at + '%'
                    update(i, 'at', t)
                  }
                }}
              />
            ))}
          </div>
          {keys.map((k, i) => (
            <details key={i}>
              <summary>
                {k.at}% · {Math.round((k.at * n.duration) / 100)} {t('ms')}
              </summary>
              <div className="two">
                {(['at', 'x', 'y', 'scale', 'rotation', 'opacity'] as const).map((f) => (
                  <Field
                    label={f}
                    key={f}
                    value={k[f]}
                    min={['at', 'scale', 'opacity'].includes(f) ? 0 : undefined}
                    max={['at', 'opacity'].includes(f) ? 100 : undefined}
                    on={(v) => update(i, f, +v)}
                  />
                ))}
              </div>
              <button
                disabled={keys.length <= 2}
                onClick={() => change({ keys: keys.filter((_, j) => i !== j) })}
              >
                {t('Remove key')}
              </button>
            </details>
          ))}
          <small>{t('Click the track to add a key. Drag diamonds to retime.')}</small>
        </>
      )}
    </>
  )
}
