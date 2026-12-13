import { t } from './locales'
import { useEffect, useState } from 'react'
import { buildFiles } from './export'
import type { Project } from './model'
export function Source({ p, index }: { p: Project; index: number }) {
  const [files, set] = useState<Record<string, Uint8Array>>({}),
    [path, choose] = useState(''),
    [error, warn] = useState('')
  useEffect(() => {
    buildFiles(p)
      .then((f) => {
        set(f)
        choose(Object.keys(f).filter((s) => s.endsWith('.html'))[index])
      })
      .catch((err) => warn(String(err)))
  }, [p, index])
  if (!path) return <p>{t(error || 'Preparing source files…')}</p>
  return (
    <>
      <select value={path} onChange={(ev) => choose(ev.target.value)}>
        {Object.keys(files)
          .filter((s) => /\.html$|\.css$|^js\/script.js$/.test(s))
          .map((k) => (
            <option key={k} value={k}>
              {k}
            </option>
          ))}
      </select>
      <textarea readOnly spellCheck={false} value={new TextDecoder().decode(files[path])} />
    </>
  )
}
