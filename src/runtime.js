// Standalone site runtime. Intentionally independent of React and the editor.
const reduced = matchMedia('(prefers-reduced-motion:reduce)').matches
if (location.protocol === 'file:')
  document.querySelectorAll('[data-local]').forEach((n) => n.setAttribute('src', n.dataset.local))
if (!reduced) {
  document.querySelectorAll('[data-spin]').forEach((n) => n.setAttribute('auto-rotate', ''))
  document.querySelectorAll('[data-play]').forEach((n) => n.setAttribute('autoplay', ''))
  document.querySelectorAll('video.ub-bg').forEach((v) => v.play().catch(() => {}))
}
const root = document.querySelector('.site')
function resize() {
  root.style.zoom = document.documentElement.clientWidth / parseFloat(getComputedStyle(root).width)
}
resize()
addEventListener('resize', resize)
const observer = new IntersectionObserver((entries) =>
  entries.forEach((e) => {
    if (!e.isIntersecting) return
    const el = e.target
    el.classList.add('visible')
    observer.unobserve(el)
    if (!reduced && el.hasAttribute('data-count')) {
      const start = performance.now(),
        duration = Number(el.parentElement.dataset.speed) * 1000
      function count(t) {
        const ratio = Math.max(0, Math.min(1, (t - start) / duration))
        el.textContent = String(Math.round(+el.dataset.count * ratio))
        if (ratio < 1) requestAnimationFrame(count)
      }
      if (duration) requestAnimationFrame(count)
    }
  }),
)
document.querySelectorAll('.scroll,[data-count]').forEach((n) => observer.observe(n))
for (const el of document.querySelectorAll('.ub')) {
  const dialog = el.querySelector('dialog'),
    slides = el.querySelectorAll('[data-slide]'),
    tabs = el.querySelectorAll('[role=tab]')
  let index = 0
  function slide(step) {
    slides[index].hidden = true
    index = (index + step + slides.length) % slides.length
    slides[index].hidden = false
  }
  if (!reduced && slides.length > 1 && +el.dataset.speed)
    setInterval(
      () => {
        if (!document.hidden && !el.matches(':hover,:focus-within')) slide(1)
      },
      Math.max(500, +el.dataset.speed * 1000),
    )
  tabs.forEach(
    (tab, i) =>
      (tab.onclick = () => {
        tabs.forEach((t) => t.setAttribute('aria-selected', String(t === tab)))
        el.querySelectorAll('[role=tabpanel]').forEach((p, j) => (p.hidden = i !== j))
      }),
  )
  el.addEventListener('click', (ev) => {
    const b = ev.target.closest('button')
    if (!b) return
    const data = b.dataset
    if ('step' in data && slides.length) slide(+data.step)
    if ('open' in data) dialog.showModal()
    if ('close' in data) dialog.close()
    if ('photo' in data) {
      const img = dialog.querySelector('img') ?? dialog.appendChild(new Image())
      img.alt = 'Expanded image'
      img.src = b.querySelector('img').src
      dialog.showModal()
    }
    if (b.hasAttribute('aria-expanded'))
      b.setAttribute('aria-expanded', String(b.getAttribute('aria-expanded') !== 'true'))
  })
}
if (!reduced) {
  const items = [...document.querySelectorAll('[data-parallax]')]
  if (items.length) {
    let pending = false
    const paint = () => {
      pending = false
      for (const el of items) {
        const rect = el.parentElement.getBoundingClientRect()
        el.style.translate = `0 ${Math.round(Math.max(-1, Math.min(1, (innerHeight / 2 - rect.top - rect.height / 2) / innerHeight)) * Number(el.dataset.parallax))}px`
      }
    }
    paint()
    addEventListener(
      'scroll',
      () => {
        if (!pending) {
          pending = true
          requestAnimationFrame(paint)
        }
      },
      { passive: true },
    )
  }
}
document.querySelectorAll('model-viewer').forEach((el) =>
  el.addEventListener('load', () => {
    el.timeScale = Number(el.dataset.rate)
  }),
)
