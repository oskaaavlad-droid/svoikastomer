export type Stop = { color: string; position: number; opacity: number }
export type Ink = { type: 'linear' | 'radial'; angle: number; x: number; y: number; stops: Stop[] }
export type SavedInk = { name: string; ink: Ink }
function preset(name: string, angle: number, ...colors: string[]): SavedInk {
  return {
    name,
    ink: {
      type: 'linear',
      angle,
      x: 50,
      y: 50,
      stops: colors.map((color, i) => ({ color, position: (100 * i) / (colors.length - 1), opacity: 100 })),
    },
  }
}
export const presets = [
  preset('Ocean Blue', 110, '#00d5ff', '#1745ee'),
  preset('Aurora', 115, '#00dbc8', '#3672ff', '#a33aff'),
  preset('Sunset', 100, '#ff981e', '#fa407b', '#8137ef'),
  preset('Royal Purple', 135, '#c135ff', '#3936ec'),
  preset('Silver', 125, '#818c9f', '#ffffff', '#a9b5c4'),
  preset('Gold', 115, '#b3740b', '#fff3a1', '#ecab22'),
]
const percent = (n: number) => Number.isFinite(n) && n >= 0 && n <= 100
export function validateInk(v: Ink) {
  if (
    !v ||
    !['linear', 'radial'].includes(v.type) ||
    !Number.isFinite(v.angle) ||
    !percent(v.x) ||
    !percent(v.y) ||
    !Array.isArray(v.stops) ||
    v.stops.length < 2 ||
    v.stops.length > 32 ||
    v.stops.some(
      (s) =>
        !s ||
        typeof s.color !== 'string' ||
        !/^#[a-f0-9]{6}$/i.test(s.color) ||
        !percent(s.position) ||
        !percent(s.opacity),
    )
  )
    throw Error('Invalid text gradient')
}
export function gradient(v: Ink) {
  validateInk(v)
  const direction = v.type === 'linear' ? `${v.angle}deg` : `ellipse at ${v.x}% ${v.y}%`
  const stops = [...v.stops]
    .sort((a, b) => a.position - b.position)
    .map(
      (s) =>
        `${s.color}${Math.round((s.opacity * 255) / 100)
          .toString(16)
          .padStart(2, '0')} ${s.position}%`,
    )
  return `${v.type}-gradient(${direction}, ${stops.join(', ')})`
}
// Paint only glyphs, not the layer's background, resize handles or nested layers.
export const inkStyle = (v: Ink) => ({
  backgroundImage: gradient(v),
  backgroundClip: 'text',
  WebkitBackgroundClip: 'text',
  color: 'transparent',
  WebkitTextFillColor: 'transparent',
})
export const inkCSS = (v: Ink) =>
  `background-image:${gradient(v)};-webkit-background-clip:text;background-clip:text;color:transparent;-webkit-text-fill-color:transparent`
