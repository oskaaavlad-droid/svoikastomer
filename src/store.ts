import { migrate, uid, type Project } from './model'
const db = new Promise<IDBDatabase>((resolve, reject) => {
  const req = indexedDB.open('ubilart', 2)
  req.onupgradeneeded = () => {
    const d = req.result
    if (!d.objectStoreNames.contains('projects')) d.createObjectStore('projects', { keyPath: 'id' })
    const s = d.createObjectStore('history', { keyPath: 'id' })
    s.createIndex('project', 'project')
  }
  req.onsuccess = () => {
    const d = req.result
    d.onversionchange = () => d.close()
    resolve(d)
  }
  req.onerror = () => reject(req.error)
})
function result<T>(req: IDBRequest<T>) {
  return new Promise<T>((resolve, reject) => {
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}
function done(tx: IDBTransaction) {
  return new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve()
    tx.onabort = () => reject(tx.error)
  })
}
export async function load(): Promise<Project[]> {
  const rows = await result((await db).transaction('projects').objectStore('projects').getAll())
  return rows.map(migrate)
}
export async function save(p: Project) {
  const tx = (await db).transaction('projects', 'readwrite')
  tx.objectStore('projects').put(p)
  await done(tx)
  try {
    localStorage.setItem('active', p.id)
  } catch {
    /* IndexedDB has already committed. */
  }
}
export type Revision = { id: string; project: string; time: number; name: string; doc: Project }
export async function revisions(id: string): Promise<Revision[]> {
  const rows: Revision[] = await result(
    (await db).transaction('history').objectStore('history').index('project').getAll(id),
  )
  return rows.sort((a, b) => b.time - a.time)
}
const last = new Map<string, number>()
export async function snapshot(doc: Project, name = '') {
  if (!name && Date.now() - (last.get(doc.id) ?? 0) < 60000) return
  const tx = (await db).transaction('history', 'readwrite'),
    s = tx.objectStore('history')
  const req = s.index('project').getAll(doc.id)
  req.onsuccess = () => {
    const rows: Revision[] = req.result.filter((a) => !a.name).sort((a, b) => b.time - a.time)
    if (!name && rows.length && Date.now() - rows[0].time < 60000) return
    const time = Date.now()
    s.put({ id: uid(), project: doc.id, doc, time, name })
    if (!name) for (const r of rows.slice(9)) s.delete(r.id)
  }
  await done(tx)
  if (!name) last.set(doc.id, Date.now())
}
export async function forget(id: string) {
  const tx = (await db).transaction('history', 'readwrite')
  tx.objectStore('history').delete(id)
  await done(tx)
}
