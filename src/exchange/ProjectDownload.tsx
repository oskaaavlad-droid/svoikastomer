import { t } from '../locales'
import { useEffect, useRef, useState } from 'react'
import { Download, FileArchive } from 'lucide-react'
import type { Project } from '../model'
import { exchange, openExchange } from './format'

// A download event is not observable from page JS. Keep a real user-activated link
// around for browsers that drop activation during compression or block auto-downloads.
type PickerWindow = Window & {
  showSaveFilePicker?: (options: { suggestedName: string }) => Promise<FileSystemFileHandle>
}
export function ProjectDownload({ project, wizard = false }: { project: Project; wizard?: boolean }) {
  const [status, setStatus] = useState(''),
    [error, setError] = useState(''),
    [file, setFile] = useState<{ url: string; blob: Blob }>()
  const link = useRef<HTMLAnchorElement>(null),
    alive = useRef(true)
  const name =
    (project.name
      .replace(/[\\/:*?"<>|\x00-\x1f]/g, '-')
      .trim()
      .slice(0, 140) || 'project') + '.ubbx'
  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
    }
  }, [])
  useEffect(() => {
    if (!file) return
    try {
      if (!link.current?.isConnected) throw Error('Download link unavailable')
      link.current.click()
    } catch (e) {
      setError('Automatic download failed: ' + String(e))
    }
    return () => {
      setTimeout(() => URL.revokeObjectURL(file.url), 60000)
    }
  }, [file])
  async function saveAs() {
    if (!file) return
    try {
      setError('')
      const handle = await (window as PickerWindow).showSaveFilePicker!({ suggestedName: name })
      const stream = await handle.createWritable()
      await stream.write(file.blob)
      await stream.close()
    } catch (e) {
      if (!(e instanceof DOMException && e.name === 'AbortError'))
        setError('Could not save file: ' + String(e))
    }
  }
  async function prepare() {
    setError('')
    setFile(undefined)
    setStatus('Packaging project and resources…')
    try {
      await new Promise((resolve) => setTimeout(resolve, 40))
      const bytes = await exchange(project)
      setStatus('Checking archive integrity…')
      await openExchange(bytes)
      if (!alive.current) return
      const blob = new Blob([new Uint8Array(bytes)], { type: 'application/octet-stream' })
      if (!blob.size || blob.size !== bytes.length) throw Error('Incomplete archive')
      setFile({ url: URL.createObjectURL(blob), blob })
    } catch (err) {
      setError('Cannot prepare .ubbx: ' + String(err))
    } finally {
      setStatus('')
    }
  }
  return (
    <>
      <button className={wizard ? 'primary' : ''} disabled={!!status} onClick={prepare}>
        {wizard ? <Download /> : <FileArchive />}
        {t(wizard ? 'Download .ubbx' : 'Save project (.ubbx)')}
      </button>
      {status && (
        <div role="status">
          {t(status)} <progress />
        </div>
      )}
      {error && (
        <p className="issue" role="alert">
          {t(error)}
        </p>
      )}
      {file && (
        <div className="downloadFallback" role="status">
          {t('Archive verified ·')} {file.blob.size.toLocaleString()}{' '}
          {t('bytes. If downloading did not start,')}{' '}
          <a ref={link} download={name} href={file.url}>
            {t('download')} {name} {t('directly')}
          </a>
          {t('. If blocked, open Builder in a separate tab and allow downloads.')}{' '}
          {window.top === window && (window as PickerWindow).showSaveFilePicker && (
            <button onClick={saveAs}>{t('Save as…')}</button>
          )}
        </div>
      )}
    </>
  )
}
