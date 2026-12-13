import { style, type Layer, type Style } from './model.ts'
// Template defaults are normal overrides. Users can reset or edit any one of them.
export function mobile(section: Layer) {
  const children = section.children
  const set = (i: number, s: Partial<Style>) => style(i < 0 ? section : children[i], 'Mobile', s)
  const height = (h: number) => set(-1, { h })
  switch (section.name) {
    case 'Header':
      height(62)
      set(0, { x: 44, y: 19, w: 98, h: 32, size: 20 })
      set(1, { x: 20, y: 21, w: 21, h: 19 })
      ;[170, 226, 286].forEach((x, i) => set(2 + i, { x, y: 23, w: i === 2 ? 87 : 55, size: 13, h: 22 }))
      set(5, { x: 285, y: 42, w: 68, h: 1 })
      break
    case 'Hero':
      height(390)
      set(0, { h: 390, fit: 'cover' })
      set(1, { x: 20, y: 42, h: 88, w: 138 })
      set(2, { x: 135, y: 82, size: 15 })
      set(3, { x: 20, y: 146, w: 128, h: 38, radius: 20, size: 13 })
      break
    case 'Portfolio':
      height(616)
      set(0, { y: 32, w: 250, h: 44, size: 30 })
      set(1, { x: 302, y: 44, size: 13, w: 74, h: 24 })
      ;[2, 3].forEach((i, j) => set(i, { x: 20, y: 98 + j * 250, w: 350, h: 234 }))
      break
    case 'About':
      height(565)
      set(0, { x: 20, y: 20, w: 350, h: 255 })
      set(1, { x: 20, y: 300, w: 350, h: 55, size: 34 })
      set(2, { x: 20, y: 360, w: 350, h: 105, size: 21 })
      set(3, { x: 20, y: 484, w: 150, h: 44, radius: 25, size: 16 })
      break
    case 'Products':
      height(964)
      set(0, { size: 32, w: 350, h: 48, y: 20 })
      for (let i = 0; i < 3; i++) {
        set(1 + i * 2, { x: 20, y: 80 + i * 292, w: 350, h: 225 })
        set(2 + i * 2, { x: 20, y: 318 + i * 292, w: 350, h: 44, size: 19 })
      }
      break
    case 'Gallery':
      height(360)
      set(0, { size: 30, h: 50 })
      set(1, { y: 85, h: 245 })
      break
    case 'FAQ':
      height(450)
      set(0, { size: 28, w: 360, h: 48, y: 30 })
      set(1, { y: 92, h: 330, size: 16 })
      break
    case 'Contact':
      height(145)
      set(0, { w: 200, h: 40, y: 55, size: 27 })
      set(1, { x: 236, y: 51, w: 132, h: 40, radius: 25, size: 15 })
      break
    case 'Testimonials':
      height(240)
      set(0, { size: 24, w: 340, y: 30, h: 141 })
      set(1, { size: 16, x: 40, y: 180, w: 310, h: 34 })
      break
    case 'Footer':
      height(80)
      set(0, { size: 14, w: 222, y: 30, h: 24 })
      set(1, { size: 14, x: 263, y: 30, w: 105, h: 24 })
      break
    case 'Pricing':
    case 'Services':
    case 'Features':
      height(565)
      set(0, { size: 30, w: 330, h: 44, y: 25 })
      children.slice(1).forEach((c, i) => {
        set(i + 1, { x: 20, w: 350, y: 86 + i * 154, h: 140, radius: 12 })
        c.children.forEach((a, j) =>
          style(a, 'Mobile', { x: 20, y: 20 + 60 * j, size: j ? 24 : 18, w: 300, h: 38 }),
        )
      })
      break
  }
  return section
}
