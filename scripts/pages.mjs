import { build } from 'vite'
import { zipSync } from 'fflate'
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises'

// Pages uploads out/pages/docs. The optional manual-upload ZIP wraps it in docs/.
const outDir = 'out/pages/docs'
await build({ base: '/svoikastomer/', build: { outDir, emptyOutDir: true } })
const files = {}
for (const item of await readdir(outDir, { recursive: true, withFileTypes: true })) {
  if (!item.isFile()) continue
  const path = `${item.parentPath}/${item.name}`.replaceAll('\\', '/')
  files['docs/' + path.slice(outDir.length + 1)] = await readFile(path)
}
for (const route of ['start', 'converter']) {
  await mkdir(`${outDir}/${route}`, { recursive: true })
  await writeFile(`${outDir}/${route}/index.html`, files['docs/index.html'])
  files[`docs/${route}/index.html`] = files['docs/index.html']
}
await writeFile('out/svoikastomer-pages.zip', zipSync(files))
