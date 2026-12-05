import { useMemo } from 'react'
import { Folder, House } from 'lucide-react'
import { ROOT, type NodeId } from '../types'
import { useApp } from '../store/app'
import { folderList } from '../lib/tree'

export function FolderPicker({ exclude, onPick }: { exclude: NodeId[]; onPick: (id: NodeId) => void }) {
  const nodes = useApp((s) => s.nodes)
  const list = useMemo(() => folderList(nodes, exclude), [nodes, exclude])
  return (
    <div className="picker">
      {list.map(({ id, depth }) => (
        <button
          key={id}
          type="button"
          className="pick"
          style={{ paddingLeft: 12 + depth * 16 }}
          onClick={() => onPick(id)}
          title={id === ROOT ? 'Home' : undefined}
        >
          {id === ROOT ? <House size={15} strokeWidth={1.6} /> : <Folder size={15} strokeWidth={1.6} />}
          {id !== ROOT && <span>{nodes[id].title}</span>}
        </button>
      ))}
    </div>
  )
}
