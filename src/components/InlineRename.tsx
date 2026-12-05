import { useLayoutEffect, useRef, useState } from 'react'
import { updateNode, useApp } from '../store/app'
import type { NodeId } from '../types'

export function InlineRename({ id }: { id: NodeId }) {
  const original = useApp((s) => s.nodes[id]?.title ?? '')
  const [value, setValue] = useState(original)
  const ref = useRef<HTMLInputElement>(null)
  const done = useRef(false)

  useLayoutEffect(() => {
    ref.current?.focus()
    ref.current?.select()
  }, [])

  const finish = (save: boolean) => {
    if (done.current) return
    done.current = true
    const v = value.trim()
    if (save && v && v !== original) updateNode(id, { title: v })
    useApp.setState({ renaming: null })
  }

  const stop = (e: { stopPropagation(): void }) => e.stopPropagation()

  return (
    <input
      ref={ref}
      className="rename"
      value={value}
      spellCheck={false}
      onChange={(e) => setValue(e.target.value)}
      onKeyDown={(e) => {
        e.stopPropagation()
        if (e.key === 'Enter') finish(true)
        if (e.key === 'Escape') finish(false)
      }}
      onBlur={() => finish(true)}
      onPointerDown={stop}
      onClick={stop}
      onDoubleClick={stop}
    />
  )
}
