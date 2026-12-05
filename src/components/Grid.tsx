import { forwardRef, useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent, type ReactNode } from 'react'
import { SortableContext, type SortingStrategy } from '@dnd-kit/sortable'
import { AnimatePresence, motion, type Variants } from 'motion/react'
import { goUp, menuJustClosed, openMenu, useApp } from '../store/app'
import { search } from '../lib/tree'
import type { FolderNode, NodeId } from '../types'
import { bindCamera, camX, camY, camZ, homePan, panBy, zoomAt } from '../lib/camera'
import { currentNav, endZoom, fade, pop, resetNav, stagger, zoom, type Nav } from '../lib/motion'
import { SortableTile } from './Tile'

const still: SortingStrategy = () => null

type Box = { x: number; y: number; w: number; h: number }

const pageMotion: Variants = {
  enter: (n: Nav) => (n.dir === 'in' ? { scale: 0.25, opacity: 0 } : n.dir === 'out' ? { scale: 1.6, opacity: 0 } : { scale: 1, opacity: 0 }),
  center: { scale: 1, opacity: 1, transition: { ...zoom, opacity: { duration: 0.22 } } },
  exit: (n: Nav) =>
    n.dir === 'in'
      ? { scale: 1.6, opacity: 0, transition: { ...zoom, opacity: { duration: 0.18 } } }
      : n.dir === 'out'
        ? { scale: 0.25, opacity: 0, transition: { ...pop, opacity: { duration: 0.2 } } }
        : { opacity: 0, transition: fade },
}

const Page = forwardRef<HTMLDivElement, { nav: Nav; children: ReactNode }>(function Page({ nav, children }, ref) {
  return (
    <motion.div
      ref={ref}
      className="page"
      custom={nav}
      variants={pageMotion}
      initial="enter"
      animate="center"
      exit="exit"
      onAnimationComplete={endZoom}
    >
      {children}
    </motion.div>
  )
})

function Tiles({ ids, query }: { ids: NodeId[]; query: string }) {
  const cell = useApp((s) => (query ? null : s.drag?.cell ?? null))
  const fresh = useRef(currentNav().dir === 'none')
  useEffect(() => {
    fresh.current = false
  }, [])
  return (
    <div className={query ? 'grid' : 'grid free'}>
      {cell && <div className="cell-hint" style={{ gridColumnStart: cell.c + 1, gridRowStart: cell.r + 1 }} />}
      <SortableContext items={ids} strategy={still}>
        <AnimatePresence mode="popLayout">
          {ids.map((id, i) => (
            <SortableTile key={id} id={id} showPath={!!query} delay={fresh.current ? stagger(i) : 0} />
          ))}
        </AnimatePresence>
      </SortableContext>
    </div>
  )
}

export function Grid() {
  const nodes = useApp((s) => s.nodes)
  const folder = useApp((s) => s.folder)
  const query = useApp((s) => s.query.trim())
  const ids = useMemo(
    () => (query ? search(nodes, query) : (nodes[folder] as FolderNode).children),
    [nodes, folder, query],
  )
  const [rubber, setBand] = useState<Box | null>(null)
  const stage = useRef<HTMLElement>(null)
  const wrap = useRef<HTMLDivElement>(null)
  const cam = useRef<HTMLDivElement>(null)
  const pageKey = query ? 'search' : folder
  const nav = currentNav()

  useLayoutEffect(() => {
    const w = wrap.current
    if (w) {
      const r = w.getBoundingClientRect()
      const z = camZ.get()
      w.style.setProperty('--ox', `${(nav.x - r.left) / z}px`)
      w.style.setProperty('--oy', `${(nav.y - r.top) / z}px`)
    }
    if (nav.dir !== 'none') homePan()
    resetNav()
  }, [pageKey])

  useEffect(() => {
    const el = stage.current
    bindCamera(el, cam.current)
    if (!el) return
    const wheel = (e: WheelEvent) => {
      e.preventDefault()
      const k = e.deltaMode === 1 ? 16 : 1
      if (e.ctrlKey) return zoomAt(Math.exp(Math.max(-0.06, Math.min(0.06, -e.deltaY * k * 0.008))), e.clientX, e.clientY)
      if (e.shiftKey && !e.deltaX) return panBy(e.deltaY * k, 0)
      panBy(e.deltaX * k, e.deltaY * k)
    }
    el.addEventListener('wheel', wheel, { passive: false })
    return () => {
      el.removeEventListener('wheel', wheel)
      bindCamera(null, null)
    }
  }, [])

  const startBand = (e: PointerEvent) => {
    if (e.button !== 0) return
    const t = e.target as HTMLElement
    if (t.closest('.slot, .glass, input, button')) return
    const additive = e.shiftKey || e.metaKey || e.ctrlKey
    const base = additive ? useApp.getState().selection : []
    const sx = e.clientX
    const sy = e.clientY
    const rects = [...document.querySelectorAll<HTMLElement>('[data-tile]')].map((el) => ({
      id: el.dataset.tile!,
      r: el.getBoundingClientRect(),
    }))
    let moved = false
    const move = (ev: globalThis.PointerEvent) => {
      const box = {
        x: Math.min(sx, ev.clientX),
        y: Math.min(sy, ev.clientY),
        w: Math.abs(ev.clientX - sx),
        h: Math.abs(ev.clientY - sy),
      }
      if (!moved && box.w < 4 && box.h < 4) return
      moved = true
      setBand(box)
      const hit = rects
        .filter(({ r }) => r.left < box.x + box.w && r.right > box.x && r.top < box.y + box.h && r.bottom > box.y)
        .map((x) => x.id)
      useApp.setState({ selection: [...new Set([...base, ...hit])], anchor: hit[hit.length - 1] ?? null })
    }
    const up = () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      setBand(null)
      if (!moved && !additive && !menuJustClosed()) {
        const s = useApp.getState()
        if (s.selection.length || s.renaming) useApp.setState({ selection: [], anchor: null })
        else if (!s.query.trim()) goUp()
      }
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
  }

  return (
    <main
      ref={stage}
      className="stage"
      onPointerDown={startBand}
      onContextMenu={(e) => {
        if ((e.target as HTMLElement).closest('.slot, .glass')) return
        e.preventDefault()
        useApp.setState({ selection: [] })
        openMenu(e.clientX, e.clientY, [])
      }}
    >
      <motion.div ref={cam} className="camera" style={{ x: camX, y: camY, scale: camZ }}>
        <div ref={wrap} className="pages">
          <AnimatePresence mode="popLayout" initial={false} custom={nav}>
            <Page key={pageKey} nav={nav}>
              <Tiles ids={ids} query={query} />
            </Page>
          </AnimatePresence>
        </div>
      </motion.div>
      {rubber && <div className="band" style={{ left: rubber.x, top: rubber.y, width: rubber.w, height: rubber.h }} />}
    </main>
  )
}
