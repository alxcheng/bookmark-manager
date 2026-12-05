import { Fragment } from 'react'
import { useDroppable } from '@dnd-kit/core'
import { motion } from 'motion/react'
import { ChevronRight, House } from 'lucide-react'
import { ROOT, type NodeId } from '../types'
import { navigate, useApp } from '../store/app'
import { pathTo } from '../lib/tree'
import { cls } from '../lib/files'
import { Pill } from './PillIsland'

export function Breadcrumbs() {
  const nodes = useApp((s) => s.nodes)
  const folder = useApp((s) => s.folder)
  const path = pathTo(nodes, folder)
  return (
    <Pill className="crumbs">
      {path.map((id, i) => (
        <Fragment key={id}>
          {i > 0 && (
            <motion.span layout="position" className="sep">
              <ChevronRight size={14} strokeWidth={1.6} />
            </motion.span>
          )}
          <Crumb id={id} current={i === path.length - 1} />
        </Fragment>
      ))}
    </Pill>
  )
}

function Crumb({ id, current }: { id: NodeId; current: boolean }) {
  const title = useApp((s) => s.nodes[id]?.title ?? '')
  const dragging = useApp((s) => !!s.drag)
  const { setNodeRef, isOver } = useDroppable({ id: `crumb:${id}` })
  return (
    <motion.button
      layout="position"
      ref={setNodeRef}
      type="button"
      className={cls('crumb', current && 'current', dragging && 'armed', isOver && 'hot')}
      onClick={() => navigate(id)}
      title={id === ROOT ? 'Home' : title}
      aria-label={id === ROOT ? 'Home' : title}
    >
      {id === ROOT ? <House size={17} strokeWidth={1.6} /> : <span>{title}</span>}
    </motion.button>
  )
}
