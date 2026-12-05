import { forwardRef, useCallback, type CSSProperties, type MouseEvent, type Ref } from 'react'
import { motion } from 'motion/react'
import { useSortable } from '@dnd-kit/sortable'
import type { BNode, NodeId } from '../types'
import {
  clickSelect,
  justDragged,
  openMenu,
  openNode,
  select,
  startRename,
  useApp,
} from '../store/app'
import { pathLabel } from '../lib/tree'
import { cls } from '../lib/files'
import { TileIcon } from './TileIcon'
import { InlineRename } from './InlineRename'
import { Rim } from './LiquidGlass'
import { pop, snap } from '../lib/motion'

const tileMotion = (delay: number) => ({
  initial: { opacity: 0, scale: 0.6 },
  animate: { opacity: 1, scale: 1, transition: { ...pop, delay } },
  exit: { opacity: 0, scale: 0.6, transition: { ...pop, opacity: { duration: 0.12 } } },
  transition: { layout: snap },
})

export function TileView({
  node,
  selected,
  drop,
  ghost,
  count,
  path,
  lifted,
}: {
  node: BNode
  selected?: boolean
  drop?: boolean
  ghost?: boolean
  count?: number
  path?: string
  lifted?: boolean
}) {
  const renaming = useApp((s) => s.renaming === node.id) && !lifted
  const tint = node.type === 'folder' && node.hue != null ? ({ '--h': node.hue } as CSSProperties) : undefined
  return (
    <div className={cls('tile-view', ghost && 'ghost', lifted && 'lifted')}>
      <div data-lit="tile" className={cls('tile', node.type, tint && 'tinted', selected && 'sel', drop && 'drop')} style={tint}>
        <Rim />
        <TileIcon node={node} />
        {count && count > 1 ? <span className="badge">{count}</span> : null}
      </div>
      {renaming ? <InlineRename id={node.id} /> : <div className="tile-title">{node.title}</div>}
      {path ? <div className="tile-path">{path}</div> : null}
    </div>
  )
}

let titleTimer = 0

function onTileClick(e: MouseEvent, id: NodeId) {
  if (justDragged()) return
  const mod = e.metaKey || e.ctrlKey
  if (mod || e.shiftKey) return clickSelect(id, e.shiftKey, mod)
  if (useApp.getState().renaming === id) return
  window.clearTimeout(titleTimer)
  if (e.detail > 1) return
  if ((e.target as HTMLElement).closest('.tile-title')) {
    select([id])
    titleTimer = window.setTimeout(() => openNode(id), 260)
    return
  }
  openNode(id)
}

function onTileDouble(e: MouseEvent, id: NodeId) {
  if (!(e.target as HTMLElement).closest('.tile-title')) return
  window.clearTimeout(titleTimer)
  startRename(id)
}

function onTileContext(e: MouseEvent, id: NodeId) {
  e.preventDefault()
  e.stopPropagation()
  const s = useApp.getState()
  const ids = s.selection.includes(id) ? s.selection : [id]
  if (!s.selection.includes(id)) select([id])
  openMenu(e.clientX, e.clientY, ids)
}

export const SortableTile = forwardRef(function SortableTile(
  { id, showPath, delay = 0 }: { id: NodeId; showPath: boolean; delay?: number },
  outer: Ref<HTMLDivElement>,
) {
  const node = useApp((s) => s.nodes[id])
  const selected = useApp((s) => s.selection.includes(id))
  const drop = useApp((s) => s.drag?.into === id || s.fileTarget === id)
  const ghost = useApp((s) => !!s.drag?.ids.includes(id))
  const pos = useApp((s) => (showPath ? undefined : s.nodes[id]?.pos))
  const path = useApp((s) => (showPath && s.nodes[id] ? pathLabel(s.nodes, s.nodes[id].parentId) : undefined))
  const dragging = useApp((s) => !!s.drag)
  const { setNodeRef, attributes, listeners } = useSortable({ id, disabled: showPath })
  const ref = useCallback(
    (el: HTMLDivElement | null) => {
      setNodeRef(el)
      if (typeof outer === 'function') outer(el)
      else if (outer) outer.current = el
    },
    [setNodeRef, outer],
  )
  if (!node) return null
  return (
    <motion.div
      ref={ref}
      layout={!dragging}
      {...tileMotion(delay)}
      data-tile={id}
      className="slot"
      style={pos ? { gridColumnStart: pos.c + 1, gridRowStart: pos.r + 1 } : undefined}
      {...attributes}
      {...listeners}
      tabIndex={-1}
      onClick={(e) => onTileClick(e, id)}
      onDoubleClick={(e) => onTileDouble(e, id)}
      onMouseDown={(e) => e.button === 1 && e.preventDefault()}
      onAuxClick={(e) => {
        if (e.button !== 1) return
        e.preventDefault()
        openNode(id)
      }}
      onContextMenu={(e) => onTileContext(e, id)}
    >
      <TileView node={node} selected={selected} drop={drop} ghost={ghost} path={path} />
    </motion.div>
  )
})
