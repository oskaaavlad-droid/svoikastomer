import { uid } from './model'
const types: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  svg: 'image/svg+xml',
  gif: 'image/gif',
  mp4: 'video/mp4',
  webm: 'video/webm',
  woff: 'font/woff',
  woff2: 'font/woff2',
  gltf: 'model/gltf+json',
  glb: 'model/gltf-binary',
  bin: 'application/octet-stream',
}
export const accept = Object.keys(types)
  .map((ext) => '.' + ext)
  .join(',')
const ext = (file: File) => file.name.split('.').pop()?.toLowerCase() ?? ''
function data(file: Blob, mime: string): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!mime || !file.size) return reject(Error('Unsupported or empty file'))
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result).replace(/^data:[^;]*;/, `data:${mime};`))
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(file)
  })
}
// glTF sidecars are selected together; never fetch missing files from untrusted model URLs.
export async function readMedia(files: File[]) {
  const used = new Set<File>()
  const urls = new Map<File, Promise<string>>()
  function url(file: File) {
    if (!urls.has(file)) urls.set(file, data(file, types[ext(file)]))
    return urls.get(file)!
  }
  for (const file of files.filter((f) => ext(f) === 'gltf')) {
    const json = JSON.parse(await file.text())
    if (!json.asset?.version?.startsWith('2.')) throw Error('Expected glTF 2.0')
    for (const x of [...(json.buffers ?? []), ...(json.images ?? [])]) {
      if (!x.uri || x.uri.startsWith('data:')) continue
      const name = decodeURIComponent(x.uri.split('/').pop())
      const found = files.filter((f) => f.name === name && f !== file)
      if (found.length !== 1) throw Error(`Select the model and its dependency: ${name}`)
      used.add(found[0])
      x.uri = await url(found[0])
    }
    urls.set(file, data(new Blob([JSON.stringify(json)]), types.gltf))
  }
  return Promise.all(
    files
      .filter((f) => !used.has(f))
      .map(async (file) => {
        if (ext(file) === 'bin') throw Error('Select .bin together with a .gltf model')
        return { name: file.name, id: uid(), url: await url(file) }
      }),
  )
}
