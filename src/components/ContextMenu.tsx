import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { AnimatePresence } from 'motion/react'
import {
  ArrowUp,
  ChevronRight,
  ClipboardPaste,
  Copy,
  FolderInput,
  FolderOpen,
  FolderPlus,
  ImageIcon,
  Link,
  PencilLine,
  Plus,
  RefreshCw,
  SlidersHorizontal,
  SquareArrowOutUpRight,
  Trash,
  type LucideIcon,
} from 'lucide-react'
import {
  addBookmarks,
  closeMenu,
  copyLinks,
  duplicate,
  goUp,
  groupIntoFolder,
  linksIn,
  moveNodes,
  newFolder,
  openLinks,
  openSelection,
  refetchIcon,
  removeNodes,
  setUploadedIcon,
  startCreate,
  startEdit,
  startRename,
  useApp,
  type Menu,
} from '../store/app'
import { ROOT, type Nodes } from '../types'
import { extractUrls } from '../lib/url'
import { cls, pickFiles } from '../lib/files'
import { LiquidGlass } from './LiquidGlass'
import { FolderPicker } from './FolderPicker'
import { fade, pop } from '../lib/motion'

type Entry = { label: string; icon: LucideIcon; kbd?: string; run?: () => void; danger?: boolean; sub?: boolean } | null

function entries(menu: Menu, nodes: Nodes, folder: string): Entry[] {
  const { ids } = menu
  if (!ids.length) {
    const list: Entry[] = [
      { label: 'New Bookmark', icon: Plus, kbd: '⌘N', run: () => startCreate('bookmark') },
      { label: 'New Folder', icon: FolderPlus, kbd: '⇧⌘N', run: newFolder },
      {
        label: 'Paste',
        icon: ClipboardPaste,
        kbd: '⌘V',
        run: async () => {
          const urls = extractUrls(await navigator.clipboard.readText().catch(() => ''))
          if (urls.length) addBookmarks(urls.map((url) => ({ url })))
        },
      },
    ]
    if (folder !== ROOT) list.push(null, { label: 'Back', icon: ArrowUp, kbd: '⌘↑', run: goUp })
    return list
  }
  const one = ids.length === 1 ? nodes[ids[0]] : undefined
  const links = linksIn(ids).length
  const list: Entry[] = []
  if (one?.type === 'folder') {
    list.push({ label: 'Open', icon: FolderOpen, kbd: '⌘O', run: () => openSelection(ids) })
    if (links) list.push({ label: links === 1 ? 'Open Link' : `Open ${links} Links`, icon: SquareArrowOutUpRight, run: () => openLinks(ids) })
  } else {
    list.push({ label: links > 1 ? `Open ${links} Links` : 'Open', icon: SquareArrowOutUpRight, kbd: '⌘O', run: () => openSelection(ids) })
  }
  list.push(null)
  if (one) {
    list.push({ label: 'Rename', icon: PencilLine, kbd: '↩', run: () => startRename(one.id) })
    list.push({ label: 'Edit…', icon: SlidersHorizontal, kbd: '⌘I', run: () => startEdit(one.id) })
    list.push({
      label: 'Change Icon…',
      icon: ImageIcon,
      run: async () => {
        const [f] = await pickFiles('image/*')
        if (f) setUploadedIcon(one.id, f)
      },
    })
    if (one.type === 'bookmark' && one.icon.kind === 'auto') list.push({ label: 'Refetch Icon', icon: RefreshCw, run: () => refetchIcon(one.id) })
  }
  if (links) list.push({ label: links > 1 ? 'Copy Links' : 'Copy Link', icon: Link, kbd: '⌘C', run: () => copyLinks(ids) })
  list.push(null)
  list.push({ label: 'Move To', icon: FolderInput, sub: true })
  list.push({ label: 'Duplicate', icon: Copy, kbd: '⌘D', run: () => duplicate(ids) })
  list.push({ label: 'New Folder with Selection', icon: FolderPlus, kbd: '⌘G', run: () => groupIntoFolder(ids) })
  list.push(null)
  list.push({ label: 'Delete', icon: Trash, kbd: '⌫', danger: true, run: () => removeNodes(ids) })
  return list
}

export function ContextMenu() {
  const menu = useApp((s) => s.menu)

  useEffect(() => {
    if (!menu) return
    const down = (e: PointerEvent) => {
      if (!(e.target as HTMLElement).closest('.menu')) closeMenu()
    }
    window.addEventListener('pointerdown', down, true)
    window.addEventListener('blur', closeMenu)
    window.addEventListener('resize', closeMenu)
    return () => {
      window.removeEventListener('pointerdown', down, true)
      window.removeEventListener('blur', closeMenu)
      window.removeEventListener('resize', closeMenu)
    }
  }, [menu])

  return <AnimatePresence>{menu && <MenuBody key={`${menu.x}:${menu.y}`} menu={menu} />}</AnimatePresence>
}

function MenuBody({ menu }: { menu: Menu }) {
  const ref = useRef<HTMLDivElement>(null)
  const subRef = useRef<HTMLDivElement>(null)
  const nodes = useApp((s) => s.nodes)
  const folder = useApp((s) => s.folder)
  const [list] = useState(() => entries(menu, nodes, folder))
  const [pos, setPos] = useState({ left: menu.x, top: menu.y })
  const [active, setActive] = useState(-1)
  const [sub, setSub] = useState<DOMRect | null>(null)
  const [subPos, setSubPos] = useState<{ left: number; top: number } | null>(null)

  useLayoutEffect(() => {
    const r = ref.current?.getBoundingClientRect()
    if (!r) return
    setPos({
      left: menu.x + r.width > innerWidth - 8 ? Math.max(8, menu.x - r.width) : menu.x,
      top: Math.max(8, Math.min(menu.y, innerHeight - r.height - 8)),
    })
  }, [menu.x, menu.y])

  useLayoutEffect(() => {
    if (!sub) return setSubPos(null)
    const r = subRef.current?.getBoundingClientRect()
    const w = r?.width ?? 240
    const h = r?.height ?? 200
    setSubPos({
      left: sub.right + w + 4 > innerWidth ? sub.left - w - 4 : sub.right + 4,
      top: Math.max(8, Math.min(sub.top - 6, innerHeight - h - 8)),
    })
  }, [sub])

  const run = (en: Exclude<Entry, null>, el?: HTMLElement | null) => {
    if (en.sub) return setSub(el?.getBoundingClientRect() ?? null)
    closeMenu()
    en.run?.()
  }

  useEffect(() => {
    const step = (from: number, dir: number) => {
      for (let i = 1; i <= list.length; i++) {
        const j = (from + dir * i + list.length * 2) % list.length
        if (list[j]) return j
      }
      return from
    }
    const key = (e: KeyboardEvent) => {
      const handled = ['ArrowDown', 'ArrowUp', 'ArrowRight', 'ArrowLeft', 'Enter', ' ', 'Escape'].includes(e.key)
      if (!handled) return
      e.preventDefault()
      e.stopPropagation()
      if (e.key === 'Escape') return sub ? setSub(null) : closeMenu()
      if (sub) {
        if (e.key === 'ArrowLeft') setSub(null)
        return
      }
      if (e.key === 'ArrowDown') setActive((a) => step(a < 0 ? -1 : a, 1))
      if (e.key === 'ArrowUp') setActive((a) => step(a < 0 ? list.length : a, -1))
      const en = list[active]
      if (!en) return
      const el = ref.current?.querySelectorAll<HTMLElement>('[data-i]')[active]
      if (e.key === 'Enter' || e.key === ' ' || (e.key === 'ArrowRight' && en.sub)) run(en, ref.current?.querySelector<HTMLElement>(`[data-i="${active}"]`) ?? el)
    }
    window.addEventListener('keydown', key, true)
    return () => window.removeEventListener('keydown', key, true)
  }, [list, active, sub])

  return (
    <>
      <LiquidGlass
        ref={ref}
        className="menu"
        radius={14}
        strength={18}
        frost={26}
        style={{ position: 'fixed', left: pos.left, top: pos.top, transformOrigin: `${menu.x - pos.left}px ${menu.y - pos.top}px` }}
        initial={{ opacity: 0, scale: 0.86 }}
        animate={{ opacity: 1, scale: 1, transition: { ...pop, opacity: { duration: 0.1 } } }}
        exit={{ opacity: 0, scale: 0.97, transition: fade }}
        onContextMenu={(e) => e.preventDefault()}
        onPointerLeave={() => !sub && setActive(-1)}
      >
        {list.map((en, i) =>
          en ? (
            <button
              key={i}
              data-i={i}
              type="button"
              className={cls('mi', active === i && 'active', en.danger && 'danger')}
              onPointerEnter={(e) => {
                setActive(i)
                setSub(en.sub ? e.currentTarget.getBoundingClientRect() : null)
              }}
              onClick={(e) => run(en, e.currentTarget)}
            >
              <en.icon size={15} strokeWidth={1.7} />
              <span className="label">{en.label}</span>
              {en.kbd && <span className="kbd">{en.kbd}</span>}
              {en.sub && <ChevronRight size={14} strokeWidth={1.8} className="chev" />}
            </button>
          ) : (
            <div key={i} className="msep" />
          ),
        )}
      </LiquidGlass>
      {sub && (
        <LiquidGlass
          ref={subRef}
          className="menu submenu"
          radius={14}
          strength={18}
          frost={26}
          style={{
            position: 'fixed',
            left: subPos?.left ?? -9999,
            top: subPos?.top ?? 0,
            transformOrigin: `${subPos && sub && subPos.left < sub.left ? '100%' : '0%'} ${sub && subPos ? sub.top + sub.height / 2 - subPos.top : 12}px`,
          }}
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: subPos ? 1 : 0, scale: subPos ? 1 : 0.9, transition: { ...pop, opacity: { duration: 0.1 } } }}
        >
          <FolderPicker
            exclude={menu.ids}
            onPick={(t) => {
              closeMenu()
              moveNodes(menu.ids, t)
            }}
          />
        </LiquidGlass>
      )}
    </>
  )
}
