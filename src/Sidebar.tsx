import { t } from './locales'
import { promptText, confirmAction } from './ask'
import { Thumbnail } from './SectionCard'
import { Components } from './Components'
import { Libraries } from './Libraries'
import { place } from './Assets'
import { useState } from 'react'
import {
  FileInput,
  Code2,
  Layers,
  Shapes,
  LayoutTemplate,
  Box,
  Images,
  Files,
  Library,
  Search,
  Plus,
  Lock,
  EyeOff,
  Eye,
  House,
  PanelLeftClose,
  Copy,
  Trash2,
  Settings2,
  ChevronsDownUp,
} from 'lucide-react'
import { style, view, clone, page, flat, locate, type Layer } from './model'
import { Btn, Icon, Arrow } from './ui'
import type { Editor } from './editor'
import { elements, sections } from './templates'
export function Sidebar({ e }: { e: Editor }) {
  const [closed, toggle] = useState<string[]>(['Header', 'Portfolio', 'Contact']),
    [q, search] = useState(''),
    [find, finding] = useState(false)
  const { panel, open, ids, select, p } = e
  function tree(list: Layer[], depth = 0): React.ReactNode {
    return list.map((a) => {
      const b = view(a, e.device),
        shut = closed.includes(a.id) || closed.includes(a.name)
      if (q && !flat([a]).some((n) => match(n.name))) return null
      return (
        <div key={a.id}>
          <div
            className={'layer ' + (ids.includes(a.id) ? 'chosen ' : '') + (b.hidden ? 'dim' : '')}
            style={{ paddingLeft: depth * 16 + 4 }}
            draggable
            onDragStart={(v) => v.dataTransfer.setData('layer', a.id)}
            onDragOver={(v) => v.preventDefault()}
            onDrop={(v) => {
              const id = v.dataTransfer.getData('layer')
              if (id && id !== a.id)
                e.edit((_, l) => {
                  const source = locate(l, id)!,
                    dest = locate(l, a.id)!
                  if (source.n.locked || locate(source.n.children, a.id)) return
                  source.list.splice(source.list.indexOf(source.n), 1)
                  if (
                    ['Group', 'Container', 'Frame', 'Section'].includes(a.kind) &&
                    source.n.kind !== 'Section'
                  )
                    dest.n.children.push(source.n)
                  else if (source.n.kind !== 'Section' || dest.list === l)
                    dest.list.splice(dest.list.indexOf(dest.n), 0, source.n)
                  else source.list.push(source.n)
                })
            }}
            onDoubleClick={async () => {
              const name = await promptText('Layer name', a.name)
              if (name) e.change({ name, customName: true }, a.id)
            }}
            onClick={(v) =>
              select(
                v.shiftKey ? (ids.includes(a.id) ? ids.filter((i) => i !== a.id) : [...ids, a.id]) : [a.id],
              )
            }
          >
            <span
              onClick={(v) => {
                v.stopPropagation()
                toggle(shut ? closed.filter((i) => i !== a.id && i !== a.name) : [...closed, a.id])
              }}
            >
              {!!a.children.length && <Arrow closed={shut} />}
            </span>
            <Icon name={a.kind} />
            <span>{a.origin || a.customName ? a.name : t(a.name)}</span>
            {a.locked && (
              <button
                title={t('Unlock')}
                onClick={(v) => {
                  v.stopPropagation()
                  e.change({ locked: false }, a.id)
                }}
              >
                <Lock />
              </button>
            )}
            <button
              title={t('Visibility')}
              className={b.hidden ? '' : 'peek'}
              onClick={(v) => {
                v.stopPropagation()
                e.edit((_, l) => style(locate(l, a.id)!.n, e.device, { hidden: !b.hidden }))
              }}
            >
              {b.hidden ? <EyeOff /> : <Eye />}
            </button>
          </div>
          {(!shut || q) && tree(a.children, depth + 1)}
        </div>
      )
    })
  }
  const match = (s: string) => (s + ' ' + t(s)).toLowerCase().includes(q.toLowerCase())
  return (
    <>
      <nav>
        {Object.entries({
          Layers,
          Elements: Shapes,
          Sections: LayoutTemplate,
          Components: Box,
          Assets: Images,
          Pages: Files,
          Libraries: Library,
        }).map(([k, I]) => (
          <Btn
            key={k}
            icon={I}
            title={t(k)}
            on={panel === k}
            run={() => {
              open(panel === k ? '' : k)
              search('')
              finding(false)
            }}
          >
            {t(k === 'Components' ? 'Comps' : k)}
          </Btn>
        ))}
        <i />
        {p.source && (
          <Btn icon={Code2} title="Edit original source" run={() => e.show('Source Mode')}>
            {t('Source')}
          </Btn>
        )}
        <Btn icon={FileInput} title="UBB Converter" run={() => e.show('UBB Converter')}>
          {t('Convert')}
        </Btn>
        <Btn icon={Search} title="Commands (Ctrl K)" run={() => e.show('Commands')} />
      </nav>
      {panel && (
        <aside>
          <header>
            {t(panel)}
            <i />
            <Btn
              title="Search"
              icon={Search}
              run={() => {
                finding(!find)
                search('')
              }}
            />
            <Btn icon={PanelLeftClose} title="Close panel" run={() => open('')} />
          </header>
          {find && (
            <input autoFocus placeholder={t('Search…')} value={q} onChange={(v) => search(v.target.value)} />
          )}
          {panel === 'Layers' ? (
            <>
              <button className="home" onClick={() => open('Pages')}>
                <House />
                {e.page.sourcePath || e.page.customName ? e.page.name : t(e.page.name)}
                <i />
                <Arrow />
              </button>
              <div className="tree">
                {tree(e.list)}
                {!e.list.length && (
                  <button onClick={() => open('Elements')}>
                    <Plus /> {t('Add element')}
                  </button>
                )}
              </div>
              <footer>
                <Btn
                  title="Collapse all"
                  icon={ChevronsDownUp}
                  run={() => toggle(closed.length ? [] : flat(e.list).map((a) => a.id))}
                />
                {flat(e.list).length} {t('layers')}
              </footer>
            </>
          ) : panel === 'Pages' ? (
            <>
              {p.pages
                .filter((a) => match(a.name))
                .map((a) => (
                  <div key={a.id} className="row">
                    <button
                      className={a.id === e.page.id ? 'active' : ''}
                      onClick={() => {
                        e.go(a.id)
                        select([])
                      }}
                    >
                      {a.sourcePath || a.customName ? a.name : t(a.name)}
                    </button>
                    <i />
                    <Btn
                      icon={Settings2}
                      title="Page settings"
                      run={() => {
                        e.go(a.id)
                        select([])
                        e.show('Page settings')
                      }}
                    />
                    <Btn
                      icon={Copy}
                      title="Duplicate page"
                      run={() =>
                        e.edit((d) =>
                          d.pages.push({
                            ...page(a.name + ' copy', a.layers.map(clone)),
                            description: a.description,
                            title: a.title,
                            canonical: a.canonical,
                            noindex: a.noindex,
                            transition: a.transition,
                            guides: structuredClone(a.guides),
                          }),
                        )
                      }
                    />
                    <Btn
                      icon={Trash2}
                      title="Delete page"
                      disabled={p.pages.length === 1}
                      run={async () => {
                        if (await confirmAction('Delete page?')) {
                          e.edit((d) => (d.pages = d.pages.filter((pg) => pg.id !== a.id)))
                          select([])
                        }
                      }}
                    />
                  </div>
                ))}
              <button
                onClick={async () => {
                  const name = await promptText('Page name')
                  if (name) {
                    const pg = { ...page(name), customName: true }
                    e.edit((d) => d.pages.push(pg))
                    e.go(pg.id)
                    select([])
                  }
                }}
              >
                <Plus /> {t('Add page')}
              </button>
            </>
          ) : panel === 'Components' ? (
            <Components e={e} q={q} />
          ) : panel === 'Assets' ? (
            <>
              <button onClick={() => e.show('Assets')}>
                <Images />
                {t('Manage assets')}
              </button>
              {p.assets
                .filter((a) => match(a.name))
                .map((a) => (
                  <button key={a.id ?? a.url} onClick={() => place(e, a)}>
                    {a.name}
                  </button>
                ))}
            </>
          ) : panel === 'Libraries' ? (
            <Libraries e={e} q={q} />
          ) : (
            <div className={panel === 'Sections' ? 'catalog' : 'tiles'}>
              {(panel === 'Sections' ? sections : elements).filter(match).map((k) => {
                const kind = panel === 'Sections' ? '+' + k : k
                return (
                  <button
                    aria-label={t(k)}
                    draggable
                    onDragStart={(v) => v.dataTransfer.setData('add', kind)}
                    key={k}
                    onClick={() => e.add(kind)}
                  >
                    {panel === 'Sections' ? (
                      <Thumbnail key={document.documentElement.lang} name={k} />
                    ) : (
                      <Icon name={k} />
                    )}
                    {t(k)}
                  </button>
                )
              })}
            </div>
          )}
        </aside>
      )}
    </>
  )
}
