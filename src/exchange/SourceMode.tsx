import { t } from '../locales'
import { parse } from 'parse5'
import { save as saveProject } from '../store'
import { useEffect, useRef, useMemo, useState } from 'react'
import { Code2, Download, Layers, Save } from 'lucide-react'
import type { Editor } from '../editor'
import { download } from '../export'
import { confirmAction } from '../ask'
import { sourceFiles } from './format'
import { analyze, editable, walk } from './analyze'
import { pack, text, utf8 } from './archive'
import { convert } from './convert'
import { hybrid } from './hybrid'
import { ReportView, StaticView } from './Converter'
import './exchange.css'
export default function SourceMode({ e }: { e: Editor }) {
  const { p } = e,
    tree = p.source!,
    files = useMemo(() => sourceFiles(tree), [tree]),
    names = [...files.keys()].filter(editable)
  const [path, select] = useState(e.raw?.origin?.path ?? e.page.sourcePath ?? names[0]),
    [tab, show] = useState('Code'),
    [error, warn] = useState(''),
    [busy, wait] = useState(false),
    [q, filter] = useState(''),
    [dirty, draft] = useState<string>()
  const home = tree.report.pages[0]
  const source = useMemo(() => {
    try {
      return text(files.get(path)!)
    } catch {
      return null
    }
  }, [files, path])
  const modified = dirty !== undefined && dirty !== source
  const editor = useRef<HTMLTextAreaElement>(null)
  const origin = e.raw?.origin
  useEffect(() => {
    if (
      !origin ||
      origin.path !== path ||
      origin.index < 0 ||
      tree.changes.some((c) => c.path === path) ||
      !source ||
      !editor.current
    )
      return
    const el = editor.current
    let index = 0
    try {
      walk(parse(source, { sourceCodeLocationInfo: true }), (node) => {
        if (index++ !== origin.index || node.tagName !== origin.tag) return
        const span = node.sourceCodeLocation?.startTag
        if (span) {
          el.focus()
          el.setSelectionRange(span.startOffset, span.endOffset)
          el.scrollTop = Math.max(
            0,
            (source.slice(0, span.startOffset).split('\n').length - 3) *
              parseFloat(getComputedStyle(el).lineHeight),
          )
        }
      })
    } catch {
      return
    }
  }, [origin, path, source, tree, tab])
  function save() {
    if (!modified || dirty === undefined) return
    const next = new Map(files)
    next.set(path, utf8(dirty))
    try {
      const report = analyze(next)
      if (!report.pages.length) throw Error('At least one readable HTML page is required')
      e.commit({
        ...p,
        source: {
          ...tree,
          changes: [...tree.changes.filter((c) => c.path !== path), { path, text: dirty }],
          report: { ...report, native: tree.report.native, code: tree.report.code },
        },
      })
      draft(undefined)
      warn('')
    } catch (err) {
      warn(String(err))
    }
  }
  async function rebuild() {
    if (
      !(await confirmAction(
        'Reconvert edited source as a new project? Native edits remain in the current project.',
      ))
    )
      return
    wait(true)
    try {
      const next = await convert(files, {
        entry: p.pages[0].sourcePath ?? home,
        name: p.name + ' · Source',
        responsive: true,
        layout: true,
        animations: true,
        fidelity: p.fidelity,
      })
      next.source = { ...tree, report: next.source!.report }
      await saveProject(p)
      e.switchTo(next)
    } catch (err) {
      warn(String(err))
    } finally {
      wait(false)
    }
  }
  async function output(mode: string) {
    try {
      if (
        !(await confirmAction(
          'This ZIP contains original code, including scripts. Only run it if you trust the source.',
        ))
      )
        return
      let data = sourceFiles(tree, mode === 'original')
      if (mode === 'hybrid') {
        const result = await hybrid(p)
        data = result.files
        warn(result.warnings.join('. '))
      }
      download(`${p.name}-${mode}.zip`, pack(data))
    } catch (err) {
      warn(String(err))
    }
  }
  return (
    <div className="converterBody" data-dirty={modified ? 'true' : 'false'}>
      <div className="wizardNav sources">
        <strong>{t('PROJECT FILES')}</strong>
        <input placeholder={t('Filter files')} value={q} onChange={(v) => filter(v.target.value)} />
        {names
          .filter((s) => s.toLowerCase().includes(q.toLowerCase()))
          .map((s) => (
            <button
              disabled={modified || busy}
              key={s}
              title={s}
              className={path === s ? 'active' : ''}
              onClick={() => {
                select(s)
                show('Code')
                draft(undefined)
              }}
            >
              <Code2 />
              {s}
              {t(tree.changes.some((c) => c.path === s) ? ' •' : '')}
            </button>
          ))}
      </div>
      <div className="wizardMain">
        <div className="wizardScroll codeView">
          <div className="reportTabs">
            {['Code', 'Static preview', 'Report', 'Export source'].map((s) => (
              <button
                disabled={modified || busy}
                className={tab === s ? 'active' : ''}
                key={s}
                onClick={() => show(s)}
              >
                {t(s)}
              </button>
            ))}
          </div>
          {error && <p className="issue">{t(error)}</p>}
          {tab === 'Code' ? (
            <>
              <strong>{path}</strong>
              <textarea
                ref={editor}
                aria-label={t('Source code')}
                readOnly={source === null || busy}
                value={dirty ?? source ?? t('File is not UTF-8')}
                onChange={(v) => draft(v.target.value)}
                spellCheck={false}
                onKeyDown={(ev) => {
                  if ((ev.ctrlKey || ev.metaKey) && ev.key === 's') {
                    ev.preventDefault()
                    save()
                  }
                }}
              />
              <small>
                {t(
                  'Source edits are stored separately from native layers. Reconvert to apply them visually. Original files remain unchanged.',
                )}
              </small>
            </>
          ) : tab === 'Static preview' ? (
            <StaticView files={files} path={tree.report.pages.includes(path) ? path : home} />
          ) : tab === 'Report' ? (
            <ReportView report={tree.report} />
          ) : (
            <>
              <h3>{t('Preserve original behavior')}</h3>
              <p>
                {t(
                  'All three downloads include supplied scripts. They run only when you open the exported website. Review the code before use.',
                )}
              </p>
              <button onClick={() => output('original')}>
                <Download />
                {t('Original files ZIP')}
              </button>
              <button onClick={() => output('source')}>
                <Download />
                {t('Edited source ZIP')}
              </button>
              <button onClick={() => output('hybrid')}>
                <Download />
                {t('Source + native edits ZIP')}
              </button>
              <p>
                {t(
                  'Hybrid export maps plain text, basic desktop styles and compatible media to the original tags. Patches are skipped for edited HTML files until reconversion. New, removed or reordered layers and breakpoint edits require the native website export.',
                )}
              </p>
            </>
          )}
        </div>
        <div className="wizardFoot">
          <button disabled={modified || busy} onClick={rebuild}>
            <Layers />
            {t(busy ? 'Converting…' : 'Reconvert as copy')}
          </button>
          <i />
          {modified && <button onClick={() => draft(undefined)}>{t('Discard')}</button>}
          <button className="primary" disabled={!modified} onClick={save}>
            <Save />
            {t('Save source')}
          </button>
        </div>
      </div>
    </div>
  )
}
