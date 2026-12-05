import { toneAt } from './tone'

const angles = new WeakMap<HTMLElement, number>()
const last = new WeakMap<HTMLElement, string>()
let px = 0
let py = 0
let active = false
let queued = false

export function schedule() {
  if (queued) return
  queued = true
  requestAnimationFrame(frame)
}

function frame() {
  queued = false
  if (document.documentElement.classList.contains('zooming')) return
  const lx = active ? px : innerWidth * 0.22
  const ly = active ? py : -innerHeight * 0.4
  for (const el of document.querySelectorAll<HTMLElement>('[data-lit]')) {
    const r = el.getBoundingClientRect()
    if (!r.width || r.bottom < -60 || r.top > innerHeight + 60) continue
    const cx = r.left + r.width / 2
    const cy = r.top + r.height / 2
    const dx = lx - cx
    const dy = ly - cy
    const d = Math.hypot(dx, dy) || 1
    let a = (Math.atan2(dy, dx) * 180) / Math.PI + 90
    const prev = angles.get(el)
    if (prev != null) a += Math.round((prev - a) / 360) * 360
    angles.set(el, a)
    const inside = lx >= r.left && lx <= r.right && ly >= r.top && ly <= r.bottom
    const li = active ? Math.max(0.45, Math.min(1, 1.2 - d / 850)) : 0.75
    const tile = el.dataset.lit === 'tile' && active && !el.closest('.lifted, .ghost, .dialog')
    const tilt = tile && inside
    const rx = tilt ? (-(ly - cy) / (r.height / 2)) * 9 : 0
    const ry = tilt ? ((lx - cx) / (r.width / 2)) * 9 : 0
    const reach = 170
    const pull = !tile ? 0 : inside ? 0.11 : d < reach ? 0.045 * (1 - d / reach) ** 2 : 0
    const tx = dx * pull
    const ty = dy * pull
    const ix = tilt ? dx * 0.08 : 0
    const iy = tilt ? dy * 0.08 : 0
    const tone = toneAt(el.dataset.lit === 'tile' ? new DOMRect(r.left, r.top + r.height * 0.5, r.width, r.height * 0.5 + 34) : r)
    if (tone) {
      if (el.dataset.tone !== tone) el.dataset.tone = tone
    } else if (el.dataset.tone) delete el.dataset.tone
    const sig = `${a | 0}|${(li * 50) | 0}|${rx.toFixed(1)}|${ry.toFixed(1)}|${tx.toFixed(1)}|${ty.toFixed(1)}|${ix.toFixed(1)}|${iy.toFixed(1)}`
    if (last.get(el) === sig) continue
    last.set(el, sig)
    el.style.setProperty('--la', `${a.toFixed(1)}deg`)
    el.style.setProperty('--li', li.toFixed(3))
    el.style.setProperty('--rx', `${rx.toFixed(2)}deg`)
    el.style.setProperty('--ry', `${ry.toFixed(2)}deg`)
    el.style.setProperty('--tx', `${tx.toFixed(2)}px`)
    el.style.setProperty('--ty', `${ty.toFixed(2)}px`)
    el.style.setProperty('--ix', `${ix.toFixed(2)}px`)
    el.style.setProperty('--iy', `${iy.toFixed(2)}px`)
  }
}

export function startLight() {
  const move = (e: PointerEvent) => {
    px = e.clientX
    py = e.clientY
    active = true
    schedule()
  }
  const leave = () => {
    active = false
    schedule()
  }
  const mo = new MutationObserver(schedule)
  mo.observe(document.body, { childList: true, subtree: true })
  window.addEventListener('pointermove', move, { passive: true })
  document.documentElement.addEventListener('pointerleave', leave)
  window.addEventListener('blur', leave)
  window.addEventListener('scroll', schedule, { capture: true, passive: true })
  window.addEventListener('resize', schedule)
  schedule()
  return () => {
    mo.disconnect()
    window.removeEventListener('pointermove', move)
    document.documentElement.removeEventListener('pointerleave', leave)
    window.removeEventListener('blur', leave)
    window.removeEventListener('scroll', schedule, { capture: true })
    window.removeEventListener('resize', schedule)
  }
}
