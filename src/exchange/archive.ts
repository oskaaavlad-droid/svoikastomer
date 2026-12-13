import { zipSync } from 'fflate'
export type Files = Map<string, Uint8Array>
const MB = 1024 * 1024
export const limits = { count: 1500, file: 32 * MB, total: 96 * MB, input: 100 * MB }
export const utf8 = (s: string) => new TextEncoder().encode(s)
export const text = (bytes: Uint8Array) => new TextDecoder('utf-8', { fatal: true }).decode(bytes)
export function pathCheck(path: string) {
  if (
    !path ||
    path.length > 600 ||
    /[\\:\x00-\x1f<>"|?*]/.test(path) ||
    /%(?:2f|5c|2e|00)/i.test(path) ||
    path
      .split('/')
      .some(
        (s) =>
          !s ||
          /[. ]$/.test(s) ||
          ['__proto__', 'constructor', 'prototype'].includes(s) ||
          /^(con|aux|nul|prn|com\d|lpt\d)(\.|$)/i.test(s),
      )
  )
    throw Error('Unsafe or invalid path: ' + path)
  return path
}
export function check(files: Files) {
  if (!files.size || files.size > limits.count) throw Error('Expected 1–1500 files')
  let total = 0
  const seen = new Set<string>()
  for (const [path, bytes] of files) {
    const k = pathCheck(path).normalize().toLowerCase()
    if (seen.has(k)) throw Error('Duplicate path: ' + path)
    seen.add(k)
    total += bytes.length
    if (bytes.length > limits.file || total > limits.total)
      throw Error('Exceeds 32 MiB per file or 96 MiB total')
  }
  return files
}
export function pack(files: Files) {
  return zipSync(Object.fromEntries(check(files)), { level: 4 })
}
const table = Uint32Array.from({ length: 256 }, (_, i) => {
  for (let j = 0; j < 8; j++) i = i & 1 ? 0xedb88320 ^ (i >>> 1) : i >>> 1
  return i
})
function crc(bytes: Uint8Array) {
  let c = -1
  for (const b of bytes) c = table[(c ^ b) & 255] ^ (c >>> 8)
  return ~c >>> 0
}
// Parse the directory before inflating. The stream is independently bounded even if the size field lies.
async function inflate(bytes: Uint8Array, size: number) {
  const reader = new Blob([new Uint8Array(bytes)])
    .stream()
    .pipeThrough(new DecompressionStream('deflate-raw'))
    .getReader()
  const result = new Uint8Array(size)
  let pos = 0
  while (true) {
    const { value, done } = await reader.read()
    if (done) break
    if (value.length + pos > size) {
      await reader.cancel()
      throw Error('ZIP inflated beyond declared size')
    }
    result.set(value, pos)
    pos += value.length
  }
  if (pos !== size) throw Error('Truncated data')
  return result
}
export async function unpack(bytes: Uint8Array) {
  const n = bytes.length
  if (n > limits.input || n < 22) throw Error('Invalid ZIP size')
  const view = new DataView(bytes.buffer, bytes.byteOffset, n),
    u16 = (i: number) => view.getUint16(i, true),
    u32 = (i: number) => view.getUint32(i, true)
  let end = n - 22
  while (end >= Math.max(0, n - 65557) && u32(end) !== 0x06054b50) end--
  if (
    end < Math.max(0, n - 65557) ||
    end + 22 + u16(end + 20) !== n ||
    u32(end + 4) ||
    u16(end + 8) !== u16(end + 10)
  )
    throw Error('Invalid ZIP directory')
  const count = u16(end + 10),
    start = u32(end + 16)
  if (count > limits.count || start + u32(end + 12) !== end) throw Error('Unsupported or oversized ZIP')
  let i = start,
    total = 0
  const entries = []
  const names = new Set<string>()
  for (let j = 0; j < count; j++) {
    if (u32(i) !== 0x02014b50) throw Error('Corrupt ZIP entry')
    const flags = u16(i + 8),
      method = u16(i + 10),
      sum = u32(i + 16),
      len = u32(i + 20),
      size = u32(i + 24),
      off = u32(i + 42),
      name = text(bytes.subarray(i + 46, i + 46 + u16(i + 28))),
      directory = name.endsWith('/')
    pathCheck(directory ? name.slice(0, -1) : name)
    if (
      names.has(name) ||
      flags & 1 ||
      ![0, 8].includes(method) ||
      u32(i + 38) >>> 28 === 10 ||
      u16(i + 34) !== 0 ||
      u32(off) !== 0x04034b50 ||
      u16(off + 6) !== flags ||
      u16(off + 8) !== method ||
      text(bytes.subarray(off + 30, off + 30 + u16(off + 26))) !== name
    )
      throw Error('Duplicate, encrypted, linked or invalid entry: ' + name)
    names.add(name)
    const pos = off + 30 + u16(off + 26) + u16(off + 28)
    total += size
    if (
      size > limits.file ||
      total > limits.total ||
      pos + len > start ||
      (!method && len !== size) ||
      (directory && size)
    )
      throw Error('ZIP limit or bounds error: ' + name)
    entries.push({ name, off, pos, len, size, method, sum, directory })
    i += 46 + u16(i + 28) + u16(i + 30) + u16(i + 32)
  }
  if (i !== end) throw Error('Corrupt ZIP directory')
  const out: Files = new Map()
  let prev = 0
  for (const a of entries.sort((x, y) => x.off - y.off)) {
    if (a.off < prev) throw Error('Overlapping ZIP entries')
    prev = a.pos + a.len
    const raw = bytes.subarray(a.pos, prev)
    const data = a.method ? await inflate(raw, a.size) : raw.slice()
    if (crc(data) !== a.sum) throw Error('CRC mismatch: ' + a.name)
    if (!a.directory) out.set(a.name, data)
  }
  return check(out)
}
export async function readSite(files: File[], folder: boolean) {
  if (!folder) {
    if (!files[0] || files[0].size > limits.input) throw Error('Archive limit: 100 MiB')
    return unpack(new Uint8Array(await files[0].arrayBuffer()))
  }
  if (
    files.length > limits.count ||
    files.some((f) => f.size > limits.file) ||
    files.reduce((s, f) => s + f.size, 0) > limits.total
  )
    throw Error('Folder exceeds limits')
  const out: Files = new Map()
  for (const f of files) {
    const key = pathCheck(f.webkitRelativePath.split('/').slice(1).join('/') || f.name)
    if (out.has(key)) throw Error('Duplicate path: ' + key)
    out.set(key, new Uint8Array(await f.arrayBuffer()))
  }
  return check(out)
}
export function b64(bytes: Uint8Array) {
  let s = ''
  for (let i = 0; i < bytes.length; i += 32768) s += String.fromCharCode(...bytes.subarray(i, i + 32768))
  return btoa(s)
}
export const decode = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0))
