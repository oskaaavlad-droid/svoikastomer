import { matchesMedia } from './mediaCheck.ts'
import { flat, migrate, type Project } from '../model.ts'
import { b64, check, decode, pack, pathCheck, text, unpack, utf8, type Files } from './archive.ts'
import type { SourceTree } from './types.ts'
const json = (v: unknown) => utf8(JSON.stringify(v))
export const hash = async (bytes: Uint8Array) =>
  b64(new Uint8Array(await crypto.subtle.digest('SHA-256', new Uint8Array(bytes))))
const format = 'UBILART BUILDER EXCHANGE'
const category = (type: string) => (type === 'image/svg+xml' ? 'icons' : type.split('/')[0] + 's')
export function sourceFiles(tree: SourceTree, original = false) {
  const files: Files = new Map(tree.original.map((a) => [pathCheck(a.path), decode(a.base64)]))
  if (!original)
    for (const c of tree.changes) {
      if (!files.has(c.path)) throw Error('Unknown source path')
      files.set(c.path, utf8(c.text))
    }
  return check(files)
}
export function validate(p: Project) {
  p = migrate(p)
  if (p.fidelity !== undefined && typeof p.fidelity !== 'boolean') throw Error('Invalid fidelity setting')
  for (const a of p.assets) {
    const mime = a.url.slice(5, a.url.indexOf(';'))
    if (!matchesMedia(decode(a.url.slice(a.url.indexOf(',') + 1)), mime))
      throw Error('Invalid media content: ' + a.name)
  }
  if (typeof p.id !== 'string' || !p.id) throw Error('Invalid project ID')
  for (const pg of p.pages) {
    if (pg.paper && !/^(transparent|#[a-f0-9]{6}(?:[a-f0-9]{2})?|rgba?\([0-9., ]+\))$/i.test(pg.paper))
      throw Error('Invalid page color')
    if (pg.sourceHash && typeof pg.sourceHash !== 'string') throw Error('Invalid page hash')
  }
  const assets = new Set(p.assets.map((a) => 'asset:' + a.id))
  for (const n of flat([...p.pages.flatMap((pg) => pg.layers), ...p.components])) {
    if (
      n.origin &&
      (typeof n.origin.path !== 'string' ||
        typeof n.origin.tag !== 'string' ||
        !Number.isInteger(n.origin.index))
    )
      throw Error('Invalid source mapping')
    for (const ref of [
      n.src,
      n.background,
      ...Object.values(n.overrides).map((s) => s.background ?? ''),
      ...(['Image Gallery', 'Carousel'].includes(n.kind) ? (n.entries ?? []) : []),
    ])
      if (ref.startsWith('asset:') && !assets.has(ref)) throw Error('Missing resource: ' + ref)
  }
  if (p.source) {
    const files = sourceFiles(p.source)
    for (const pg of p.pages)
      if (pg.sourcePath && !files.has(pg.sourcePath)) throw Error('Missing source: ' + pg.sourcePath)
    const r = p.source.report
    if (
      !r ||
      ![r.files, r.dependencies, r.pages, r.notes, r.components, r.unused, r.unknown].every(Array.isArray) ||
      !r.pages.length ||
      !r.pages.every((x) => files.has(x)) ||
      r.files.length !== files.size ||
      !r.files.every((f) => files.get(f.path)?.length === f.size && typeof f.kind === 'string') ||
      ![...r.notes, ...r.unused, ...r.unknown, ...r.components].every((v) => typeof v === 'string') ||
      !r.dependencies.every(
        (d) => files.has(d.from) && [d.reason, d.ref, d.target].every((v) => typeof v === 'string'),
      ) ||
      !r.dependencies.every((d) => ['missing', 'unresolved', 'local', 'external'].includes(d.state))
    )
      throw Error('Invalid report')
  }
  return p
}
export async function exchange(p: Project) {
  validate(p)
  const files: Files = new Map()
  const { source, assets, ...body } = p
  const lookup = new Map(source?.original.map((a) => [a.path, a.base64]))
  const reused = new Set<string>()
  const rows = assets.map(({ url, ...meta }, i) => {
    const mime = url.slice(5, url.indexOf(';')),
      path = `assets/${category(mime)}/${i}.${mime.split('/')[1].replace('+xml', '')}`
    const encoded = url.slice(url.indexOf(',') + 1)
    if (lookup.get(meta.name) === encoded && !reused.has(meta.name)) {
      reused.add(meta.name)
      return { ...meta, mime, path: 'source/' + meta.name }
    }
    files.set(path, decode(encoded))
    return { ...meta, mime, path }
  })
  files.set('document.json', json({ ...body, assets: rows }))
  if (source) {
    for (const [path, data] of sourceFiles(source, true)) files.set('source/' + path, data)
    for (const c of source.changes) files.set('changes/' + c.path, utf8(c.text))
    files.set('metadata/import-report.json', json(source.report))
    files.set('metadata/dependencies.json', json(source.report.dependencies))
    files.set(
      'components/imported/index.json',
      json(
        flat(p.pages.flatMap((a) => a.layers))
          .filter((n) => n.origin?.code)
          .map((n) => ({ id: n.id, ...n.origin })),
      ),
    )
  }
  files.set('components/native/index.json', json(p.components.map((a) => ({ id: a.id, name: a.name }))))
  files.set(
    'metadata/compatibility.json',
    json({ documentVersion: p.version, requiresSource: !!source, notes: source?.report.notes ?? [] }),
  )
  const contents = []
  for (const [path, bytes] of files) contents.push({ path, bytes: bytes.length, sha256: await hash(bytes) })
  files.set(
    'manifest.json',
    json({
      format,
      version: 1,
      editorVersion: '1.0.0',
      documentVersion: p.version,
      id: p.id,
      name: p.name,
      pages: p.pages.map((a) => a.id),
      imported: !!source,
      contents,
    }),
  )
  return pack(files)
}
export async function openExchange(bytes: Uint8Array) {
  const files = await unpack(bytes)
  function read(key: string) {
    const file = files.get(key)
    if (!file) throw Error('Required file missing: ' + key)
    return JSON.parse(text(file))
  }
  const m = read('manifest.json')
  if (
    m.format !== format ||
    m.version !== 1 ||
    typeof m.editorVersion !== 'string' ||
    !m.id ||
    typeof m.name !== 'string' ||
    !Array.isArray(m.contents) ||
    !Array.isArray(m.pages) ||
    typeof m.imported !== 'boolean'
  )
    throw Error('Invalid or unsupported UBBX manifest')
  const seen = new Set(['manifest.json'])
  for (const row of m.contents) {
    const data = files.get(row.path)
    if (!data || seen.has(row.path) || data.length !== row.bytes || (await hash(data)) !== row.sha256)
      throw Error('Integrity check failed: ' + row.path)
    seen.add(row.path)
  }
  if (seen.size !== files.size) throw Error('Unlisted files in archive')
  const doc = read('document.json'),
    compat = read('metadata/compatibility.json')
  if (!Array.isArray(read('components/native/index.json'))) throw Error('Invalid component list')
  if (
    doc.source ||
    doc.version !== m.documentVersion ||
    compat.documentVersion !== doc.version ||
    m.imported !== compat.requiresSource ||
    doc.id !== m.id ||
    doc.name !== m.name ||
    JSON.stringify(doc.pages.map((pg: { id: string }) => pg.id)) !== JSON.stringify(m.pages)
  )
    throw Error('Manifest and document disagree')
  let expanded = 0
  const assetPaths = new Set<string>()
  const assetIds = new Set<string>()
  doc.assets = doc.assets.map(({ mime, path, ...meta }: { mime: string; path: string; name: string }) => {
    const data = files.get(path)
    if (
      !data?.length ||
      (expanded += data.length) > 96 * 1024 * 1024 ||
      assetPaths.has(path) ||
      (!path.startsWith('assets/' + category(mime) + '/') &&
        !(m.imported && path === 'source/' + meta.name)) ||
      !/^(image|model|font|video)\/[a-z0-9.+-]+$/i.test(mime)
    )
      throw Error('Invalid asset: ' + path)
    assetPaths.add(path)
    const id = (meta as { id?: string }).id
    if (id) {
      if (assetIds.has(id)) throw Error('Duplicate asset ID')
      assetIds.add(id)
    }
    return { ...meta, url: `data:${mime};base64,` + b64(data) }
  })
  if (m.imported) {
    const tree: SourceTree = { original: [], changes: [], report: read('metadata/import-report.json') }
    if (
      !Array.isArray(read('components/imported/index.json')) ||
      JSON.stringify(read('metadata/dependencies.json')) !== JSON.stringify(tree.report.dependencies)
    )
      throw Error('Inconsistent import metadata')
    for (const [path, data] of files) {
      if (path.startsWith('source/'))
        tree.original.push({ path: pathCheck(path.slice(7)), base64: b64(data) })
      if (path.startsWith('changes/')) tree.changes.push({ path: pathCheck(path.slice(8)), text: text(data) })
    }
    doc.source = tree
  }
  return validate(doc)
}
