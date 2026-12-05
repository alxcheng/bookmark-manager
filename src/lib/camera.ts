import { animate, motionValue } from 'motion/react'
import { snap } from './motion'

export const camX = motionValue(0)
export const camY = motionValue(0)
export const camZ = motionValue(1)

const MIN_Z = 0.35
const MAX_Z = 1.6
const STEP = 28
const KEEP = 180

let stage: HTMLElement | null = null
let content: HTMLElement | null = null
let saved: { x: number; y: number; z: number } | null = null

export function bindCamera(s: HTMLElement | null, c: HTMLElement | null) {
  stage = s
  content = c
}

const clampNum = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

function bounds(z: number) {
  const g = content?.querySelector<HTMLElement>('.grid')
  const s = stage
  if (!g || !s) return null
  const vw = s.clientWidth
  const vh = s.clientHeight
  const left = g.offsetLeft * z
  const top = g.offsetTop * z
  const w = Math.max(g.offsetWidth, 1) * z
  const h = Math.max(g.offsetHeight, 1) * z
  return {
    minX: KEEP - (left + w),
    maxX: vw - KEEP - left,
    minY: KEEP - (top + h),
    maxY: vh - KEEP - top,
  }
}

function clampPan(x: number, y: number, z: number) {
  const b = bounds(z)
  if (!b) return { x, y }
  return {
    x: clampNum(x, Math.min(b.minX, 0), Math.max(b.maxX, 0)),
    y: clampNum(y, Math.min(b.minY, 0), Math.max(b.maxY, 0)),
  }
}

export function panBy(dx: number, dy: number) {
  const z = camZ.get()
  const p = clampPan(camX.get() - clampNum(dx, -STEP, STEP), camY.get() - clampNum(dy, -STEP, STEP), z)
  camX.stop()
  camY.stop()
  camX.set(p.x)
  camY.set(p.y)
  saved = null
}

export function zoomAt(factor: number, px: number, py: number, smooth = false) {
  const z0 = camZ.get()
  const z = clampNum(z0 * factor, MIN_Z, MAX_Z)
  if (z === z0) return
  const r = stage?.getBoundingClientRect()
  const ox = px - (r?.left ?? 0) - (stage ? parseFloat(getComputedStyle(stage).paddingLeft) : 0)
  const oy = py - (r?.top ?? 0) - (stage ? parseFloat(getComputedStyle(stage).paddingTop) : 0)
  const x = ox - ((ox - camX.get()) * z) / z0
  const y = oy - ((oy - camY.get()) * z) / z0
  const p = clampPan(x, y, z)
  saved = null
  if (smooth) return go(p.x, p.y, z)
  camX.set(p.x)
  camY.set(p.y)
  camZ.set(z)
}

function go(x: number, y: number, z: number) {
  animate(camX, x, snap)
  animate(camY, y, snap)
  animate(camZ, z, snap)
}

export function resetCamera(smooth = true) {
  saved = null
  if (smooth) go(0, 0, 1)
  else {
    camX.set(0)
    camY.set(0)
    camZ.set(1)
  }
}

export function homePan() {
  saved = null
  go(0, 0, camZ.get())
}

export const isOverview = () => saved !== null

export function toggleOverview() {
  if (saved) {
    const s = saved
    saved = null
    return go(s.x, s.y, s.z)
  }
  const g = content?.querySelector<HTMLElement>('.grid')
  if (!g || !stage) return
  const vw = stage.clientWidth
  const vh = stage.clientHeight
  const z = clampNum(Math.min(vw / g.offsetWidth, vh / g.offsetHeight) * 0.92, MIN_Z, 1)
  const x = (vw - g.offsetWidth * z) / 2 - g.offsetLeft * z
  const y = (vh - g.offsetHeight * z) / 2 - g.offsetTop * z
  const prev = { x: camX.get(), y: camY.get(), z: camZ.get() }
  go(x, y, z)
  saved = prev
}

export function reveal(el: HTMLElement | null) {
  if (!el || !stage) return
  const r = el.getBoundingClientRect()
  const s = stage.getBoundingClientRect()
  const pad = 24
  let dx = 0
  let dy = 0
  if (r.left < s.left + pad) dx = s.left + pad - r.left
  else if (r.right > s.right - pad) dx = s.right - pad - r.right
  if (r.top < s.top + 104) dy = s.top + 104 - r.top
  else if (r.bottom > s.bottom - 120) dy = s.bottom - 120 - r.bottom
  if (dx || dy) go(camX.get() + dx, camY.get() + dy, camZ.get())
}

let edge = 0
let pointer: { x: number; y: number } | null = null

export function edgePan(p: { x: number; y: number } | null) {
  pointer = p
  if (!p) {
    cancelAnimationFrame(edge)
    edge = 0
    return
  }
  if (edge) return
  const tick = () => {
    if (!pointer || !stage) return (edge = 0)
    const s = stage.getBoundingClientRect()
    const zone = 70
    const push = (d: number) => (d < zone ? ((zone - d) / zone) * 14 : 0)
    const dx = push(pointer.x - s.left) - push(s.right - pointer.x)
    const dy = push(pointer.y - s.top) - push(s.bottom - pointer.y)
    if (dx || dy) {
      const p2 = clampPan(camX.get() + dx, camY.get() + dy, camZ.get())
      camX.set(p2.x)
      camY.set(p2.y)
    }
    edge = requestAnimationFrame(tick)
  }
  edge = requestAnimationFrame(tick)
}
