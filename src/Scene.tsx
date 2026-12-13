import { t } from './locales'
import type { Editor } from './editor'
import { Field } from './ui'
export function Scene({ e }: { e: Editor }) {
  const { n, change } = e
  return (
    <>
      <h3>{t('Object & camera')}</h3>
      {(
        [
          ['yaw', 'Yaw °', 0],
          ['pitch', 'Pitch °', 0],
          ['roll', 'Roll °', 0],
          ['fov', 'Field of view °', 30, 5, 100],
          ['lighting', 'Shadow %', 100, 0, 200],
          ['spinSpeed', 'Spin °/s', 30],
          ['modelSpeed', 'Playback %', 100, 0],
        ] as const
      ).map(([k, label, def, min, max]) => (
        <Field
          key={k}
          label={label}
          min={min}
          max={max}
          value={n[k] ?? def}
          on={(s) => change({ [k]: +s })}
        />
      ))}
      <select
        aria-label={t('Environment')}
        value={n.environment ?? 'neutral'}
        onChange={(v) => change({ environment: v.target.value })}
      >
        <option value="neutral">{t('Studio lighting')}</option>
        <option value="legacy">{t('Legacy lighting')}</option>
      </select>
      <Field label="Animation clip" value={n.animationName ?? ''} on={(v) => change({ animationName: v })} />
      <button onClick={() => change({ play: !(n.play ?? n.spin) })}>
        {t('Play animation:')} {t((n.play ?? n.spin) ? 'On' : 'Off')}
      </button>
      <button onClick={() => change({ controls: n.controls === false })}>
        {t('Camera controls:')} {t(n.controls === false ? 'Off' : 'On')}
      </button>
    </>
  )
}
