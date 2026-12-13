// Hit test rendered bounds so nested layouts, rotation and the canvas zoom are included.
export function marquee(board: HTMLElement, startX: number, startY: number, select: (ids: string[]) => void) {
  const rect = document.createElement('div')
  rect.className = 'marquee'
  document.body.append(rect)
  const candidates = [...board.querySelectorAll<HTMLElement>('.node:not(.locked):not([data-section])')]
    .filter((a) => a.offsetWidth && !a.closest('.locked'))
    .map((el) => ({ el, b: el.getBoundingClientRect() }))
  let moved = false
  document.onpointermove = (ev) => {
    const x = Math.min(startX, ev.clientX),
      y = Math.min(startY, ev.clientY),
      w = Math.abs(ev.clientX - startX),
      h = Math.abs(ev.clientY - startY)
    if (w + h < 5 && !moved) return
    moved = true
    Object.assign(rect.style, { left: x + 'px', top: y + 'px', width: w + 'px', height: h + 'px' })
    const hits = candidates.filter(
      ({ b }) => b.left >= x && b.right <= x + w && b.top >= y && b.bottom <= y + h,
    )
    select(
      hits
        .filter(({ el }) => !hits.some((a) => a.el !== el && a.el.contains(el)))
        .map((a) => a.el.dataset.id!),
    )
  }
  document.onpointerup = document.onpointercancel = () => {
    rect.remove()
    document.onpointermove = document.onpointercancel = document.onpointerup = null
  }
}
