import { imagePath } from './paths'
import { createElement, useEffect } from 'react'
import viewerAsset from '@google/model-viewer/dist/model-viewer-umd.min.js?url'
import type { Layer, Project } from './model'
export const viewerUrl = import.meta.env.DEV ? '/viewer.js' : viewerAsset
export type Asset = Project['assets'][number]
export const mediaType = (url: string) =>
  url.startsWith('data:model/')
    ? 'Model'
    : url.startsWith('data:font/')
      ? 'Font'
      : url.startsWith('data:video/')
        ? 'Video'
        : 'Image'
export const assetRef = (a: Asset) => (a.id ? 'asset:' + a.id : a.url)
export const resolve = (p: Project, url: string) =>
  url.startsWith('asset:') ? (p.assets.find((a) => assetRef(a) === url)?.url ?? '') : imagePath(url)
export const fonts = (p: Project) => p.assets.filter((a) => mediaType(a.url) === 'Font')
export const fontId = (a: Asset) => 'Custom' + String(a.id).replace(/[^a-z0-9]/gi, '')
export function fontCss(p: Project, paths?: Map<string, string>) {
  return fonts(p)
    .map(
      (a) =>
        `@font-face{font-family:${fontId(a)};${a.fontWeight && /^\d{1,4}(?: \d{1,4})?$/.test(a.fontWeight) ? `font-weight:${a.fontWeight};` : ''}src:url('${paths ? '../' + paths.get(a.url) : a.url}')}\n`,
    )
    .join('')
}
export function modelAttrs(n: Layer) {
  return {
    'camera-orbit': `${Number(n.azimuth ?? 0)}deg ${Number(n.polar ?? 75)}deg auto`,
    exposure: Number(n.exposure ?? 100) / 100,
    'shadow-intensity': Number(n.lighting ?? 100) / 100,
    orientation: `${Number(n.roll ?? 0)}deg ${Number(n.pitch ?? 0)}deg ${Number(n.yaw ?? 0)}deg`,
    'field-of-view': `${Number(n.fov ?? 30)}deg`,
    'environment-image': n.environment === 'legacy' ? 'legacy' : 'neutral',
    'rotation-per-second': `${Number(n.spinSpeed ?? 30)}deg`,
    'auto-rotate-delay': 0,
    ...(n.animationName ? { 'animation-name': n.animationName } : {}),
    'data-rate': Number(n.modelSpeed ?? 100) / 100,
  }
}
export function Model({ src, n }: { src: string; n: Layer }) {
  useEffect(() => {
    if (!document.getElementById('model-viewer')) {
      const script = document.createElement('script')
      script.id = 'model-viewer'
      script.src = viewerUrl
      document.head.append(script)
    }
  }, [])
  return createElement('model-viewer', {
    src,
    ...modelAttrs(n),
    ref: (el: HTMLElement & { timeScale?: number }) => {
      if (el) {
        const set = () => {
          el.timeScale = Number(n.modelSpeed ?? 100) / 100
        }
        el.addEventListener('load', set)
        if (customElements.get('model-viewer')) set()
        return () => el.removeEventListener('load', set)
      }
    },
    ...((n.play ?? n.spin) && !matchMedia('(prefers-reduced-motion:reduce)').matches ? { autoplay: '' } : {}),
    ...(n.spin && !matchMedia('(prefers-reduced-motion:reduce)').matches ? { 'auto-rotate': '' } : {}),
  })
}
