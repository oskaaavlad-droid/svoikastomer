import { build } from 'vite'
import { copyFile, mkdir } from 'node:fs/promises'
import { join } from 'node:path'

// REG.RU / ISPmanager: serve these files from https://builder.ubilart.ru/.
// Physical directory indexes work on both Apache and nginx without SPA rewrites.
await build({
  base: '/',
  build: { outDir: 'dist', emptyOutDir: true, license: { fileName: 'licenses.txt' } },
})
for (const route of ['start', 'converter']) {
  const dir = join('dist', route)
  await mkdir(dir, { recursive: true })
  await copyFile('dist/index.html', join(dir, 'index.html'))
}
