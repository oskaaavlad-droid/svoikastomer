import { t } from './locales'
import { promptText } from './ask'
import { Plus, Box } from 'lucide-react'
import type { Editor } from './editor'
import { slots, clone, definition, instantiate, flat, locate, type Layer } from './model'
import { Field } from './ui'
import { mediaType, assetRef } from './media'
export function Components({ e, q }: { e: Editor; q: string }) {
  const { p, raw, edit } = e,
    master = p.components.find((c) => c.id === raw?.component),
    variants = p.components.filter((c) => (c.family ?? c.id) === (master?.family ?? master?.id))
  function changeVariant(target: Layer) {
    edit((_, l) => {
      const { list, n } = locate(l, raw.id)!
      list[list.indexOf(n)] = instantiate(n, target)
    })
  }
  function parameter(a: Layer, key: 'text' | 'href' | 'src', v: string) {
    e.change({ [key]: v, params: { ...a.params, [key]: v } }, a.id)
  }
  return (
    <div className="library">
      <button disabled={!raw} onClick={() => e.action('Component')}>
        <Plus />
        {t('Save selection')}
      </button>
      {p.components
        .filter((a) => (a.name + ' ' + a.variant).toLowerCase().includes(q.toLowerCase()))
        .map((a) => (
          <button key={a.id} onClick={() => e.add(a.kind, undefined, clone(a))}>
            <Box />
            {a.origin || a.customName ? a.name : t(a.name)} ·{' '}
            {a.variant === 'Default' || !a.variant ? t('Default') : a.variant}
          </button>
        ))}
      {master && (
        <>
          <h3>{t('Instance')}</h3>
          <select
            aria-label={t('Variant')}
            value={master.id}
            onChange={(v) => changeVariant(variants.find((a) => a.id === v.target.value)!)}
          >
            {variants.map((a) => (
              <option key={a.id} value={a.id}>
                {a.variant === 'Default' || !a.variant ? t('Default') : a.variant}
              </option>
            ))}
          </select>
          <button
            onClick={async () => {
              const name = await promptText('New variant name')
              if (name)
                edit((d, l) => {
                  const n = locate(l, raw.id)!.n
                  slots(n)
                  const a = definition(n, master)
                  n.family = a.family = master.family ?? master.id
                  n.component = a.component = a.id
                  n.variant = a.variant = name
                  d.components.push(a)
                })
            }}
          >
            {t('Save as variant')}
          </button>
          <button onClick={() => e.action('Publish')}>{t('Update all instances')}</button>
          <button onClick={() => e.change({ component: undefined, params: undefined })}>
            {t('Detach instance')}
          </button>
          <h3>{t('Parameters')}</h3>
          {flat([raw]).map((a) => (
            <div key={a.id}>
              {a.text !== '' && <Field label={a.kind} value={a.text} on={(s) => parameter(a, 'text', s)} />}
              {(a.href || a.kind === 'Button') && (
                <Field label="URL" value={a.href} on={(s) => parameter(a, 'href', s)} />
              )}
              {a.src && (
                <select
                  aria-label={t('Media parameter')}
                  value={a.src}
                  onChange={(v) => parameter(a, 'src', v.target.value)}
                >
                  <option value={a.src}>{t('Current media')}</option>
                  {p.assets
                    .filter((x) => mediaType(x.url) === a.kind)
                    .map((x) => (
                      <option key={x.id} value={assetRef(x)}>
                        {x.name}
                      </option>
                    ))}
                </select>
              )}
            </div>
          ))}
          <button
            onClick={() =>
              edit((_, l) => {
                const { n, list } = locate(l, raw.id)!
                for (const a of flat([n])) delete a.params
                list[list.indexOf(n)] = instantiate(n, master)
              })
            }
          >
            {t('Reset to master')}
          </button>
        </>
      )}
      <p>{t('Publish design edits from Design. Parameter values stay local when you update a variant.')}</p>
    </div>
  )
}
