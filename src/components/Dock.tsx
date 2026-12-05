import { useEffect, useRef, useState, useLayoutEffect } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import {
  Braces,
  Droplet,
  ImageIcon,
  Moon,
  type LucideIcon,
  Copy,
  FileCode,
  FolderInput,
  FolderPlus,
  Globe,
  GlobeOff,
  ImageOff,
  ImagePlus,
  Import,
  Plus,
  Redo2,
  Scan,
  Settings2,
  Share,
  ShieldAlert,
  Trash,
  Undo2,
  X,
} from 'lucide-react'
import {
  duplicate,
  groupIntoFolder,
  moveNodes,
  newFolder,
  redo,
  removeNodes,
  select,
  setSettings,
  startCreate,
  undo,
  useApp,
} from '../store/app'
import { exportHtml, exportJson } from '../lib/exporters'
import { importFile } from '../lib/importers'
import { storeWallpaper } from '../lib/icons'
import { cls, pickFiles } from '../lib/files'
import { AURORA_PREVIEW, PALETTES } from '../lib/palettes'
import type { Settings } from '../types'
import { LiquidGlass } from './LiquidGlass'
import { IconButton, Pill } from './PillIsland'
import { fade, pop } from '../lib/motion'
import { toggleOverview } from '../lib/camera'
import { FolderPicker } from './FolderPicker'

type Pop = 'export' | 'settings' | 'move' | null
type IconStyle = Settings['iconStyle']

const STYLE_NEXT: Record<IconStyle, IconStyle> = { original: 'dark', dark: 'glass', glass: 'original' }
const STYLE_ICON: Record<IconStyle, LucideIcon> = { original: ImageIcon, dark: Moon, glass: Droplet }
const STYLE_LABEL: Record<IconStyle, string> = {
  original: 'Icon style: original',
  dark: 'Icon style: dark (experimental)',
  glass: 'Icon style: liquid glass (experimental)',
}

const swap = {
  initial: { opacity: 0, scale: 0.8, filter: 'blur(4px)' },
  animate: { opacity: 1, scale: 1, filter: 'blur(0px)' },
  exit: { opacity: 0, scale: 0.8, filter: 'blur(4px)' },
  transition: { duration: 0.18 },
}

export function Dock() {
  const selection = useApp((s) => s.selection)
  const canUndo = useApp((s) => s.past.length > 0)
  const canRedo = useApp((s) => s.future.length > 0)
  const [pop, setPop] = useState<Pop>(null)
  const area = useRef<HTMLDivElement>(null)
  const count = selection.length
  const toggle = (p: Pop) => setPop((cur) => (cur === p ? null : p))

  useEffect(() => setPop(null), [count > 0])

  useEffect(() => {
    if (!pop) return
    const down = (e: PointerEvent) => {
      if (!area.current?.contains(e.target as Node)) setPop(null)
    }
    window.addEventListener('pointerdown', down, true)
    return () => window.removeEventListener('pointerdown', down, true)
  }, [pop])

  return (
    <div className="dock-area" ref={area}>
      <AnimatePresence>{pop && <Popover key={pop} kind={pop} close={() => setPop(null)} />}</AnimatePresence>
      <div className="dock-row">
        <Pill className="dock">
          <AnimatePresence mode="popLayout" initial={false}>
            {count ? (
              <motion.div key="sel" className="row" {...swap}>
                <span className="count">{count}</span>
                <IconButton label="Move" icon={FolderInput} active={pop === 'move'} onClick={() => toggle('move')} />
                <IconButton label="Group" icon={FolderPlus} onClick={() => groupIntoFolder(selection)} />
                <IconButton label="Duplicate" icon={Copy} onClick={() => duplicate(selection)} />
                <IconButton label="Delete" icon={Trash} danger onClick={() => removeNodes(selection)} />
                <span className="divider" />
                <IconButton label="Deselect" icon={X} onClick={() => select([])} />
              </motion.div>
            ) : (
              <motion.div key="main" className="row" {...swap}>
                <IconButton label="Add" icon={Plus} onClick={() => startCreate('bookmark')} />
                <IconButton label="New folder" icon={FolderPlus} onClick={newFolder} />
                <span className="divider" />
                <IconButton
                  label="Import"
                  icon={Import}
                  onClick={async () => {
                    for (const f of await pickFiles('.html,.htm,.json,.txt', true)) await importFile(f)
                  }}
                />
                <IconButton label="Export" icon={Share} active={pop === 'export'} onClick={() => toggle('export')} />
                <span className="divider" />
                <IconButton label="Undo" icon={Undo2} disabled={!canUndo} onClick={undo} />
                <IconButton label="Redo" icon={Redo2} disabled={!canRedo} onClick={redo} />
                <span className="divider" />
                <IconButton label="Overview" icon={Scan} onClick={toggleOverview} />
                <IconButton label="Settings" icon={Settings2} active={pop === 'settings'} onClick={() => toggle('settings')} />
              </motion.div>
            )}
          </AnimatePresence>
        </Pill>
        <UndoPill />
        <BlockedPill />
      </div>
    </div>
  )
}

function Popover({ kind, close }: { kind: Exclude<Pop, null>; close: () => void }) {
  const selection = useApp((s) => s.selection)
  const autoIcons = useApp((s) => s.settings.autoIcons)
  const wallpaper = useApp((s) => s.settings.wallpaper)
  const palette = useApp((s) => s.settings.palette)
  const iconStyle = useApp((s) => s.settings.iconStyle)
  const ref = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const el = ref.current
    const btn = document.querySelector<HTMLElement>('.dock .ib.on')
    if (!el || !btn) return
    const b = btn.getBoundingClientRect()
    const r = el.getBoundingClientRect()
    el.style.transformOrigin = `${b.left + b.width / 2 - r.left}px calc(100% + 30px)`
  }, [])
  return (
    <LiquidGlass
      className="popover frosted"
      strength={22}
      frost={22}
      radius={kind === 'export' ? undefined : 24}
      ref={ref}
      initial={{ opacity: 0, y: 8, scale: 0.85 }}
      animate={{ opacity: 1, y: 0, scale: 1, transition: { ...pop, opacity: { duration: 0.1 } } }}
      exit={{ opacity: 0, y: 4, scale: 0.94, transition: fade }}
    >
      {kind === 'export' && (
        <div className="row">
          <IconButton label="JSON backup" icon={Braces} onClick={() => (exportJson(), close())} />
          <IconButton label="Browser bookmarks file" icon={FileCode} onClick={() => (exportHtml(), close())} />
        </div>
      )}
      {kind === 'settings' && (
        <div className="settings">
        <div className="row">
          <IconButton
            label={autoIcons ? 'Automatic icons on' : 'Automatic icons off'}
            icon={autoIcons ? Globe : GlobeOff}
            active={autoIcons}
            onClick={() => setSettings({ autoIcons: !autoIcons })}
          />
          <IconButton
            label="Wallpaper"
            icon={ImagePlus}
            onClick={async () => {
              const [f] = await pickFiles('image/*')
              if (f) setSettings({ wallpaper: await storeWallpaper(f) })
            }}
          />
          <IconButton
            label="Remove wallpaper"
            icon={ImageOff}
            disabled={!wallpaper}
            onClick={() => setSettings({ wallpaper: null })}
          />
          <span className="divider" />
          <IconButton
            label={STYLE_LABEL[iconStyle]}
            icon={STYLE_ICON[iconStyle]}
            active={iconStyle !== 'original'}
            onClick={() => setSettings({ iconStyle: STYLE_NEXT[iconStyle] })}
          />
        </div>
        <div className="swatches">
          {Object.entries(PALETTES).map(([name, colors]) => {
            const c = colors ?? AURORA_PREVIEW
            return (
              <button
                key={name}
                type="button"
                className={cls('swatch', !wallpaper && palette === name && 'on')}
                title={name}
                aria-label={name}
                style={{ background: `conic-gradient(from 200deg, ${c[0]}, ${c[1]}, ${c[2]}, ${c[3]}, ${c[0]})` }}
                onClick={() => setSettings({ palette: name, wallpaper: null })}
              />
            )
          })}
        </div>
        </div>
      )}
      {kind === 'move' && (
        <FolderPicker
          exclude={selection}
          onPick={(t) => {
            moveNodes(selection, t)
            close()
          }}
        />
      )}
    </LiquidGlass>
  )
}

function ToastPill({ stamp, icon: Icon, label, onClick }: { stamp: number; icon: LucideIcon; label: string; onClick?: () => void }) {
  const [show, setShow] = useState(false)

  useEffect(() => {
    if (!stamp) return
    setShow(true)
    const t = window.setTimeout(() => setShow(false), 5000)
    return () => window.clearTimeout(t)
  }, [stamp])

  return (
    <AnimatePresence>
      {show && (
        <Pill
          key="toast"
          className="undo-pill"
          initial={{ opacity: 0, scale: 0.4, x: -30 }}
          animate={{ opacity: 1, scale: 1, x: 0 }}
          exit={{ opacity: 0, scale: 0.4, x: -30 }}
          onClick={() => {
            onClick?.()
            setShow(false)
          }}
          title={label}
          aria-label={label}
        >
          <Icon size={18} strokeWidth={1.6} />
        </Pill>
      )}
    </AnimatePresence>
  )
}

function UndoPill() {
  const stamp = useApp((s) => s.undoToast)
  return <ToastPill stamp={stamp} icon={Undo2} label="Undo" onClick={undo} />
}

function BlockedPill() {
  const stamp = useApp((s) => s.blockedToast)
  return <ToastPill stamp={stamp} icon={ShieldAlert} label="Pop-ups were blocked. Allow pop-ups for this site to open several links at once." />
}
