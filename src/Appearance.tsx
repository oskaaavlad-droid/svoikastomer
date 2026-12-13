import { t } from './locales'
import type { Editor } from './editor'
import { mediaType, assetRef } from './media'
import { Field } from './ui'
export function Appearance({ e }: { e: Editor }) {
  const { patch, n } = e
  return (
    <section>
      <h3>{t('Background & effects')}</h3>
      <select
        aria-label={t('Background media')}
        value={n.background}
        onChange={(v) => patch({ background: v.target.value })}
      >
        <option value="">{t('No background media')}</option>
        {e.p.assets
          .filter((a) => ['Image', 'Video'].includes(mediaType(a.url)))
          .map((a) => (
            <option key={a.id} value={assetRef(a)}>
              {a.name}
            </option>
          ))}
      </select>
      <button onClick={() => e.show('Assets')}>{t('Manage media')}</button>
      <button
        onClick={() =>
          patch(
            n.gradient
              ? { gradient: '' }
              : { gradient: '#b8a6ff', fill: n.fill === 'transparent' ? '#7047ef' : n.fill },
          )
        }
      >
        {t(n.gradient ? 'Remove gradient' : 'Add gradient')}
      </button>
      {n.gradient && (
        <div className="row">
          <input
            type="color"
            aria-label={t('Gradient end')}
            value={n.gradient.startsWith('#') ? n.gradient.slice(0, 7) : '#ffffff'}
            onChange={(v) => patch({ gradient: v.target.value })}
          />
          <Field label="Angle" value={n.gradientAngle} on={(v) => patch({ gradientAngle: +v })} />
        </div>
      )}
      {(['brightness', 'contrast', 'saturation'] as const).map((k) => (
        <Field key={k} label={k + ' %'} min={0} value={n[k]} on={(v) => patch({ [k]: +v })} />
      ))}
      <select aria-label={t('Blend mode')} value={n.blend} onChange={(v) => patch({ blend: v.target.value })}>
        {[
          'normal',
          'multiply',
          'screen',
          'overlay',
          'darken',
          'lighten',
          'difference',
          'exclusion',
          'color-dodge',
          'hard-light',
          'luminosity',
        ].map((v) => (
          <option key={v} value={v}>
            {t(v)}
          </option>
        ))}
      </select>
    </section>
  )
}
