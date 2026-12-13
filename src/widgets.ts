import { layer, type Layer } from './model.ts'
export const widgetTypes = [
  'Image Gallery',
  'Carousel',
  'Tabs',
  'Accordion',
  'Modal',
  'Dropdown',
  'Video Background',
  'Gradient Background',
  'Marquee',
  'Counter',
  'Progress Bar',
  'Interactive Card',
]
export function widget(k: string) {
  const n = layer(k, 0, 0, 520, 260, { size: 22, radius: 14, fill: '#f2f1f6', speed: 5, amount: 75 })
  switch (k) {
    case 'Image Gallery':
    case 'Carousel':
      n.entries = ['/timber.jpg', '/stone.jpg', '/casa.jpg']
      break
    case 'Video Background':
      n.fill = '#151515'
      break
    case 'Gradient Background':
      n.fill = '#7554ec'
      n.gradient = '#ffba8d'
      break
    case 'Tabs':
      n.entries = [
        'Studio|Architecture, objects and interiors.',
        'Approach|We begin with the site, light and material.',
        'Team|Architects and designers working together.',
      ]
      break
    case 'Accordion':
      n.entries = [
        'Where do we start?|Book an introductory meeting.',
        'What do you deliver?|A tailored concept and construction drawings.',
        'Where do you work?|Across Europe.',
      ]
      n.h = 320
      break
    case 'Interactive Card':
      n.entries = ['Our approach', 'Local materials, natural light and spaces that last.']
      n.fill = '#1c1c20'
      n.color = '#ffffff'
      break
    case 'Modal':
      n.entries = ['Read more', 'Studio notes', 'A closer look at our latest projects.']
      n.w = 210
      n.h = 62
      n.fill = '#151515'
      n.color = '#ffffff'
      break
    case 'Dropdown':
      n.entries = ['Design', 'Architecture', 'Consulting']
      n.h = 62
      n.w = 300
      break
    case 'Counter':
      n.entries = ['Projects']
      n.size = 66
      n.weight = 600
      n.h = 170
      n.w = 320
      n.speed = 2
      break
    case 'Progress Bar':
      n.entries = ['Completion']
      n.h = 92
      break
    case 'Marquee':
      n.entries = ['Architecture  ✳  Interiors  ✳  Objects  ✳']
      n.h = 92
      n.speed = 12
      break
  }
  return n
}
export const escapeHTML = (s: string) =>
  String(s).replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
export function widgetHTML(n: Layer, path: (s: string) => string) {
  const entries = n.entries ?? [],
    labels = entries.map(escapeHTML),
    pics = () => entries.map((s, i) => `<img src="${path(s)}" alt="${escapeHTML(n.name)} ${i + 1}">`),
    split = labels.map((s) => s.split('|')),
    amount = Number(n.amount ?? 0),
    speed = Math.max(0, Number(n.speed ?? 5))
  let html = ''
  switch (n.kind) {
    case 'Image Gallery':
      html =
        pics()
          .map((img, i) => `<button type="button" data-photo="${i}">${img}</button>`)
          .join('') + `<dialog><button type="button" data-close aria-label="Close">×</button></dialog>`
      break
    case 'Carousel':
      html =
        pics()
          .map((img, i) => `<div data-slide ${i ? 'hidden' : ''}>${img}</div>`)
          .join('') +
        '<button type="button" data-step="-1" aria-label="Previous slide">‹</button><button type="button" data-step="1" aria-label="Next slide">›</button>'
      break
    case 'Tabs':
      html =
        '<div role="tablist">' +
        split
          .map(([t], i) => `<button type="button" role="tab" aria-selected="${!i}">${t}</button>`)
          .join('') +
        '</div>' +
        split.map(([, body], i) => `<div role="tabpanel" ${i ? 'hidden' : ''}>${body ?? ''}</div>`).join('')
      break
    case 'Accordion':
      html = split
        .map(([t, body]) => `<details><summary>${t}</summary><p>${body ?? ''}</p></details>`)
        .join('')
      break
    case 'Modal':
      html = `<button type="button" data-open>${labels[0] ?? 'Open'}</button><dialog><button type="button" data-close aria-label="Close">×</button><h2>${labels[1] ?? ''}</h2><p>${labels[2] ?? ''}</p></dialog>`
      break
    case 'Dropdown':
      html = `<select name="${escapeHTML(n.fieldName || 'choice')}" aria-label="${escapeHTML(n.name)}">${labels.map((s) => `<option>${s}</option>`).join('')}</select>`
      break
    case 'Interactive Card':
      html = `<button type="button" aria-expanded="false"><span>${labels[0] ?? ''} ↗</span><span>${labels[1] ?? ''}</span></button>`
      break
    case 'Counter':
      html = `<span data-count="${amount}">${amount}</span><small>${labels[0] ?? ''}</small>`
      break
    case 'Progress Bar':
      html = `<span>${labels[0] ?? ''} · ${amount}%</span><progress max="100" value="${amount}"></progress>`
      break
    case 'Marquee':
      html = `<div style="animation-duration:${speed}s">${Array(4)
        .fill(labels[0] ?? '')
        .join('　 ')}</div>`
      break
    default:
      return ''
  }
  return `<div class="ub ub-${n.kind.replaceAll(' ', '')}" data-speed="${speed}">${html}</div>`
}
