export const effects = {
  Fade: 'Crossfade between phrases',
  'Blur Fade': 'Bring the next phrase into focus',
  'Slide Up': 'Enter from below',
  'Slide Down': 'Enter from above',
  'Slide Left': 'Enter from the left',
  'Slide Right': 'Enter from the right',
  Typewriter: 'Type one character at a time',
  'Clip Reveal': 'Uncover with a moving edge',
  'Character Stagger': 'Cascade individual letters',
  'Word Stagger': 'Cascade whole words',
  'Scale In': 'Grow from the center',
  Flip: 'Rotate in three dimensions',
  'Blur Morph': 'Blend through soft focus',
  'Smooth Morph': 'Move shared letters into place',
  'Gradient Reveal': 'Sweep a soft gradient across the text',
  'Mask Slide': 'Slide behind a clipping mask',
}
export const triggers = ['Auto', 'Hover', 'Click', 'Scroll', 'Manual'] as const
export type Phrase = { id: string; text: string; hold: number }
export type Dynamic = {
  enabled: boolean
  items: Phrase[]
  initial: string
  mode: (typeof triggers)[number]
  effect: keyof typeof effects
  duration: number
  delay: number
  interval: number
  first: number
  pause: number
  loop: boolean
  reverse: boolean
  imported?: { file: string; kind: 'CSS' | 'JS'; original: boolean; detail: string }
}
export function dynamic(text: string): Dynamic {
  return {
    enabled: true,
    items: [{ id: 'first', text, hold: 0 }],
    initial: 'first',
    mode: 'Auto',
    effect: 'Smooth Morph',
    duration: 600,
    delay: 0,
    interval: 2500,
    first: 0,
    pause: 0,
    loop: true,
    reverse: false,
  }
}
export const isText = (n?: { kind: string }) =>
  !!n && ['Text', 'Heading', 'Paragraph', 'Link', 'Button'].includes(n.kind)
export function validateDynamic(d: Dynamic) {
  if (
    !d ||
    !Array.isArray(d.items) ||
    !d.items.length ||
    d.items.length > 100 ||
    d.items.some((a) => !a) ||
    !d.items.some((a) => a.id === d.initial) ||
    new Set(d.items.map((a) => a.id)).size !== d.items.length ||
    d.items.some((a) => !a.id || typeof a.id !== 'string' || typeof a.text !== 'string') ||
    !triggers.includes(d.mode) ||
    typeof d.effect !== 'string' ||
    !Object.hasOwn(effects, d.effect) ||
    [d.enabled, d.loop, d.reverse].some((v) => typeof v !== 'boolean') ||
    [d.duration, d.delay, d.first, d.pause, d.interval, ...d.items.map((a) => a.hold)].some(
      (x) => !Number.isFinite(x) || x < 0 || x > 86400000,
    ) ||
    d.interval < 1 ||
    d.duration < 1 ||
    (d.imported !== undefined &&
      (!d.imported ||
        !['JS', 'CSS'].includes(d.imported.kind) ||
        typeof d.imported.file !== 'string' ||
        typeof d.imported.original !== 'boolean' ||
        typeof d.imported.detail !== 'string'))
  )
    throw Error('Invalid dynamic text')
}
