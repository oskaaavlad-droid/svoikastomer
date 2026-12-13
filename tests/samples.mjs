import { mkdir, writeFile } from 'node:fs/promises'
import { sites, doc } from './fixtures.mjs'
import { pack, utf8 } from '../src/exchange/archive.ts'
const dest = 'out/sites'
await mkdir(dest, { recursive: true })
for (const [name, entry, ...others] of [
  ['simple', doc('<section><h1>Oak</h1><p>Studio</p></section>')],
  ['multipage', sites['index.html'], 'work.html', 'app.js'],
  ['responsive', sites['mobile.html'], 'img/leaf.svg'],
  ['animation', sites['animation.html'], 'app.js'],
  ['images', sites['photos.html'], 'img/leaf.svg'],
  ['model', sites['model.html'], 'scene.gltf'],
  ['layout', sites['layout.html']],
  ['custom', sites['custom.html'], 'extra.xyz'],
]) {
  const files = new Map([
    ['index.html', utf8(entry)],
    ...['app.css', ...others].map((k) => [k, utf8(sites[k])]),
  ])
  await writeFile(`${dest}/${name}.zip`, pack(files))
}
