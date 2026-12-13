import { FilePicker } from './ui'
import { t } from './locales'
import { confirmAction, promptText } from './ask'
import { Source } from './Source'
import { History } from './History'
import { Assets } from './Assets'
import { lazy, Suspense, useRef, useState, useEffect } from 'react'
import { FileInput, FileArchive, FolderOpen, X, Plus, Download, Copy, Code, FileJson } from 'lucide-react'
import { type Editor } from './editor'
import { load, save } from './store'
import { devices } from './model'
import { project, uid, migrate, type Project } from './model'
import { starter } from './templates'
import { site, archive, download } from './export'
import { Btn, Field } from './ui'
import { ProjectDownload } from './exchange/ProjectDownload'
import { openExchange, validate } from './exchange/format'
import { limits, pack } from './exchange/archive'
const Fidelity = lazy(() => import('./exchange/Fidelity'))
const Converter = lazy(() => import('./exchange/Converter'))
const SourceMode = lazy(() => import('./exchange/SourceMode'))
export function Dialogs({ e }: { e: Editor }) {
  const { modal, show, p, page } = e,
    ref = useRef<HTMLDialogElement>(null),
    frame = useRef<HTMLIFrameElement>(null),
    [ps, list] = useState<Project[]>([]),
    [query, q] = useState(''),
    [recent, showRecent] = useState(false),
    [error, warn] = useState(''),
    [width, setWidth] = useState(e.device === 'Desktop' ? 0 : devices[e.device]),
    [busy, wait] = useState(false),
    [live, setLive] = useState(!!(p.fidelity && p.source && (modal === 'Export' || page.sourcePath)))
  const upload = useRef<HTMLInputElement>(null)
  const full = modal === 'UBB Converter' || modal === 'Source Mode'
  const preview = modal === 'Preview'
  const close = async () => {
    if (
      ref.current?.querySelector('[data-dirty=true]') &&
      !(await confirmAction('Discard unsaved source changes?'))
    )
      return
    show('')
  }
  useEffect(() => {
    ref.current?.showModal()
    if (modal === 'Projects')
      load()
        .then(list)
        .catch(() => warn('Cannot load projects'))
    const listener = (v: MessageEvent) => {
      if (
        v.source === frame.current?.contentWindow &&
        typeof v.data === 'string' &&
        v.data.startsWith('#page-')
      ) {
        const dest = p.pages[+v.data.slice(6)]
        if (dest) {
          e.go(dest.id)
          e.select([])
        }
      }
    }
    window.addEventListener('message', listener)
    return () => window.removeEventListener('message', listener)
  }, [])
  function setting(k: 'name' | 'slug' | 'description') {
    return (
      <Field
        label={k}
        value={page[k]}
        on={(s) => e.edit((d) => (d.pages.find((a) => a.id === page.id)![k] = s))}
      />
    )
  }
  async function switchTo(next: Project) {
    try {
      await save(p)
      e.switchTo(next)
    } catch {
      warn('Save failed. Export a backup before switching.')
    }
  }
  return (
    <dialog
      ref={ref}
      className={
        full
          ? 'exchange'
          : preview
            ? 'preview'
            : modal === 'Source'
              ? 'source'
              : modal === 'Projects'
                ? 'launcher'
                : ''
      }
      onCancel={(event) => {
        event.preventDefault()
        close()
      }}
    >
      <header>
        {full && <FileInput />}
        {t(modal)}
        {modal === 'Source Mode' && <button onClick={close}>{t('Native Mode')}</button>}
        {preview && page.sourcePath && p.source && (
          <button onClick={() => setLive(!live)}>
            {t(live ? 'Native preview' : 'Original Fidelity Mode')}
          </button>
        )}
        {preview && (
          <select
            className="previewSize"
            aria-label={t('Preview width')}
            value={width}
            onChange={(v) => setWidth(+v.target.value)}
          >
            <option value="0">{t('Full width')}</option>
            {Object.entries(devices).map(([d, w]) => (
              <option key={d} value={w}>
                {t(d)} · {w}
              </option>
            ))}
          </select>
        )}
        <i />
        <Btn icon={X} title="Close" run={close} />
      </header>
      {error && (
        <p role="alert" className="issue">
          {t(error)}
        </p>
      )}
      {full && (
        <Suspense fallback={<p>{t('Opening workspace…')}</p>}>
          {modal === 'UBB Converter' ? <Converter open={switchTo} /> : p.source ? <SourceMode e={e} /> : null}
        </Suspense>
      )}
      {modal === 'History' && <History e={e} />}
      {modal === 'Projects' && (
        <>
          <div className="projectActions">
            <button
              onClick={async () => {
                const s = await promptText('New project name')
                if (s) switchTo(project(s))
              }}
            >
              <Plus />
              {t('New blank project')}
            </button>
            <button title={t('Load website (.ubbx)')} disabled={busy} onClick={() => upload.current?.click()}>
              <FileArchive />
              {t(busy ? 'Checking project…' : 'Load website (.ubbx)')}
            </button>
            <input
              hidden
              type="file"
              ref={upload}
              accept=".ubbx"
              aria-label={t('Open UBBX')}
              onChange={async (ev) => {
                const file = ev.target.files?.[0]
                ev.target.value = ''
                if (!file) return
                warn('')
                wait(true)
                try {
                  if (file.size > limits.input) throw Error('Maximum archive size: 100 MiB')
                  const doc = await openExchange(new Uint8Array(await file.arrayBuffer()))
                  await switchTo({ ...doc, id: uid() })
                } catch (err) {
                  warn(String(err))
                } finally {
                  wait(false)
                }
              }}
            />
            <button title={t('Convert an existing site')} onClick={() => show('UBB Converter')}>
              <FileInput />
              {t('Import HTML project · UBB Converter')}
            </button>
            <button title={t('Open existing project')} onClick={() => showRecent(!recent)}>
              <FolderOpen />
              {t('Open existing project')}
            </button>
          </div>
          {!recent && (
            <>
              <button onClick={() => switchTo(starter())}>{t('New Forma template')}</button>
              <button onClick={() => switchTo({ ...p, id: uid(), name: p.name + ' copy' })}>
                <Copy />
                {t('Duplicate project')}
              </button>
              {t('Import project JSON')}
              <FilePicker
                type="file"
                accept=".json"
                onChange={async (v) => {
                  try {
                    const f = v.target.files?.[0]
                    if (f) {
                      if (f.size > limits.input) throw Error('File too large')
                      switchTo({ ...validate(migrate(JSON.parse(await f.text()))), id: uid() })
                    }
                  } catch {
                    warn('Cannot read project')
                  }
                }}
              />
            </>
          )}
          <h3 className="recent">{t('On this device')}</h3>
          {ps.map((a) => (
            <button key={a.id} disabled={p.id === a.id} onClick={() => switchTo(a)}>
              <FolderOpen />
              {a.name}
            </button>
          ))}
        </>
      )}
      {modal === 'Project settings' && (
        <>
          <Field label="Project name" value={p.name} on={(s) => e.edit((d) => (d.name = s))} />
          <h3>{t('Breakpoints · max width')}</h3>
          {['Laptop', 'Tablet', 'Mobile'].map((name, i) => (
            <Field
              key={i}
              label={name}
              value={p.breakpoints[i]}
              min={(p.breakpoints[i + 1] ?? 199) + 1}
              max={(p.breakpoints[i - 1] ?? 3001) - 1}
              on={(v) => e.edit((d) => (d.breakpoints[i] = +v))}
            />
          ))}
          <button onClick={() => e.simplify(!e.simple)}>
            {t('Interface:')} {t(e.simple ? 'Beginner' : 'Professional')} {t('· Switch')}
          </button>
          <button onClick={() => show('Page settings')}>{t('Page settings')}</button>
          <button onClick={() => show('History')}>{t('Version history')}</button>
          <button onClick={() => show('Projects')}>{t('Manage projects')}</button>
        </>
      )}
      {modal === 'Page settings' && (
        <>
          {setting('name')}
          {setting('slug')}
          {setting('description')}
          <Field
            label="SEO title"
            value={page.title ?? ''}
            on={(s) => e.edit((d) => (d.pages.find((a) => a.id === page.id)!.title = s))}
          />
          <Field
            label="Canonical URL"
            value={page.canonical ?? ''}
            on={(s) => e.edit((d) => (d.pages.find((a) => a.id === page.id)!.canonical = s))}
          />
          <button
            onClick={() => e.edit((d) => (d.pages.find((a) => a.id === page.id)!.noindex = !page.noindex))}
          >
            {t('Search indexing:')} {t(page.noindex ? 'Blocked' : 'Allowed')}
          </button>
          {t('Page transition')}
          <select
            aria-label={t('Page transition')}
            value={page.transition ?? 'None'}
            onChange={(v) =>
              e.edit((d) => (d.pages.find((a) => a.id === page.id)!.transition = v.target.value))
            }
          >
            {['None', 'Fade', 'Slide', 'Scale', 'Reveal'].map((k) => (
              <option key={k} value={k}>
                {t(k)}
              </option>
            ))}
          </select>
          <p>{t('The first page is always index.html.')}</p>
        </>
      )}
      {modal === 'Commands' && (
        <>
          <input autoFocus placeholder={t('Search commands…')} onChange={(v) => q(v.target.value)} />
          {[
            'UBB Converter',
            'Projects',
            'Assets',
            'Export',
            'Preview',
            'Page settings',
            'Copy',
            'Paste',
            'Duplicate',
            'Select all',
            'Undo',
            'Redo',
            'Group',
            'Ungroup',
            'Delete',
          ]
            .filter((k) => t(k).toLowerCase().includes(query.toLowerCase()))
            .map((k) => (
              <button
                key={k}
                onClick={() => {
                  if (
                    ['UBB Converter', 'Projects', 'Assets', 'Export', 'Preview', 'Page settings'].includes(k)
                  )
                    show(k)
                  else {
                    e.action(k)
                    close()
                  }
                }}
              >
                {t(k)}
              </button>
            ))}
        </>
      )}
      {modal === 'Assets' && <Assets e={e} />}
      {modal === 'Export' && (
        <>
          {p.source && (
            <>
              <select
                aria-label={t('Website output')}
                disabled={busy}
                value={live ? 'hybrid' : 'native'}
                onChange={(v) => setLive(v.target.value === 'hybrid')}
              >
                <option value="hybrid">{t('Original Fidelity · hybrid')}</option>
                <option value="native">{t('Native layers only')}</option>
              </select>
              <p>
                {t(
                  live
                    ? 'Includes original scripts, source files and compatible desktop edits. Review all files before publishing. New layers and structural changes require native export.'
                    : 'Native layers only. Source animations and scripts are not included.',
                )}
              </p>
            </>
          )}
          <button
            className="primary"
            disabled={busy}
            onClick={async () => {
              wait(true)
              warn('')
              try {
                if (live && p.source) {
                  if (!(await confirmAction('Export supplied source and scripts? Only run code you trust.')))
                    return
                  const { hybrid } = await import('./exchange/hybrid')
                  const result = await hybrid(p)
                  warn(result.warnings.join(' · '))
                  download(p.name + '-fidelity.zip', pack(result.files))
                } else download(p.name + '.zip', await archive(p))
              } catch (err) {
                warn(String(err))
              } finally {
                wait(false)
              }
            }}
          >
            <Download />
            {t(busy ? 'Building…' : 'Download website ZIP')}
          </button>
          <ProjectDownload project={p} />
          {p.source && (
            <>
              <button onClick={() => show('Source Mode')}>
                <Code />
                {t('Source Mode · Original & hybrid ZIP')}
              </button>
              <p>{t('Save UBBX to keep both versions. View source shows generated native files.')}</p>
            </>
          )}
          <button onClick={() => download(p.name + '.json', JSON.stringify(p))}>
            <FileJson />
            {t('Project JSON')}
          </button>
          <button onClick={() => show('Source')}>
            <Code />
            {t('View source')}
          </button>
          <p>{t('Uploaded media is bundled. External media links still require an internet connection.')}</p>
        </>
      )}
      {modal === 'Source' && <Source p={p} index={p.pages.indexOf(page)} />}
      {preview && live && page.sourcePath && p.source && (
        <Suspense fallback={<p>{t('Loading preview…')}</p>}>
          <Fidelity key={page.id} project={p} path={page.sourcePath} width={width} />
        </Suspense>
      )}
      {preview && !(live && page.sourcePath && p.source) && (
        <iframe
          style={{ width: width || '100%', margin: 'auto', maxWidth: '100%' }}
          ref={frame}
          sandbox="allow-scripts allow-forms"
          title={t('Site preview')}
          srcDoc={site(p, page).html}
        />
      )}
    </dialog>
  )
}
