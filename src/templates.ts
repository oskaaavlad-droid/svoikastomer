import { layer, project, type Layer } from './model.ts'
import { mobile } from './mobile.ts'
import { widget, widgetTypes } from './widgets.ts'
export const elements = [
  'Heading',
  'Paragraph',
  'Text',
  'Button',
  'Link',
  'Image',
  'Video',
  'Icon',
  'SVG',
  'Rectangle',
  'Circle',
  'Line',
  'Container',
  'Frame',
  'Divider',
  'Input',
  'Form',
  'Navbar',
  'Card',
  ...widgetTypes,
]
export const sections = [
  'Header',
  'Navigation',
  'Hero',
  'Features',
  'About',
  'Services',
  'Products',
  'Portfolio',
  'Gallery',
  'Testimonials',
  'Pricing',
  'FAQ',
  'Contact',
  'Footer',
]
const txt = (text: string, x: number, y: number, w: number, size = 24, props: Partial<Layer> = {}) =>
  layer('Text', x, y, w, size * 1.4, { text, name: text, size, weight: 500, ...props })
const button = (text: string, x: number, y: number, href: string) =>
  layer('Button', x, y, 234, 66, {
    text,
    href,
    align: 'center',
    size: 22,
    weight: 500,
    fill: '#151515',
    color: '#ffffff',
    radius: 40,
  })
const pic = (name: string, x: number, y: number, w: number, h: number) =>
  layer('Image', x, y, w, h, { src: `/${name}.jpg`, name: 'Image' })
const block = (name: string, h: number, children: Layer[], fill = '#ffffff') =>
  mobile(layer('Section', 0, 0, 1200, h, { name, children, fill }))
export function section(name: string): Layer {
  switch (name) {
    case 'Navigation':
      return { ...section('Header'), name, children: [element('Navbar')] }
    case 'FAQ':
      return block(name, 550, [
        txt('Common questions', 64, 48, 1000, 60, { kind: 'Heading', tracking: -2 }),
        { ...widget('Accordion'), x: 64, y: 155, w: 1072, h: 345, size: 26 },
      ])
    case 'About':
      return block(name, 580, [
        pic('stone', 64, 64, 490, 450),
        txt('Our studio', 610, 92, 550, 65, { kind: 'Heading', tracking: -3 }),
        txt('We design considered spaces, from the first sketch to the smallest detail.', 614, 220, 490, 34, {
          kind: 'Paragraph',
          h: 180,
        }),
        button('Contact   ↗', 614, 420, '#contact'),
      ])
    case 'Gallery':
      return block(name, 620, [
        txt('Gallery', 64, 54, 900, 62, { name: 'Section title', kind: 'Heading' }),
        { ...widget('Image Gallery'), name: 'Gallery images', x: 64, y: 170, w: 1072, h: 390 },
      ])
    case 'Testimonials':
      return block(
        name,
        426,
        [
          txt('“Every room has a different relationship with the landscape.”', 75, 76, 1050, 56, {
            align: 'center',
            tracking: -2,
            h: 205,
          }),
          txt('Mina · Casa Oliva', 350, 320, 500, 25, { align: 'center' }),
        ],
        '#f4f2ef',
      )
    case 'Footer':
      return block(name, 150, [
        txt('© Forma Studio', 64, 60, 550, 25),
        txt('Back to top ↑', 970, 60, 210, 25, { href: '#top' }),
      ])
    case 'Products':
      return block(name, 565, [
        txt('Objects', 64, 46, 860, 62, { kind: 'Heading' }),
        ...['Oak', 'Stone', 'Concrete'].flatMap((v, i) => [
          pic(['timber', 'stone', 'casa'][i], 64 + i * 366, 160, 340, 272),
          txt(v + '   ↗', 64 + i * 366, 458, 335, 30, { href: '#contact' }),
        ]),
      ])
    case 'Header':
      return block(name, 110, [
        txt('Forma', 113, 32, 170, 38, { name: 'Logo', weight: 680, tracking: -2 }),
        layer('Mark', 64, 37, 42, 36, { name: 'Brand mark', fill: '#111111' }),
        ...['Work', 'Studio', 'Contact  ↗'].map((v, i) =>
          txt(v, [747, 883, 1022][i], 42, 147, 22, { href: ['#work', '#hero', '#contact'][i] }),
        ),
        layer('Line', 1014, 75, 115, 1, { fill: '#141414' }),
      ])
    case 'Hero':
      return block(name, 800, [
        { ...pic('casa', 0, 0, 1200, 800), name: 'Background', locked: true },
        txt('Forma\nStudio', 64, 81, 415, 128, {
          kind: 'Heading',
          name: 'Heading',
          weight: 540,
          line: 94,
          tracking: -8,
          h: 247,
        }),
        txt('®', 419, 203, 58, 45, { name: 'Trademark', weight: 400 }),
        button('Our work   ↗', 64, 384, '#work'),
      ])
    case 'Portfolio':
      return block(name, 620, [
        txt(name === 'Portfolio' ? 'Selected work' : name, 64, 64, 780, 60, {
          kind: 'Heading',
          name: 'Section title',
          tracking: -3,
        }),
        txt('View all  ↗', 1008, 92, 150, 24, { href: '/timber.jpg' }),
        pic('timber', 64, 188, 521, 365),
        pic('stone', 615, 188, 521, 365),
      ])
    case 'Contact':
      return block(
        name,
        245,
        [
          txt('Get in touch', 64, 77, 620, 60, { tracking: -3, color: '#ffffff' }),
          {
            ...button('Email us  ↗', 902, 80, 'mailto:hello@example.com'),
            fill: '#ffffff',
            color: '#141414',
          },
        ],
        '#191919',
      )
    default:
      return block(name, 480, [
        txt(name, 64, 50, 900, 64, { kind: 'Heading', tracking: -2 }),
        ...['01', '02', '03'].map((s, i) =>
          layer('Card', 64 + 362 * i, 175, 345, 240, {
            fill: '#f5f5f6',
            radius: 12,
            children: [
              txt(name === 'Pricing' ? ['€49', '€99', '€149'][i] : s, 24, 24, 220, 30),
              txt(
                (
                  {
                    Pricing: ['Basic', 'Plus', 'Pro'],
                    Services: ['Planning', 'Design', 'Construction'],
                    Features: ['Daylight', 'Materials', 'Efficiency'],
                  } as Record<string, string[]>
                )[name]?.[i] || name + ' ' + s,
                24,
                146,
                300,
                30,
              ),
            ],
          }),
        ),
      ])
  }
}
export function element(k: string): Layer {
  if (widgetTypes.includes(k)) return widget(k)
  switch (k) {
    case 'Text':
    case 'Paragraph':
    case 'Heading':
    case 'Link':
    case 'Icon':
      return txt(k === 'Icon' ? '✦' : k, 0, 0, 360, k === 'Heading' ? 72 : 36, {
        kind: k,
        href: k === 'Link' ? '#work' : '',
      })
    case 'Button':
      return button('Button', 0, 0, '')
    case 'Image':
      return pic('stone', 0, 0, 420, 280)
    case 'Video':
    case 'SVG':
      return layer(k, 0, 0, 420, 280, { fill: '#eeeeee' })
    case 'Line':
    case 'Divider':
      return layer(k, 0, 0, 320, 2, { fill: '#191919' })
    case 'Input':
      return layer(k, 0, 0, 320, 64, { text: 'Email', size: 22, border: 1 })
    case 'Form':
      return layer(k, 0, 0, 350, 190, { children: [element('Input'), button('Submit', 0, 90, '')] })
    case 'Navbar':
      return { ...section('Header'), name: k, kind: k }
    case 'Card':
      return section('Features').children[1]
    default:
      return layer(k, 0, 0, 240, 240, { fill: '#d6d0ff', radius: k === 'Circle' ? 500 : 0 })
  }
}
export const starter = () => project('Forma Studio', ['Header', 'Hero', 'Portfolio', 'Contact'].map(section))
