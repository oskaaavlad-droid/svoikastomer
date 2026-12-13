import { t } from './locales'
import { useState } from 'react'
import { Play, Square } from 'lucide-react'
import type { Editor } from './editor'
import { initialMotion, motion } from './motion'
import { flat, type Layer } from './model'
export function Playback({ e }: { e: Editor }) {
  const [playing, play] = useState(false)
  let css = initialMotion
  function sequence(nodes: Layer[]) {
    let delay = 0
    for (const n of nodes) {
      const index = eIndex.get(n.id)!
      const selector = '.run' + index
      css += motion({ ...n, trigger: 'Load' }, selector, delay)
      delay += Number(n.stagger ?? 0)
      sequence(n.children)
    }
  }
  const eIndex = new Map(flat(e.list).map((a, i) => [a.id, i]))
  if (playing) sequence(e.list)
  return (
    <>
      <button
        onClick={() => {
          if (!playing && matchMedia('(prefers-reduced-motion: reduce)').matches) {
            e.say('Reduced motion enabled')
            return
          }
          play(!playing)
        }}
      >
        {playing ? <Square /> : <Play />}
        {t(playing ? 'Stop playback' : 'Play on canvas')}
      </button>
      {playing && <style>{css}</style>}
    </>
  )
}
