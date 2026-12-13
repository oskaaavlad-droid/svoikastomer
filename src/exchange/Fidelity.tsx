import { t } from '../locales'
import { useState, useEffect } from 'react'
import type { Project } from '../model'
import { sourceFiles } from './format'
import { hybrid } from './hybrid'
import { liveDocument } from './live'

export default function Fidelity({
  project,
  path,
  width,
}: {
  project: Project
  path: string
  width: number
}) {
  const [active, start] = useState(false),
    [original, compare] = useState(false),
    [fonts, allowFonts] = useState(false),
    [result, set] = useState<{ html: string; notes: string[] }>(),
    [error, warn] = useState('')
  useEffect(() => {
    if (!active) return
    let current = true
    set(undefined)
    warn('')
    async function build() {
      const { files, warnings } = original
        ? { files: sourceFiles(project.source!, true), warnings: [] }
        : await hybrid(project)
      const { html, blocked } = await liveDocument(files, path, fonts)
      if (current)
        set({ html, notes: [...warnings, ...blocked.map((url) => 'Unavailable in preview: ' + url)] })
    }
    build().catch((e) => {
      if (current) warn(String(e))
    })
    return () => {
      current = false
    }
  }, [active, original, fonts, path, project])
  return (
    <div className="fidelity">
      {!active ? (
        <div className="trustSource">
          <strong>{t('Original Fidelity Mode')}</strong>
          <p>
            {t(
              'Run the supplied HTML, CSS and JavaScript in an isolated frame. Only run projects you trust. External scripts and API calls are blocked. For server dependencies use the fidelity ZIP.',
            )}
          </p>
          <label>
            <input type="checkbox" checked={fonts} onChange={(v) => allowFonts(v.target.checked)} />{' '}
            {t('Allow Google Fonts network requests')}
          </label>
          <button className="primary" onClick={() => start(true)}>
            {t('Run trusted source')}
          </button>
        </div>
      ) : (
        <>
          <div className="compareSource">
            <b>
              {t(original ? 'Original' : 'Hybrid')} · {path}
            </b>
            <button onClick={() => compare(!original)}>
              {t(original ? 'Compare hybrid' : 'Compare original')}
            </button>
            <button onClick={() => start(false)}>{t('Stop')}</button>
          </div>
          {error ? (
            <p role="alert" className="issue">
              {t(error)}
            </p>
          ) : result ? (
            <>
              {!!result.notes.length && (
                <details>
                  <summary>
                    {result.notes.length} {t('preview notes')}
                  </summary>
                  {result.notes.map((s, i) => (
                    <div key={i}>{t(s)}</div>
                  ))}
                </details>
              )}
              <iframe
                key={original ? 'original' : 'hybrid'}
                sandbox="allow-scripts"
                referrerPolicy="no-referrer"
                title={t(original ? 'Live original' : 'Live hybrid')}
                style={{ width: width || '100%', maxWidth: '100%', margin: '0 auto' }}
                srcDoc={result.html}
              />
            </>
          ) : (
            <p>{t('Preparing isolated preview…')}</p>
          )}
        </>
      )}
    </div>
  )
}
