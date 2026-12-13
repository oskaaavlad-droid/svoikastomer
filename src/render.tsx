import { inkStyle } from './ink'
import { isText } from './dynamic/config'
import { t } from './locales'
import { ordered } from './geometry'
import './widgets.css'
import { widgetHTML, escapeHTML } from './widgets'
import { type Project } from './model'
import { Model, resolve, mediaType } from './media'
import type { CSSProperties } from 'react'
import { view, devices, type Layer, type Device } from './model'
export const anchor = (n: Layer) =>
  n.name === 'Portfolio' ? 'work' : n.name.toLowerCase().replace(/\s+/g, '-')
export function css(n: Layer, flow = false): CSSProperties {
  return {
    position: flow ? 'relative' : 'absolute',
    left: flow ? undefined : n.x,
    top: flow ? undefined : n.y,
    width: n.sizing === 'Fill' ? '100%' : n.sizing === 'Hug' ? 'max-content' : n.w,
    minWidth: n.minWidth || undefined,
    maxWidth: n.maxWidth || undefined,
    margin: n.edgeMargin || n.margin,
    flexWrap: n.wrap ? 'wrap' : 'nowrap',
    overflow: n.clip ? 'hidden' : undefined,
    mixBlendMode: n.blend as CSSProperties['mixBlendMode'],
    isolation: n.background || n.kind === 'Video Background' ? 'isolate' : undefined,
    backgroundImage: n.gradient
      ? `linear-gradient(${n.gradientAngle}deg, ${n.fill}, ${n.gradient})`
      : undefined,
    height: n.h,
    minHeight: isText(n) && !n.children.length ? 'min-content' : undefined,
    overflowWrap: isText(n) ? 'anywhere' : undefined,
    order: n.order,
    transform: n.angle ? `rotate(${n.angle}deg)` : undefined,
    display: n.hidden
      ? 'none'
      : n.layout === 'Grid'
        ? 'grid'
        : n.layout !== 'Free' || n.kind === 'Button'
          ? 'flex'
          : 'block',
    flexShrink: 0,
    flexDirection: n.layout === 'Column' ? 'column' : 'row',
    justifyContent: n.kind === 'Button' ? 'center' : n.justify,
    alignItems: n.kind === 'Button' ? 'center' : n.itemsAlign,
    gridTemplateColumns: n.gridTracks || `repeat(${n.columns},1fr)`,
    gap: n.gap,
    padding: n.edgePadding || n.padding,
    backgroundColor: n.fill,
    color: n.color,
    borderRadius: n.radius,
    border: `${n.border}px ${n.borderStyle} ${n.stroke}`,
    fontFamily: n.font,
    fontSize: n.size,
    fontWeight: n.weight,
    lineHeight: n.line / 100,
    letterSpacing: n.tracking,
    textAlign: n.align,
    whiteSpace: 'pre-wrap',
    opacity: n.opacity / 100,
    boxShadow: n.shadowCss || (n.shadow ? `0 6px ${n.shadow}px #0003` : undefined),
    filter:
      [
        n.blur && `blur(${n.blur}px)`,
        n.brightness !== 100 && `brightness(${n.brightness}%)`,
        n.contrast !== 100 && `contrast(${n.contrast}%)`,
        n.saturation !== 100 && `saturate(${n.saturation}%)`,
      ]
        .filter(Boolean)
        .join(' ') || undefined,
    clipPath:
      n.kind === 'Mark'
        ? 'polygon(0 0,100% 0,85% 27%,27% 27%,27% 38%,78% 38%,63% 65%,27% 65%,27% 100%,0 100%)'
        : undefined,
  }
}
export function arrange(list: Layer[], d: Device) {
  let y = 0
  const offsets = new Map<string, number>()
  for (const a of ordered(list, d)) {
    offsets.set(a.id, y)
    if (!a.hidden) y += a.h
  }
  const nodes = list.map((n) =>
    n.kind === 'Section' ? { ...view(n, d), y: offsets.get(n.id)! } : view(n, d),
  )
  return { nodes, height: Math.max(devices[d] * 0.7, ...nodes.map((n) => (n.hidden ? 0 : n.y + n.h))) }
}
export function Background({ p, n }: { p: Project; n: Layer }) {
  const url = resolve(p, n.background)
  if (!url) return null
  const fit = n.fit as CSSProperties['objectFit']
  return mediaType(url) === 'Video' ? (
    <video
      className="ub-bg"
      style={{ objectFit: fit }}
      src={url}
      muted
      playsInline
      loop
      autoPlay={!matchMedia('(prefers-reduced-motion: reduce)').matches}
    />
  ) : (
    <img alt="" className="ub-bg" src={url} style={{ objectFit: fit }} />
  )
}
export function Content({ n, p, src = n.src }: { p: Project; n: Layer; src?: string }) {
  if (n.entries)
    return (
      <div
        style={{ width: '100%', height: '100%' }}
        dangerouslySetInnerHTML={{
          __html: widgetHTML(n, (s) => escapeHTML(resolve(p, s))).replace(/<dialog>.*?<\/dialog>/gs, ''),
        }}
      />
    )
  if (n.kind === 'Video Background')
    return src ? (
      <video
        className="ub-bg"
        src={src}
        loop
        muted
        playsInline
        autoPlay={!matchMedia('(prefers-reduced-motion:reduce)').matches}
      />
    ) : (
      <span style={{ color: '#fff' }}>{t('Choose a video in Design')}</span>
    )

  if (src)
    return n.kind === 'Model' ? (
      <Model n={n} src={src} />
    ) : n.kind === 'Video' ? (
      <video style={{ objectFit: n.fit as CSSProperties['objectFit'] }} controls src={src} />
    ) : (
      <img
        style={{ objectFit: n.fit as CSSProperties['objectFit'] }}
        draggable={false}
        src={src}
        alt={n.name}
      />
    )
  return n.kind === 'Input' ? (
    <input
      type={n.inputType ?? 'email'}
      required={n.required !== false}
      name={n.fieldName ?? 'email'}
      placeholder={t(n.text)}
    />
  ) : n.textFill ? (
    <span className="ubb-ink" style={inkStyle(n.textFill)}>
      {n.text}
    </span>
  ) : (
    n.text
  )
}
