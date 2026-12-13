import { text } from './archive.ts'
// Container signatures are an admission check, not a substitute for a media decoder.
export function matchesMedia(bytes: Uint8Array, mime: string) {
  const head = String.fromCharCode(...bytes.subarray(0, 64))
  switch (mime) {
    case 'image/png':
      return head.startsWith('\x89PNG\r\n\x1a\n')
    case 'image/jpeg':
      return head.startsWith('\xff\xd8\xff')
    case 'image/gif':
      return /^GIF8[79]a/.test(head)
    case 'image/webp':
      return head.startsWith('RIFF') && head.slice(8, 12) === 'WEBP'
    case 'image/avif':
      return head.slice(4, 8) === 'ftyp' && /avif|avis/.test(head)
    case 'image/x-icon':
      return head.startsWith('\0\0\x01\0')
    case 'image/svg+xml':
      return /^\s*(?:<\?xml[^>]*>\s*|<!--[\s\S]*?-->\s*|<!DOCTYPE[^>]*>\s*)*<svg[\s>\/]/i.test(
        new TextDecoder().decode(bytes.subarray(0, 16384)),
      )
    case 'video/mp4':
      return head.slice(4, 8) === 'ftyp'
    case 'video/webm':
      return head.startsWith('\x1a\x45\xdf\xa3')
    case 'font/woff':
      return head.startsWith('wOFF')
    case 'font/woff2':
      return head.startsWith('wOF2')
    case 'font/ttf':
      return head.startsWith('\0\x01\0\0') || head.startsWith('true')
    case 'font/otf':
      return head.startsWith('OTTO')
    case 'model/gltf+json':
    case 'model/gltf-binary':
      try {
        let json = bytes
        if (mime === 'model/gltf-binary') {
          const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.length)
          if (
            !head.startsWith('glTF') ||
            v.getUint32(4, true) !== 2 ||
            v.getUint32(8, true) !== bytes.length ||
            head.slice(16, 20) !== 'JSON' ||
            v.getUint32(12, true) > bytes.length - 20
          )
            return false
          json = bytes.subarray(20, 20 + v.getUint32(12, true))
        }
        const model = JSON.parse(text(json))
        return (
          model.asset?.version === '2.0' &&
          [...(model.buffers ?? []), ...(model.images ?? [])].every(
            (a) =>
              a.uri === undefined ||
              /^data:(?:application\/(?:octet-stream|gltf-buffer)|image\/[\w.+-]+);base64,[a-z0-9+/=]+$/i.test(
                a.uri,
              ),
          )
        )
      } catch {
        return false
      }
    default:
      return false
  }
}
