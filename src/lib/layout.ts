import type { NodeId, Nodes } from '../types'

export type Cell = { c: number; r: number }

export const COLS = 8
export const TILE_W = 112
export const ROW_H = 110
export const GAP_X = 16
export const GAP_Y = 26
export const PITCH_X = TILE_W + GAP_X
export const PITCH_Y = ROW_H + GAP_Y

const key = (p: Cell) => `${p.c},${p.r}`
const valid = (p: Cell | undefined): p is Cell =>
  !!p && Number.isInteger(p.c) && Number.isInteger(p.r) && p.c >= 0 && p.r >= 0

export function arrange(d: Nodes) {
  for (const node of Object.values(d)) {
    if (node.type !== 'folder') continue
    const used = new Set<string>()
    const pending: NodeId[] = []
    for (const id of node.children) {
      const n = d[id]
      if (!n) continue
      if (valid(n.pos) && !used.has(key(n.pos))) used.add(key(n.pos))
      else pending.push(id)
    }
    for (const id of pending) {
      const n = d[id]
      const p = n.pos
      let i = valid(p) ? p.r * COLS + Math.min(p.c, COLS - 1) : 0
      while (used.has(key({ c: i % COLS, r: Math.floor(i / COLS) }))) i++
      const cell = { c: i % COLS, r: Math.floor(i / COLS) }
      used.add(key(cell))
      n.pos = cell
    }
    const order = node.children.filter((id) => d[id])
    order.sort((a, b) => d[a].pos!.r - d[b].pos!.r || d[a].pos!.c - d[b].pos!.c)
    if (order.length !== node.children.length || order.some((id, i) => id !== node.children[i])) node.children = order
  }
}

export function cellAt(grid: DOMRect, x: number, y: number, z = 1): Cell & { dx: number; dy: number } {
  const lx = (x - grid.left) / z
  const ly = (y - grid.top) / z
  const c = Math.max(0, Math.floor(lx / PITCH_X))
  const r = Math.max(0, Math.floor(ly / PITCH_Y))
  return { c, r, dx: lx - c * PITCH_X, dy: ly - r * PITCH_Y }
}

export function rescue(d: Nodes) {
  for (const node of Object.values(d)) {
    if (node.type !== 'folder') continue
    const kids = node.children.map((id) => d[id]).filter((n) => n?.pos)
    for (const n of kids) {
      const others = kids.filter((o) => o !== n && o.pos)
      const maxR = others.length ? Math.max(...others.map((o) => o.pos!.r)) : 0
      const maxC = Math.max(COLS - 1, ...others.map((o) => o.pos!.c))
      if (n.pos!.c > maxC + 2 || n.pos!.r > maxR + 2) delete n.pos
    }
  }
}
