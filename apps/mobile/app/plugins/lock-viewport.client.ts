// Mobile: disable pinch/double-tap zoom and horizontal page scroll.
export default defineNuxtPlugin(() => {
  const meta = document.querySelector('meta[name="viewport"]')
  const content = 'width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover'
  if (meta) meta.setAttribute('content', content)

  const root = document.documentElement
  root.style.overflowX = 'hidden'
  root.style.touchAction = 'pan-y'
  document.body.style.overflowX = 'hidden'
  document.body.style.touchAction = 'pan-y'
  document.body.style.maxWidth = '100vw'

  const stop = (e: Event) => e.preventDefault()
  for (const type of ['gesturestart', 'gesturechange', 'gestureend']) {
    document.addEventListener(type, stop, { passive: false })
  }
  document.addEventListener('touchmove', (e) => {
    if (e.touches.length > 1) e.preventDefault()
  }, { passive: false })

  let lastTap = 0
  document.addEventListener('touchend', (e) => {
    const now = Date.now()
    if (now - lastTap < 300) e.preventDefault()
    lastTap = now
  }, { passive: false })

  document.addEventListener('wheel', (e) => {
    if (e.ctrlKey) e.preventDefault()
  }, { passive: false })

  // Cancel horizontal page drags unless they start inside a horizontally scrollable element.
  let sx = 0, sy = 0, scrollable = false
  document.addEventListener('touchstart', (e) => {
    const t = e.touches[0]
    if (!t) return
    sx = t.clientX; sy = t.clientY
    scrollable = false
    for (let el = e.target as HTMLElement | null; el && el !== document.body; el = el.parentElement) {
      if (el.scrollWidth > el.clientWidth && /(auto|scroll)/.test(getComputedStyle(el).overflowX)) { scrollable = true; break }
    }
  }, { passive: true })
  document.addEventListener('touchmove', (e) => {
    const t = e.touches[0]
    if (!t || scrollable || e.touches.length > 1) return
    if (Math.abs(t.clientX - sx) > Math.abs(t.clientY - sy) && e.cancelable) e.preventDefault()
  }, { passive: false })

  window.addEventListener('scroll', () => { if (window.scrollX) window.scrollTo(0, window.scrollY) }, { passive: true })
})
