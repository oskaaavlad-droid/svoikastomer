import source from './player.js?raw'
import type { Dynamic } from './config'
const escape = (s: string) =>
  s.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
export function textHTML(d: Dynamic) {
  const tag = d.imported?.kind === 'CSS' ? 'ubb-cycle' : 'span'
  return `<${tag} data-ubb-text="${escape(JSON.stringify(d))}">${escape(d.items.find((a) => a.id === d.initial)!.text)}</${tag}>`
}
export const textRuntime = `;(()=>{${source.replace('export function', 'function')}\nfor(const el of document.querySelectorAll('[data-ubb-text]'))playText(el,JSON.parse(el.dataset.ubbText))})();\n`
