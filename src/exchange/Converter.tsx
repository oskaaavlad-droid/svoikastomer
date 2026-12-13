import { FilePicker } from '../ui'
import { t } from '../locales'
import { useRef, useState, useMemo, useEffect } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  Check,
  FileArchive,
  FolderOpen,
  ShieldCheck,
  Layers,
  UploadCloud,
  FileCode2,
  RefreshCw,
  ScanLine,
} from 'lucide-react'
import { site } from '../export'
import Fidelity from './Fidelity'
import { ProjectDownload } from './ProjectDownload'
import type { Project } from '../model'
import { analyze } from './analyze'
import { sandbox } from './sandbox'
import { check, limits, readSite, type Files } from './archive'
import { convert, type Options } from './convert'
import { exchange, openExchange } from './format'
import type { Report } from './types'
import './exchange.css'
const steps = [
  'Upload site',
  'File analysis',
  'Compatibility',
  'Repair files',
  'Source preview',
  'Import settings',
  'Conversion',
  'Review project',
  'Download UBBX',
]
export function ReportView({ report: r }: { report: Report }) {
  const [tab, choose] = useState('Found')
  const groups: Record<string, string[]> = {
    Found: r.files.map(
      (f) => `${t(f.kind.toUpperCase())} · ${f.path} · ${Math.ceil(f.size / 1024)} ${t('KB')}`,
    ),
    Missing: [],
    Folders: [
      ...new Set(
        r.files.map((f) => (f.path.includes('/') ? f.path.slice(0, f.path.lastIndexOf('/') + 1) : './')),
      ),
    ],
    Unused: r.unused.map((k) => k + ' · No static link from an HTML page'),
    Unknown: r.unknown.map((k) => k + ' · Unrecognized file type; preserved as supplied'),
    Review: [...r.notes],
    External: [],
    Links: [],
    Components: r.components,
  }
  for (const d of r.dependencies)
    groups[{ missing: 'Missing', external: 'External', unresolved: 'Review', local: 'Links' }[d.state]].push(
      `${d.target}   ←   ${d.from} · ${d.reason}`,
    )
  return (
    <div className="report">
      <div className="stats">
        {[
          ['Files', r.files.length],
          ['HTML pages', r.pages.length],
          ['Missing', groups.Missing.length],
          ['External', groups.External.length],
        ].map(([label, v]) => (
          <div key={label}>
            <strong>{v}</strong>
            {t(String(label))}
          </div>
        ))}
      </div>
      <div className="reportTabs">
        {Object.entries(groups).map(([name, rows]) => (
          <button key={name} className={name === tab ? 'active' : ''} onClick={() => choose(name)}>
            {t(name)} {rows.length}
          </button>
        ))}
      </div>
      <div className="reportRows">
        {groups[tab].length ? (
          groups[tab].map((s, i) => <div key={i}>{t(s)}</div>)
        ) : (
          <p>{t('No entries in this category.')}</p>
        )}
      </div>
    </div>
  )
}
export function StaticView({ files, path }: { files: Files; path: string }) {
  const value = useMemo(() => {
    try {
      return sandbox(files, path).html
    } catch {
      return ''
    }
  }, [files, path])
  return value ? (
    <iframe title={t('Original site')} sandbox="" srcDoc={value} />
  ) : (
    <p>{t('Static preview unavailable. Files are preserved.')}</p>
  )
}
export default function Converter({ open }: { open: (p: Project) => void }) {
  const [step, set] = useState(0),
    [files, store] = useState<Files>(new Map()),
    [report, result] = useState<Report>(),
    [error, warn] = useState(''),
    [status, update] = useState(''),
    [project, ready] = useState<Project>(),
    [bundle, save] = useState<number>(),
    [options, opt] = useState<Options>({
      entry: '',
      name: '',
      layout: true,
      responsive: true,
      animations: true,
      fidelity: true,
    }),
    [page, select] = useState(''),
    [original, compare] = useState(false),
    [live, setLive] = useState(false),
    [mobile, narrow] = useState(false),
    [over, hover] = useState(false)
  const zip = useRef<HTMLInputElement>(null),
    folder = useRef<HTMLInputElement>(null)
  const running = step === 1 || step === 6
  useEffect(() => {
    folder.current?.setAttribute('webkitdirectory', '')
  }, [step])
  function refresh(data: Files) {
    const r = analyze(data)
    store(data)
    result(r)
    const first = r.pages[0] ?? ''
    select(first)
    opt((old) => ({ ...old, entry: r.pages.includes(old.entry) ? old.entry : first }))
    ready(undefined)
    save(undefined)
  }
  async function upload(items: File[], dir = false) {
    if (!items.length) return
    warn('')
    set(1)
    update('Reading archive and resolving local paths…')
    try {
      const data = await readSite(items, dir)
      opt({
        ...options,
        entry: '',
        name: dir ? items[0].webkitRelativePath.split('/')[0] : items[0].name.replace(/\.zip$/i, ''),
      })
      refresh(data)
      set(2)
    } catch (err) {
      warn(String(err))
      set(0)
    }
  }
  async function repair(path: string, file?: File) {
    if (!file) return
    try {
      if (file.size > limits.file) throw Error('File exceeds 32 MiB')
      const next = new Map(files)
      next.set(path, new Uint8Array(await file.arrayBuffer()))
      refresh(check(next))
      warn('')
    } catch (err) {
      warn(String(err))
    }
  }
  async function start() {
    warn('')
    set(6)
    try {
      const doc = await convert(files, options, update)
      update('Verifying exchange archive…')
      const data = await exchange(doc)
      const checked = await openExchange(data)
      ready(checked)
      save(data.length)
      select(options.entry)
      compare(false)
      setLive(!!checked.fidelity)
      set(7)
    } catch (err) {
      warn(String(err))
      set(5)
    }
  }
  const missing = [...new Set(report?.dependencies.filter((d) => d.state === 'missing').map((d) => d.target))]
  const preview = step === 4 || step === 7
  return (
    <div className="converterBody">
      <div className="wizardNav">
        <strong>{t('WORKFLOW')}</strong>
        {steps.map((s, i) => (
          <div key={i} className={step === i ? 'now' : step > i ? 'done' : ''}>
            <span>{step > i ? <Check /> : i + 1}</span>
            {t(s)}
          </div>
        ))}
        <i />
        <p>
          <ShieldCheck />
          {t('Local processing')}
          <br />
          {t('No uploads to servers')}
        </p>
      </div>
      <div className="wizardMain">
        <div className="wizardScroll" key={step}>
          <small>
            {t('STEP')} {step + 1} / 9
          </small>
          <h2>
            {t(
              [
                'Convert an existing site',
                'Analyzing files',
                'Compatibility report',
                'Resolve missing files',
                'Original site',
                'Conversion settings',
                'Building your project',
                'Check the result',
                'Your project is ready',
              ][step],
            )}
          </h2>
          {error && (
            <p className="issue" role="alert">
              {t(error)}
            </p>
          )}
          {step === 0 && (
            <>
              <p>
                {t(
                  'Turn an HTML website into an editable UBILART project. Original files stay inside your .ubbx.',
                )}
              </p>
              <div
                className={'dropzone ' + (over ? 'over' : '')}
                onDragOver={(v) => {
                  v.preventDefault()
                  hover(true)
                }}
                onDragLeave={() => hover(false)}
                onDrop={(v) => {
                  v.preventDefault()
                  hover(false)
                  upload(Array.from(v.dataTransfer.files))
                }}
              >
                <div className="fileIcon">
                  <FileArchive />
                </div>
                <h3>{t('Drop your website ZIP here')}</h3>
                <p>{t('Or choose a folder containing your site files.')}</p>
                <div className="row">
                  <button className="primary" onClick={() => zip.current?.click()}>
                    <UploadCloud />
                    {t('Choose ZIP')}
                  </button>
                  <button onClick={() => folder.current?.click()}>
                    <FolderOpen />
                    {t('Choose folder')}
                  </button>
                </div>
                <input
                  ref={zip}
                  hidden
                  aria-label={t('Website ZIP')}
                  type="file"
                  accept=".zip"
                  onChange={(v) => upload(Array.from(v.target.files ?? []))}
                />
                <input
                  hidden
                  multiple
                  aria-label={t('Website folder')}
                  ref={folder}
                  type="file"
                  onChange={(v) => upload(Array.from(v.target.files ?? []), true)}
                />
              </div>
              <p className="limits">
                {t('HTML · CSS · JS · Images · Video · Fonts · 3D')}
                <br />
                {t('Up to 1,500 entries, 32 MiB per file, 96 MiB unpacked.')}
              </p>
            </>
          )}
          {running && (
            <div className="processing">
              <ScanLine />
              {t(status)}
              <progress />
            </div>
          )}
          {step === 2 && report && (
            <>
              {!report.pages.length && (
                <p className="issue">
                  {t('No readable HTML. Include your built index.html, not just application sources.')}
                </p>
              )}
              <p>
                {t(
                  'Static analysis only. Dynamic imports and generated paths may need manual review. Unused files are retained.',
                )}
              </p>
              <ReportView report={report} />
            </>
          )}
          {step === 3 && (
            <>
              <p>
                {t(
                  'Attach the corresponding file to its exact path. The dependency graph is recalculated after each repair.',
                )}
              </p>
              {!missing.length ? (
                <h3>
                  <Check /> {t('No missing local files')}
                </h3>
              ) : (
                missing.map((path) => (
                  <div className="repair" key={path}>
                    <strong>{path}</strong>
                    <p>
                      {report?.dependencies
                        .filter((a) => a.target === path)
                        .map((d) => d.from + ' · ' + t(d.reason))
                        .join(', ')}
                    </p>
                    <FilePicker
                      aria-label={t('Repair ' + path)}
                      type="file"
                      onChange={(v) => repair(path, v.target.files?.[0])}
                    />
                  </div>
                ))
              )}
            </>
          )}
          {preview && report && (
            <>
              <div className="previewbar">
                <select aria-label={t('Preview page')} value={page} onChange={(v) => select(v.target.value)}>
                  {report.pages.map((path) => (
                    <option key={path} value={path}>
                      {path}
                    </option>
                  ))}
                </select>
                {step === 7 && (
                  <button onClick={() => setLive(!live)}>
                    {t(live ? 'Static comparison' : 'Original Fidelity Mode')}
                  </button>
                )}
                {step === 7 && !live && (
                  <button onClick={() => compare(!original)}>
                    {t(original ? 'Show native' : 'Show original')}
                  </button>
                )}
                <button onClick={() => narrow(!mobile)}>{t(mobile ? 'Full width' : 'Mobile')}</button>
              </div>
              <div className="sample" style={{ width: mobile ? 390 : '100%' }}>
                {step === 7 && live && project ? (
                  <Fidelity key={page} project={project} path={page} width={0} />
                ) : step === 4 || original || !project ? (
                  <StaticView files={files} path={page} />
                ) : (
                  <iframe
                    title={t('Native result')}
                    sandbox="allow-scripts"
                    srcDoc={
                      site(
                        project,
                        project.pages.find((pg) => pg.sourcePath === page)!,
                      ).html
                    }
                  />
                )}
              </div>
              <p>
                {t(
                  step === 7
                    ? `${project?.source?.report.native} ${t('native layers')} · ${project?.source?.report.code} ${t('code components')}. `
                    : '',
                )}
                {t(
                  step === 7 && live
                    ? 'Run trusted source to check animations and compare against the original.'
                    : 'Static preview: source scripts and remote resources are disabled.',
                )}
              </p>
              {step === 7 && project?.source && (
                <details>
                  <summary>{t('Conversion notes')}</summary>
                  {project.source.report.notes.map((s, i) => (
                    <p key={i}>{t(s)}</p>
                  ))}
                </details>
              )}
            </>
          )}
          {step === 5 && (
            <div className="wizardSettings">
              <label>
                {t('Project name')}
                <input value={options.name} onChange={(v) => opt({ ...options, name: v.target.value })} />
              </label>
              <label>
                {t('Home page')}
                <select value={options.entry} onChange={(v) => opt({ ...options, entry: v.target.value })}>
                  {report?.pages.map((path) => (
                    <option key={path} value={path}>
                      {path}
                    </option>
                  ))}
                </select>
              </label>
              {(
                [
                  ['fidelity', 'Original Fidelity Mode · hybrid preview and ZIP by default'],
                  ['responsive', 'Sample all four breakpoints'],
                  ['layout', 'Recognize Flexbox and CSS Grid'],
                  ['animations', 'Map simple CSS animations'],
                ] as const
              ).map(([k, title]) => (
                <label key={k}>
                  <input
                    type="checkbox"
                    checked={options[k]}
                    onChange={(v) => opt({ ...options, [k]: v.target.checked })}
                  />
                  {t(title)}
                </label>
              ))}
              <p>
                {t(
                  'Native layouts are approximations of the static HTML. Original markup, scripts and all supplied dependencies are preserved. No build scripts run.',
                )}
              </p>
            </div>
          )}
          {step === 8 && project && bundle && (
            <div className="dropzone">
              <div className="fileIcon">
                <FileCode2 />
              </div>
              <h3>
                {project.name}
                {t('.ubbx')}
              </h3>
              <p>
                {project.pages.length} {t('pages ·')} {files.size} {t('source files ·')}{' '}
                {(bundle / 1024).toFixed(1)} {t('KB')}
                <br />
                {t('Archive verified · SHA-256')}
              </p>
              <ProjectDownload project={project} wizard />
              <button onClick={() => open(project)}>
                <Layers />
                {t('Open in Builder')}
              </button>
            </div>
          )}
        </div>
        {step > 0 && !running && (
          <div className="wizardFoot">
            <button
              onClick={() => {
                warn('')
                set(step === 2 ? 0 : step === 7 ? 5 : step - 1)
              }}
            >
              <ArrowLeft />
              {t('Back')}
            </button>
            <i />
            {step === 8 ? (
              <button onClick={() => set(0)}>
                <RefreshCw />
                {t('Convert another site')}
              </button>
            ) : (
              <button
                className="primary"
                disabled={!report?.pages.length || (step === 5 && !options.name.trim())}
                onClick={() => {
                  warn('')
                  if (step === 5) start()
                  else set(step + 1)
                }}
              >
                {t(
                  step === 5
                    ? 'Convert site'
                    : step === 3 && missing.length
                      ? 'Continue with missing files'
                      : 'Continue',
                )}
                <ArrowRight />
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
