// Vegen op een ticketkaart (telefoon): voorbij de drempel naar links of rechts slepen voert een actie uit.
const THRESHOLD = 80
const state = new WeakMap()

function show(el, x, dir) {
  el.style.transform = x ? `translateX(${x}px)` : ''
  el.style.transition = x ? 'none' : 'transform 0.28s cubic-bezier(0.34, 1.56, 0.64, 1)'
  if (dir) el.dataset.swipe = dir
  else delete el.dataset.swipe
}

export function swipeHandlers({ enabled, onLeft, onRight }) {
  if (!enabled) return {}
  return {
    onTouchStart(e) {
      if (e.target.closest('select, input, textarea')) return
      const t = e.touches[0]
      state.set(e.currentTarget, { x: t.clientX, y: t.clientY, horizontal: null, dx: 0 })
    },
    onTouchMove(e) {
      const s = state.get(e.currentTarget)
      if (!s) return
      const t = e.touches[0]
      const x = t.clientX - s.x
      const y = t.clientY - s.y
      if (s.horizontal === null && (Math.abs(x) > 8 || Math.abs(y) > 8)) s.horizontal = Math.abs(x) > Math.abs(y) * 1.3
      if (!s.horizontal) return
      if ((x < 0 && !onLeft) || (x > 0 && !onRight)) return
      s.dx = Math.max(-140, Math.min(140, x))
      const far = Math.abs(s.dx) >= THRESHOLD
      show(e.currentTarget, s.dx, `${s.dx < 0 ? 'left' : 'right'}${far ? '' : '-hint'}`)
    },
    onTouchEnd(e) {
      const s = state.get(e.currentTarget)
      state.delete(e.currentTarget)
      show(e.currentTarget, 0, null)
      if (!s) return
      if (s.dx <= -THRESHOLD) onLeft?.()
      else if (s.dx >= THRESHOLD) onRight?.()
    },
    onTouchCancel(e) {
      state.delete(e.currentTarget)
      show(e.currentTarget, 0, null)
    }
  }
}
