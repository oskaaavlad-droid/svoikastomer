import { t } from './locales'
import { promptText, confirmAction } from './ask'
import { useState, useEffect } from 'react'
import { revisions, forget, snapshot, type Revision } from './store'
import { migrate } from './model'
import type { Editor } from './editor'
import { Trash2, History as Clock } from 'lucide-react'
import { Btn } from './ui'
export function History({ e }: { e: Editor }) {
  const [rows, list] = useState<Revision[]>([]),
    [msg, warn] = useState('')
  function refresh() {
    revisions(e.p.id)
      .then(list)
      .catch(() => warn('Could not read history'))
  }
  useEffect(refresh, [e.p.id])
  return (
    <>
      <button
        onClick={async () => {
          const name = await promptText('Version name')
          if (name)
            try {
              await snapshot(e.p, name)
              refresh()
            } catch {
              warn('Cannot save revision. Check available storage.')
            }
        }}
      >
        <Clock />
        {t('Save named version')}
      </button>
      <p>{t(msg || 'Last 10 automatic snapshots and all named versions on this device.')}</p>
      {rows.map((r) => (
        <div key={r.id} className="row">
          <div>
            {r.name === 'Before restore' ? t(r.name) : r.name || t('Autosave')}
            <br />
            <small>{new Date(r.time).toLocaleString(document.documentElement.lang)}</small>
          </div>
          <i />
          <button
            onClick={async () => {
              if (!(await confirmAction('Restore this version? Your current state will be backed up.')))
                return
              try {
                await snapshot(e.p, 'Before restore')
                const p = migrate(r.doc)
                e.commit(p)
                e.select([])
                e.go(p.pages[0].id)
                e.show('')
              } catch {
                warn('Could not restore safely')
              }
            }}
          >
            {t('Restore')}
          </button>
          <Btn
            title="Remove version"
            icon={Trash2}
            run={async () => {
              if (await confirmAction('Delete version?')) forget(r.id).then(refresh)
            }}
          />
        </div>
      ))}
    </>
  )
}
