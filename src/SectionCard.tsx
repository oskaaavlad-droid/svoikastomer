import { imagePath } from './paths'
import { t } from './locales'
import { memo } from 'react'
import { section } from './templates'
import type { Layer } from './model'
import { css } from './render'
function paint(n: Layer): React.ReactNode {
  return (
    <span key={n.id} style={css(n)}>
      {n.src ? (
        <img alt="" src={imagePath(n.src)} />
      ) : n.entries ? (
        n.kind === 'Image Gallery' ? (
          <span style={{ display: 'flex', height: '100%' }}>
            {n.entries.map((src) => (
              <img src={imagePath(src)} alt="" key={src} style={{ width: '33%' }} />
            ))}
          </span>
        ) : (
          n.entries.map((s) => (
            <span key={s} style={{ display: 'block', padding: 22 }}>
              {t(s.split('|')[0])} +
            </span>
          ))
        )
      ) : (
        t(n.text)
      )}
      {n.children.map(paint)}
    </span>
  )
}
export const Thumbnail = memo(function Thumbnail({ name }: { name: string }) {
  const n = section(name)
  return (
    <svg aria-hidden className="mini" viewBox={`0 0 1200 ${n.h}`}>
      <foreignObject width="1200" height={n.h}>
        {paint(n)}
      </foreignObject>
    </svg>
  )
})
