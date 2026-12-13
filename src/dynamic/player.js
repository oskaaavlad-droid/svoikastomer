// Shared Web Animations player. Kept self-contained for standalone HTML exports.
export function playText(host, config, pinned, demo = false) {
  const d = config,
    items = d.items,
    reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
  const initial = Math.max(
    0,
    items.findIndex((a) => a.id === d.initial),
  )
  let index = initial,
    timer,
    busy = false,
    count = 0,
    disposed = false,
    animations = []
  const target = host.parentElement,
    controller = new AbortController(),
    signal = controller.signal
  const box = document.createElement('span')
  box.style.cssText =
    'display:inline-grid;vertical-align:baseline;max-width:100%;grid-template-columns:minmax(0,1fr)'
  const root = d.imported?.kind === 'CSS' ? host.shadowRoot || host.attachShadow({ mode: 'open' }) : host
  root.replaceChildren(box)
  const ink =
    ';background-image:var(--ubb-ink,none);background-clip:text;-webkit-background-clip:text;-webkit-text-fill-color:var(--ubb-face,currentColor)'
  function phrase(text) {
    const el = document.createElement('span')
    el.style.cssText = 'grid-area:1/1;min-width:0;white-space:inherit' + ink
    el.textContent = text
    box.append(el)
    return el
  }
  const split = (s) =>
    typeof Intl.Segmenter === 'function'
      ? Array.from(new Intl.Segmenter().segment(s), (a) => a.segment)
      : Array.from(s)
  function parts(el, words) {
    const values = words ? el.textContent.split(/(\s+)/) : split(el.textContent)
    el.replaceChildren()
    el.style.backgroundImage = 'none'
    const pieces = values.map((v) => {
      const part = document.createElement('span')
      part.textContent = v
      part.style.cssText = 'display:inline-block;white-space:pre' + ink
      el.append(part)
      return part
    })
    // Keep one continuous gradient while letters animate independently.
    if (getComputedStyle(el).getPropertyValue('--ubb-ink').trim().endsWith(')')) {
      const size = el.offsetWidth + 'px ' + el.offsetHeight + 'px'
      const offsets = pieces.map((a) => `${el.offsetLeft - a.offsetLeft}px ${el.offsetTop - a.offsetTop}px`)
      pieces.forEach((a, i) => {
        a.style.backgroundSize = size
        a.style.backgroundPosition = offsets[i]
      })
    }
    return pieces
  }
  let current = phrase(items.find((a) => a.id === pinned)?.text ?? items[index].text)
  function animate(el, frames, time = d.duration, wait = 0) {
    animations.push(
      el.animate(frames, { duration: time, delay: wait, easing: 'cubic-bezier(.2,.7,.2,1)', fill: 'both' }),
    )
  }
  function transition(old, next) {
    const effect = d.effect,
      sign = d.reverse ? -1 : 1,
      t = d.duration
    const fade = { opacity: 0 },
      end = { opacity: 1, transform: 'none', filter: 'none' }
    if (
      ['Character Stagger', 'Word Stagger', 'Typewriter', 'Smooth Morph'].includes(effect) &&
      old.textContent.length + next.textContent.length < 1500
    ) {
      const to = parts(next, effect === 'Word Stagger')
      if (d.reverse) to.reverse()
      if (effect === 'Smooth Morph') {
        const from = parts(old, false),
          pool = new Map()
        for (const a of from) {
          if (!pool.has(a.textContent)) pool.set(a.textContent, [])
          pool.get(a.textContent).push(a)
        }
        const scale = box.getBoundingClientRect().width / (box.offsetWidth || 1) || 1
        const positions = new Map([...to, ...from].map((a) => [a, a.getBoundingClientRect()]))
        for (const a of to) {
          const b = pool.get(a.textContent)?.shift()
          if (b) {
            const x = positions.get(b),
              y = positions.get(a)
            b.style.visibility = 'hidden'
            animate(a, [
              { transform: `translate(${(x.left - y.left) / scale}px,${(x.top - y.top) / scale}px)` },
              { transform: 'none' },
            ])
          } else animate(a, [{ ...fade, transform: `translateY(${sign * 0.45}em) scale(.8)` }, end])
        }
        animate(old, [end, { ...fade, transform: `translateY(${-sign * 0.4}em)` }])
        return
      }
      animate(old, [end, fade], t * 0.2)
      to.forEach((a, i) =>
        animate(
          a,
          [{ ...fade, transform: effect === 'Typewriter' ? 'none' : 'translateY(.45em)' }, end],
          effect === 'Typewriter' ? 1 : t * 0.4,
          ((effect === 'Typewriter' ? 0.98 : 0.6) * t * i) / to.length,
        ),
      )
      return
    }
    const slide = { 'Slide Up': [0, 1], 'Slide Down': [0, -1], 'Slide Left': [-1, 0], 'Slide Right': [1, 0] }[
      effect
    ]
    let enter = { ...fade },
      exit = { ...fade }
    if (slide) {
      const move = (k) => `translate(${slide[0] * k}em,${slide[1] * k}em)`
      enter.transform = move(sign)
      exit.transform = move(-sign)
    }
    if (effect === 'Blur Fade' || effect === 'Blur Morph') enter.filter = 'blur(12px)'
    if (effect === 'Blur Morph') {
      exit.filter = 'blur(12px)'
      exit.transform = 'scale(1.12)'
      enter.transform = 'scale(.88)'
    }
    if (effect === 'Scale In') enter.transform = 'scale(.45)'
    if (effect === 'Flip') {
      enter.transform = `perspective(500px) rotateX(${90 * sign}deg)`
      exit.transform = `perspective(500px) rotateX(${-90 * sign}deg)`
    }
    if (effect === 'Clip Reveal' || effect === 'Mask Slide') {
      enter.clipPath = d.reverse ? 'inset(0 0 0 100%)' : 'inset(0 100% 0 0)'
      end.clipPath = 'inset(0 0 0 0)'
      if (effect === 'Mask Slide') enter.transform = `translateX(${-sign * 55}%)`
    }
    if (effect === 'Gradient Reveal') {
      next.style.maskImage = `linear-gradient(${sign * 90}deg,black 35%,transparent 65%)`
      next.style.maskSize = '300% 100%'
      enter.maskPosition = d.reverse ? '0%' : '100%'
      end.maskPosition = d.reverse ? '100%' : '0%'
    }
    animate(old, [{ opacity: 1 }, exit], t * 0.7)
    animate(next, [enter, end])
  }
  function schedule() {
    if (d.mode === 'Auto' && !pinned && (d.loop || count < items.length - 1))
      timer = setTimeout(advance, (items[index].hold || d.interval) + (count ? d.pause : d.first))
  }
  function advance() {
    if (disposed || busy || (!d.loop && count >= items.length - 1)) return
    busy = true
    timer = setTimeout(() => {
      index = (index + 1) % items.length
      count++
      const next = phrase(items[index].text)
      current.setAttribute('aria-hidden', 'true')
      if (!reduced) transition(current, next)
      Promise.allSettled(animations.map((a) => a.finished)).then(() => {
        if (disposed) return
        animations.forEach((a) => a.cancel())
        animations = []
        box.replaceChildren()
        current = phrase(items[index].text)
        busy = false
        schedule()
      })
    }, d.delay)
  }
  if (!pinned && items.length > 1) {
    if (d.mode === 'Hover') target.addEventListener('mouseenter', advance, { signal })
    if (d.mode === 'Click') target.addEventListener('click', advance, { signal })
    if (d.mode === 'Scroll') {
      const root = host.closest('.board')?.parentElement?.parentElement || window
      let prev = -Infinity
      root.addEventListener(
        'scroll',
        () => {
          if (performance.now() - prev > 200) {
            advance()
            prev = performance.now()
          }
        },
        { signal, capture: true, passive: true },
      )
    }
    if (demo) advance()
    else schedule()
  }
  return () => {
    disposed = true
    clearTimeout(timer)
    controller.abort()
    animations.forEach((a) => a.cancel())
    box.remove()
  }
}
