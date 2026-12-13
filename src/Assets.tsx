import { FilePicker } from './ui'
import { t } from './locales'
import { confirmAction } from './ask'
import { useState } from 'react'
import { Trash2 } from 'lucide-react'
import { flat, layer } from './model'
import type { Editor } from './editor'
import { mediaType, assetRef, Model, fontId, type Asset } from './media'
import { Field, Btn } from './ui'
import { readMedia, accept } from './files'
export function place(e: Editor, a: Asset) {
  const kind = mediaType(a.url),
    src = assetRef(a)
  if (kind === 'Font') {
    if (!e.n?.text) return e.say('Select a text layer first')
    e.patch({ font: fontId(a) })
  } else if (e.n?.kind === 'Video Background' && kind === 'Video') e.change({ src })
  else if (e.n?.entries && ['Image Gallery', 'Carousel'].includes(e.n.kind) && kind === 'Image')
    e.change({ entries: [...e.n.entries, src] })
  else if (['Image', 'Video', 'SVG', 'Model'].includes(e.n?.kind)) e.change({ kind, src })
  else e.add(kind, undefined, layer(kind, 0, 0, 400, 300, { src, name: a.name }))
  e.show('')
}
export function Assets({ e }: { e: Editor }) {
  const [query, q] = useState(''),
    [type, filter] = useState('All'),
    [error, warn] = useState('')
  const [busy, wait] = useState(false)
  async function upload(input: HTMLInputElement, index = -1) {
    const files = Array.from(input.files ?? [])
    input.value = ''
    if (!files.length) return
    warn('')
    wait(true)
    try {
      const assets = await readMedia(files)
      if (!input.isConnected) return
      if (
        index >= 0 &&
        (assets.length !== 1 || mediaType(assets[0].url) !== mediaType(e.p.assets[index].url))
      )
        return warn('Choose one replacement of the same category')
      e.edit((d) => {
        if (index < 0) d.assets.push(...assets)
        else {
          const prev = d.assets[index],
            url = assets[0].url
          if (!prev.id)
            for (const a of flat([...d.pages.flatMap((pg) => pg.layers), ...d.components]))
              if (a.src === prev.url) a.src = url
          d.assets[index] = { ...prev, url }
        }
      })
    } catch (error) {
      warn(String(error))
    } finally {
      wait(false)
    }
  }
  return (
    <>
      {t('Images, video, GLB, glTF with its files, or web fonts')}
      <FilePicker type="file" multiple disabled={busy} accept={accept} onChange={(v) => upload(v.target)} />
      {busy && <p>{t('Reading media…')}</p>}
      {error && <p>{t(error)}</p>}
      <input placeholder={t('Search…')} onChange={(v) => q(v.target.value)} />
      <select onChange={(v) => filter(v.target.value)}>
        {['All', 'Image', 'Video', 'Model', 'Font'].map((kind) => (
          <option key={kind} value={kind}>
            {t(kind)}
          </option>
        ))}
      </select>
      {e.p.assets.map((a, i) => {
        const { name, url } = a,
          k = mediaType(url)
        if ((type !== 'All' && type !== k) || !name.toLowerCase().includes(query.toLowerCase())) return null
        return (
          <fieldset disabled={busy} key={a.id ?? i} className="asset">
            {k === 'Video' ? (
              <video controls src={url} />
            ) : k === 'Model' ? (
              <Model src={url} n={layer('Model')} />
            ) : k === 'Font' ? (
              <div style={{ fontFamily: fontId(a), fontSize: 28 }}>{t('Forma 0123')}</div>
            ) : (
              <img src={url} />
            )}
            <Field
              label={Math.round((url.length * 0.75) / 1024) + ' KB'}
              value={name}
              on={(v) => e.edit((d) => (d.assets[i].name = v))}
            />
            <div className="row">
              <button disabled={k === 'Font' && !e.n?.text} onClick={() => place(e, a)}>
                {t('Use asset')}
              </button>
              <Btn
                icon={Trash2}
                title="Remove from library"
                run={async () => {
                  const used = flat([...e.p.pages.flatMap((pg) => pg.layers), ...e.p.components]).some(
                    (n) =>
                      n.src === assetRef(a) ||
                      n.entries?.includes(assetRef(a)) ||
                      n.background === assetRef(a) ||
                      Object.values(n.overrides).some((o) => o.background === assetRef(a)) ||
                      n.font.split(',').some((s) => s.trim() === fontId(a)) ||
                      Object.values(n.overrides).some((o) =>
                        o.font?.split(',').some((s) => s.trim() === fontId(a)),
                      ),
                  )
                  if (used) return warn('This asset is in use. Replace it or remove its layers first.')
                  if (await confirmAction('Remove from library?')) e.edit((d) => d.assets.splice(i, 1))
                }}
              />
            </div>
            {t('Replace')}
            <FilePicker
              type="file"
              multiple
              disabled={busy}
              accept={accept}
              onChange={(v) => upload(v.target, i)}
            />
          </fieldset>
        )
      })}
    </>
  )
}
