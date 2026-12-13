import type { Layer, KeyPoint } from './model.ts'
export const effects: Record<string, string> = {
  Fade: 'opacity:0',
  Slide: 'opacity:0;translate:0 32px',
  Scale: 'scale:.7',
  Rotate: 'rotate:-30deg',
  Blur: 'filter:blur(20px)',
  Reveal: 'clip-path:inset(100% 0 0)',
  Lift: 'translate:0 0',
}
export const easing = ['ease', 'linear', 'ease-in', 'ease-out', 'ease-in-out', 'cubic-bezier(.15,.9,.3,1.4)']
export const directions = ['normal', 'reverse', 'alternate', 'alternate-reverse']
export function point(at: number): KeyPoint {
  return { at, x: 0, y: 0, opacity: 100, rotation: 0, scale: 100 }
}
export const defaultKeys = () => [{ ...point(0), opacity: 0, y: 32 }, point(100)]
export const initialMotion = Object.entries(effects)
  .map(([k, v]) => `@keyframes ${k}{from{${v}}${k === 'Lift' ? 'to{translate:0 -12px}' : ''}}`)
  .join('\n')
export function motion(n: Layer, selector: string, offset = 0) {
  const custom = n.effect === 'Keyframes',
    name = custom ? 'keys' + selector.slice(1) : n.effect
  if (!custom && !Object.hasOwn(effects, name)) return ''
  const frames = custom
    ? `@keyframes ${name}{${(n.keys ?? defaultKeys()).map((k) => `${Number(k.at)}%{translate:${Number(k.x)}px ${Number(k.y)}px;rotate:${Number(k.rotation)}deg;scale:${Number(k.scale) / 100};opacity:${Number(k.opacity) / 100}}`).join('')}}`
    : ''
  const ease = easing.find((a) => a === n.easing) ?? 'ease',
    dir = directions.find((a) => a === n.direction) ?? 'normal',
    repeat = n.repeat === 0 ? 'infinite' : Number(n.repeat ?? 1),
    trigger = n.trigger === 'Hover' ? ':hover' : n.trigger === 'Scroll' ? '.visible' : ''
  const animate = `animation:${name} ${Number(n.duration)}ms ${ease} ${Number(n.delay) + offset}ms ${repeat} ${dir} both`
  return (
    frames +
    `${selector}${trigger}{${animate}}` +
    (trigger === '.visible'
      ? `${selector}.scroll:not(.visible){${animate};animation-delay:0ms;animation-play-state:paused}`
      : '')
  )
}
