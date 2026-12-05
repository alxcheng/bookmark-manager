import type { NodeId, Nodes } from '../types'
import { schedule } from './light'

export const snap = { type: 'spring', stiffness: 620, damping: 50 } as const
export const pop = { type: 'spring', stiffness: 520, damping: 44 } as const
export const zoom = { type: 'spring', stiffness: 380, damping: 40 } as const
export const fade = { duration: 0.14, ease: 'easeOut' } as const
export const stagger = (i: number) => Math.min(i, 28) * 0.012

export type Nav = { dir: 'in' | 'out' | 'none'; x: number; y: number }

let nav: Nav = { dir: 'none', x: innerWidth / 2, y: innerHeight / 2 }
const rects = new Map<NodeId, { x: number; y: number }>()

const centerOf = (id: NodeId) => {
  const el = document.querySelector<HTMLElement>(`[data-tile="${CSS.escape(id)}"] .tile`)
  if (!el) return null
  const r = el.getBoundingClientRect()
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 }
}

const chain = (nodes: Nodes, id: NodeId) => {
  const out: NodeId[] = []
  for (let c: NodeId | null = id; c; c = nodes[c]?.parentId ?? null) out.unshift(c)
  return out
}

export function noteNav(nodes: Nodes, from: NodeId, to: NodeId) {
  const mid = { x: innerWidth / 2, y: innerHeight / 2 }
  const down = chain(nodes, to)
  const up = chain(nodes, from)
  if (down.includes(from) && from !== to) {
    const child = down[down.indexOf(from) + 1]
    const p = centerOf(child) ?? mid
    rects.set(child, p)
    nav = { dir: 'in', ...p }
  } else if (up.includes(to) && from !== to) {
    const child = up[up.indexOf(to) + 1]
    nav = { dir: 'out', ...(rects.get(child) ?? mid) }
  } else nav = { dir: 'none', ...mid }
  if (nav.dir !== 'none') {
    document.documentElement.classList.add('zooming')
    window.clearTimeout(zoomTimer)
    zoomTimer = window.setTimeout(endZoom, 900)
  }
}

let zoomTimer = 0
export const endZoom = () => {
  if (!document.documentElement.classList.contains('zooming')) return
  document.documentElement.classList.remove('zooming')
  schedule()
}
export const currentNav = () => nav
export const resetNav = () => {
  nav = { ...nav, dir: 'none' }
}

let lastDown = { x: innerWidth / 2, y: innerHeight / 2, t: 0 }
if (typeof window !== 'undefined') {
  window.addEventListener('pointerdown', (e) => (lastDown = { x: e.clientX, y: e.clientY, t: Date.now() }), true)
}

export function originFor(id?: NodeId | null) {
  const t = id ? centerOf(id) : null
  if (t) return t
  if (Date.now() - lastDown.t < 1500) return { x: lastDown.x, y: lastDown.y }
  return { x: innerWidth / 2, y: innerHeight / 2 }
}

export function pulse(id: NodeId) {
  document
    .querySelector<HTMLElement>(`[data-tile="${CSS.escape(id)}"] .tile`)
    ?.animate([{ scale: 1 }, { scale: 0.9 }, { scale: 1.03 }, { scale: 1 }], { duration: 340, easing: 'cubic-bezier(.3,.7,.2,1)' })
}
