import { t } from './locales'
import { type Layer, flat } from './model'
import type { Editor } from './editor'
export function Timeline({ e }: { e: Editor }) {
  const nodes = flat(e.list).filter((n) => n.effect !== 'None')
  const offsets = new Map<string, number>()
  function walk(items: Layer[]) {
    let stagger = 0
    for (const n of items) {
      offsets.set(n.id, stagger)
      stagger += n.stagger ?? 0
      walk(n.children)
    }
  }
  walk(e.list)
  const offset = (n: Layer) => offsets.get(n.id) ?? 0
  const length = Math.max(3000, ...nodes.map((n) => n.duration + n.delay + offset(n)))
  return (
    <>
      <h3>
        {t('Timeline ·')} {length} {t('ms')}
      </h3>
      {!nodes.length && <p>{t('Choose an effect to add a track.')}</p>}
      {nodes.map((n) => (
        <div className="track" key={n.id}>
          <button className={e.ids.includes(n.id) ? 'active' : ''} onClick={() => e.select([n.id])}>
            {n.origin || n.customName ? n.name : t(n.name)} · {t(n.trigger)}
          </button>
          <div
            title={t('Drag to adjust delay')}
            onPointerDown={(v) => {
              const el = v.currentTarget.firstElementChild as HTMLElement
              const x = v.clientX,
                w = v.currentTarget.clientWidth
              let delay = n.delay
              document.onpointermove = (a) => {
                delay = Math.max(0, Math.round((n.delay + ((a.clientX - x) * length) / w) / 10) * 10)
                el.style.marginLeft = ((delay + offset(n)) / length) * 100 + '%'
                el.textContent = delay + ' ' + t('ms')
              }
              document.onpointerup = () => {
                document.onpointermove = null
                document.onpointerup = null
                el.textContent = t(n.effect)
                e.change({ delay }, n.id)
              }
            }}
          >
            <span
              style={{
                width: (n.duration / length) * 100 + '%',
                marginLeft: ((n.delay + offset(n)) / length) * 100 + '%',
              }}
            >
              {t(n.effect)}
            </span>
          </div>
        </div>
      ))}
    </>
  )
}
