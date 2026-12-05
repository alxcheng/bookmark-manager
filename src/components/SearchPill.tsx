import { useEffect, useRef } from 'react'
import { motion } from 'motion/react'
import { Search } from 'lucide-react'
import { openNode, useApp, visibleIds } from '../store/app'
import { cls } from '../lib/files'
import { Pill } from './PillIsland'

const close = () => useApp.setState({ searchOpen: false, query: '' })

export function SearchPill() {
  const open = useApp((s) => s.searchOpen)
  const query = useApp((s) => s.query)
  const ref = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (open) ref.current?.focus()
  }, [open])

  return (
    <Pill
      className={cls('search', open && 'open')}
      onClick={() => !open && useApp.setState({ searchOpen: true })}
      title={open ? undefined : 'Search'}
    >
      <motion.span layout="position" className="search-ic">
        <Search size={18} strokeWidth={1.6} />
      </motion.span>
      {open && (
        <motion.input
          layout="position"
          ref={ref}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          className="search-input"
          value={query}
          spellCheck={false}
          aria-label="Search"
          onChange={(e) => useApp.setState({ query: e.target.value, selection: [] })}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              close()
              ref.current?.blur()
            }
            if (e.key === 'Enter') {
              const first = visibleIds()[0]
              if (first) openNode(first)
            }
          }}
          onBlur={() => {
            if (!useApp.getState().query.trim()) close()
          }}
        />
      )}
    </Pill>
  )
}
