import { isText } from './dynamic/config'
import { fitChange } from './textFit'
import { routeName, basePath } from './paths'
import { t, language, setLanguage } from './locales'
import { fontCss } from './media'
import { Dialogs } from './Dialogs'
import { useState, useEffect } from 'react'
import {
  Code2,
  Undo2,
  Redo2,
  Eye,
  Settings,
  CloudCheck,
  MousePointer2,
  PanelsTopLeft,
  Upload,
} from 'lucide-react'
import { transformLayers, type Project } from './model'
import { useEditor } from './editor'
import { Sidebar } from './Sidebar'
import { Inspector } from './Inspector'
import { Canvas } from './Canvas'
import { Btn, Arrow } from './ui'
export function App({ initial }: { initial: Project }) {
  const [lang, switchLang] = useState(language)
  const e = useEditor(initial),
    { p, modal, show } = e,
    [right, display] = useState(true),
    [leftW, left] = useState(212),
    [rightW, rw] = useState(278)
  useEffect(() => {
    if (modal === 'UBB Converter' && routeName() !== 'converter')
      window.history.replaceState(null, '', basePath + 'converter/')
    if (!modal && ['start', 'converter'].includes(routeName()))
      window.history.replaceState(null, '', basePath)
  }, [modal])
  useEffect(() => {
    function key(v: KeyboardEvent) {
      if (document.querySelector('dialog.ask,dialog.textLibrary')) return
      if (v.key === 'Escape' && modal) return
      if (v.key === 'Escape') {
        show('')
        e.toolSet('Select')
        return
      }
      if (modal || /INPUT|TEXTAREA|SELECT/.test((v.target as HTMLElement).tagName)) return
      if ((v.ctrlKey || v.metaKey) && v.shiftKey && ['Period', 'Comma'].includes(v.code) && isText(e.n)) {
        v.preventDefault()
        e.commit(
          transformLayers(e.p, e.page.id, e.ids, e.device, (b) =>
            isText(b) ? fitChange(b, { size: Math.max(1, b.size + (v.code === 'Period' ? 1 : -1)) }) : {},
          ),
        )
        return
      }
      if (v.key.startsWith('Arrow') && e.n) {
        v.preventDefault()
        const amount = v.shiftKey ? 10 : 1
        const axis = ['ArrowLeft', 'ArrowRight'].includes(v.key) ? 'x' : 'y'
        e.commit(
          transformLayers(e.p, e.page.id, e.ids, e.device, (b) => ({
            [axis]: b[axis] + amount * (['ArrowLeft', 'ArrowUp'].includes(v.key) ? -1 : 1),
          })),
        )
        return
      }
      const cmd =
        v.ctrlKey || v.metaKey
          ? (
              {
                z: v.shiftKey ? 'Redo' : 'Undo',
                y: 'Redo',
                c: 'Copy',
                v: 'Paste',
                g: v.shiftKey ? 'Ungroup' : 'Group',
                d: 'Duplicate',
                a: 'Select all',
                s: 'Save',
                k: 'Commands',
              } as Record<string, string>
            )[v.key.toLowerCase()]
          : ['Backspace', 'Delete'].includes(v.key)
            ? 'Delete'
            : ''
      if (cmd) {
        v.preventDefault()
        if (cmd === 'Commands') show(cmd)
        else if (cmd === 'Save') e.write()
        else e.action(cmd)
      }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  })
  function divider(r = false) {
    return (
      <div
        className="divider"
        onPointerDown={(v) => {
          const start = v.clientX
          document.onpointermove = (a) =>
            (r ? rw : left)(
              Math.min(
                420,
                Math.max(r ? 240 : 155, (r ? rightW : leftW) + (a.clientX - start) * (r ? -1 : 1)),
              ),
            )
          document.onpointerup = () => (document.onpointermove = null)
        }}
      />
    )
  }
  return (
    <>
      <style>{fontCss(p)}</style>
      <div className="top">
        <div
          className="brand"
          role="button"
          tabIndex={0}
          title={t('Start · Projects')}
          onClick={() => show('Projects')}
          onKeyDown={(ev) => {
            if (ev.key === 'Enter') show('Projects')
          }}
        >
          <svg width="30" height="30" viewBox="0 0 32 32">
            <path
              fill="currentColor"
              d="M2 3h8v14c0 9 12 9 12 0V3h8v14C30 35 2 35 2 17zM12 3h8v13a4 4 0 0 1-8 0z"
            />
          </svg>
          <div>
            UBILART<small>BUILDER</small>
          </div>
        </div>
        <em />
        <button className="name" onClick={() => show('Projects')}>
          {p.name}
          <Arrow />
        </button>
        <Btn
          title={t(e.status + ' · Save')}
          icon={CloudCheck}
          run={() => {
            e.write()
            e.say('Saving project')
          }}
        >
          {t(e.status)}
        </Btn>
        {p.pages.length > 1 && (
          <select
            className="pagePicker"
            aria-label={t('Current page')}
            value={e.page.id}
            onChange={(v) => {
              e.go(v.target.value)
              e.select([])
            }}
          >
            {p.pages.map((a) => (
              <option key={a.id} value={a.id}>
                {a.sourcePath || a.customName ? a.name : t(a.name)}
              </option>
            ))}
          </select>
        )}
        <div className="modes">
          {['Free Canvas', 'Sections'].map((m, i) => (
            <Btn
              key={m}
              icon={i ? PanelsTopLeft : MousePointer2}
              title={t(m)}
              on={e.mode === m}
              run={() => {
                e.modeSet(m)
                e.toolSet('Select')
                e.open(i ? 'Sections' : 'Layers')
              }}
            >
              {t(m)}
            </Btn>
          ))}
        </div>
        <i />
        <Btn title="Undo" disabled={!e.canUndo} icon={Undo2} run={() => e.history()} />
        <Btn title="Redo" disabled={!e.canRedo} icon={Redo2} run={() => e.history(true)} />
        <em />
        {p.source && <Btn icon={Code2} title="Source Mode" run={() => show('Source Mode')} />}
        <select
          className="language"
          aria-label={t('Language')}
          value={lang}
          onChange={(v) => {
            setLanguage(v.target.value)
            switchLang(language())
          }}
        >
          <option value="ru">{t('language.ru')}</option>
          <option value="en">{t('language.en')}</option>
        </select>
        <Btn icon={Settings} title="Project settings" run={() => show('Project settings')} />
        <Btn icon={Eye} title="Preview" run={() => show('Preview')}>
          {t('Preview')}
        </Btn>
        <button className="primary" onClick={() => show('Export')}>
          <Upload />
          {t('Export')}
        </button>
      </div>
      <div
        className="workspace"
        style={{ '--left': leftW + 'px', '--right': rightW + 'px' } as React.CSSProperties}
      >
        <Sidebar e={e} />
        {e.panel && divider()}
        <Canvas e={e} expand={right ? undefined : () => display(true)} />
        {right && (
          <>
            {divider(true)}
            <Inspector e={e} close={() => display(false)} />
          </>
        )}
      </div>
      {modal && <Dialogs e={e} key={modal} />}
      {e.notice && <div className="toast">{t(e.notice)}</div>}
    </>
  )
}
