import { SavedGradients } from './TextFill'
import { t } from './locales'
import { promptText } from './ask'
import { Plus, RefreshCw, Unlink } from 'lucide-react'
import { Btn } from './ui'
import { style, uid, flat, type Preset, type Style } from './model'
import { updateToken, bind, capture } from './tokens'
import type { Editor } from './editor'
import { useState } from 'react'
export function Libraries({ e, q }: { e: Editor; q: string }) {
  const { p, n, device, edit } = e
  const [prop, choose] = useState<keyof Style>('color')
  const apply = (id: string, values: Partial<Style>) =>
    edit((_, l) =>
      flat(l)
        .filter((a) => !a.locked && e.ids.includes(a.id))
        .forEach((a) => {
          if (values.color) style(a, device, { textFill: null })
          bind(a, device, id, values)
        }),
    )
  const match = (v: string) => v.toLowerCase().includes(q.toLowerCase())
  return (
    <div className="library">
      <h3>
        {t('Color tokens')}
        <Btn
          icon={Plus}
          title="New color"
          run={async () => {
            const name = await promptText('Color name')
            if (name)
              edit((d) => {
                d.colorNames.push(name)
                d.palette.push('#7047ef')
              })
          }}
        />
      </h3>
      <select
        aria-label={t('Apply color to')}
        value={prop}
        onChange={(v) => choose(v.target.value as keyof Style)}
      >
        {['color', 'fill', 'stroke', 'gradient'].map((k) => (
          <option key={k} value={k}>
            {t(k)}
          </option>
        ))}
      </select>
      {p.palette.map(
        (c, i) =>
          match(p.colorNames[i] ?? c) && (
            <div className="row" key={i}>
              <input
                type="color"
                title={t('Edit token everywhere')}
                defaultValue={c}
                key={c}
                onBlur={(v) => {
                  if (v.target.value !== c)
                    edit((d) => {
                      d.palette[i] = v.target.value
                      updateToken(d, 'color:' + i, v.target.value)
                    })
                }}
              />
              <button disabled={!n} title={t(c)} onClick={() => apply('color:' + i, { [prop]: c })}>
                {i < 5 ? t(p.colorNames[i] ?? c) : (p.colorNames[i] ?? c)}
              </button>
            </div>
          ),
      )}
      <SavedGradients e={e} q={q} />
      {(['Typography', 'Appearance', 'Spacing'] as const).map((type) => (
        <div key={type}>
          <h3>
            {t(type)}
            <Btn
              icon={Plus}
              title={t('Save ' + type)}
              disabled={!n}
              run={async () => {
                const name = await promptText('Style name')
                if (!name) return
                const token: Preset = { id: uid(), name, type, values: capture(n, type) }
                edit((d, l) => {
                  d.styles.push(token)
                  for (const a of flat(l)) if (e.ids.includes(a.id)) bind(a, device, token.id, token.values)
                })
              }}
            />
          </h3>
          {p.styles
            .filter((s) => s.type === type && match(s.name))
            .map((s) => (
              <div key={s.id} className="row">
                <button disabled={!n} onClick={() => apply(s.id, s.values)}>
                  {s.name}
                </button>
                <i />
                <Btn
                  title="Redefine from selection"
                  icon={RefreshCw}
                  disabled={!n}
                  run={() =>
                    edit((d, l) => {
                      const values = capture(n, type)
                      d.styles.find((a) => a.id === s.id)!.values = values
                      updateToken(d, s.id, values)
                      for (const a of flat(l)) if (e.ids.includes(a.id)) bind(a, device, s.id, values)
                    })
                  }
                />
              </div>
            ))}
        </div>
      ))}
      <button
        disabled={!n?.links?.[device]}
        onClick={() => e.change({ links: { ...n.links, [device]: {} } })}
      >
        <Unlink />
        {t('Detach styles')}
      </button>
      <p>
        {t(
          'Click a name to link it. Edit the swatch or redefine a style to update linked properties across all pages.',
        )}
      </p>
    </div>
  )
}
