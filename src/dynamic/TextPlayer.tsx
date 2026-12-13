import { useLayoutEffect, useRef } from 'react'
import { playText } from './player.js'
import type { Dynamic } from './config'
export function TextPlayer({ data, pin, demo = false }: { data: Dynamic; pin?: string; demo?: boolean }) {
  const ref = useRef<HTMLSpanElement>(null),
    signature = JSON.stringify(data)
  useLayoutEffect(() => playText(ref.current!, JSON.parse(signature), pin, demo), [signature, pin, demo])
  return <span ref={ref} />
}
