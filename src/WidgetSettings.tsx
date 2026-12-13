import { t } from './locales'
import { Field } from './ui'
import { mediaType, assetRef } from './media'
import type { Editor } from './editor'
export function WidgetSettings({ e }: { e: Editor }) {
  const { n, change } = e
  const entries = n.entries ?? [],
    gallery = ['Image Gallery', 'Carousel'].includes(n.kind),
    pairs = ['Tabs', 'Accordion'].includes(n.kind)
  return (
    <section>
      <h3>{t(n.kind)}</h3>
      {gallery ? (
        <>
          {entries.map((s, i) => (
            <div className="row" key={i}>
              <select
                value={s}
                aria-label={t('Image ' + (i + 1))}
                onChange={(v) => change({ entries: entries.map((a, j) => (i === j ? v.target.value : a)) })}
              >
                {['/stone.jpg', '/timber.jpg', '/casa.jpg'].map((x) => (
                  <option key={x} value={x}>
                    {x}
                  </option>
                ))}
                {e.p.assets
                  .filter((a) => mediaType(a.url) === 'Image')
                  .map((a) => (
                    <option key={a.id} value={assetRef(a)}>
                      {a.name}
                    </option>
                  ))}
              </select>
              <button
                disabled={entries.length < 2}
                onClick={() => change({ entries: entries.filter((_, j) => i !== j) })}
              >
                −
              </button>
            </div>
          ))}
          <button onClick={() => change({ entries: [...entries, '/casa.jpg'] })}>{t('Add image')}</button>
          <button onClick={() => e.show('Assets')}>{t('Manage assets')}</button>
        </>
      ) : (
        <>
          <small>
            {t(
              pairs
                ? 'One title|content pair per line'
                : n.kind === 'Modal'
                  ? 'Button, title and description · one per line'
                  : n.kind === 'Interactive Card'
                    ? 'Front and back · one per line'
                    : 'One value per line',
            )}
          </small>
          <textarea
            aria-label={t('Widget content')}
            rows={4}
            key={n.id + JSON.stringify(entries)}
            defaultValue={entries.join('\n')}
            onBlur={(v) => {
              if (v.target.value !== entries.join('\n')) change({ entries: v.target.value.split('\n') })
            }}
          />
        </>
      )}
      {['Counter', 'Progress Bar'].includes(n.kind) && (
        <Field
          label="Value"
          value={n.amount ?? 0}
          min={0}
          max={n.kind === 'Counter' ? 1e9 : 100}
          on={(v) => change({ amount: +v })}
        />
      )}
      {['Carousel', 'Marquee', 'Counter'].includes(n.kind) && (
        <Field label="Seconds" min={0} value={n.speed ?? 5} on={(v) => change({ speed: +v })} />
      )}
    </section>
  )
}
