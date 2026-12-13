import { t } from './locales'
import { promptText } from './ask'
import { Playback } from './Playback'
import { MotionEditor } from './MotionEditor'
import { Scene } from './Scene'
import { Appearance } from './Appearance'
import { WidgetSettings } from './WidgetSettings'
import { convert } from './geometry'
import { Timeline } from './Timeline'
import { fonts, fontId } from './media'
import { useEffect, useRef } from 'react'
import { TextFill } from './TextFill'
import { DynamicPanel } from './dynamic/Panel'
import { isText } from './dynamic/config'
import {
  PanelRightClose,
  AlignHorizontalJustifyStart,
  AlignHorizontalJustifyCenter,
  AlignHorizontalJustifyEnd,
  AlignVerticalJustifyStart,
  AlignVerticalJustifyCenter,
  AlignVerticalJustifyEnd,
  AlignLeft,
  AlignCenter,
  AlignRight,
  Lock,
  Unlock,
  Eye,
  EyeOff,
  Plus,
  Link2,
  Play,
} from 'lucide-react'
import type { Editor } from './editor'
import { arrange } from './render'
import { devices, style, locate, view, type Style } from './model'
import { Btn, Icon, Field } from './ui'
export function Inspector({ e, close }: { e: Editor; close: () => void }) {
  const { anim, tab } = e,
    side = useRef<HTMLElement>(null)
  useEffect(() => {
    if (e.dynamicOpen && side.current) side.current.scrollTop = 0
  }, [e.dynamicOpen])
  const { n, device, change, patch } = e
  const num = (label: string, k: keyof Style, min?: number, max?: number) => (
    <Field label={label} value={n[k] as number} min={min} max={max} on={(v) => patch({ [k]: +v })} />
  )
  function options(k: keyof Style, values: string[], labels = values) {
    return (
      <select
        aria-label={t(k)}
        value={String(n[k])}
        onChange={(v) => patch({ [k]: k === 'weight' ? +v.target.value : v.target.value })}
      >
        {['font', 'weight'].includes(k) && !values.includes(String(n[k])) && (
          <option value={String(n[k])}>{String(n[k])}</option>
        )}
        {values.map((s, i) => (
          <option key={s} value={s}>
            {t(labels[i])}
          </option>
        ))}
      </select>
    )
  }
  function color(k: 'fill' | 'color' | 'stroke') {
    const c = n[k]
    return (
      <div className="row color">
        <label>
          <input
            type="color"
            value={c.startsWith('#') ? c.slice(0, 7) : '#ffffff'}
            onChange={(v) => patch({ [k]: v.target.value })}
          />
          {t(c === 'transparent' ? 'None' : c.slice(1).toUpperCase())}
        </label>
        {k === 'fill' ? (
          <button onClick={() => patch({ fill: 'transparent' })}>{t('Clear')}</button>
        ) : (
          num('%', 'opacity', 0, 100)
        )}
      </div>
    )
  }
  function align(i: number) {
    if (e.selected.length > 1) {
      const nodes = e.selected.map((a) => view(a, device)),
        axis = i < 3 ? 'x' : 'y',
        side = i < 3 ? 'w' : 'h',
        ratio = (i % 3) / 2
      const start = Math.min(...nodes.map((a) => a[axis])),
        end = Math.max(...nodes.map((a) => a[axis] + a[side]))
      e.edit((_, l) => {
        for (const a of nodes) {
          const item = locate(l, a.id)?.n
          if (item && !item.locked)
            style(item, device, { [axis]: Math.round(start + ratio * (end - start - a[side])) })
        }
      })
      return
    }
    const parent = locate(e.list, n.id)?.parent,
      b = parent && view(parent, device)
    const w = b?.w ?? devices[device],
      h = b?.h ?? arrange(e.list, device).height
    patch(i < 3 ? { x: Math.round(((w - n.w) * i) / 2) } : { y: Math.round(((h - n.h) * (i - 3)) / 2) })
  }
  return (
    <aside ref={side} className="right">
      <header>
        <button className={!anim ? 'tab' : ''} onClick={() => tab(false)}>
          {t('Design')}
        </button>
        <button className={anim ? 'tab' : ''} onClick={() => tab(true)}>
          {t('Animation')}
        </button>
        <i />
        <Btn title="Close properties" icon={PanelRightClose} run={close} />
      </header>
      {!n ? (
        <section>
          <h3>{e.page.sourcePath || e.page.customName ? e.page.name : t(e.page.name)}</h3>
          <p>{t('Select a layer to edit its properties.')}</p>
          <button onClick={() => e.show('Page settings')}>{t('Page settings')}</button>
        </section>
      ) : (
        <>
          <section className="identity">
            <Icon name={n.kind} />
            <strong>
              {e.ids.length > 1
                ? `${e.ids.length} ${t('selected')}`
                : n.origin || n.customName
                  ? n.name
                  : t(n.name)}
            </strong>
            <i />
            <Btn icon={n.locked ? Lock : Unlock} title="Lock" run={() => e.action('Lock')} />
            <Btn icon={n.hidden ? EyeOff : Eye} title="Hide" run={() => e.action('Hide')} />
          </section>
          {n.origin && e.p.source && (
            <button className="codeOrigin" onClick={() => e.show('Source Mode')}>
              {t(
                n.origin.code
                  ? 'Code Component · Edit source'
                  : t('Native Mode') + ' · ' + n.origin.tag + ' → ' + t('Source'),
              )}
            </button>
          )}
          {anim ? (
            <section>
              {isText(n) && <DynamicPanel key={n.id} e={e} />}
              <h3>{t('Animation')}</h3>
              <select
                aria-label={t('Effect')}
                value={n.effect}
                onChange={(v) =>
                  change({
                    effect: v.target.value,
                    trigger:
                      v.target.value === 'Parallax'
                        ? 'Scroll'
                        : v.target.value === 'Lift'
                          ? 'Hover'
                          : n.trigger,
                  })
                }
              >
                {[
                  'None',
                  'Fade',
                  'Slide',
                  'Scale',
                  'Rotate',
                  'Blur',
                  'Reveal',
                  'Lift',
                  'Parallax',
                  'Keyframes',
                ].map((a) => (
                  <option key={a} value={a}>
                    {t(a)}
                  </option>
                ))}
              </select>
              {n.effect !== 'Parallax' && (
                <>
                  <select
                    aria-label={t('Trigger')}
                    value={n.trigger}
                    onChange={(v) => change({ trigger: v.target.value })}
                  >
                    {['Load', 'Hover', 'Scroll'].map((a) => (
                      <option key={a} value={a}>
                        {t(a)}
                      </option>
                    ))}
                  </select>
                  <Field
                    label="Duration (ms)"
                    min={1}
                    value={n.duration}
                    on={(v) => change({ duration: +v })}
                  />
                  <Field label="Delay (ms)" min={0} value={n.delay} on={(v) => change({ delay: +v })} />
                </>
              )}
              <MotionEditor e={e} />
              <button onClick={() => e.show('Preview')}>
                <Play />
                {t('Preview')}
              </button>
              <Playback e={e} />
              <Timeline e={e} />
            </section>
          ) : (
            <>
              {n.entries && <WidgetSettings e={e} />}
              {device !== 'Desktop' && (
                <button
                  onClick={() =>
                    change({
                      overrides: { ...n.overrides, [device]: {} },
                      links: { ...n.links, [device]: {} },
                    })
                  }
                >
                  {t('Reset')} {t(device)} {t('styles')}
                </button>
              )}
              {!e.simple && (
                <section>
                  <h3>{t('Position')}</h3>
                  <div className="row align">
                    {[
                      AlignHorizontalJustifyStart,
                      AlignHorizontalJustifyCenter,
                      AlignHorizontalJustifyEnd,
                      AlignVerticalJustifyStart,
                      AlignVerticalJustifyCenter,
                      AlignVerticalJustifyEnd,
                    ].map((I, i) => (
                      <Btn
                        key={i}
                        title={t(['Left', 'Center X', 'Right', 'Top', 'Center Y', 'Bottom'][i])}
                        icon={I}
                        run={() => align(i)}
                      />
                    ))}
                  </div>
                  <div className="two">
                    {num('X', 'x')}
                    {num('Y', 'y')}
                    {num('W', 'w', 1)}
                    {num('H', 'h', 1)}
                    {num('∠', 'angle')}
                    {num('◜', 'radius', 0)}
                  </div>
                </section>
              )}
              {(['Heading', 'Text', 'Button', 'Paragraph', 'Input', 'Link', 'Icon'].includes(n.kind) ||
                n.text) && (
                <section>
                  <h3>{t('Typography')}</h3>
                  {options('font', [
                    'Inter',
                    'Arial',
                    'Georgia',
                    'Verdana',
                    'Courier New',
                    'Times New Roman',
                    ...fonts(e.p).map(fontId),
                  ])}
                  {num('Font Size', 'size', 1)}
                  {options(
                    'weight',
                    ['300', '400', '500', '540', '600', '700', '800'],
                    ['Light', 'Regular', 'Medium', 'Medium +', 'Semi Bold', 'Bold', 'Extra Bold'],
                  )}

                  <div className="two">
                    {num('↕ %', 'line', 1)}
                    {num('A↔', 'tracking')}
                  </div>

                  <div className="row format">
                    {[AlignLeft, AlignCenter, AlignRight].map((I, i) => (
                      <Btn
                        icon={I}
                        title={t(['Start', 'Middle', 'End'][i])}
                        key={i}
                        on={n.align === ['left', 'center', 'right'][i]}
                        run={() => patch({ align: (['left', 'center', 'right'] as const)[i] })}
                      />
                    ))}
                    <Btn
                      icon={Link2}
                      title="Set link"
                      on={!!n.href}
                      run={async () => {
                        const href = await promptText('Link URL or #section', n.href)
                        if (href !== null) change({ href })
                      }}
                    />
                  </div>
                </section>
              )}
              {isText(n) && <TextFill key={n.id + device} e={e} solid={color('color')} />}
              <section>
                <h3>
                  {t('Fill')}
                  <Btn title="Palette" icon={Plus} run={() => e.open('Libraries')} />
                </h3>
                {color(!isText(n) && n.text ? 'color' : 'fill')}
              </section>
              {(['Heading', 'Text', 'Button', 'Paragraph', 'Input', 'Link', 'Icon'].includes(n.kind) ||
                n.text) && (
                <section>
                  <h3>{t('Content')}</h3>
                  <textarea
                    key={n.id + e.activeText(n)}
                    defaultValue={e.activeText(n)}
                    onBlur={(v) => {
                      if (v.target.value !== e.activeText(n)) change({ text: v.target.value })
                    }}
                  />

                  <Field label="Link" value={n.href} on={(v) => change({ href: v })} />
                  <select
                    aria-label={t('Internal page')}
                    value=""
                    onChange={(v) => change({ href: v.target.value })}
                  >
                    <option value="">{t('Link to page…')}</option>
                    {e.p.pages.map((a) => (
                      <option key={a.id} value={'page:' + a.id}>
                        {a.sourcePath || a.customName ? a.name : t(a.name)}
                      </option>
                    ))}
                  </select>
                </section>
              )}
              {n.kind === 'Model' && (
                <section>
                  <h3>{t('3D model')}</h3>
                  <Field label="Orbit °" value={n.azimuth ?? 0} on={(v) => change({ azimuth: +v })} />
                  <Field
                    label="Polar °"
                    min={0}
                    max={180}
                    value={n.polar ?? 75}
                    on={(v) => change({ polar: +v })}
                  />
                  <Field
                    label="Exposure %"
                    min={0}
                    value={n.exposure ?? 100}
                    on={(v) => change({ exposure: +v })}
                  />
                  <button onClick={() => change({ spin: !n.spin })}>
                    {t('Auto rotate:')} {t(n.spin ? 'On' : 'Off')}
                  </button>
                  <Scene e={e} />
                </section>
              )}
              {['Image', 'SVG', 'Video', 'Video Background', 'Model'].includes(n.kind) && (
                <section>
                  <button onClick={() => e.show('Assets')}>{t('Choose asset')}</button>
                  <Field
                    label="URL"
                    value={/^(asset|data):/.test(n.src) ? '' : n.src}
                    on={(v) => change({ src: v })}
                  />
                </section>
              )}
              {['Input', 'Dropdown'].includes(n.kind) && (
                <section>
                  <Field
                    label="Field name"
                    value={n.fieldName ?? (n.kind === 'Input' ? 'email' : 'choice')}
                    on={(v) => change({ fieldName: v })}
                  />
                  {n.kind === 'Input' && (
                    <>
                      <select
                        value={n.inputType ?? 'email'}
                        onChange={(v) => change({ inputType: v.target.value })}
                      >
                        {['text', 'email', 'tel', 'number', 'date', 'url'].map((k) => (
                          <option key={k} value={k}>
                            {t(k)}
                          </option>
                        ))}
                      </select>
                      <button onClick={() => change({ required: n.required === false })}>
                        {t('Required:')} {t(n.required === false ? 'No' : 'Yes')}
                      </button>
                    </>
                  )}
                </section>
              )}
              {n.kind === 'Form' && (
                <section>
                  <Field label="POST URL" value={n.href} on={(v) => change({ href: v })} />
                </section>
              )}
              {!e.simple && (
                <>
                  <section>
                    <h3>{t('Layout')}</h3>
                    {e.list.includes(e.raw) &&
                      ['Frame', 'Group', 'Section', 'Container'].includes(n.kind) && (
                        <button onClick={() => e.edit((_, l) => convert(l, n.id))}>
                          {t(n.kind === 'Section' ? 'Convert to free frame' : 'Convert to section')}
                        </button>
                      )}
                    <small>{t('Width behavior')}</small>
                    {options('sizing', ['Fixed', 'Fill', 'Hug'])}
                    <div className="two">
                      {num('Min', 'minWidth', 0)}
                      {num('Max', 'maxWidth', 0)}
                    </div>
                    {options('layout', ['Free', 'Row', 'Column', 'Grid'])}
                    <div className="two">
                      {num('Gap', 'gap', 0)}
                      {num('Pad', 'padding', 0)}
                      {num('Cols', 'columns', 1)}
                      {num('Order', 'order')}
                      {num('Margin', 'margin')}
                    </div>
                    <small>{t('Main axis')}</small>
                    {options('justify', [
                      'flex-start',
                      'center',
                      'flex-end',
                      'space-between',
                      'space-around',
                      'space-evenly',
                    ])}
                    <small>{t('Cross axis')}</small>
                    {options('itemsAlign', ['flex-start', 'center', 'flex-end', 'stretch', 'baseline'])}
                    <div className="row">
                      <button onClick={() => patch({ wrap: !n.wrap })}>
                        {t('Wrap:')} {t(n.wrap ? 'On' : 'Off')}
                      </button>
                      <button onClick={() => patch({ clip: !n.clip })}>
                        {t('Clip:')} {t(n.clip ? 'On' : 'Off')}
                      </button>
                    </div>
                  </section>
                  <section>
                    <h3>{t('Appearance')}</h3>
                    {num('Opacity %', 'opacity', 0, 100)}
                    {num('Border', 'border', 0)}
                    {options('borderStyle', [
                      'solid',
                      'dashed',
                      'dotted',
                      'double',
                      'inset',
                      'outset',
                      'none',
                    ])}
                    {color('stroke')}
                    {num('Shadow', 'shadow', 0)}
                    {num('Blur', 'blur', 0)}
                    {options('fit', ['cover', 'contain', 'fill', 'scale-down'])}
                  </section>
                  <Appearance e={e} />
                </>
              )}
            </>
          )}
        </>
      )}
    </aside>
  )
}
