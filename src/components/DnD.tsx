import type { ReactNode } from 'react'
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  closestCenter,
  pointerWithin,
  useSensor,
  useSensors,
  type CollisionDetection,
  type DragEndEvent,
  type DragMoveEvent,
  type DragStartEvent,
} from '@dnd-kit/core'
import { markDragEnd, mergeInto, moveNodes, placeCells, useApp, visibleIds, type Drag } from '../store/app'
import { cellAt, TILE_W } from '../lib/layout'
import { camZ, edgePan } from '../lib/camera'
import { isFolder } from '../lib/tree'
import { TileView } from './Tile'
import { pulse } from '../lib/motion'

const isCrumb = (id: unknown) => String(id).startsWith('crumb:')

const collide: CollisionDetection = (args) => {
  const hits = pointerWithin(args)
  if (hits.length) return hits
  return closestCenter({ ...args, droppableContainers: args.droppableContainers.filter((c) => !isCrumb(c.id)) })
}

function target(e: DragMoveEvent, drag: Drag): Pick<Drag, 'into' | 'cell'> {
  const none = { into: null, cell: null }
  if (e.over && isCrumb(e.over.id)) return none
  const s = useApp.getState()
  if (s.query.trim()) return none
  const grid = document.querySelector<HTMLElement>('.page:not([data-exiting]) .grid.free')
  if (!grid) return none
  const a = e.activatorEvent as PointerEvent
  const x = a.clientX + e.delta.x
  const y = a.clientY + e.delta.y
  const hit = cellAt(grid.getBoundingClientRect(), x, y, camZ.get())
  const cell = { c: hit.c, r: hit.r }
  const kids = (s.nodes[s.folder] as { children: string[] }).children
  const occ = kids.find((k) => !drag.ids.includes(k) && s.nodes[k].pos?.c === cell.c && s.nodes[k].pos?.r === cell.r)
  if (occ && hit.dx > TILE_W * 0.24 && hit.dx < TILE_W * 0.76 && hit.dy < 84) return { into: occ, cell: null }
  return { into: null, cell }
}

export function DnD({ children }: { children: ReactNode }) {
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }))
  const drag = useApp((s) => s.drag)
  const activeNode = useApp((s) => (s.drag ? s.nodes[s.drag.active] : undefined))

  const onStart = (e: DragStartEvent) => {
    const id = String(e.active.id)
    const s = useApp.getState()
    const ids = s.selection.includes(id) ? visibleIds(s).filter((x) => s.selection.includes(x)) : [id]
    useApp.setState({ drag: { active: id, ids, into: null, cell: null }, menu: null, renaming: null })
  }

  const track = (e: DragMoveEvent) => {
    const d = useApp.getState().drag
    if (!d) return
    const a = e.activatorEvent as PointerEvent
    edgePan({ x: a.clientX + e.delta.x, y: a.clientY + e.delta.y })
    const t = target(e, d)
    if (t.into !== d.into || t.cell?.c !== d.cell?.c || t.cell?.r !== d.cell?.r) {
      useApp.setState({ drag: { ...d, ...t } })
    }
  }

  const onEnd = (e: DragEndEvent) => {
    const d = useApp.getState().drag
    edgePan(null)
    useApp.setState({ drag: null })
    markDragEnd()
    if (!d) return
    const oid = e.over ? String(e.over.id) : ''
    if (isCrumb(oid)) return moveNodes(d.ids, oid.slice(6))
    if (d.into) pulse(d.into)
    const nodes = useApp.getState().nodes
    if (d.into) return isFolder(nodes[d.into]) ? moveNodes(d.ids, d.into) : mergeInto(d.into, d.ids)
    if (d.cell) placeCells(d.ids, d.active, d.cell)
  }

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={collide}
      onDragStart={onStart}
      onDragMove={track}
      onDragOver={track}
      onDragEnd={onEnd}
      onDragCancel={() => {
        edgePan(null)
        useApp.setState({ drag: null })
      }}
    >
      {children}
      <DragOverlay dropAnimation={null}>
        {drag && activeNode ? <TileView node={activeNode} count={drag.ids.length} lifted /> : null}
      </DragOverlay>
    </DndContext>
  )
}
